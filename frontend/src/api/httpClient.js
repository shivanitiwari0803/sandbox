const STATUS_LABELS = {
  400: '400 Bad Request',
  401: '401 Unauthorized',
  403: '403 Forbidden',
  404: '404 Not Found',
  408: '408 Request Timeout',
  422: '422 Unprocessable Entity',
  500: '500 Internal Server Error',
  502: '502 Bad Gateway',
  503: '503 Service Unavailable',
  504: '504 Gateway Timeout',
};

function toFullUrl(url) {
  try {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return new URL(url, window.location.origin).href;
    }
  } catch {
    // Fallback to raw url
  }
  return url;
}

function getEndpointPath(url) {
  try {
    const parsed = new URL(url, 'http://localhost');
    const cleaned = parsed.pathname.replace(/^\/agent\/[^/]+/, '') || '/';
    return cleaned;
  } catch {
    return url;
  }
}

export class ApiError extends Error {
  constructor(
    message,
    { url, method = 'GET', status = 0, statusText = '', data = null, isTypeError = false, isNetworkError = false } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.url = url;
    this.method = method;
    this.status = status;
    this.statusText = statusText;
    this.data = data;
    this.isTypeError = isTypeError;
    this.isNetworkError = isNetworkError;
  }
}

export function formatHttpErrorMessage(status, statusText, method, endpoint, serverMessage) {
  const baseLabel =
    STATUS_LABELS[status] ||
    (status ? `${status}${statusText ? ` ${statusText}` : ''}` : 'Network error');
  const target = `${method ? `${method} ` : ''}${endpoint || ''}`.trim();
  const withTarget = target ? `${baseLabel} on ${target}` : baseLabel;
  if (serverMessage && typeof serverMessage === 'string' && !serverMessage.startsWith('<!')) {
    return `${withTarget}: ${serverMessage}`;
  }
  return withTarget;
}

/**
 * Shared fetch wrapper that logs the full URL, HTTP status, and response body,
 * and surfaces explicit HTTP/network errors (never generic "Failed to fetch").
 */
export async function apiFetch(url, options = {}) {
  const fullUrl = toFullUrl(url);
  const method = (options.method || 'GET').toUpperCase();
  const endpoint = getEndpointPath(fullUrl);

  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    const isTypeError = err instanceof TypeError || err?.name === 'TypeError';
    console.error('[API ERROR]', {
      method,
      url: fullUrl,
      status: 0,
      threwTypeError: isTypeError,
      body: null,
      rawError: err?.message,
    });
    throw new ApiError(`Network error on ${method} ${endpoint}`, {
      url: fullUrl,
      method,
      status: 0,
      statusText: '',
      isTypeError,
      isNetworkError: true,
    });
  }

  const rawText = await res.text();
  let data = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { message: rawText };
    }
  }

  console.info('[API]', {
    method,
    url: fullUrl,
    status: res.status,
    body: data ?? (rawText || null),
  });

  if (!res.ok) {
    const serverMsg = data?.message || data?.error || '';
    const formatted = formatHttpErrorMessage(res.status, res.statusText, method, endpoint, serverMsg);
    throw new ApiError(formatted, {
      url: fullUrl,
      method,
      status: res.status,
      statusText: res.statusText,
      data,
      isTypeError: false,
      isNetworkError: false,
    });
  }

  return { status: res.status, data: data ?? {} };
}
