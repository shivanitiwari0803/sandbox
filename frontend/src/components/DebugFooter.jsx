import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, TerminalSquare } from 'lucide-react';
import { getDebugUrlReport } from '../config/env';

export default function DebugFooter({ sandboxId }) {
  const [expanded, setExpanded] = useState(false);

  const report = useMemo(() => getDebugUrlReport(sandboxId), [sandboxId]);

  return (
    <div className="bg-[#181818] border-t border-[#2b2b2b] text-[10px] text-[#8e8e8e] shrink-0 select-text">
      <div className="flex items-center justify-between px-2.5 h-5">
        <div className="flex items-center gap-3 min-w-0 overflow-hidden font-mono">
          <span className="inline-flex items-center gap-1 text-[#9cdcfe] shrink-0">
            <TerminalSquare className="w-3 h-3" />
            URLs
          </span>
          <span className="truncate">
            id: <strong className="text-[#cccccc]">{report.sandboxId || 'none'}</strong>
          </span>
          <span className="truncate hidden sm:inline">
            agent: <strong className="text-[#cccccc]">{report.agentBase || '—'}</strong>
          </span>
          <span className="truncate hidden md:inline">
            socket: <strong className="text-[#cccccc]">{report.socketPath || '—'}</strong>
          </span>
          <span className="truncate hidden lg:inline">
            preview: <strong className="text-[#cccccc]">{report.previewUrl || '—'}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {report.warnings.length > 0 && (
            <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
              <AlertTriangle className="w-3 h-3" />
              {report.warnings.length} {report.warnings.length === 1 ? 'warning' : 'warnings'}
            </span>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-[#2a2d2e] text-[#aaaaaa] cursor-pointer"
          >
            {expanded ? (
              <>
                Hide <ChevronDown className="w-3 h-3" />
              </>
            ) : (
              <>
                Details <ChevronUp className="w-3 h-3" />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-3 py-1.5 border-t border-[#252526] bg-[#141414] font-mono space-y-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
            <div>sandboxId: <span className="text-[#cccccc]">{report.sandboxId || 'undefined'}</span></div>
            <div>agentBase: <span className="text-[#cccccc]">{report.agentBase || '—'}</span></div>
            <div>socketOrigin: <span className="text-[#cccccc]">{report.socketOrigin}</span></div>
            <div>socketPath: <span className="text-[#cccccc]">{report.socketPath || '—'}</span></div>
            <div>previewUrl: <span className="text-[#cccccc]">{report.previewUrl || '—'}</span></div>
            <div>sandboxApi / aiApi: <span className="text-[#cccccc]">{report.sandboxApiUrl} | {report.aiApiUrl}</span></div>
          </div>
          {report.warnings.length > 0 && (
            <div className="text-amber-300 pt-1">
              {report.warnings.map((w) => (
                <div key={w}>Warning: {w}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
