import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  Minimize2,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useIdeStore } from '../store/useIdeStore';
import { buildFileTree, getFileBadgeMeta } from '../utils/fileTree';

function TreeNode({
  node,
  depth,
  expandedFolders,
  toggleFolder,
  activeTabPath,
  dirtyPaths,
  selectedFolder,
  onSelectFolder,
  onOpenFile,
}) {
  const isFolder = node.type === 'folder';
  const isExpanded = expandedFolders.has(node.path);
  const isSelected = isFolder
    ? selectedFolder === node.path
    : activeTabPath === node.path;
  const isDirty = !isFolder && dirtyPaths.has(node.path);
  const badge = !isFolder ? getFileBadgeMeta(node.path) : null;

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          if (isFolder) {
            toggleFolder(node.path);
            onSelectFolder(node.path);
          } else {
            const parentFolder = node.path.includes('/')
              ? node.path.slice(0, node.path.lastIndexOf('/'))
              : '';
            onSelectFolder(parentFolder);
            onOpenFile(node.path);
          }
        }}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        title={node.path}
        className={`w-full flex items-center gap-1.5 pr-2 py-1 text-left text-[13px] leading-tight transition-colors cursor-pointer select-none ${
          isSelected
            ? 'bg-[#04395e] text-white'
            : 'text-[#cccccc] hover:bg-[#2a2d2e]'
        }`}
      >
        {isFolder ? (
          <>
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#858585]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#858585]" />
            )}
            {isExpanded ? (
              <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#dcb67a]" />
            ) : (
              <Folder className="w-3.5 h-3.5 shrink-0 text-[#dcb67a]" />
            )}
          </>
        ) : (
          <>
            <span className="w-3.5 shrink-0" />
            <span
              className={`w-4 text-[10px] font-mono font-bold text-center shrink-0 ${badge.color}`}
            >
              {badge.label}
            </span>
          </>
        )}

        <span className="truncate flex-1">{node.name}</span>

        {isDirty && (
          <span
            className="w-2 h-2 rounded-full bg-[#e2c08d] shrink-0"
            title="Unsaved changes"
          />
        )}
      </button>

      {isFolder && isExpanded && node.children?.length > 0 && (
        <div>
          {node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              activeTabPath={activeTabPath}
              dirtyPaths={dirtyPaths}
              selectedFolder={selectedFolder}
              onSelectFolder={onSelectFolder}
              onOpenFile={onOpenFile}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function FileExplorer() {
  const files = useIdeStore((s) => s.files);
  const filesLoading = useIdeStore((s) => s.filesLoading);
  const podStatus = useIdeStore((s) => s.podStatus);
  const podError = useIdeStore((s) => s.podError);
  const bootMessage = useIdeStore((s) => s.bootMessage);
  const openTabs = useIdeStore((s) => s.openTabs);
  const activeTabPath = useIdeStore((s) => s.activeTabPath);
  const selectedFolder = useIdeStore((s) => s.selectedFolder);

  const setSelectedFolder = useIdeStore((s) => s.setSelectedFolder);
  const openFile = useIdeStore((s) => s.openFile);
  const refreshFiles = useIdeStore((s) => s.refreshFiles);
  const createFile = useIdeStore((s) => s.createFile);
  const createFolder = useIdeStore((s) => s.createFolder);
  const retryConnection = useIdeStore((s) => s.retryConnection);

  const [expandedFolders, setExpandedFolders] = useState(() => new Set(['src', 'src/components']));
  const [creatingMode, setCreatingMode] = useState(null); // null | 'file' | 'folder'
  const [newItemName, setNewItemName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const tree = useMemo(() => buildFileTree(files), [files]);

  const dirtyPaths = useMemo(
    () => new Set(openTabs.filter((t) => t.isDirty).map((t) => t.path)),
    [openTabs]
  );

  const toggleFolder = (folderPath) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const collapseAll = () => {
    setExpandedFolders(new Set());
    setSelectedFolder('');
  };

  const startCreate = (mode) => {
    setCreatingMode(mode);
    setNewItemName(selectedFolder ? `${selectedFolder}/` : '');
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    const trimmed = newItemName.trim().replace(/^\/+/, '');
    if (!trimmed || submitting) return;

    setSubmitting(true);
    try {
      if (creatingMode === 'file') {
        await createFile(trimmed, '');
      } else if (creatingMode === 'folder') {
        await createFolder(trimmed);
        setExpandedFolders((prev) => new Set([...prev, trimmed.replace(/\/+$/, '')]));
      }
      setCreatingMode(null);
      setNewItemName('');
    } catch {
      // Toast handled in store
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="flex flex-col w-full h-full bg-[#252526] select-none">
      {/* Explorer Header */}
      <div className="flex items-center justify-between px-3 h-9 border-b border-[#2b2b2b] shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
          Explorer
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => startCreate('file')}
            disabled={podStatus !== 'ready'}
            title="New File"
            className="p-1 rounded text-[#cccccc] hover:bg-[#37373d] disabled:opacity-40 cursor-pointer"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => startCreate('folder')}
            disabled={podStatus !== 'ready'}
            title="New Folder"
            className="p-1 rounded text-[#cccccc] hover:bg-[#37373d] disabled:opacity-40 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => refreshFiles()}
            disabled={filesLoading}
            title="Refresh Files"
            className="p-1 rounded text-[#cccccc] hover:bg-[#37373d] disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${filesLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={collapseAll}
            title="Collapse Folders"
            className="p-1 rounded text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline New File / Folder Input */}
      {creatingMode && (
        <form
          onSubmit={handleCreateSubmit}
          className="px-2 py-1.5 border-b border-[#2b2b2b] bg-[#1e1e1e]"
        >
          <div className="text-[10px] uppercase tracking-wider text-[#858585] mb-1">
            {creatingMode === 'file' ? 'New file path' : 'New folder path'}
          </div>
          <input
            type="text"
            autoFocus
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setCreatingMode(null);
                setNewItemName('');
              }
            }}
            placeholder={creatingMode === 'file' ? 'src/utils/helper.js' : 'src/utils'}
            disabled={submitting}
            className="w-full px-2 py-1 text-xs rounded bg-[#3c3c3c] text-white border border-[#007acc] focus:outline-none"
          />
          <div className="flex items-center justify-end gap-1.5 mt-1.5">
            <button
              type="button"
              onClick={() => {
                setCreatingMode(null);
                setNewItemName('');
              }}
              className="px-2 py-0.5 text-[11px] rounded text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !newItemName.trim()}
              className="px-2 py-0.5 text-[11px] rounded bg-[#0e639c] hover:bg-[#1177bb] text-white disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      )}

      {/* File Tree Content */}
      <div className="flex-1 overflow-y-auto py-1">
        {podStatus === 'starting' && files.length === 0 ? (
          <div className="p-4 flex flex-col items-center text-center gap-2.5 text-xs text-[#9d9d9d]">
            <Loader2 className="w-5 h-5 animate-spin text-[#007acc]" />
            <div>
              <p className="text-[#cccccc] font-medium">
                {bootMessage || 'Starting sandbox...'}
              </p>
            </div>
            <button
              type="button"
              onClick={retryConnection}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Retry Now
            </button>
          </div>
        ) : podStatus === 'error' && files.length === 0 ? (
          <div className="p-4 flex flex-col items-center text-center gap-2.5 text-xs">
            <p className="text-red-400 font-medium">Pod unreachable</p>
            <p className="text-[11px] text-[#9d9d9d] break-words">{podError}</p>
            <button
              type="button"
              onClick={retryConnection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry Connection
            </button>
          </div>
        ) : tree.length === 0 ? (
          <div className="p-4 text-xs text-[#858585] text-center">
            No files found in workspace.
          </div>
        ) : (
          tree.map((node) => (
            <TreeNode
              key={node.path}
              node={node}
              depth={0}
              expandedFolders={expandedFolders}
              toggleFolder={toggleFolder}
              activeTabPath={activeTabPath}
              dirtyPaths={dirtyPaths}
              selectedFolder={selectedFolder}
              onSelectFolder={setSelectedFolder}
              onOpenFile={openFile}
            />
          ))
        )}
      </div>
    </aside>
  );
}
