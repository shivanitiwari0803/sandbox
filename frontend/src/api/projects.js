import { apiRequest, buildApiUrl, probeUrl } from './httpClient';

const AUTH_STORAGE_KEYS = ['token', 'authToken', 'accessToken', 'jwt', 'user'];

export function clearAuthState() {
  try {
    for (const key of AUTH_STORAGE_KEYS) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function redirectToLogin() {
  clearAuthState();
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}

/**
 * POST /api/sandbox/project
 * Body: { title } (omits title when empty so backend default "untitled Project" applies)
 */
export async function createProject(title, { signal } = {}) {
  const trimmed = typeof title === 'string' ? title.trim() : '';
  const body = trimmed ? { title: trimmed } : {};
  return apiRequest('/api/sandbox/project', {
    method: 'POST',
    body,
    signal,
    onUnauthorized: redirectToLogin,
  });
}

/**
 * GET /api/sandbox/projects
 */
export async function getProjects({ signal } = {}) {
  return apiRequest('/api/sandbox/projects', {
    method: 'GET',
    signal,
    onUnauthorized: redirectToLogin,
  });
}

/**
 * POST /api/sandbox/api/sandbox/start
 * Body: { projectId }
 */
export async function startSandbox(projectId, { signal } = {}) {
  if (!projectId || typeof projectId !== 'string') {
    throw new Error('Missing project _id for starting sandbox');
  }
  const payload = { projectId };
  console.info('[startSandbox] POST /api/sandbox/api/sandbox/start', {
    url: buildApiUrl('/api/sandbox/api/sandbox/start'),
    body: payload,
  });
  return apiRequest('/api/sandbox/api/sandbox/start', {
    method: 'POST',
    body: payload,
    signal,
    onUnauthorized: redirectToLogin,
  });
}

/**
 * Lightweight reachability check for slow-starting preview servers.
 */
export async function probePreviewUrl(url, signal) {
  await probeUrl(url, signal);
}
