// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { ToastContext } from '../../contexts/ToastContext';
import {
  AppNotification, listNotifications, markAllRead, markRead, notificationLink, timeAgo, unreadCount,
} from '../../modules/core/notificationsApi';

const POLL_MS = 45_000;

/** Chuông thông báo ở Header: số chưa đọc, danh sách thả xuống, toast khi có thông báo mới. */
export const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const toast = useContext(ToastContext);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [failed, setFailed] = useState(false);
  const known = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const refreshCount = useCallback(async (signal?: AbortSignal) => {
    try {
      const next = await unreadCount(signal);
      // Chỉ báo toast khi số chưa đọc tăng so với lần đo trước, không báo ở lần tải đầu tiên.
      if (known.current !== null && next > known.current) {
        toast?.showToast({ type: 'info', title: 'Thông báo mới', message: `Bạn có ${next} thông báo chưa đọc.` });
      }
      known.current = next;
      setCount(next);
    } catch { /* lỗi mạng tạm thời: giữ số cũ, lần sau thử lại */ }
  }, [toast]);

  useEffect(() => {
    const controller = new AbortController();
    void refreshCount(controller.signal);
    const timer = window.setInterval(() => { if (!document.hidden) void refreshCount(); }, POLL_MS);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [refreshCount]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setFailed(false);
    listNotifications({ limit: 8 }).then(page => { if (alive) setItems(page.data); }).catch(() => { if (alive) setFailed(true); });
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    const onClick = (event: MouseEvent) => { if (root.current && !root.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => { alive = false; document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
  }, [open]);

  const openItem = async (item: AppNotification) => {
    setOpen(false);
    if (!item.read) {
      setItems(list => list.map(x => x.id === item.id ? { ...x, read: true } : x));
      known.current = Math.max(0, (known.current ?? 1) - 1);
      setCount(c => Math.max(0, c - 1));
      try { await markRead(item.id); } catch { void refreshCount(); }
    }
    navigate(notificationLink(item));
  };
  const readAll = async () => {
    setItems(list => list.map(x => ({ ...x, read: true })));
    known.current = 0; setCount(0);
    try { await markAllRead(); } catch { void refreshCount(); }
  };

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={count > 0 ? `Thông báo, ${count} chưa đọc` : 'Thông báo'}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-edge bg-surface text-content-muted hover:text-content"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[1.1rem] rounded-full bg-status-danger-solid px-1 text-center text-[10px] font-semibold leading-[1.1rem] text-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Danh sách thông báo" className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-lg border border-edge bg-surface shadow-overlay">
          <div className="flex items-center justify-between border-b border-edge px-3 py-2">
            <span className="text-sm font-semibold text-content">Thông báo</span>
            <button type="button" className="text-xs text-primary-text hover:underline disabled:opacity-50" disabled={count === 0} onClick={() => void readAll()}>
              Đánh dấu đã đọc hết
            </button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {failed && <li className="p-4 text-center text-sm text-status-danger">Không tải được thông báo.</li>}
            {!failed && items.length === 0 && <li className="p-4 text-center text-sm text-content-muted">Chưa có thông báo nào.</li>}
            {items.map(item => (
              <li key={item.id}>
                <button type="button" onClick={() => void openItem(item)}
                  className={`flex w-full items-start gap-2 border-b border-edge-subtle px-3 py-2.5 text-left hover:bg-surface-muted ${item.read ? '' : 'bg-primary-tint'}`}>
                  <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.read ? 'border border-edge' : 'bg-primary-solid'}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${item.read ? 'text-content-muted' : 'font-medium text-content'}`}>{item.title}</span>
                    {item.subject && <span className="block truncate text-xs text-content-muted">{item.subject}</span>}
                    <span className="block text-xs text-content-subtle">{timeAgo(item.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link to="/thong-bao" onClick={() => setOpen(false)} className="block border-t border-edge px-3 py-2 text-center text-sm text-primary-text hover:bg-surface-muted">
            Xem tất cả thông báo
          </Link>
        </div>
      )}
    </div>
  );
};
