const stripTrailingSlash = (url) => (url ? url.replace(/\/+$/, '') : '');

export const ENV = {
  SANDBOX_API_URL: stripTrailingSlash(
    import.meta.env.VITE_SANDBOX_API_URL || '/api/sandbox'
  ),
  AI_API_URL: stripTrailingSlash(
    import.meta.env.VITE_AI_API_URL || '/api/ai'
  ),
  AGENT_URL_TEMPLATE:
    import.meta.env.VITE_AGENT_URL_TEMPLATE || '/agent/{sandboxId}',
  SOCKET_PATH_TEMPLATE:
    import.meta.env.VITE_SOCKET_PATH_TEMPLATE || '/agent/{sandboxId}/socket.io',
  PREVIEW_URL_TEMPLATE:
    import.meta.env.VITE_PREVIEW_URL_TEMPLATE || 'http://{sandboxId}.preview.localhost',
};

function requireValidSandboxId(sandboxId) {
  if (!sandboxId || sandboxId === 'undefined' || sandboxId === 'null') {
    throw new Error(`Invalid sandboxId: "${String(sandboxId)}"`);
  }
  return encodeURIComponent(String(sandboxId).trim());
}

export function getAgentBaseUrl(sandboxId) {
  const safeId = requireValidSandboxId(sandboxId);
  return stripTrailingSlash(ENV.AGENT_URL_TEMPLATE.replace('{sandboxId}', safeId));
}

export function getSocketOrigin() {
  return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
}

export function getSocketPath(sandboxId) {
  const safeId = requireValidSandboxId(sandboxId);
  return stripTrailingSlash(ENV.SOCKET_PATH_TEMPLATE.replace('{sandboxId}', safeId));
}

export function getPreviewBaseUrl(sandboxId) {
  const safeId = requireValidSandboxId(sandboxId);
  return stripTrailingSlash(ENV.PREVIEW_URL_TEMPLATE.replace('{sandboxId}', safeId));
}

export function getDebugUrlReport(sandboxId) {
  const warnings = [];
  const rawAgentTemplate = import.meta.env.VITE_AGENT_URL_TEMPLATE;
  const rawSocketPathTemplate = import.meta.env.VITE_SOCKET_PATH_TEMPLATE;

  if (!sandboxId || sandboxId === 'undefined' || sandboxId === 'null') {
    warnings.push('sandboxId is missing or undefined');
  }
  if (!rawAgentTemplate || !rawSocketPathTemplate) {
    warnings.push('VITE_AGENT_URL_TEMPLATE or VITE_SOCKET_PATH_TEMPLATE missing in import.meta.env (restart Vite if .env was edited)');
  }

  let agentBase = '';
  let socketPath = '';
  let previewUrl = '';
  const socketOrigin = getSocketOrigin();

  if (sandboxId && sandboxId !== 'undefined' && sandboxId !== 'null') {
    agentBase = getAgentBaseUrl(sandboxId);
    socketPath = getSocketPath(sandboxId);
    previewUrl = getPreviewBaseUrl(sandboxId);
  }

  const urlsToCheck = [
    ['agentBase', agentBase],
    ['socketOrigin', socketOrigin],
    ['socketPath', socketPath],
    ['previewUrl', previewUrl],
    ['sandboxApi', ENV.SANDBOX_API_URL],
    ['aiApi', ENV.AI_API_URL],
  ];

  for (const [label, val] of urlsToCheck) {
    if (!val) continue;
    if (val.includes('localhost:3000')) {
      warnings.push(`${label} points directly to localhost:3000 (${val})`);
    }
    if (val.startsWith('https://')) {
      warnings.push(`${label} uses https:// instead of http:// (${val})`);
    }
    if (val.length > 1 && val.endsWith('/')) {
      warnings.push(`${label} has a trailing slash (${val})`);
    }
  }

  return {
    sandboxId: sandboxId || null,
    agentBase,
    socketOrigin,
    socketPath,
    previewUrl,
    sandboxApiUrl: ENV.SANDBOX_API_URL,
    aiApiUrl: ENV.AI_API_URL,
    warnings,
  };
}
