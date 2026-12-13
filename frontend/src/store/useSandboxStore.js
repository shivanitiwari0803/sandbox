import { create } from 'zustand';
import { waitForAgentReady } from '../api/agentApi';
import { startSandbox } from '../api/platformApi';
import {
  createProject,
  getProjects,
  startSandbox as startProjectSandboxApi,
} from '../api/projects';
import { getPreviewBaseUrl } from '../config/env';
import {
  loadSavedSandboxes,
  removeSavedSandbox,
  renameSavedSandbox,
  upsertSavedSandbox,
} from '../utils/storage';
import { useToastStore } from './useToastStore';

let activeCreateController = null;

export const useSandboxStore = create((set, get) => ({
  sandboxes: loadSavedSandboxes(),
  isCreating: false,
  createStatusMessage: '',
  createError: null,
  pendingSandboxId: null,

  projects: [],
  projectsLoading: false,
  projectsError: null,
  isCreatingProject: false,
  createProjectError: null,
  startingProjectId: null,
  startProjectError: null,

  fetchProjects: async () => {
    set({ projectsLoading: true, projectsError: null });
    try {
      const data = await getProjects();
      const projects = Array.isArray(data?.projects) ? data.projects : [];
      set({ projects, projectsLoading: false, projectsError: null });
      return projects;
    } catch (err) {
      if (err?.name === 'AbortError') return [];
      const message = err?.message || 'Failed to load projects';
      set({ projectsLoading: false, projectsError: message });
      useToastStore.getState().addToast({
        type: 'error',
        title: 'Could not load projects',
        message,
      });
      return [];
    }
  },

  createNewProject: async (title) => {
    if (get().isCreatingProject) return null;
    set({ isCreatingProject: true, createProjectError: null });
    const toast = useToastStore.getState();

    try {
      const data = await createProject(title);
      const project = data?.project;
      if (!project?._id) {
        throw new Error('Server response missing project details');
      }
      set((state) => ({
        projects: [project, ...state.projects.filter((p) => p._id !== project._id)],
        isCreatingProject: false,
        createProjectError: null,
      }));
      toast.addToast({
        type: 'success',
        title: 'Project created',
        message: project.title || 'untitled Project',
      });
      return project;
    } catch (err) {
      const message = err?.message || 'Failed to create project';
      set({ isCreatingProject: false, createProjectError: message });
      toast.addToast({
        type: 'error',
        title: 'Failed to create project',
        message,
      });
      throw err;
    }
  },

  openProjectSandbox: async (project) => {
    const projectId = project?._id;
    if (!projectId || get().startingProjectId) return null;

    set({ startingProjectId: projectId, startProjectError: null });
    const toast = useToastStore.getState();

    try {
      const data = await startProjectSandboxApi(projectId);
      const sandboxId = data?.sandboxId;
      if (!sandboxId) {
        throw new Error('Server response missing sandboxId');
      }
      const previewUrl = data?.previewUrl || getPreviewBaseUrl(sandboxId);
      const now = new Date().toISOString();

      const updated = upsertSavedSandbox({
        id: sandboxId,
        name: project.title || `sandbox-${sandboxId.slice(0, 8)}`,
        previewUrl,
        createdAt: now,
        lastOpenedAt: now,
      });

      set({
        sandboxes: updated,
        startingProjectId: null,
        startProjectError: null,
      });

      return { sandboxId, previewUrl };
    } catch (err) {
      const message = err?.message || 'Failed to start sandbox';
      set({ startingProjectId: null, startProjectError: message });
      toast.addToast({
        type: 'error',
        title: 'Failed to start sandbox',
        message,
      });
      throw err;
    }
  },

  reloadFromStorage: () => {
    set({ sandboxes: loadSavedSandboxes() });
  },

  cancelCreate: () => {
    if (activeCreateController) {
      activeCreateController.abort();
      activeCreateController = null;
    }
    set({ isCreating: false, createStatusMessage: '' });
  },

  createNewSandbox: async (customName) => {
    if (activeCreateController) {
      activeCreateController.abort();
    }
    const controller = new AbortController();
    activeCreateController = controller;

    set({
      isCreating: true,
      createStatusMessage: 'Creating sandbox...',
      createError: null,
      pendingSandboxId: null,
    });
    const toast = useToastStore.getState();

    try {
      const res = await startSandbox({
        signal: controller.signal,
        onRetry: ({ attempt, maxRetries }) => {
          set({
            createStatusMessage: `Creating sandbox... (retry ${attempt}/${maxRetries})`,
          });
        },
      });

      const sandboxId = res.sandboxId;
      const previewUrl = res.previewUrl || getPreviewBaseUrl(sandboxId);
      const now = new Date().toISOString();

      const updated = upsertSavedSandbox({
        id: sandboxId,
        name: customName?.trim() || `sandbox-${sandboxId.slice(0, 8)}`,
        previewUrl,
        createdAt: now,
        lastOpenedAt: now,
      });

      set({
        sandboxes: updated,
        pendingSandboxId: sandboxId,
        createStatusMessage: 'Starting sandbox...',
      });

      // Wait for agent pod readiness (GET /agent/<id>/) before opening /sandbox/:sandboxId
      await waitForAgentReady(sandboxId, {
        signal: controller.signal,
        onProgress: ({ attempt, elapsedSec }) => {
          set({
            createStatusMessage: `Starting sandbox... (${elapsedSec}s, attempt ${attempt})`,
          });
        },
      });

      set({
        isCreating: false,
        createStatusMessage: '',
        pendingSandboxId: null,
      });

      toast.addToast({
        type: 'success',
        title: 'Sandbox ready',
        message: `Pod ${sandboxId.slice(0, 8)} is online`,
      });

      return { sandboxId, previewUrl };
    } catch (err) {
      if (err?.name === 'AbortError') {
        set({ isCreating: false, createStatusMessage: '' });
        throw err;
      }
      const message = err?.message || 'Sandbox launch error';
      set({
        isCreating: false,
        createStatusMessage: '',
        createError: message,
      });
      toast.addToast({
        type: 'error',
        title: 'Failed to create sandbox',
        message,
      });
      throw err;
    } finally {
      if (activeCreateController === controller) {
        activeCreateController = null;
      }
    }
  },

  retryPendingReadiness: async () => {
    const sandboxId = get().pendingSandboxId;
    if (!sandboxId) {
      return get().createNewSandbox();
    }

    if (activeCreateController) {
      activeCreateController.abort();
    }
    const controller = new AbortController();
    activeCreateController = controller;

    set({
      isCreating: true,
      createError: null,
      createStatusMessage: 'Starting sandbox...',
    });

    try {
      await waitForAgentReady(sandboxId, {
        signal: controller.signal,
        onProgress: ({ attempt, elapsedSec }) => {
          set({
            createStatusMessage: `Starting sandbox... (${elapsedSec}s, attempt ${attempt})`,
          });
        },
      });
      set({
        isCreating: false,
        createStatusMessage: '',
        pendingSandboxId: null,
      });
      return { sandboxId, previewUrl: getPreviewBaseUrl(sandboxId) };
    } catch (err) {
      if (err?.name === 'AbortError') {
        set({ isCreating: false, createStatusMessage: '' });
        throw err;
      }
      const message = err?.message || 'Pod did not become ready';
      set({
        isCreating: false,
        createStatusMessage: '',
        createError: message,
      });
      throw err;
    } finally {
      if (activeCreateController === controller) {
        activeCreateController = null;
      }
    }
  },

  registerExistingSandbox: (sandboxId, name) => {
    const updated = upsertSavedSandbox({
      id: sandboxId,
      name: name?.trim() || undefined,
      previewUrl: getPreviewBaseUrl(sandboxId),
      lastOpenedAt: new Date().toISOString(),
    });
    set({ sandboxes: updated });
  },

  deleteSandboxFromList: (sandboxId) => {
    const updated = removeSavedSandbox(sandboxId);
    set({ sandboxes: updated });
    useToastStore.getState().addToast({
      type: 'info',
      title: 'Removed from list',
      message: `Removed ${sandboxId.slice(0, 8)} from recent sandboxes.`,
    });
  },

  renameSandbox: (sandboxId, newName) => {
    const updated = renameSavedSandbox(sandboxId, newName);
    set({ sandboxes: updated });
  },
}));
