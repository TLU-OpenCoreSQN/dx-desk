// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import {
  AppNotification, GROUP_LABELS, NotificationGroup, listNotifications, markAllRead, markRead, notificationLink, timeAgo,
} from '../notificationsApi';

const PAGE = 20;

export function NotificationsPage() {
  const navigate = useNavigate();
  const [group, setGroup] = useState<NotificationGroup | ''>('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const page = await listNotifications({ unread: unreadOnly, group: group || undefined, limit: PAGE, offset });
      setItems(page.data); setTotal(page.total);
    } catch { setError('Không tải được thông báo.'); } finally { setLoading(false); }
  }, [group, unreadOnly, offset]);
  useEffect(() => { void load(); }, [load]);

  const open = async (item: AppNotification) => {
    if (!item.read) { try { await markRead(item.id); } catch { /* vẫn chuyển trang */ } }
    navigate(notificationLink(item));
  };
  const readAll = async () => { try { await markAllRead(); await load(); } catch { setError('Không đánh dấu được đã đọc.'); } };

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-semibold text-content">Thông báo</h1>
          <p className="text-sm text-content-muted">Thông báo trong 30 ngày gần đây.</p></div>
        <Button variant="secondary" size="sm" onClick={() => void readAll()}>Đánh dấu đã đọc hết</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Lọc loại thông báo" value={group} onChange={e => { setGroup(e.target.value as NotificationGroup | ''); setOffset(0); }}
          className="rounded-md border border-edge bg-surface px-2 py-1.5 text-sm">
          <option value="">Tất cả loại</option>
          {(Object.keys(GROUP_LABELS) as NotificationGroup[]).map(key => <option key={key} value={key}>{GROUP_LABELS[key]}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-content">
          <input type="checkbox" checked={unreadOnly} onChange={e => { setUnreadOnly(e.target.checked); setOffset(0); }} /> Chỉ chưa đọc
        </label>
      </div>
      {error && <p role="alert" className="rounded-md bg-status-danger-bg p-3 text-sm text-status-danger">{error}</p>}
      <ul className="overflow-hidden rounded-lg border border-edge bg-surface">
        {!loading && !error && items.length === 0 && <li className="p-6 text-center text-sm text-content-muted">Không có thông báo phù hợp.</li>}
        {items.map(item => (
          <li key={item.id}>
            <button type="button" onClick={() => void open(item)}
              className={`flex w-full items-start gap-3 border-b border-edge-subtle px-4 py-3 text-left hover:bg-surface-muted ${item.read ? '' : 'bg-primary-tint'}`}>
              <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.read ? 'border border-edge' : 'bg-primary-solid'}`} />
              <span className="min-w-0 flex-1">
                <span className={`block text-sm ${item.read ? 'text-content-muted' : 'font-medium text-content'}`}>{item.title}</span>
                {item.subject && <span className="block truncate text-xs text-content-muted">{item.subject}</span>}
              </span>
              <span className="shrink-0 text-xs text-content-subtle">{timeAgo(item.created_at)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between text-sm text-content-muted">
        <span>{total === 0 ? '0 thông báo' : `${offset + 1}–${Math.min(offset + PAGE, total)} / ${total}`}</span>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Trước</Button>
          <Button size="sm" variant="secondary" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Sau</Button>
        </div>
      </div>
    </div>
  );
}
