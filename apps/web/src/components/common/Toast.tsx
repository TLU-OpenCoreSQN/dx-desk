// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../../contexts/ToastContext';

export interface ToastItemProps {
  toast: ToastMessage;
  onDismiss: (id: string) => void;
}

export const ToastItem: React.FC<ToastItemProps> = ({ toast, onDismiss }) => {
  const { id, type, title, message, duration = 4500 } = toast;
  const [isPaused, setIsPaused] = useState(false);
  const remainingTimeRef = useRef<number>(duration);
  const startTimeRef = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (duration <= 0) return;

    if (!isPaused) {
      startTimeRef.current = Date.now();
      timerRef.current = window.setTimeout(() => {
        onDismiss(id);
      }, remainingTimeRef.current);
    } else {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        const elapsed = Date.now() - startTimeRef.current;
        remainingTimeRef.current = Math.max(0, remainingTimeRef.current - elapsed);
      }
    }

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [id, duration, isPaused, onDismiss]);

  const handleMouseEnter = () => setIsPaused(true);
  const handleMouseLeave = () => setIsPaused(false);

  const isAlert = type === 'error' || type === 'warning';
  const role = isAlert ? 'alert' : 'status';
  const ariaLive = isAlert ? 'assertive' : 'polite';

  const typeConfig = {
    success: {
      icon: <CheckCircle2 className="h-5 w-5 text-status-success shrink-0" aria-hidden="true" />,
      border: 'border-status-success-border',
      bg: 'bg-surface',
    },
    error: {
      icon: <AlertCircle className="h-5 w-5 text-status-danger shrink-0" aria-hidden="true" />,
      border: 'border-status-danger-border',
      bg: 'bg-surface',
    },
    warning: {
      icon: <AlertTriangle className="h-5 w-5 text-status-warning shrink-0" aria-hidden="true" />,
      border: 'border-status-warning-border',
      bg: 'bg-surface',
    },
    info: {
      icon: <Info className="h-5 w-5 text-status-info shrink-0" aria-hidden="true" />,
      border: 'border-status-info-border',
      bg: 'bg-surface',
    },
  }[type];

  return (
    <div
      role={role}
      aria-live={ariaLive}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`pointer-events-auto relative flex w-full items-start gap-3 rounded-lg border ${typeConfig.border} ${typeConfig.bg} p-3.5 shadow-overlay`}
      data-testid={`toast-${id}`}
    >
      <div className="pt-0.5">{typeConfig.icon}</div>
      <div className="flex-1 space-y-0.5 min-w-0">
        {title && (
          <p className="text-sm font-semibold text-content leading-snug">
            {title}
          </p>
        )}
        <p className="text-[0.8125rem] text-content-muted leading-relaxed break-words">
          {message}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onDismiss(id)}
        aria-label="Đóng thông báo"
        className="rounded-md p-1.5 text-content-muted hover:bg-surface-muted hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors shrink-0"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};

export interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      data-testid="toast-container"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

export const Toast = ToastContainer;
export default Toast;
