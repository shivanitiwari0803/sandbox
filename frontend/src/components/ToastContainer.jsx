import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useToastStore } from '../store/useToastStore';

const STYLES = {
  success: {
    border: 'border-l-emerald-500',
    icon: CheckCircle2,
    iconColor: 'text-emerald-400',
  },
  error: {
    border: 'border-l-red-500',
    icon: AlertCircle,
    iconColor: 'text-red-400',
  },
  warning: {
    border: 'border-l-amber-500',
    icon: AlertTriangle,
    iconColor: 'text-amber-400',
  },
  info: {
    border: 'border-l-[#007acc]',
    icon: Info,
    iconColor: 'text-sky-400',
  },
};

export default function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const removeToast = useToastStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-8 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const meta = STYLES[toast.type] || STYLES.info;
        const Icon = meta.icon;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded bg-[#252526] border border-[#3c3c3c] border-l-4 ${meta.border} px-3 py-2.5 shadow-xl text-xs text-[#cccccc]`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.iconColor}`} />
            <div className="flex-1 min-w-0">
              {toast.title && (
                <div className="font-semibold text-[#e4e4e4] truncate">{toast.title}</div>
              )}
              {toast.message && (
                <div className="text-[#a6a6a6] mt-0.5 break-words">{toast.message}</div>
              )}
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction();
                    removeToast(toast.id);
                  }}
                  className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white font-medium transition-colors cursor-pointer"
                >
                  {toast.actionLabel}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="text-[#858585] hover:text-[#e4e4e4] p-0.5 rounded cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
