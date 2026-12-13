import { create } from 'zustand';
import { createFiles, listFiles, readFiles, updateFiles, waitForAgentReady } from '../api/agentApi';
import { runAiPipeline } from '../api/platformApi';
import { getPreviewBaseUrl } from '../config/env';
import { isBinaryAsset, normalizeRelPath } from '../utils/fileTree';
import { loadSavedSandboxes, upsertSavedSandbox } from '../utils/storage';
import { useToastStore } from './useToastStore';

let activeAiController = null;
let readinessAbortController = null;

const READINESS_TIMEOUT_MS = 40000;

const JS_TS_FILE_RE = /\.(js|jsx|ts|tsx)$/i;
const IMPORT_FROM_RE = /\bimport\b(?:[^;'"]*?\bfrom\s*)?['"](\.\.?\/[^'"\r\n]+)['"]/g;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*['"](\.\.?\/[^'"\r\n]+)['"]\s*\)/g;
const RESOLVE_EXTENSIONS = [
  '',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.css',
  '.json',
  '/index.js',
  '/index.jsx',
  '/index.ts',
  '/index.tsx',
];

function extractRelativeImports(content) {
  if (typeof content !== 'string' || !content) return [];
  const specs = new Set();
  for (const regex of [IMPORT_FROM_RE, DYNAMIC_IMPORT_RE]) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(content)) !== null) {
      specs.add(match[1]);
    }
  }
  return Array.from(specs);
}

function resolveImportBase(fromFile, specifier) {
  const cleanSpec = specifier.split(/[?#]/)[0];
  const baseParts = normalizeRelPath(fromFile).split('/');
  baseParts.pop();

  for (const seg of cleanSpec.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (baseParts.length === 0) return null;
      baseParts.pop();
    } else {
      baseParts.push(seg);
    }
  }
  return baseParts.join('/');
}

function canResolveRelativeImport(fromFile, specifier, knownFiles) {
  const basePath = resolveImportBase(fromFile, specifier);
  if (basePath === null) return false;

  for (const ext of RESOLVE_EXTENSIONS) {
    if (!basePath && !ext.startsWith('/')) continue;
    const candidate = normalizeRelPath(`${basePath}${ext}`);
    if (candidate && knownFiles.has(candidate)) {
      return true;
    }
  }
  return false;
}

function findUnresolvedRelativeImports(filePath, content, knownFiles) {
  const cleanPath = normalizeRelPath(filePath);
  if (!JS_TS_FILE_RE.test(cleanPath)) return [];

  return extractRelativeImports(content).filter(
    (spec) => !canResolveRelativeImport(cleanPath, spec, knownFiles)
  );
}

function clearBootTimer() {
  if (readinessAbortController) {
    readinessAbortController.abort();
    readinessAbortController = null;
  }
}

const PREFERRED_ENTRY_FILES = [
  'src/App.jsx',
  'src/App.tsx',
  'src/App.js',
  'src/main.jsx',
  'src/index.js',
  'index.html',
  'package.json',
  'README.md',
];

export const useIdeStore = create((set, get) => ({
  sandboxId: null,
  previewUrl: '',
  podStatus: 'idle', // 'idle' | 'starting' | 'ready' | 'error'
  podError: null,
  bootMessage: 'Starting sandbox...',
  retryCount: 0,

  files: [],
  filesLoading: false,
  selectedFolder: '',

  openTabs: [], // { path, content, savedContent, isDirty, isSaving, loading, isBinary, aiPendingContent }
  activeTabPath: null,
  saveStatus: 'saved', // 'saved' | 'unsaved' | 'saving' | 'error'

  socketStatus: 'disconnected', // 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'
  socketReconnectNonce: 0,

  previewNonce: 0,
  previewSubpath: '',

  panelVisibility: {
    explorer: true,
    terminal: true,
    preview: true,
    ai: true,
  },

  aiMessages: [],
  isAiStreaming: false,

  resetIde: () => {
    clearBootTimer();
    if (activeAiController) {
      activeAiController.abort();
      activeAiController = null;
    }
    set({
      sandboxId: null,
      previewUrl: '',
      podStatus: 'idle',
      podError: null,
      bootMessage: 'Starting sandbox...',
      retryCount: 0,
      files: [],
      filesLoading: false,
      selectedFolder: '',
      openTabs: [],
      activeTabPath: null,
      saveStatus: 'saved',
      socketStatus: 'disconnected',
      previewNonce: 0,
      previewSubpath: '',
      aiMessages: [],
      isAiStreaming: false,
    });
  },

  initSandbox: async (sandboxId, { previewUrl: passedPreviewUrl = '', name: passedName = '' } = {}) => {
    if (!sandboxId || sandboxId === 'undefined' || sandboxId === 'null') {
      set({
        podStatus: 'error',
        podError: 'Missing or invalid sandboxId in route.',
        bootMessage: '',
      });
      return;
    }

    const currentId = get().sandboxId;
    if (currentId !== sandboxId) {
      get().resetIde();
    }

    const saved = loadSavedSandboxes().find((s) => s.id === sandboxId);
    const previewUrl = passedPreviewUrl || saved?.previewUrl || getPreviewBaseUrl(sandboxId);

    upsertSavedSandbox({
      id: sandboxId,
      name: passedName || saved?.name || `sandbox-${sandboxId.slice(0, 8)}`,
      previewUrl,
      lastOpenedAt: new Date().toISOString(),
    });

    set({
      sandboxId,
      previewUrl,
      podStatus: 'starting',
      podError: null,
      bootMessage: 'Starting sandbox...',
      retryCount: 0,
    });

    await get().connectPod({ pollWindowMs: READINESS_TIMEOUT_MS });
  },

  connectPod: async ({ pollWindowMs = READINESS_TIMEOUT_MS } = {}) => {
    const { sandboxId } = get();
    if (!sandboxId || sandboxId === 'undefined' || sandboxId === 'null') return;

    clearBootTimer();
    const controller = new AbortController();
    readinessAbortController = controller;

    set({
      podStatus: 'starting',
      podError: null,
      bootMessage: 'Starting sandbox...',
      filesLoading: true,
      retryCount: 0,
    });

    try {
      await waitForAgentReady(sandboxId, {
        timeoutMs: pollWindowMs,
        signal: controller.signal,
        onProgress: ({ attempt, elapsedSec }) => {
          set({
            retryCount: attempt,
            podStatus: 'starting',
            podError: null,
            bootMessage: `Starting sandbox... (${elapsedSec}s, attempt ${attempt})`,
            filesLoading: true,
          });
        },
      });
      if (controller.signal.aborted || get().sandboxId !== sandboxId) return;

      // Readiness confirmed (200 on GET /agent/<id>/): now load files and unlock Socket.IO
      const files = await listFiles(sandboxId, controller.signal);
      if (controller.signal.aborted || get().sandboxId !== sandboxId) return;

      set({
        files,
        filesLoading: false,
        podStatus: 'ready',
        podError: null,
        bootMessage: '',
        retryCount: 0,
      });

      if (get().openTabs.length === 0 && files.length > 0) {
        const defaultFile =
          PREFERRED_ENTRY_FILES.find((candidate) => files.includes(candidate)) ||
          files.find((f) => !isBinaryAsset(f)) ||
          files[0];
        if (defaultFile) {
          get().openFile(defaultFile);
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted || get().sandboxId !== sandboxId) {
        return;
      }
      set({
        podStatus: 'error',
        podError: err?.message || 'Unable to reach sandbox agent pod',
        bootMessage: '',
        filesLoading: false,
      });
    }
  },

  retryConnection: () => {
    set({ retryCount: 0, podError: null, bootMessage: 'Starting sandbox...' });
    get().connectPod({ pollWindowMs: READINESS_TIMEOUT_MS });
    get().refreshPreview();
  },

  refreshFiles: async ({ silent = false } = {}) => {
    const { sandboxId } = get();
    if (!sandboxId) return [];

    if (!silent) set({ filesLoading: true });
    try {
      const files = await listFiles(sandboxId);
      set({ files, filesLoading: false, podStatus: 'ready', podError: null });
      return files;
    } catch (err) {
      set({ filesLoading: false });
      if (!silent) {
        useToastStore.getState().addToast({
          type: 'error',
          title: 'Failed to list files',
          message: err?.message || 'Could not refresh workspace files',
          actionLabel: 'Retry',
          onAction: () => get().refreshFiles(),
        });
      }
      return get().files;
    }
  },

  setSelectedFolder: (folderPath) => set({ selectedFolder: folderPath }),

  openFile: async (rawPath, { forceReload = false } = {}) => {
    const { sandboxId, openTabs } = get();
    if (!sandboxId) return;
    const path = normalizeRelPath(rawPath);
    if (!path) return;

    const existing = openTabs.find((t) => t.path === path);
    if (existing && !forceReload) {
      set({ activeTabPath: path });
      return;
    }

    if (isBinaryAsset(path)) {
      const binaryTab = {
        path,
        content: '',
        savedContent: '',
        isDirty: false,
        isSaving: false,
        loading: false,
        isBinary: true,
        aiPendingContent: null,
      };
      set((state) => ({
        openTabs: existing
          ? state.openTabs.map((t) => (t.path === path ? binaryTab : t))
          : [...state.openTabs, binaryTab],
        activeTabPath: path,
      }));
      return;
    }

    const placeholderTab = {
      path,
      content: existing?.content ?? '',
      savedContent: existing?.savedContent ?? '',
      isDirty: false,
      isSaving: false,
      loading: true,
      isBinary: false,
      aiPendingContent: null,
    };

    set((state) => ({
      openTabs: existing
        ? state.openTabs.map((t) => (t.path === path ? { ...t, loading: true } : t))
        : [...state.openTabs, placeholderTab],
      activeTabPath: path,
    }));

    try {
      const contentsMap = await readFiles(sandboxId, [path]);
      const content = contentsMap[path] ?? '';

      set((state) => ({
        openTabs: state.openTabs.map((t) =>
          t.path === path
            ? {
                ...t,
                content,
                savedContent: content,
                isDirty: false,
                loading: false,
                aiPendingContent: null,
              }
            : t
        ),
      }));
      get().recomputeSaveStatus();
    } catch (err) {
      set((state) => ({
        openTabs: state.openTabs.map((t) =>
          t.path === path ? { ...t, loading: false } : t
        ),
      }));
      useToastStore.getState().addToast({
        type: 'error',
        title: `Cannot read ${path}`,
        message: err?.message || 'Agent failed to read file',
      });
    }
  },

  setActiveTab: (path) => set({ activeTabPath: normalizeRelPath(path) }),

  closeTab: (rawPath) => {
    const path = normalizeRelPath(rawPath);
    set((state) => {
      const idx = state.openTabs.findIndex((t) => t.path === path);
      if (idx === -1) return state;

      const remaining = state.openTabs.filter((t) => t.path !== path);
      let nextActive = state.activeTabPath;
      if (state.activeTabPath === path) {
        if (remaining.length === 0) {
          nextActive = null;
        } else {
          const nextIdx = Math.min(idx, remaining.length - 1);
          nextActive = remaining[nextIdx].path;
        }
      }

      const anyDirty = remaining.some((t) => t.isDirty);
      return {
        openTabs: remaining,
        activeTabPath: nextActive,
        saveStatus: anyDirty ? 'unsaved' : 'saved',
      };
    });
  },

  updateTabContent: (rawPath, newContent) => {
    const path = normalizeRelPath(rawPath);
    set((state) => {
      const openTabs = state.openTabs.map((t) => {
        if (t.path !== path) return t;
        const isDirty = newContent !== t.savedContent;
        return { ...t, content: newContent, isDirty };
      });
      const anyDirty = openTabs.some((t) => t.isDirty);
      return {
        openTabs,
        saveStatus: anyDirty ? 'unsaved' : 'saved',
      };
    });
  },

  recomputeSaveStatus: () => {
    const { openTabs } = get();
    if (openTabs.some((t) => t.isSaving)) {
      set({ saveStatus: 'saving' });
    } else if (openTabs.some((t) => t.isDirty)) {
      set({ saveStatus: 'unsaved' });
    } else {
      set({ saveStatus: 'saved' });
    }
  },

  saveFile: async (rawPath) => {
    const { sandboxId, openTabs } = get();
    const targetPath = normalizeRelPath(rawPath || get().activeTabPath);
    if (!sandboxId || !targetPath) return;

    const tab = openTabs.find((t) => t.path === targetPath);
    if (!tab || tab.isBinary || tab.loading) return;

    set((state) => ({
      saveStatus: 'saving',
      openTabs: state.openTabs.map((t) =>
        t.path === targetPath ? { ...t, isSaving: true } : t
      ),
    }));

    try {
      await updateFiles(sandboxId, [{ file: targetPath, content: tab.content }]);
      set((state) => {
        const updatedTabs = state.openTabs.map((t) =>
          t.path === targetPath
            ? {
                ...t,
                savedContent: tab.content,
                isDirty: false,
                isSaving: false,
                aiPendingContent: null,
              }
            : t
        );
        const anyDirty = updatedTabs.some((t) => t.isDirty);
        return {
          openTabs: updatedTabs,
          saveStatus: anyDirty ? 'unsaved' : 'saved',
        };
      });

      useToastStore.getState().addToast({
        type: 'success',
        title: 'File saved',
        message: targetPath,
        duration: 2200,
      });
    } catch (err) {
      set((state) => ({
        saveStatus: 'error',
        openTabs: state.openTabs.map((t) =>
          t.path === targetPath ? { ...t, isSaving: false } : t
        ),
      }));
      useToastStore.getState().addToast({
        type: 'error',
        title: `Failed to save ${targetPath}`,
        message: err?.message || 'Save request failed',
      });
    }
  },

  saveAllFiles: async () => {
    const { sandboxId, openTabs } = get();
    const dirtyTabs = openTabs.filter((t) => t.isDirty && !t.isBinary && !t.loading);
    if (!sandboxId || dirtyTabs.length === 0) return;

    set((state) => ({
      saveStatus: 'saving',
      openTabs: state.openTabs.map((t) =>
        t.isDirty ? { ...t, isSaving: true } : t
      ),
    }));

    try {
      await updateFiles(
        sandboxId,
        dirtyTabs.map((t) => ({ file: t.path, content: t.content }))
      );
      const savedMap = new Map(dirtyTabs.map((t) => [t.path, t.content]));
      set((state) => ({
        saveStatus: 'saved',
        openTabs: state.openTabs.map((t) =>
          savedMap.has(t.path)
            ? {
                ...t,
                savedContent: savedMap.get(t.path),
                isDirty: false,
                isSaving: false,
                aiPendingContent: null,
              }
            : t
        ),
      }));
      useToastStore.getState().addToast({
        type: 'success',
        title: 'All changes saved',
        message: `${dirtyTabs.length} file${dirtyTabs.length > 1 ? 's' : ''} updated`,
      });
    } catch (err) {
      set((state) => ({
        saveStatus: 'error',
        openTabs: state.openTabs.map((t) => ({ ...t, isSaving: false })),
      }));
      useToastStore.getState().addToast({
        type: 'error',
        title: 'Save all failed',
        message: err?.message || 'Could not update files',
      });
    }
  },

  createFile: async (rawPath, content = '') => {
    const { sandboxId } = get();
    const cleanPath = normalizeRelPath(rawPath);
    if (!sandboxId || !cleanPath) return;

    try {
      await createFiles(sandboxId, [{ file: cleanPath, content }]);
      await get().refreshFiles({ silent: true });
      await get().openFile(cleanPath, { forceReload: true });
      useToastStore.getState().addToast({
        type: 'success',
        title: 'File created',
        message: cleanPath,
        duration: 2500,
      });
    } catch (err) {
      useToastStore.getState().addToast({
        type: 'error',
        title: 'Create file failed',
        message: err?.message || `Could not create ${cleanPath}`,
      });
      throw err;
    }
  },

  createFolder: async (rawFolderPath) => {
    const { sandboxId } = get();
    const cleanFolder = normalizeRelPath(rawFolderPath).replace(/\/+$/, '');
    if (!sandboxId || !cleanFolder) return;

    const keepFile = `${cleanFolder}/.gitkeep`;
    try {
      await createFiles(sandboxId, [{ file: keepFile, content: '' }]);
      await get().refreshFiles({ silent: true });
      useToastStore.getState().addToast({
        type: 'success',
        title: 'Folder created',
        message: cleanFolder,
        duration: 2500,
      });
    } catch (err) {
      useToastStore.getState().addToast({
        type: 'error',
        title: 'Create folder failed',
        message: err?.message || `Could not create ${cleanFolder}`,
      });
      throw err;
    }
  },

  setSocketStatus: (socketStatus) => set({ socketStatus }),

  triggerSocketReconnect: () =>
    set((state) => ({ socketReconnectNonce: state.socketReconnectNonce + 1 })),

  refreshPreview: () =>
    set((state) => ({ previewNonce: state.previewNonce + 1 })),

  setPreviewSubpath: (previewSubpath) => set({ previewSubpath }),

  togglePanel: (panelKey) =>
    set((state) => ({
      panelVisibility: {
        ...state.panelVisibility,
        [panelKey]: !state.panelVisibility[panelKey],
      },
    })),

  setPanelVisibility: (panelKey, visible) =>
    set((state) => ({
      panelVisibility: {
        ...state.panelVisibility,
        [panelKey]: visible,
      },
    })),

  applyAiFileChange: async (
    rawPath,
    overrideContent = null,
    { messageId = null, force = false } = {}
  ) => {
    const { sandboxId, openTabs, aiMessages, files: cachedFiles } = get();
    const path = normalizeRelPath(rawPath);
    if (!sandboxId || !path) return;

    const targetMessage =
      (messageId && aiMessages.find((m) => m.id === messageId)) ||
      [...aiMessages]
        .reverse()
        .find(
          (m) =>
            m.role === 'assistant' &&
            (m.planFiles?.includes(path) ||
              m.completedFiles?.includes(path) ||
              m.writtenFiles?.includes(path) ||
              m.suggestedChanges?.some((c) => c.file === path))
        ) ||
      null;

    const tab = openTabs.find((t) => t.path === path);
    if (overrideContent !== null) {
      if (!force) {
        let currentTree;
        try {
          currentTree = await listFiles(sandboxId);
          set({ files: currentTree });
        } catch {
          currentTree = cachedFiles;
        }

        const aiResponseFiles = targetMessage
          ? [
              ...(targetMessage.planFiles || []),
              ...(targetMessage.completedFiles || []),
              ...(targetMessage.writtenFiles || []),
              ...(targetMessage.suggestedChanges || []).map((c) => c.file),
            ]
          : [];

        const knownFiles = new Set(
          [...currentTree, ...aiResponseFiles, path].map(normalizeRelPath).filter(Boolean)
        );

        const unresolved = findUnresolvedRelativeImports(path, overrideContent, knownFiles);
        if (unresolved.length > 0) {
          const warningMessages = unresolved.map(
            (imp) => `${path} imports ${imp}, which does not exist`
          );

          if (targetMessage) {
            set((state) => ({
              aiMessages: state.aiMessages.map((m) =>
                m.id === targetMessage.id
                  ? {
                      ...m,
                      importWarnings: [
                        ...(m.importWarnings || []).filter((w) => w.file !== path),
                        {
                          file: path,
                          content: overrideContent,
                          unresolvedImports: unresolved,
                          messages: warningMessages,
                        },
                      ],
                    }
                  : m
              ),
            }));
          } else {
            useToastStore.getState().addToast({
              type: 'warning',
              title: 'Unresolved relative import',
              message: warningMessages[0],
            });
          }
          return;
        }
      }

      if (targetMessage?.importWarnings?.some((w) => w.file === path)) {
        set((state) => ({
          aiMessages: state.aiMessages.map((m) =>
            m.id === targetMessage.id
              ? {
                  ...m,
                  importWarnings: m.importWarnings.filter((w) => w.file !== path),
                }
              : m
          ),
        }));
      }

      try {
        await updateFiles(sandboxId, [{ file: path, content: overrideContent }]);
        await get().refreshFiles({ silent: true });
        await get().openFile(path, { forceReload: true });
        get().refreshPreview();
        useToastStore.getState().addToast({
          type: 'success',
          title: 'Applied AI change',
          message: path,
        });
      } catch (err) {
        useToastStore.getState().addToast({
          type: 'error',
          title: 'Apply failed',
          message: err?.message || `Could not apply change to ${path}`,
        });
      }
      return;
    }

    if (tab && tab.aiPendingContent !== null && tab.aiPendingContent !== undefined) {
      const nextContent = tab.aiPendingContent;
      set((state) => ({
        openTabs: state.openTabs.map((t) =>
          t.path === path
            ? {
                ...t,
                content: nextContent,
                savedContent: nextContent,
                isDirty: false,
                aiPendingContent: null,
              }
            : t
        ),
        activeTabPath: path,
      }));
      get().recomputeSaveStatus();
      useToastStore.getState().addToast({
        type: 'success',
        title: 'Synced AI changes',
        message: path,
      });
    } else {
      await get().openFile(path, { forceReload: true });
    }
  },

  discardAiFileChange: (rawPath) => {
    const path = normalizeRelPath(rawPath);
    set((state) => ({
      openTabs: state.openTabs.map((t) =>
        t.path === path ? { ...t, aiPendingContent: null } : t
      ),
    }));
  },

  stopAiPrompt: () => {
    if (activeAiController) {
      activeAiController.abort();
      activeAiController = null;
    }
    set((state) => ({
      isAiStreaming: false,
      aiMessages: state.aiMessages.map((m) =>
        m.status === 'streaming'
          ? { ...m, status: 'stopped', error: 'Stopped by user' }
          : m
      ),
    }));
  },

  sendAiPrompt: async (promptText) => {
    const { sandboxId, isAiStreaming } = get();
    const message = promptText.trim();
    if (!sandboxId || !message || isAiStreaming) return;

    const userMsgId = `msg-user-${Date.now()}`;
    const aiMsgId = `msg-ai-${Date.now() + 1}`;

    set((state) => ({
      isAiStreaming: true,
      aiMessages: [
        ...state.aiMessages,
        {
          id: userMsgId,
          role: 'user',
          text: message,
          createdAt: new Date().toISOString(),
        },
        {
          id: aiMsgId,
          role: 'assistant',
          status: 'streaming', // 'streaming' | 'done' | 'error' | 'stopped'
          startMessage: '',
          planFiles: [],
          currentStep: null,
          completedFiles: [],
          writtenFiles: [],
          suggestedChanges: [], // optional { file, content } if provided by any event
          lastAgent: null,
          error: null,
          createdAt: new Date().toISOString(),
        },
      ],
    }));

    const controller = new AbortController();
    activeAiController = controller;

    const updateAiMessage = (updater) => {
      set((state) => ({
        aiMessages: state.aiMessages.map((m) => (m.id === aiMsgId ? updater(m) : m)),
      }));
    };

    try {
      await runAiPipeline({
        message,
        projectId: sandboxId,
        signal: controller.signal,
        onEvent: async ({ event, data }) => {
          if (event === 'start') {
            updateAiMessage((m) => ({
              ...m,
              startMessage: data?.message || message,
            }));
          } else if (event === 'plan') {
            const planned = Array.isArray(data?.files)
              ? data.files.map(normalizeRelPath)
              : [];
            updateAiMessage((m) => ({
              ...m,
              planFiles: planned,
            }));
          } else if (event === 'step') {
            updateAiMessage((m) => ({
              ...m,
              currentStep: {
                path: normalizeRelPath(data?.path),
                index: data?.index,
                total: data?.total,
              },
            }));
          } else if (event === 'file') {
            const filePath = normalizeRelPath(data?.path);
            updateAiMessage((m) => ({
              ...m,
              completedFiles: m.completedFiles.includes(filePath)
                ? m.completedFiles
                : [...m.completedFiles, filePath],
              suggestedChanges:
                typeof data?.content === 'string'
                  ? [
                      ...m.suggestedChanges.filter((c) => c.file !== filePath),
                      { file: filePath, content: data.content },
                    ]
                  : m.suggestedChanges,
            }));

            // Refresh tree quietly as files arrive
            get().refreshFiles({ silent: true });
          } else if (event === 'done') {
            const written = Array.isArray(data?.written)
              ? data.written.map(normalizeRelPath)
              : [];
            updateAiMessage((m) => ({
              ...m,
              status: 'done',
              currentStep: null,
              writtenFiles: written,
              lastAgent: data?.lastAgent || null,
            }));

            await get().refreshFiles({ silent: true });

            // Sync any currently open tabs touched by AI
            const openPathsToSync = get()
              .openTabs.map((t) => t.path)
              .filter((p) => written.includes(p));

            if (openPathsToSync.length > 0) {
              try {
                const latestContents = await readFiles(sandboxId, openPathsToSync);
                set((state) => ({
                  openTabs: state.openTabs.map((t) => {
                    if (!Object.prototype.hasOwnProperty.call(latestContents, t.path)) {
                      return t;
                    }
                    const nextContent = latestContents[t.path];
                    if (t.isDirty) {
                      return { ...t, aiPendingContent: nextContent };
                    }
                    return {
                      ...t,
                      content: nextContent,
                      savedContent: nextContent,
                      isDirty: false,
                      aiPendingContent: null,
                    };
                  }),
                }));
              } catch {
                // Non-fatal
              }
            }

            get().refreshPreview();

            useToastStore.getState().addToast({
              type: 'success',
              title: 'AI pipeline complete',
              message: `${written.length} file${written.length === 1 ? '' : 's'} written`,
            });
          } else if (event === 'error') {
            const errMsg = data?.message || data?.error || 'AI pipeline error';
            updateAiMessage((m) => ({
              ...m,
              status: 'error',
              error: errMsg,
            }));
          }
        },
      });

      // Ensure status resolves if stream ended cleanly after events
      updateAiMessage((m) =>
        m.status === 'streaming'
          ? {
              ...m,
              status: 'done',
              currentStep: null,
              writtenFiles: m.writtenFiles.length ? m.writtenFiles : m.completedFiles,
            }
          : m
      );
    } catch (err) {
      if (err?.name === 'AbortError') return;
      const errMsg = err?.message || 'AI pipeline failed';
      updateAiMessage((m) => ({
        ...m,
        status: 'error',
        currentStep: null,
        error: errMsg,
      }));
      useToastStore.getState().addToast({
        type: 'error',
        title: 'AI Pipeline Error',
        message: errMsg,
      });
    } finally {
      if (activeAiController === controller) {
        activeAiController = null;
      }
      set({ isAiStreaming: false });
    }
  },
}));
