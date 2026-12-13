import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Box,
  Check,
  Copy,
  FolderTree,
  Globe,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  Terminal as TerminalIcon,
} from 'lucide-react';
import AiChatPane from '../components/AiChatPane';
import DebugFooter from '../components/DebugFooter';
import EditorPane from '../components/EditorPane';
import FileExplorer from '../components/FileExplorer';
import PreviewPane from '../components/PreviewPane';
import SplitPane from '../components/SplitPane';
import StatusBar from '../components/StatusBar';
import TerminalPane from '../components/TerminalPane';
import { getDebugUrlReport } from '../config/env';
import { useIdeStore } from '../store/useIdeStore';
import { useToastStore } from '../store/useToastStore';
import { loadSavedSandboxes } from '../utils/storage';

export default function IdePage() {
  const { sandboxId = '' } = useParams();
  const location = useLocation();
  const routePreviewUrl = location.state?.previewUrl || '';
  const routeProjectTitle = location.state?.projectTitle || '';

  const podStatus = useIdeStore((s) => s.podStatus);
  const podError = useIdeStore((s) => s.podError);
  const bootMessage = useIdeStore((s) => s.bootMessage);
  const openTabs = useIdeStore((s) => s.openTabs);
  const panelVisibility = useIdeStore((s) => s.panelVisibility);

  const initSandbox = useIdeStore((s) => s.initSandbox);
  const resetIde = useIdeStore((s) => s.resetIde);
  const retryConnection = useIdeStore((s) => s.retryConnection);
  const togglePanel = useIdeStore((s) => s.togglePanel);
  const saveAllFiles = useIdeStore((s) => s.saveAllFiles);
  const addToast = useToastStore((s) => s.addToast);

  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const report = getDebugUrlReport(sandboxId);
    console.info('[Sandbox URLs]', report);
    if (report.warnings.length > 0) {
      console.warn('[Sandbox URL Warnings]', report.warnings);
    }

    if (sandboxId) {
      initSandbox(sandboxId, {
        previewUrl: routePreviewUrl,
        name: routeProjectTitle,
      });
    }

    return () => {
      resetIde();
    };
  }, [sandboxId, routePreviewUrl, routeProjectTitle, initSandbox, resetIde]);

  const savedMeta = loadSavedSandboxes().find((s) => s.id === sandboxId);
  const workspaceName = savedMeta?.name || `sandbox-${sandboxId.slice(0, 8)}`;
  const dirtyCount = openTabs.filter((t) => t.isDirty).length;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(sandboxId);
      setCopied(true);
      addToast({ type: 'info', title: 'Copied Sandbox ID', message: sandboxId, duration: 2000 });
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const showRightColumn = panelVisibility.preview || panelVisibility.ai;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#1e1e1e] text-[#cccccc]">
      {/* Top IDE Title Bar */}
      <header className="h-10 bg-[#181818] border-b border-[#2b2b2b] px-3 flex items-center justify-between gap-3 shrink-0 select-none">
        {/* Left: Navigation & Workspace Meta */}
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/"
            title="Back to Dashboard"
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-[#cccccc] hover:bg-[#2a2d2e] hover:text-white shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sandboxes</span>
          </Link>

          <div className="h-4 w-px bg-[#2b2b2b]" />

          <div className="flex items-center gap-1.5 min-w-0">
            <Box className="w-4 h-4 text-[#007acc] shrink-0" />
            <span className="text-xs font-semibold text-white truncate max-w-[160px]">
              {workspaceName}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyId}
            title="Copy Sandbox UUID"
            className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#252526] border border-[#333333] text-[11px] font-mono text-[#9d9d9d] hover:text-white cursor-pointer"
          >
            <span>{sandboxId.slice(0, 8)}...</span>
            {copied ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
          </button>

          {/* Pod Status Pill */}
          {podStatus === 'starting' && (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[11px] text-amber-300">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{bootMessage || 'Starting sandbox...'}</span>
              <button
                type="button"
                onClick={retryConnection}
                className="underline hover:text-white ml-1 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {podStatus === 'ready' && (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[11px] text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Pod Ready
            </span>
          )}

          {podStatus === 'error' && (
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-500/15 border border-red-500/40 text-[11px] text-red-300">
              <span>Pod Unreachable</span>
              <button
                type="button"
                onClick={retryConnection}
                className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-red-600/80 hover:bg-red-600 text-white text-[10px] font-medium cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                Retry
              </button>
            </div>
          )}
        </div>

        {/* Right: Save All + Panel Visibility Toggles */}
        <div className="flex items-center gap-1.5 shrink-0">
          {dirtyCount > 0 && (
            <button
              type="button"
              onClick={saveAllFiles}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-[11px] font-medium cursor-pointer mr-1"
            >
              <Save className="w-3 h-3" />
              Save All ({dirtyCount})
            </button>
          )}

          <button
            type="button"
            onClick={() => togglePanel('explorer')}
            title="Toggle File Explorer"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors ${
              panelVisibility.explorer
                ? 'bg-[#2a2d2e] border-[#454545] text-white'
                : 'bg-transparent border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <FolderTree className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Files</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('terminal')}
            title="Toggle Terminal"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors ${
              panelVisibility.terminal
                ? 'bg-[#2a2d2e] border-[#454545] text-white'
                : 'bg-transparent border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <TerminalIcon className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Terminal</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('preview')}
            title="Toggle Live Preview"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors ${
              panelVisibility.preview
                ? 'bg-[#2a2d2e] border-[#454545] text-white'
                : 'bg-transparent border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Preview</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('ai')}
            title="Toggle AI Assistant"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border cursor-pointer transition-colors ${
              panelVisibility.ai
                ? 'bg-[#2a2d2e] border-[#454545] text-white'
                : 'bg-transparent border-transparent text-[#858585] hover:text-[#cccccc]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#c586c0]" />
            <span className="hidden lg:inline">AI</span>
          </button>
        </div>
      </header>

      {/* Pod Error Banner */}
      {podStatus === 'error' && (
        <div className="flex items-center justify-between gap-3 px-4 py-2 bg-red-950/60 border-b border-red-800/60 text-xs text-red-200 shrink-0">
          <div className="truncate">
            <span className="font-semibold text-red-300">Waiting for sandbox pod: </span>
            <span>{podError || 'Agent endpoint did not respond yet.'}</span>
          </div>
          <button
            type="button"
            onClick={retryConnection}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-red-600/80 hover:bg-red-600 text-white text-xs font-medium shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Retry Connection
          </button>
        </div>
      )}

      {/* Main Resizable IDE Workspace */}
      <div className="flex-1 min-h-0 min-w-0 flex overflow-hidden">
        <SplitPane
          direction="horizontal"
          initialSize={240}
          minFirst={170}
          minSecond={400}
          showFirst={panelVisibility.explorer}
          showSecond={true}
          first={<FileExplorer />}
          second={
            <SplitPane
              direction="horizontal"
              initialSize={620}
              minFirst={300}
              minSecond={260}
              showFirst={true}
              showSecond={showRightColumn}
              first={
                <SplitPane
                  direction="vertical"
                  initialSize={440}
                  minFirst={180}
                  minSecond={130}
                  showFirst={true}
                  showSecond={panelVisibility.terminal}
                  first={<EditorPane />}
                  second={<TerminalPane sandboxId={sandboxId} />}
                />
              }
              second={
                <SplitPane
                  direction="vertical"
                  initialSize={360}
                  minFirst={160}
                  minSecond={180}
                  showFirst={panelVisibility.preview}
                  showSecond={panelVisibility.ai}
                  first={<PreviewPane />}
                  second={<AiChatPane />}
                />
              }
            />
          }
        />
      </div>

      {/* Debug URLs Footer & Bottom VS Code Status Bar */}
      <DebugFooter sandboxId={sandboxId} />
      <StatusBar />
    </div>
  );
}
