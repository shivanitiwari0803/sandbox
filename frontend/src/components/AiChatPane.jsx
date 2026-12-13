
import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Circle,
  FileCode2,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  User,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react';
import { useIdeStore } from '../store/useIdeStore';

const STARTER_PROMPTS = [
  'Create a website of cricket products with filter of budget range.',
  'Add a responsive navbar and dark mode toggle to the app.',
  'Create a reusable modal and toast notification component.',
];

export default function AiChatPane() {
  const aiMessages = useIdeStore((s) => s.aiMessages);
  const isAiStreaming = useIdeStore((s) => s.isAiStreaming);
  const podStatus = useIdeStore((s) => s.podStatus);
  const openTabs = useIdeStore((s) => s.openTabs);

  const sendAiPrompt = useIdeStore((s) => s.sendAiPrompt);
  const stopAiPrompt = useIdeStore((s) => s.stopAiPrompt);
  const openFile = useIdeStore((s) => s.openFile);
  const applyAiFileChange = useIdeStore((s) => s.applyAiFileChange);
  const refreshFiles = useIdeStore((s) => s.refreshFiles);
  const refreshPreview = useIdeStore((s) => s.refreshPreview);

  const [input, setInput] = useState('');
  const listEndRef = useRef(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMessages]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!input.trim() || isAiStreaming) return;
    const prompt = input.trim();
    setInput('');
    sendAiPrompt(prompt);
  };

  const dirtyPendingMap = new Map(
    openTabs
      .filter((t) => t.aiPendingContent !== null && t.aiPendingContent !== undefined)
      .map((t) => [t.path, t.aiPendingContent])
  );

  return (
    <div className="flex flex-col w-full h-full bg-[#252526] min-w-0 min-h-0">
      {/* AI Header */}
      <div className="flex items-center justify-between px-3 h-9 border-b border-[#2b2b2b] shrink-0 select-none">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
          <Sparkles className="w-3.5 h-3.5 text-[#c586c0]" />
          AI Assistant
        </div>
        {isAiStreaming && (
          <span className="inline-flex items-center gap-1 text-[11px] text-[#4fc1ff]">
            <Loader2 className="w-3 h-3 animate-spin" />
            Running pipeline...
          </span>
        )}
      </div>

      {/* Messages List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {aiMessages.length === 0 ? (
          <div className="flex flex-col gap-3 py-2">
            <div className="rounded-md bg-[#1e1e1e] border border-[#333333] p-3 text-xs text-[#cccccc]">
              <div className="flex items-center gap-2 font-medium text-white mb-1">
                <Bot className="w-4 h-4 text-[#c586c0]" />
                Sandbox AI Pipeline
              </div>
              <p className="text-[#9d9d9d] leading-relaxed">
                Describe what you want to build or modify. The AI agent will plan the files, stream edits into your sandbox, and sync open tabs & preview.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-[#858585] px-0.5">
                Try a prompt
              </div>
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setInput(prompt)}
                  className="w-full text-left px-2.5 py-2 rounded bg-[#1e1e1e] hover:bg-[#2a2d2e] border border-[#333333] text-xs text-[#cccccc] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          aiMessages.map((msg, msgIndex) => {
            if (msg.role === 'user') {
              return (
                <div
                  key={msg.id}
                  className="flex items-start gap-2 bg-[#2d2d30] border border-[#3c3c3c] rounded-md p-2.5 text-xs text-[#e4e4e4]"
                >
                  <User className="w-4 h-4 text-[#4fc1ff] shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0 whitespace-pre-wrap break-words">
                    {msg.text}
                  </div>
                </div>
              );
            }

            const originalPrompt =
              msg.startMessage ||
              [...aiMessages.slice(0, msgIndex)]
                .reverse()
                .find((m) => m.role === 'user')?.text ||
              '';

            const allFiles = Array.from(
              new Set([
                ...(msg.planFiles || []),
                ...(msg.completedFiles || []),
                ...(msg.writtenFiles || []),
              ])
            );

            return (
              <div
                key={msg.id}
                className="flex flex-col gap-2 bg-[#1e1e1e] border border-[#333333] rounded-md p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-medium text-[#e4e4e4]">
                    <Bot className="w-4 h-4 text-[#c586c0] shrink-0" />
                    <span>
                      {msg.status === 'streaming'
                        ? 'Generating changes...'
                        : msg.status === 'done'
                        ? msg.importWarnings?.length > 0
                          ? 'Missing import detected'
                          : 'Changes applied to sandbox'
                        : msg.status === 'stopped'
                        ? 'Pipeline stopped'
                        : 'Pipeline failed'}
                    </span>
                  </div>
                  {msg.lastAgent && (
                    <span className="px-1.5 py-0.5 rounded bg-[#2d2d30] text-[10px] font-mono text-[#9cdcfe]">
                      {msg.lastAgent}
                    </span>
                  )}
                </div>

                {msg.currentStep && msg.status === 'streaming' && (
                  <div className="flex items-center gap-2 text-[11px] text-[#4fc1ff] bg-[#0e639c]/15 border border-[#007acc]/30 rounded px-2 py-1">
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    <span className="truncate">
                      Step {msg.currentStep.index}/{msg.currentStep.total}:{' '}
                      <code className="text-white">{msg.currentStep.path}</code>
                    </span>
                  </div>
                )}

                {allFiles.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-[#858585]">
                      Files ({msg.writtenFiles?.length || msg.completedFiles?.length || 0}/
                      {allFiles.length})
                    </div>
                    <div className="space-y-1">
                      {allFiles.map((filePath) => {
                        const isDone =
                          msg.writtenFiles?.includes(filePath) ||
                          msg.completedFiles?.includes(filePath);
                        const isActive =
                          msg.status === 'streaming' &&
                          msg.currentStep?.path === filePath &&
                          !isDone;
                        const hasPendingConflict = dirtyPendingMap.has(filePath);
                        const suggested = msg.suggestedChanges?.find(
                          (c) => c.file === filePath
                        );

                        return (
                          <div
                            key={filePath}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#252526] border border-[#2f2f2f]"
                          >
                            <button
                              type="button"
                              onClick={() => openFile(filePath, { forceReload: !hasPendingConflict })}
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-left hover:text-white text-[#cccccc] cursor-pointer"
                              title={`Open ${filePath}`}
                            >
                              {isDone ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              ) : isActive ? (
                                <Loader2 className="w-3.5 h-3.5 text-[#4fc1ff] animate-spin shrink-0" />
                              ) : (
                                <Circle className="w-3.5 h-3.5 text-[#666666] shrink-0" />
                              )}
                              <FileCode2 className="w-3.5 h-3.5 text-[#858585] shrink-0" />
                              <span className="truncate font-mono text-[11px]">
                                {filePath}
                              </span>
                            </button>

                            {(hasPendingConflict || suggested) && (
                              <button
                                type="button"
                                onClick={() =>
                                  applyAiFileChange(
                                    filePath,
                                    suggested ? suggested.content : null,
                                    { messageId: msg.id }
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-[10px] font-medium shrink-0 cursor-pointer"
                              >
                                Apply Change
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {msg.importWarnings?.length > 0 && (
                  <div className="space-y-2">
                    {msg.importWarnings.map((warning) => {
                      const errorText = warning.messages.join('\n');
                      const fixPrompt = originalPrompt
                        ? `${originalPrompt}\n\n${errorText}\nPlease include the missing files or remove the import.`
                        : `${errorText}\nPlease include the missing files or remove the import.`;

                      return (
                        <div
                          key={warning.file}
                          className="flex flex-col gap-2 text-[11px] text-amber-200 bg-amber-950/40 border border-amber-700/60 rounded p-2"
                        >
                          <div className="flex items-start gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <div className="space-y-0.5 min-w-0">
                              {warning.messages.map((line) => (
                                <div key={line} className="break-words">
                                  {line}
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isAiStreaming}
                              onClick={() => sendAiPrompt(fixPrompt)}
                              className="px-2 py-1 rounded bg-[#0e639c] hover:bg-[#1177bb] disabled:opacity-40 text-white text-[10px] font-medium cursor-pointer"
                            >
                              Ask AI to fix
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                applyAiFileChange(warning.file, warning.content, {
                                  messageId: msg.id,
                                  force: true,
                                })
                              }
                              className="px-2 py-1 rounded bg-[#333333] hover:bg-[#444444] text-[#e4e4e4] text-[10px] font-medium cursor-pointer"
                            >
                              Apply anyway
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {msg.error && (
                  <div className="flex items-start gap-1.5 text-[11px] text-red-300 bg-red-950/40 border border-red-800/50 rounded p-2">
                    <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                    <span className="break-words">{msg.error}</span>
                  </div>
                )}

                {msg.status === 'done' && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        refreshFiles({ silent: false });
                        refreshPreview();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-[#3c3c3c] text-[#cccccc] text-[11px] cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Sync Tree &amp; Preview
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Prompt Input */}
      <form
        onSubmit={handleSubmit}
        className="p-2.5 border-t border-[#2b2b2b] bg-[#252526] shrink-0"
      >
        <div className="flex flex-col gap-2 bg-[#1e1e1e] border border-[#3c3c3c] focus-within:border-[#007acc] rounded-md p-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              podStatus === 'ready'
                ? 'Ask AI to build or edit files... (Enter to send)'
                : 'You can send prompts once the sandbox is ready...'
            }
            disabled={isAiStreaming}
            className="w-full bg-transparent text-xs text-[#e4e4e4] placeholder-[#777777] resize-none focus:outline-none"
          />
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[#777777]">
              Shift + Enter for newline
            </span>
            {isAiStreaming ? (
              <button
                type="button"
                onClick={stopAiPrompt}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600/80 hover:bg-red-600 text-white text-xs font-medium cursor-pointer"
              >
                <Square className="w-3 h-3 fill-current" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0e639c] hover:bg-[#1177bb] disabled:opacity-40 text-white text-xs font-medium cursor-pointer"
              >
                <Send className="w-3 h-3" />
                Send
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
