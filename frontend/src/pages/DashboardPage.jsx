import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FolderGit2,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Terminal,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { useSandboxStore } from '../store/useSandboxStore';
import { useToastStore } from '../store/useToastStore';

function formatTimestamp(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const sandboxes = useSandboxStore((s) => s.sandboxes);
  const registerExistingSandbox = useSandboxStore((s) => s.registerExistingSandbox);
  const deleteSandboxFromList = useSandboxStore((s) => s.deleteSandboxFromList);
  const renameSandbox = useSandboxStore((s) => s.renameSandbox);

  const projects = useSandboxStore((s) => s.projects);
  const projectsLoading = useSandboxStore((s) => s.projectsLoading);
  const projectsError = useSandboxStore((s) => s.projectsError);
  const isCreatingProject = useSandboxStore((s) => s.isCreatingProject);
  const createProjectError = useSandboxStore((s) => s.createProjectError);
  const startingProjectId = useSandboxStore((s) => s.startingProjectId);
  const startProjectError = useSandboxStore((s) => s.startProjectError);
  const fetchProjects = useSandboxStore((s) => s.fetchProjects);
  const createNewProject = useSandboxStore((s) => s.createNewProject);
  const openProjectSandbox = useSandboxStore((s) => s.openProjectSandbox);

  const addToast = useToastStore((s) => s.addToast);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const [projectTitle, setProjectTitle] = useState('');
  const [openIdInput, setOpenIdInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        (p._id && p._id.toLowerCase().includes(q)) ||
        (p.title && p.title.toLowerCase().includes(q))
    );
  }, [projects, searchQuery]);

  const filteredSandboxes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sandboxes;
    return sandboxes.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        (s.name && s.name.toLowerCase().includes(q))
    );
  }, [sandboxes, searchQuery]);

  const handleCreateProject = async (e) => {
    e?.preventDefault();
    if (isCreatingProject) return;
    try {
      await createNewProject(projectTitle);
      setProjectTitle('');
    } catch {
      // Error state and toast already handled in store
    }
  };

  const handleOpenProject = async (project) => {
    if (startingProjectId) return;
    try {
      const res = await openProjectSandbox(project);
      if (res?.sandboxId) {
        navigate(`/sandbox/${encodeURIComponent(res.sandboxId)}`, {
          state: {
            previewUrl: res.previewUrl,
            projectTitle: project.title,
            projectId: project._id,
          },
        });
      }
    } catch {
      // Error state and toast already handled in store
    }
  };

  const handleOpenById = (e) => {
    e.preventDefault();
    const cleaned = openIdInput.trim();
    if (!cleaned) return;
    registerExistingSandbox(cleaned);
    setOpenIdInput('');
    navigate(`/sandbox/${encodeURIComponent(cleaned)}`);
  };

  const handleCopyId = async (id) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      addToast({ type: 'info', title: 'Copied Sandbox ID', message: id, duration: 2000 });
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const commitRename = (id) => {
    if (editingName.trim()) {
      renameSandbox(id, editingName.trim());
    }
    setEditingId(null);
    setEditingName('');
  };

  return (
    <div className="min-h-full bg-[#181818] text-[#cccccc] flex flex-col">
      {/* Top Navbar */}
      <header className="h-14 border-b border-[#2b2b2b] bg-[#1e1e1e] px-6 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#007acc] flex items-center justify-center text-white shadow">
            <Box className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-white leading-tight">
              Sandbox
            </h1>
            <p className="text-[11px] text-[#858585]">
              Kubernetes Cloud IDE
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCreateProject}
          disabled={isCreatingProject}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-[#0e639c] hover:bg-[#1177bb] disabled:opacity-60 text-white text-xs font-medium transition-colors shadow cursor-pointer"
        >
          {isCreatingProject ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Creating...
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              New project
            </>
          )}
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 space-y-6">
        {/* Create & Quick Open Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* New Project Card */}
          <form
            onSubmit={handleCreateProject}
            className="rounded-lg bg-[#252526] border border-[#333333] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Terminal className="w-4 h-4 text-[#4fc1ff]" />
                New project
              </div>
              <p className="text-xs text-[#9d9d9d] mt-1">
                Create a workspace project and launch an isolated sandbox environment when you open it.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="Project title (leave empty for untitled Project)"
                  disabled={isCreatingProject}
                  className="flex-1 px-3 py-2 rounded bg-[#1e1e1e] border border-[#3c3c3c] focus:border-[#007acc] focus:outline-none text-xs text-white placeholder-[#777777]"
                />
                <button
                  type="submit"
                  disabled={isCreatingProject}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0e639c] hover:bg-[#1177bb] disabled:opacity-60 text-white text-xs font-medium shrink-0 cursor-pointer"
                >
                  {isCreatingProject ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Create
                    </>
                  )}
                </button>
              </div>
              {createProjectError && (
                <p className="text-[11px] text-red-400 break-words">
                  {createProjectError}
                </p>
              )}
            </div>
          </form>

          {/* Open by Existing Sandbox ID */}
          <form
            onSubmit={handleOpenById}
            className="rounded-lg bg-[#252526] border border-[#333333] p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <FolderGit2 className="w-4 h-4 text-[#c586c0]" />
                Connect to existing Sandbox ID
              </div>
              <p className="text-xs text-[#9d9d9d] mt-1">
                Already have a running pod UUID? Paste it below to attach the IDE directly.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={openIdInput}
                onChange={(e) => setOpenIdInput(e.target.value)}
                placeholder="e.g. 01a2415c-547d-7612-8516-f7d1872b0612"
                className="flex-1 px-3 py-2 rounded bg-[#1e1e1e] border border-[#3c3c3c] focus:border-[#007acc] focus:outline-none text-xs font-mono text-white placeholder-[#777777]"
              />
              <button
                type="submit"
                disabled={!openIdInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#333337] hover:bg-[#3e3e42] disabled:opacity-40 text-white text-xs font-medium shrink-0 cursor-pointer"
              >
                Open
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>
        </div>

        {/* Starting Project Sandbox Banner */}
        {startingProjectId && (
          <div className="flex items-center gap-2.5 rounded-lg bg-[#0e639c]/20 border border-[#007acc]/50 px-4 py-3 text-xs text-[#e4e4e4]">
            <Loader2 className="w-4 h-4 animate-spin text-[#4fc1ff] shrink-0" />
            <span className="font-semibold text-white">
              Starting sandbox...
            </span>
          </div>
        )}

        {/* Start Sandbox Error Banner */}
        {startProjectError && !startingProjectId && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-red-950/40 border border-red-800/60 px-4 py-3 text-xs text-red-200">
            <div className="min-w-0">
              <span className="font-semibold text-red-300">Failed to open project: </span>
              <span className="break-words">{startProjectError}</span>
            </div>
          </div>
        )}

        {/* Projects List */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Your Projects ({projects.length})
                </h2>
                <p className="text-[11px] text-[#858585]">
                  Open a project to provision and attach a cloud sandbox
                </p>
              </div>
              <button
                type="button"
                onClick={() => fetchProjects()}
                disabled={projectsLoading}
                title="Refresh projects"
                className="p-1.5 rounded text-[#858585] hover:text-white hover:bg-[#2a2d2e] disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${projectsLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#858585] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title or ID..."
                className="w-full pl-8 pr-3 py-1.5 rounded bg-[#252526] border border-[#3c3c3c] focus:border-[#007acc] focus:outline-none text-xs text-white placeholder-[#777777]"
              />
            </div>
          </div>

          {projectsLoading ? (
            <div className="rounded-lg bg-[#252526] border border-[#333333] py-10 px-6 flex flex-col items-center justify-center gap-2 text-xs text-[#9d9d9d]">
              <Loader2 className="w-6 h-6 animate-spin text-[#007acc]" />
              <span>Loading projects...</span>
            </div>
          ) : projectsError ? (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-red-950/40 border border-red-800/60 px-4 py-3 text-xs text-red-200">
              <div className="min-w-0">
                <span className="font-semibold text-red-300">Could not load projects: </span>
                <span className="break-words">{projectsError}</span>
              </div>
              <button
                type="button"
                onClick={() => fetchProjects()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-red-600/80 hover:bg-red-600 text-white font-medium shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Retry
              </button>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-lg bg-[#252526] border border-[#333333] border-dashed py-10 px-6 text-center">
              <FolderKanban className="w-9 h-9 text-[#4c4c4c] mx-auto mb-2.5" />
              <p className="text-sm font-medium text-[#cccccc]">
                {projects.length === 0
                  ? 'No projects yet'
                  : 'No projects match your filter'}
              </p>
              <p className="text-xs text-[#858585] mt-1">
                {projects.length === 0
                  ? 'Use the "New project" form above to create your first project.'
                  : 'Try clearing the search input.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {filteredProjects.map((project) => {
                const isOpeningThis = startingProjectId === project._id;
                const isAnyStarting = Boolean(startingProjectId);

                return (
                  <div
                    key={project._id}
                    className="rounded-lg bg-[#252526] border border-[#333333] hover:border-[#454545] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-medium text-white truncate">
                        {project.title || 'untitled Project'}
                      </div>
                      <div className="text-[11px] font-mono text-[#858585] truncate">
                        {project._id}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isAnyStarting}
                        onClick={() => handleOpenProject(project)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium cursor-pointer"
                      >
                        {isOpeningThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Starting sandbox...
                          </>
                        ) : (
                          <>
                            Open
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Sandboxes List */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Recent Sandboxes ({sandboxes.length})
              </h2>
              <p className="text-[11px] text-[#858585]">
                Workspaces opened in this browser
              </p>
            </div>
          </div>

          {filteredSandboxes.length === 0 ? (
            <div className="rounded-lg bg-[#252526] border border-[#333333] border-dashed py-12 px-6 text-center">
              <Box className="w-10 h-10 text-[#4c4c4c] mx-auto mb-3" />
              <p className="text-sm font-medium text-[#cccccc]">
                {sandboxes.length === 0
                  ? 'No sandboxes yet'
                  : 'No sandboxes match your filter'}
              </p>
              <p className="text-xs text-[#858585] mt-1">
                {sandboxes.length === 0
                  ? 'Click "Create" above to launch your first cloud IDE pod.'
                  : 'Try clearing the search input.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {filteredSandboxes.map((sb) => (
                <div
                  key={sb.id}
                  className="rounded-lg bg-[#252526] border border-[#333333] hover:border-[#454545] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      {editingId === sb.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename(sb.id);
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            onBlur={() => commitRename(sb.id)}
                            className="px-2 py-0.5 rounded bg-[#1e1e1e] border border-[#007acc] text-xs text-white focus:outline-none"
                          />
                        </form>
                      ) : (
                        <>
                          <span className="text-sm font-medium text-white truncate">
                            {sb.name || `sandbox-${sb.id.slice(0, 8)}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(sb.id);
                              setEditingName(sb.name || '');
                            }}
                            title="Rename workspace"
                            className="p-1 rounded text-[#858585] hover:text-white hover:bg-[#37373d] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#858585]">
                      <button
                        type="button"
                        onClick={() => handleCopyId(sb.id)}
                        className="inline-flex items-center gap-1 font-mono hover:text-[#cccccc] cursor-pointer"
                        title="Copy Sandbox ID"
                      >
                        <span>{sb.id}</span>
                        {copiedId === sb.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>

                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Last opened {formatTimestamp(sb.lastOpenedAt || sb.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {sb.previewUrl && (
                      <a
                        href={sb.previewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open preview in new tab"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#1e1e1e] hover:bg-[#333337] border border-[#3c3c3c] text-xs text-[#cccccc]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Preview
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => navigate(`/sandbox/${encodeURIComponent(sb.id)}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium cursor-pointer"
                    >
                      Open IDE
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteSandboxFromList(sb.id)}
                      title="Remove from list"
                      className="p-1.5 rounded text-[#858585] hover:text-red-400 hover:bg-[#37373d] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
