import {AlertCircle, CheckCircle2, Info, X} from 'lucide-react';
import React from 'react';
import type {ToastMessage} from '../types/storage';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({toasts, onDismiss}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success';
        const isError = toast.type === 'error';
        return (
          <div
            key={toast.id}
            className="pointer-events-auto bg-white border border-[#E2E8F0] rounded-xl shadow-md p-4 flex items-start gap-3"
          >
            <div
              className={`mt-0.5 shrink-0 ${
                isSuccess
                  ? 'text-emerald-600'
                  : isError
                    ? 'text-red-600'
                    : 'text-[#2563EB]'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 size={18} />
              ) : isError ? (
                <AlertCircle size={18} />
              ) : (
                <Info size={18} />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#172554]">{toast.title}</p>
              {toast.description ? (
                <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{toast.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1 rounded-md text-[#64748B] hover:text-[#172554] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
