import { create } from 'zustand';

let nextToastId = 1;

export const useToastStore = create((set) => ({
  toasts: [],

  addToast: ({ type = 'info', title, message, duration = 4500, actionLabel, onAction }) => {
    const id = `toast-${nextToastId++}`;
    set((state) => ({
      toasts: [
        ...state.toasts.slice(-4),
        { id, type, title, message, actionLabel, onAction },
      ],
    }));

    if (duration > 0) {
      setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        }));
      }, duration);
    }

    return id;
  },

  removeToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
}));
