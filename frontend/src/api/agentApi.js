import { getAgentBaseUrl } from '../config/env';
import { normalizeRelPath, toLeadingSlashPath } from '../utils/fileTree';
import { ApiError, apiFetch } from './httpClient';

const READINESS_TIMEOUT_MS = 40000;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 5000;
const RETRYABLE_BOOT_STATUSES = new Set([502, 503, 504]);

function waitMs(ms, signal) {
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
 * GET /agent/<sandboxId>/
 * Readiness probe against agent root route (returns { status: "success" }).
 */
export async function checkAgentRoot(sandboxId, signal) {
  const baseUrl = getAgentBaseUrl(sandboxId);
  const { data } = await apiFetch(`${baseUrl}/`, {
    method: 'GET',
    signal,
  });
  return data;
}

/**
 * Polls GET /agent/<sandboxId>/ with exponential backoff for up to ~40 seconds.
 * Treats 502/503/504 and network errors as "not ready yet"; fails immediately on other 4xx/5xx.
 */
export async function waitForAgentReady(
  sandboxId,
  { timeoutMs = READINESS_TIMEOUT_MS, signal, onProgress } = {}
) {
  const startedAt = Date.now();
  let attempt = 0;
  let delayMs = INITIAL_BACKOFF_MS;

  while (!signal?.aborted) {
    attempt += 1;
    try {
      return await checkAgentRoot(sandboxId, signal);
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        throw err;
      }

      const elapsed = Date.now() - startedAt;
      const isNotReadyYet =
        Boolean(err?.isNetworkError) || RETRYABLE_BOOT_STATUSES.has(err?.status);

      if (!isNotReadyYet || elapsed >= timeoutMs) {
        throw err;
      }

      const remaining = timeoutMs - elapsed;
      const sleepFor = Math.min(delayMs, remaining);
      const elapsedSec = Math.max(1, Math.round(elapsed / 1000));

      onProgress?.({ attempt, elapsedSec });
      await waitMs(sleepFor, signal);
      delayMs = Math.min(Math.round(delayMs * 1.5), MAX_BACKOFF_MS);
    }
  }

  throw new DOMException('Aborted', 'AbortError');
}

/**
 * GET /agent/<sandboxId>/list-files
 * Response: { message?: string, files: string[] }
 */
export async function listFiles(sandboxId, signal) {
  const baseUrl = getAgentBaseUrl(sandboxId);
  const { data } = await apiFetch(`${baseUrl}/list-files`, {
    method: 'GET',
    signal,
  });
  const files = Array.isArray(data.files) ? data.files.map(normalizeRelPath).filter(Boolean) : [];
  return files;
}

/**
 * GET /agent/<sandboxId>/read-files?files=/src/App.jsx
 * Response: { message?: string, files: [{ "/src/App.jsx": "..." }] }
 * Returns a plain map keyed by normalized relative path: { "src/App.jsx": "..." }
 */
export async function readFiles(sandboxId, filePaths, signal) {
  const baseUrl = getAgentBaseUrl(sandboxId);
  const queryValue = filePaths.map(toLeadingSlashPath).join(',');
  const url = `${baseUrl}/read-files?files=${encodeURIComponent(queryValue)}`;

  const { data } = await apiFetch(url, {
    method: 'GET',
    signal,
  });

  const result = {};
  if (Array.isArray(data.files)) {
    for (const entry of data.files) {
      if (entry && typeof entry === 'object') {
        for (const [rawKey, content] of Object.entries(entry)) {
          result[normalizeRelPath(rawKey)] =
            typeof content === 'string' ? content : String(content ?? '');
        }
      }
    }
  }
  return result;
}

/**
 * PATCH /agent/<sandboxId>/update-files
 * Body: { updates: [{ file, content }] }
 * Handles 200 as well as 207 Multi-Status partial update responses.
 */
export async function updateFiles(sandboxId, updates) {
  const baseUrl = getAgentBaseUrl(sandboxId);
  const payload = {
    updates: updates.map(({ file, content }) => ({
      file: normalizeRelPath(file),
      content,
    })),
  };

  const url = `${baseUrl}/update-files`;
  const { status, data } = await apiFetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (status === 207) {
    const results = Array.isArray(data?.results)
      ? data.results
      : Array.isArray(data?.files)
      ? data.files
      : [];
    const failures = results.filter(
      (item) =>
        item &&
        (item.error ||
          item.status === 'error' ||
          item.ok === false ||
          (item.statusCode && item.statusCode >= 400))
    );
    const explicitErrors = Array.isArray(data?.errors) ? data.errors : [];

    if (failures.length > 0 || explicitErrors.length > 0) {
      const failedNames = [
        ...failures.map((f) => f.file || f.path || f.error || 'unknown file'),
        ...explicitErrors.map((e) => (typeof e === 'string' ? e : e?.file || e?.message || 'error')),
      ];
      throw new ApiError(
        `207 Multi-Status on PATCH /update-files: partial failure (${failedNames.join(', ')})`,
        { url, method: 'PATCH', status: 207, statusText: 'Multi-Status', data }
      );
    }
  }

  return data;
}

/**
 * POST /agent/<sandboxId>/create-files
 * Body: { files: [{ file, content }] }
 */
export async function createFiles(sandboxId, files) {
  const baseUrl = getAgentBaseUrl(sandboxId);
  const payload = {
    files: files.map(({ file, content }) => ({
      file: normalizeRelPath(file),
      content: content ?? '',
    })),
  };

  const { data } = await apiFetch(`${baseUrl}/create-files`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  return data;
}
