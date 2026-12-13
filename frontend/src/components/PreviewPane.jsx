import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Loader2,
  Monitor,
  RefreshCw,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { probePreviewUrl } from '../api/projects';
import { useIdeStore } from '../store/useIdeStore';

const MAX_PREVIEW_RETRIES = 4;
const PREVIEW_RETRY_DELAY_MS = 2000;
const PREVIEW_LOAD_TIMEOUT_MS = 5000;

function PreviewFrame({ baseSrc, viewportMode, onRetry, onLoadingChange }) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('loading'); // 'loading' | 'loaded' | 'error'

  const probeOkAttemptRef = useRef(-1);
  const iframeLoadedAttemptRef = useRef(-1);
  const retryScheduledRef = useRef(false);
  const timersRef = useRef({ retry: null, timeout: null });

  const iframeSrc = useMemo(() => {
    if (!baseSrc) return '';
    const sep = baseSrc.includes('?') ? '&' : '?';
    return `${baseSrc}${sep}_a=${attempt}`;
  }, [baseSrc, attempt]);

  const clearAllTimers = useCallback(() => {
    clearTimeout(timersRef.current.retry);
    clearTimeout(timersRef.current.timeout);
  }, []);

  useEffect(() => {
    onLoadingChange?.(status === 'loading');
  }, [status, onLoadingChange]);

  useEffect(() => {
    if (!iframeSrc || status !== 'loading') return;

    let active = true;
    retryScheduledRef.current = false;
    const controller = new AbortController();

    const scheduleRetryOrFail = () => {
      if (!active || retryScheduledRef.current) return;
      retryScheduledRef.current = true;
      clearTimeout(timersRef.current.timeout);

      if (attempt < MAX_PREVIEW_RETRIES) {
        timersRef.current.retry = setTimeout(() => {
          if (active) {
            setAttempt((prev) => prev + 1);
          }
        }, PREVIEW_RETRY_DELAY_MS);
      } else {
        setStatus('error');
      }
    };

    timersRef.current.timeout = setTimeout(scheduleRetryOrFail, PREVIEW_LOAD_TIMEOUT_MS);

    probePreviewUrl(iframeSrc, controller.signal)
      .then(() => {
        if (!active) return;
        probeOkAttemptRef.current = attempt;
        if (iframeLoadedAttemptRef.current === attempt) {
          clearAllTimers();
          setStatus('loaded');
        }
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || !active) return;
        scheduleRetryOrFail();
      });

    return () => {
      active = false;
      controller.abort();
      clearAllTimers();
    };
  }, [iframeSrc, attempt, status, clearAllTimers]);

  const handleLoad = () => {
    iframeLoadedAttemptRef.current = attempt;
    if (probeOkAttemptRef.current === attempt) {
      clearAllTimers();
      setStatus('loaded');
    }
  };

  const handleError = () => {
    if (status !== 'loading') return;
    clearAllTimers();
    if (attempt < MAX_PREVIEW_RETRIES) {
      timersRef.current.retry = setTimeout(() => {
        setAttempt((prev) => prev + 1);
      }, PREVIEW_RETRY_DELAY_MS);
    } else {
      setStatus('error');
    }
  };

  if (status === 'error') {
    return (
      <div className="flex flex-col items-center justify-center gap-3 p-6 text-center max-w-xs">
        <AlertCircle className="w-6 h-6 text-red-400" />
        <div className="text-xs text-red-400 font-medium">
          Preview server is not responding
        </div>
        <p className="text-[11px] text-[#858585]">
          The sandbox may still be starting up or the dev server has not bound to the preview port yet.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <>
      {status === 'loading' && (
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#252526]/90 border border-[#3c3c3c] text-[11px] text-[#cccccc] shadow">
          <Loader2 className="w-3 h-3 animate-spin text-[#007acc]" />
          {attempt > 0
            ? `Starting preview... (retry ${attempt}/${MAX_PREVIEW_RETRIES})`
            : 'Loading preview...'}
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
          onLoad={handleLoad}
          onError={handleError}
          className="w-full h-full border-0 bg-white"
        />
      </div>
    </>
  );
}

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
  const [iframeLoading, setIframeLoading] = useState(false);
  const [manualRetryNonce, setManualRetryNonce] = useState(0);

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

  const baseFrameSrc = useMemo(() => {
    if (!fullUrl) return '';
    const sep = fullUrl.includes('?') ? '&' : '?';
    return `${fullUrl}${sep}_r=${previewNonce}`;
  }, [fullUrl, previewNonce]);

  const handleManualRetry = () => {
    setManualRetryNonce((n) => n + 1);
    refreshPreview();
  };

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
            onClick={handleManualRetry}
            title="Refresh preview"
            className="p-1.5 rounded text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${podStatus === 'ready' && iframeLoading ? 'animate-spin' : ''}`} />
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
          <PreviewFrame
            key={`${baseFrameSrc}|${manualRetryNonce}`}
            baseSrc={baseFrameSrc}
            viewportMode={viewportMode}
            onRetry={handleManualRetry}
            onLoadingChange={setIframeLoading}
          />
        )}
      </div>
    </div>
  );
}
