const STORAGE_KEY = 'sandbox_ide_workspaces_v1';

export function loadSavedSandboxes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSandboxes(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

export function upsertSavedSandbox(sandbox) {
  const existing = loadSavedSandboxes();
  const idx = existing.findIndex((item) => item.id === sandbox.id);
  const now = new Date().toISOString();

  let updated;
  if (idx >= 0) {
    const merged = {
      ...existing[idx],
      ...sandbox,
      lastOpenedAt: sandbox.lastOpenedAt || now,
    };
    updated = [merged, ...existing.filter((_, i) => i !== idx)];
  } else {
    const created = {
      id: sandbox.id,
      name: sandbox.name || `sandbox-${sandbox.id.slice(0, 8)}`,
      previewUrl: sandbox.previewUrl || '',
      createdAt: sandbox.createdAt || now,
      lastOpenedAt: sandbox.lastOpenedAt || now,
    };
    updated = [created, ...existing];
  }

  persistSandboxes(updated);
  return updated;
}

export function removeSavedSandbox(sandboxId) {
  const updated = loadSavedSandboxes().filter((item) => item.id !== sandboxId);
  persistSandboxes(updated);
  return updated;
}

export function renameSavedSandbox(sandboxId, name) {
  const updated = loadSavedSandboxes().map((item) =>
    item.id === sandboxId ? { ...item, name: name.trim() || item.name } : item
  );
  persistSandboxes(updated);
  return updated;
}
