import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { io } from 'socket.io-client';
import { RefreshCw, Terminal as TerminalIcon, Trash2 } from 'lucide-react';
import { getSocketOrigin, getSocketPath } from '../config/env';
import { useIdeStore } from '../store/useIdeStore';

const STATUS_BADGE = {
  connected: { label: 'Connected', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  connecting: { label: 'Connecting...', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300' },
  reconnecting: { label: 'Reconnecting...', dot: 'bg-amber-400 animate-pulse', text: 'text-amber-300' },
  disconnected: { label: 'Disconnected', dot: 'bg-zinc-500', text: 'text-[#9d9d9d]' },
  error: { label: 'Connection Error', dot: 'bg-red-500', text: 'text-red-300' },
};

export default function TerminalPane({ sandboxId }) {
  const containerRef = useRef(null);
  const termRef = useRef(null);
  const socketRef = useRef(null);

  const podStatus = useIdeStore((s) => s.podStatus);
  const socketStatus = useIdeStore((s) => s.socketStatus);
  const socketReconnectNonce = useIdeStore((s) => s.socketReconnectNonce);
  const setSocketStatus = useIdeStore((s) => s.setSocketStatus);
  const triggerSocketReconnect = useIdeStore((s) => s.triggerSocketReconnect);

  const isReady = podStatus === 'ready';

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !sandboxId || sandboxId === 'undefined' || sandboxId === 'null') {
      return;
    }

    let disposed = false;

    const term = new XTerm({
      cursorBlink: true,
      fontSize: 13,
      lineHeight: 1.35,
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, 'Courier New', monospace",
      theme: {
        background: '#1e1e1e',
        foreground: '#d4d4d4',
        cursor: '#aeafad',
        selectionBackground: '#264f78',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#ffffff',
      },
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.open(container);
    termRef.current = term;

    const safeFit = () => {
      if (disposed) return;
      try {
        if (container.clientWidth > 0 && container.clientHeight > 0) {
          fitAddon.fit();
        }
      } catch {
        // Ignore fit when panel is collapsed or mid-transition
      }
    };

    const rafId = requestAnimationFrame(safeFit);
    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(safeFit);
    });
    resizeObserver.observe(container);

    if (!isReady) {
      setSocketStatus('disconnected');
      term.writeln(
        podStatus === 'error'
          ? '\x1b[31m● Sandbox readiness check timed out. Click Retry to reconnect.\x1b[0m'
          : '\x1b[90m● Starting sandbox... Waiting for agent readiness before connecting terminal.\x1b[0m'
      );
      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        term.dispose();
        termRef.current = null;
      };
    }

    const socketOrigin = getSocketOrigin();
    const socketPath = getSocketPath(sandboxId);

    // Defer socket creation by one macrotask so React StrictMode's
    // synchronous mount->cleanup->remount does not open a duplicate socket.
    let socket = null;
    let dataDisposable = null;

    const handleOutput = (data) => {
      if (disposed) return;
      if (typeof data === 'string') {
        term.write(data);
      } else if (data != null) {
        term.write(String(data));
      }
    };

    const connectTimer = setTimeout(() => {
      if (disposed) return;

      setSocketStatus('connecting');
      term.writeln(`\x1b[90mConnecting to ${socketOrigin} (path: ${socketPath})...\x1b[0m`);

      socket = io(socketOrigin, {
        path: socketPath,
        transports: ['polling', 'websocket'],
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 5000,
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        if (disposed) return;
        setSocketStatus('connected');
        term.writeln('\x1b[32m● Terminal connected\x1b[0m\r');
        safeFit();
      });

      socket.on('disconnect', (reason) => {
        if (disposed) return;
        setSocketStatus('disconnected');
        term.writeln(`\r\n\x1b[33m● Disconnected (${reason})\x1b[0m`);
      });

      socket.on('connect_error', (err) => {
        if (disposed) return;
        setSocketStatus('error');
        term.writeln(`\r\n\x1b[31m● Connection error: ${err?.message || 'Pod not ready'}\x1b[0m`);
      });

      socket.io.on('reconnect_attempt', () => {
        if (!disposed) setSocketStatus('reconnecting');
      });

      socket.io.on('reconnect', () => {
        if (disposed) return;
        setSocketStatus('connected');
        term.writeln('\r\n\x1b[32m● Reconnected\x1b[0m');
      });

      socket.io.on('reconnect_failed', () => {
        if (disposed) return;
        setSocketStatus('error');
        term.writeln('\r\n\x1b[31m● Reconnect attempts exhausted. Click Reconnect to try again.\x1b[0m');
      });

      socket.on('terminal-output', handleOutput);

      dataDisposable = term.onData((input) => {
        if (socket?.connected) {
          socket.emit('terminal-input', input);
        }
      });
    }, 0);

    return () => {
      disposed = true;
      clearTimeout(connectTimer);
      cancelAnimationFrame(rafId);
      dataDisposable?.dispose();
      resizeObserver.disconnect();
      if (socket) {
        socket.off('terminal-output', handleOutput);
        socket.disconnect();
      }
      term.dispose();
      termRef.current = null;
      socketRef.current = null;
      setSocketStatus('disconnected');
    };
  }, [sandboxId, isReady, podStatus, socketReconnectNonce, setSocketStatus]);

  const badge = STATUS_BADGE[socketStatus] || STATUS_BADGE.disconnected;

  return (
    <div className="flex flex-col w-full h-full bg-[#1e1e1e] min-w-0 min-h-0">
      {/* Terminal Header */}
      <div className="flex items-center justify-between px-3 h-8 bg-[#252526] border-b border-[#2b2b2b] shrink-0 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#e4e4e4]">
            <TerminalIcon className="w-3.5 h-3.5 text-[#007acc]" />
            Terminal
          </div>
          <div className={`flex items-center gap-1.5 text-[11px] ${badge.text}`}>
            <span className={`w-2 h-2 rounded-full ${badge.dot}`} />
            <span>{badge.label}</span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={triggerSocketReconnect}
            disabled={!isReady}
            title="Reconnect terminal socket"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-[#cccccc] hover:bg-[#37373d] disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reconnect
          </button>
          <button
            type="button"
            onClick={() => termRef.current?.clear()}
            title="Clear terminal"
            className="p-1 rounded text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* xterm.js mount node */}
      <div
        ref={containerRef}
        onClick={() => termRef.current?.focus()}
        className="flex-1 min-h-0 w-full overflow-hidden bg-[#1e1e1e]"
      />
    </div>
  );
}
