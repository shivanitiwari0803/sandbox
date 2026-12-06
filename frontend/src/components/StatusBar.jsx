import { Check, Loader2, Radio, AlertTriangle, Save } from 'lucide-react';
import { useIdeStore } from '../store/useIdeStore';
import { getLanguageFromPath } from '../utils/fileTree';

export default function StatusBar() {
  const sandboxId = useIdeStore((s) => s.sandboxId);
  const podStatus = useIdeStore((s) => s.podStatus);
  const socketStatus = useIdeStore((s) => s.socketStatus);
  const saveStatus = useIdeStore((s) => s.saveStatus);
  const openTabs = useIdeStore((s) => s.openTabs);
  const activeTabPath = useIdeStore((s) => s.activeTabPath);
  const saveAllFiles = useIdeStore((s) => s.saveAllFiles);
  const triggerSocketReconnect = useIdeStore((s) => s.triggerSocketReconnect);

  const dirtyCount = openTabs.filter((t) => t.isDirty).length;
  const activeLang = activeTabPath ? getLanguageFromPath(activeTabPath) : null;

  const isError = socketStatus === 'error' || podStatus === 'error';
  const barBg = isError ? 'bg-[#8b2626]' : 'bg-[#007acc]';

  const socketLabel = {
    connected: 'Socket: Connected',
    connecting: 'Socket: Connecting...',
    reconnecting: 'Socket: Reconnecting...',
    disconnected: 'Socket: Disconnected',
    error: 'Socket: Error',
  }[socketStatus] || 'Socket: Disconnected';

  return (
    <footer
      className={`h-6 ${barBg} text-white text-[11px] flex items-center justify-between px-2.5 shrink-0 select-none transition-colors`}
    >
      {/* Left: Pod & Socket Status */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={triggerSocketReconnect}
          title="Click to reconnect terminal socket"
          className="flex items-center gap-1.5 hover:bg-white/15 px-1.5 py-0.5 rounded cursor-pointer"
        >
          <Radio
            className={`w-3 h-3 ${
              socketStatus === 'connected'
                ? 'text-emerald-200'
                : socketStatus === 'connecting' || socketStatus === 'reconnecting'
                ? 'animate-pulse text-amber-200'
                : 'text-white/75'
            }`}
          />
          <span>{socketLabel}</span>
        </button>

        <span className="opacity-70 hidden sm:inline">
          Pod: {podStatus === 'ready' ? 'Ready' : podStatus === 'starting' ? 'Starting...' : podStatus === 'error' ? 'Unreachable' : 'Idle'}
        </span>

        {sandboxId && (
          <span className="opacity-75 font-mono hidden md:inline truncate">
            {sandboxId}
          </span>
        )}
      </div>

      {/* Right: Save Status & Active File Language */}
      <div className="flex items-center gap-3 shrink-0">
        {saveStatus === 'saving' ? (
          <span className="flex items-center gap-1">
            <Loader2 className="w-3 h-3 animate-spin" />
            Saving...
          </span>
        ) : saveStatus === 'error' ? (
          <button
            type="button"
            onClick={saveAllFiles}
            className="flex items-center gap-1 hover:bg-white/15 px-1.5 py-0.5 rounded cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3 text-amber-200" />
            Save failed (Retry)
          </button>
        ) : dirtyCount > 0 ? (
          <button
            type="button"
            onClick={saveAllFiles}
            title="Save all unsaved files"
            className="flex items-center gap-1 hover:bg-white/15 px-1.5 py-0.5 rounded cursor-pointer"
          >
            <Save className="w-3 h-3" />
            {dirtyCount} unsaved {dirtyCount === 1 ? 'file' : 'files'}
          </button>
        ) : (
          <span className="flex items-center gap-1 opacity-90">
            <Check className="w-3 h-3" />
            All changes saved
          </span>
        )}

        {activeLang && (
          <span className="uppercase opacity-85 font-mono hidden sm:inline">
            {activeLang}
          </span>
        )}
      </div>
    </footer>
  );
}
