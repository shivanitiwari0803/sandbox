import { ENV } from '../config/env';
import { apiRequest, apiStream } from './httpClient';

const CREATE_RETRY_STATUSES = new Set([502, 503, 504]);
const CREATE_MAX_RETRIES = 3;
const CREATE_BACKOFF_BASE_MS = 1000;

function sleepWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Starts a new K8s sandbox pod.
 * POST /api/sandbox/api/sandbox/start -> proxied to http://localhost/api/sandbox/api/sandbox/start
 * Retries at most 3 times with backoff ONLY for 502/503/504 or network errors (never 4xx).
 * Relies on response field: `sandboxId`.
 */
export async function startSandbox({ projectId, signal, onRetry } = {}) {
  for (let attempt = 0; attempt <= CREATE_MAX_RETRIES; attempt += 1) {
    try {
      const data = await apiRequest('/api/sandbox/api/sandbox/start', {
        method: 'POST',
        body: projectId ? { projectId } : undefined,
        signal,
      });

      if (!data?.sandboxId) {
        throw new Error('Server response missing sandboxId field');
      }

      return data;
    } catch (err) {
      if (err?.name === 'AbortError') throw err;

      const isRetryable =
        Boolean(err?.isNetworkError) || CREATE_RETRY_STATUSES.has(err?.status);

      if (!isRetryable || attempt >= CREATE_MAX_RETRIES) {
        throw err;
      }

      const delayMs = CREATE_BACKOFF_BASE_MS * Math.pow(2, attempt); // 1s, 2s, 4s
      onRetry?.({ attempt: attempt + 1, maxRetries: CREATE_MAX_RETRIES, delayMs, error: err });
      await sleepWithAbort(delayMs, signal);
    }
  }
}

function parseSseBlock(block) {
  const lines = block.split(/\r?\n/);
  let eventName = 'message';
  const dataLines = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) return null;

  const rawData = dataLines.join('\n');
  let parsedData = rawData;
  try {
    parsedData = JSON.parse(rawData);
  } catch {
    // Keep plain string if payload is not JSON
  }

  return { event: eventName, data: parsedData };
}

/**
 * Streams AI agent pipeline events from:
 * POST /api/ai/pipeline -> proxied to http://localhost/api/ai/pipeline
 * Body: { message, projectId }
 * Events: start, plan, step, file, done (and optional error)
 */
export async function runAiPipeline({ message, projectId, onEvent, signal }) {
  const res = await apiStream(`${ENV.AI_API_URL}/pipeline`, {
    method: 'POST',
    body: { message, projectId },
    signal,
  });

  if (!res.body) {
    throw new Error('AI pipeline response does not contain a readable stream');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const normalized = buffer.replace(/\r\n/g, '\n');
    const parts = normalized.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const parsed = parseSseBlock(part);
      if (parsed) {
        onEvent?.(parsed);
      }
    }
  }

  const trailing = buffer.trim();
  if (trailing) {
    const parsed = parseSseBlock(trailing);
    if (parsed) {
      onEvent?.(parsed);
    }
  }
}
