import { useMemo, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Loader2,
  Monitor,
  RefreshCw,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { useIdeStore } from '../store/useIdeStore';

export default function PreviewPane() {
  const previewUrl = useIdeStore((s) => s.previewUrl);
  const previewNonce = useIdeStore((s) => s.previewNonce);
  const previewSubpath = useIdeStore((s) => s.previewSubpath);
  const podStatus = useIdeStore((s) => s.podStatus);

  const refreshPreview = useIdeStore((s) => s.refreshPreview);
  const setPreviewSubpath = useIdeStore((s) => s.setPreviewSubpath);
  const retryConnection = useIdeStore((s) => s.retryConnection);

  const [pathInput, setPathInput] = useState(previewSubpath || '/');
  const [viewportMode, setViewportMode] = useState('desktop'); // 'desktop' | 'mobile'
  const [loadedSrc, setLoadedSrc] = useState('');

  const fullUrl = useMemo(() => {
    if (!previewUrl) return '';
    const base = previewUrl.replace(/\/+$/, '');
    const cleanSub = previewSubpath
      ? previewSubpath.startsWith('/')
        ? previewSubpath
        : `/${previewSubpath}`
      : '';
    return `${base}${cleanSub}`;
  }, [previewUrl, previewSubpath]);

  const iframeSrc = useMemo(() => {
    if (!fullUrl) return '';
    const sep = fullUrl.includes('?') ? '&' : '?';
    return `${fullUrl}${sep}_r=${previewNonce}`;
  }, [fullUrl, previewNonce]);

  const iframeLoading = podStatus === 'ready' && Boolean(iframeSrc) && loadedSrc !== iframeSrc;

  const handleNavigate = (e) => {
    e.preventDefault();
    const normalized = pathInput.trim() || '/';
    setPreviewSubpath(normalized === '/' ? '' : normalized);
    refreshPreview();
  };

  return (
    <div className="flex flex-col w-full h-full bg-[#1e1e1e] min-w-0 min-h-0">
      {/* Preview Toolbar */}
      <div className="flex items-center gap-2 px-2.5 h-9 bg-[#252526] border-b border-[#2b2b2b] shrink-0">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb] shrink-0">
          <Globe className="w-3.5 h-3.5 text-[#007acc]" />
          Preview
        </div>

        <form onSubmit={handleNavigate} className="flex-1 min-w-0 flex items-center">
          <div className="flex items-center w-full bg-[#3c3c3c] border border-[#3c3c3c] focus-within:border-[#007acc] rounded px-2 py-0.5 text-xs">
            <span className="text-[#858585] truncate max-w-[55%] select-all">
              {previewUrl}
            </span>
            <input
              type="text"
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              placeholder="/"
              aria-label="Preview path"
              className="flex-1 min-w-[40px] bg-transparent text-[#e4e4e4] focus:outline-none ml-0.5 font-mono text-[11px]"
            />
          </div>
        </form>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setViewportMode((m) => (m === 'desktop' ? 'mobile' : 'desktop'))
            }
            title={viewportMode === 'desktop' ? 'Switch to mobile width' : 'Switch to full width'}
            className="p-1.5 rounded text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
          >
            {viewportMode === 'desktop' ? (
              <Smartphone className="w-3.5 h-3.5" />
            ) : (
              <Monitor className="w-3.5 h-3.5 text-[#4fc1ff]" />
            )}
          </button>
          <button
            type="button"
            onClick={refreshPreview}
            title="Refresh preview"
            className="p-1.5 rounded text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${iframeLoading ? 'animate-spin' : ''}`} />
          </button>
          <a
            href={fullUrl || '#'}
            target="_blank"
            rel="noopener noreferrer"
            title="Open preview in new tab"
            className="p-1.5 rounded text-[#cccccc] hover:bg-[#37373d]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Preview Frame Area */}
      <div className="relative flex-1 min-h-0 bg-[#141414] flex items-center justify-center overflow-auto">
        {podStatus !== 'ready' ? (
          <div className="flex flex-col items-center justify-center gap-3 p-6 text-center max-w-xs">
            {podStatus === 'starting' ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin text-[#007acc]" />
                <div className="text-xs text-[#cccccc] font-medium">
                  Waiting for sandbox pod preview...
                </div>
                <p className="text-[11px] text-[#858585]">
                  Preview server will appear automatically once the container is ready.
                </p>
              </>
            ) : (
              <>
                <div className="text-xs text-red-400 font-medium">
                  Preview unavailable while pod is unreachable
                </div>
                <p className="text-[11px] text-[#858585]">
                  Ensure the sandbox pod and dev server are running on port 80 / ingress.
                </p>
              </>
            )}
            <button
              type="button"
              onClick={retryConnection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry Preview
            </button>
          </div>
        ) : (
          <>
            {iframeLoading && (
              <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#252526]/90 border border-[#3c3c3c] text-[11px] text-[#cccccc] shadow">
                <Loader2 className="w-3 h-3 animate-spin text-[#007acc]" />
                Loading preview...
              </div>
            )}
            <div
              className={`h-full transition-all duration-200 bg-white ${
                viewportMode === 'mobile'
                  ? 'w-[390px] max-w-full border-x border-[#333333] shadow-2xl'
                  : 'w-full'
              }`}
            >
              <iframe
                key={iframeSrc}
                src={iframeSrc}
                title="Sandbox Live Preview"
                onLoad={() => setLoadedSrc(iframeSrc)}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
