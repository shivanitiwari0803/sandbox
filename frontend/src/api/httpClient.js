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

export function buildApiUrl(path) {
  const rawPath = String(path || '');
  if (/^https?:\/\//i.test(rawPath)) {
    return rawPath;
  }
  return `/${rawPath.replace(/^\/+/, '').replace(/\/{2,}/g, '/')}`;
}

export function getStoredToken() {
  try {
    return (
      localStorage.getItem('token') ||
      localStorage.getItem('authToken') ||
      localStorage.getItem('accessToken') ||
      localStorage.getItem('jwt') ||
      ''
    );
  } catch {
    return '';
  }
}

export async function apiRequest(path, { method = 'GET', body, headers: extraHeaders, signal, onUnauthorized } = {}) {
  const url = buildApiUrl(path);
  const fullUrl = toFullUrl(url);
  const token = getStoredToken();
  const headers = { ...(extraHeaders || {}) };

  if (body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    console.debug('[API]', method, fullUrl);
    res = await fetch(url, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    console.error('[API ERROR]', {
      status: 0,
      method,
      url: fullUrl,
      error: err?.message || 'Network error',
    });
    const networkError = new Error('Cannot reach server');
    networkError.status = 0;
    networkError.isNetworkError = true;
    throw networkError;
  }

  let data = null;
  let isJson = false;
  const rawText = await res.text();
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        data = parsed;
        isJson = true;
      }
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const reqPath = getEndpointPath(fullUrl);
    const serverMessage =
      isJson && typeof data.message === 'string' && data.message.trim()
        ? data.message.trim()
        : isJson && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `Server error (${res.status}) on ${method} ${reqPath}`;

    console.error('[API ERROR]', {
      status: res.status,
      statusText: res.statusText,
      method,
      url: fullUrl,
      responseBody: isJson ? data : rawText || null,
    });

    if (res.status === 401) {
      onUnauthorized?.();
    }

    const apiError = new Error(serverMessage);
    apiError.status = res.status;
    apiError.url = fullUrl;
    apiError.method = method;
    apiError.data = isJson ? data : rawText || null;
    throw apiError;
  }

  return data ?? {};
}

export async function apiStream(path, { method = 'POST', body, headers: extraHeaders, signal } = {}) {
  const url = buildApiUrl(path);
  const fullUrl = toFullUrl(url);
  const token = getStoredToken();
  const headers = { ...(extraHeaders || {}) };

  if (body !== undefined && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    console.debug('[API]', method, fullUrl);
    res = await fetch(url, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    const isTypeError = err instanceof TypeError || err?.name === 'TypeError';
    console.error('[API ERROR]', {
      method,
      url: fullUrl,
      status: 0,
      threwTypeError: isTypeError,
      body: null,
      rawError: err?.message,
    });
    throw new ApiError(`Network error on ${method} ${getEndpointPath(fullUrl)}`, {
      url: fullUrl,
      method,
      status: 0,
      isTypeError,
      isNetworkError: true,
    });
  }

  if (!res.ok) {
    const reqPath = getEndpointPath(fullUrl);
    const errText = await res.text();
    let errBody = null;
    let isJson = false;
    if (errText) {
      try {
        const parsed = JSON.parse(errText);
        if (parsed && typeof parsed === 'object') {
          errBody = parsed;
          isJson = true;
        }
      } catch {
        errBody = null;
      }
    }
    const errMsg =
      isJson && typeof errBody.message === 'string' && errBody.message.trim()
        ? errBody.message.trim()
        : isJson && typeof errBody.error === 'string' && errBody.error.trim()
        ? errBody.error.trim()
        : `Server error (${res.status}) on ${method} ${reqPath}`;

    console.error('[API ERROR]', { method, url: fullUrl, status: res.status, body: errBody ?? (errText || null) });
    throw new ApiError(errMsg, {
      url: fullUrl,
      method,
      status: res.status,
      statusText: res.statusText,
      data: errBody ?? (errText || null),
    });
  }

  return res;
}

export async function probeUrl(url, signal) {
  console.debug('[API]', 'GET', url);
  await fetch(url, {
    method: 'GET',
    mode: 'no-cors',
    cache: 'no-store',
    signal,
  });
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
    console.debug('[API]', method, fullUrl);
    res = await fetch(url, {
      ...options,
      credentials: options.credentials ?? 'include',
    });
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
  let isJson = false;
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        data = parsed;
        isJson = true;
      }
    } catch {
      data = null;
    }
  }

  console.info('[API]', {
    method,
    url: fullUrl,
    status: res.status,
    body: isJson ? data : rawText || null,
  });

  if (!res.ok) {
    const serverMsg =
      isJson && typeof data.message === 'string' && data.message.trim()
        ? data.message.trim()
        : isJson && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `Server error (${res.status}) on ${method} ${endpoint}`;
    console.error('[API ERROR]', {
      status: res.status,
      statusText: res.statusText,
      method,
      url: fullUrl,
      body: isJson ? data : rawText || null,
    });
    throw new ApiError(serverMsg, {
      url: fullUrl,
      method,
      status: res.status,
      statusText: res.statusText,
      data: isJson ? data : rawText || null,
      isTypeError: false,
      isNetworkError: false,
    });
  }

  return { status: res.status, data: data ?? {} };
}
