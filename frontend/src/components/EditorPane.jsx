import { useEffect, useMemo } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import cssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import htmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import {
  Check,
  Code2,
  FileWarning,
  Loader2,
  RotateCw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { useIdeStore } from '../store/useIdeStore';
import { getFileBadgeMeta, getLanguageFromPath } from '../utils/fileTree';

// Configure local Monaco workers so Editor works offline without external CDN
if (typeof self !== 'undefined' && !self.MonacoEnvironment) {
  self.MonacoEnvironment = {
    getWorker(_, label) {
      if (label === 'json') return new jsonWorker();
      if (label === 'css' || label === 'scss' || label === 'less') return new cssWorker();
      if (label === 'html' || label === 'handlebars' || label === 'razor') return new htmlWorker();
      if (label === 'typescript' || label === 'javascript') return new tsWorker();
      return new editorWorker();
    },
  };
}

loader.config({ monaco });

export default function EditorPane() {
  const openTabs = useIdeStore((s) => s.openTabs);
  const activeTabPath = useIdeStore((s) => s.activeTabPath);
  const sandboxId = useIdeStore((s) => s.sandboxId);

  const setActiveTab = useIdeStore((s) => s.setActiveTab);
  const closeTab = useIdeStore((s) => s.closeTab);
  const updateTabContent = useIdeStore((s) => s.updateTabContent);
  const saveFile = useIdeStore((s) => s.saveFile);
  const openFile = useIdeStore((s) => s.openFile);
  const applyAiFileChange = useIdeStore((s) => s.applyAiFileChange);
  const discardAiFileChange = useIdeStore((s) => s.discardAiFileChange);

  const activeTab = useMemo(
    () => openTabs.find((t) => t.path === activeTabPath) || null,
    [openTabs, activeTabPath]
  );

  const language = activeTab ? getLanguageFromPath(activeTab.path) : 'plaintext';

  // Global Ctrl+S / Cmd+S fallback when focus is outside Monaco
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeTabPath) {
          saveFile(activeTabPath);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTabPath, saveFile]);

  const handleEditorMount = (editor) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      const currentPath = useIdeStore.getState().activeTabPath;
      if (currentPath) {
        useIdeStore.getState().saveFile(currentPath);
      }
    });
  };

  return (
    <div className="flex flex-col w-full h-full bg-[#1e1e1e] min-w-0 min-h-0">
      {/* Tabs Bar */}
      <div className="flex items-center justify-between bg-[#252526] border-b border-[#2b2b2b] h-9 shrink-0">
        <div className="flex items-center overflow-x-auto h-full flex-1 min-w-0">
          {openTabs.map((tab) => {
            const isActive = tab.path === activeTabPath;
            const fileName = tab.path.split('/').pop();
            const badge = getFileBadgeMeta(tab.path);

            return (
              <div
                key={tab.path}
                onClick={() => setActiveTab(tab.path)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    closeTab(tab.path);
                  }
                }}
                title={tab.path}
                className={`group flex items-center gap-2 px-3 h-full text-xs border-r border-[#2b2b2b] cursor-pointer select-none shrink-0 max-w-[200px] ${
                  isActive
                    ? 'bg-[#1e1e1e] text-white border-t-2 border-t-[#007acc]'
                    : 'bg-[#2d2d2d] text-[#969696] hover:bg-[#2a2d2e] hover:text-[#cccccc]'
                }`}
              >
                <span className={`text-[10px] font-mono font-bold shrink-0 ${badge.color}`}>
                  {badge.label}
                </span>
                <span className="truncate">{fileName}</span>

                {tab.isSaving ? (
                  <Loader2 className="w-3 h-3 animate-spin text-[#007acc] shrink-0" />
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.path);
                    }}
                    title={tab.isDirty ? 'Unsaved changes (click to close)' : 'Close'}
                    className="ml-1 w-4 h-4 flex items-center justify-center rounded hover:bg-[#3c3c3c] shrink-0 cursor-pointer"
                  >
                    {tab.isDirty ? (
                      <>
                        <span className="w-2 h-2 rounded-full bg-white group-hover:hidden" />
                        <X className="w-3 h-3 hidden group-hover:block text-[#cccccc]" />
                      </>
                    ) : (
                      <X className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Active Tab Quick Actions */}
        {activeTab && !activeTab.isBinary && (
          <div className="flex items-center gap-1 px-2 shrink-0 border-l border-[#2b2b2b]">
            <button
              type="button"
              onClick={() => openFile(activeTab.path, { forceReload: true })}
              title="Reload file from sandbox"
              className="p-1.5 rounded text-[#cccccc] hover:bg-[#37373d] cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => saveFile(activeTab.path)}
              disabled={activeTab.isSaving || !activeTab.isDirty}
              title="Save (Ctrl+S)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                activeTab.isDirty
                  ? 'bg-[#0e639c] hover:bg-[#1177bb] text-white'
                  : 'text-[#858585] bg-transparent cursor-default'
              }`}
            >
              <Save className="w-3 h-3" />
              Save
            </button>
          </div>
        )}
      </div>

      {/* Breadcrumbs */}
      {activeTab && (
        <div className="flex items-center justify-between px-3 h-6 bg-[#1e1e1e] border-b border-[#252526] text-[11px] text-[#858585] shrink-0">
          <div className="flex items-center gap-1 truncate">
            {activeTab.path.split('/').map((part, idx, arr) => (
              <span key={`${part}-${idx}`} className="flex items-center gap-1">
                {idx > 0 && <span className="text-[#555555]">&gt;</span>}
                <span className={idx === arr.length - 1 ? 'text-[#cccccc]' : ''}>
                  {part}
                </span>
              </span>
            ))}
          </div>
          <span className="uppercase text-[10px] tracking-wide text-[#858585] shrink-0">
            {language}
          </span>
        </div>
      )}

      {/* AI Conflict Banner when AI updated a dirty tab */}
      {activeTab && activeTab.aiPendingContent !== null && activeTab.aiPendingContent !== undefined && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#0e639c]/25 border-b border-[#007acc]/50 text-xs text-[#e4e4e4] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[#4fc1ff] shrink-0" />
            <span className="truncate">
              AI pipeline modified <code className="text-white">{activeTab.path}</code> while you had unsaved edits.
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => applyAiFileChange(activeTab.path)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-[11px] font-medium cursor-pointer"
            >
              <Check className="w-3 h-3" />
              Apply AI Version
            </button>
            <button
              type="button"
              onClick={() => discardAiFileChange(activeTab.path)}
              className="px-2 py-0.5 rounded bg-[#333333] hover:bg-[#444444] text-[#cccccc] text-[11px] cursor-pointer"
            >
              Keep Mine
            </button>
          </div>
        </div>
      )}

      {/* Editor Body */}
      <div className="relative flex-1 min-h-0">
        {!activeTab ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 text-[#858585]">
            <Code2 className="w-12 h-12 text-[#3c3c3c] mb-3" />
            <h2 className="text-sm font-medium text-[#cccccc] mb-1">
              Sandbox Cloud IDE
            </h2>
            <p className="text-xs max-w-sm leading-relaxed">
              Select a file from the Explorer to start editing, run commands in the integrated terminal, or ask the AI pipeline to generate features.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3 text-[11px]">
              <span className="px-2 py-1 rounded bg-[#252526] border border-[#333333]">
                Save File: <kbd className="text-[#cccccc] font-mono">Ctrl + S</kbd>
              </span>
              <span className="px-2 py-1 rounded bg-[#252526] border border-[#333333]">
                Sandbox: <span className="text-[#cccccc] font-mono">{sandboxId?.slice(0, 8)}</span>
              </span>
            </div>
          </div>
        ) : activeTab.loading ? (
          <div className="h-full flex items-center justify-center gap-2 text-xs text-[#9d9d9d]">
            <Loader2 className="w-4 h-4 animate-spin text-[#007acc]" />
            Loading {activeTab.path}...
          </div>
        ) : activeTab.isBinary ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-xs text-[#9d9d9d] px-4 text-center">
            <FileWarning className="w-8 h-8 text-[#858585]" />
            <p className="text-[#cccccc] font-medium">{activeTab.path}</p>
            <p>Binary or image file cannot be edited in Monaco Editor.</p>
          </div>
        ) : (
          <Editor
            key={`${sandboxId}:${activeTab.path}`}
            path={activeTab.path}
            language={language}
            value={activeTab.content}
            theme="vs-dark"
            onChange={(value) => updateTabContent(activeTab.path, value ?? '')}
            onMount={handleEditorMount}
            options={{
              fontSize: 13,
              lineHeight: 20,
              fontFamily: "'Cascadia Code', 'Fira Code', Consolas, 'Courier New', monospace",
              minimap: { enabled: true },
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              insertSpaces: true,
              wordWrap: 'off',
              smoothScrolling: true,
              cursorBlinking: 'smooth',
              renderWhitespace: 'selection',
              padding: { top: 10 },
            }}
          />
        )}
      </div>
    </div>
  );
}
