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

import { useState } from 'react';
import { handoverUrl, listEvents, transition } from './rest';
import { actionsFor, DEVICE_LABELS, formatTime, shortId, STATUS_LABELS, validateNote,
  type Action, type CurrentUser, type DeviceRequest, type DeviceRequestEvent, type DeviceStatus } from './workflow';
import { DeviceWorkflowStepper } from './DeviceWorkflowStepper';

const STATUS_STYLES: Record<DeviceStatus, string> = {
  pending: 'border-warning-edge bg-warning-tint text-warning',
  approved: 'border-primary-edge bg-primary-tint text-primary-text',
  preparing: 'border-primary-edge bg-primary-tint text-primary-text',
  handed_over: 'border-success-edge bg-success-tint text-success',
  rejected: 'border-danger-edge bg-danger-tint text-danger',
};

const STATUS_DOTS: Record<DeviceStatus, string> = {
  pending: 'bg-warning',
  approved: 'bg-primary',
  preparing: 'bg-primary animate-pulse',
  handed_over: 'bg-success',
  rejected: 'bg-danger',
};

export function RequestCard({ request, user, onChanged }: { request: DeviceRequest; user: CurrentUser;
  onChanged: (request: DeviceRequest) => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [events, setEvents] = useState<DeviceRequestEvent[] | null>(null);
  const actions = actionsFor(request, user);

  async function run(action: Action, reason?: string) {
    setBusy(true);
    setFailure(null);
    try {
      onChanged(await transition(request.id, action.to, reason));
      setRejecting(false);
      setNote('');
    } catch (error) {
      setFailure((error as Error).message);
      return;
    } finally {
      setBusy(false);
    }
    if (events) {
      try {
        setEvents(await listEvents(request.id));
      } catch {
        setEvents(null);
      }
    }
  }
  function choose(action: Action) {
    if (!action.needsNote) return void run(action);
    if (!rejecting) return setRejecting(true);
    const problem = validateNote(note);
    setNoteError(problem);
    if (!problem) void run(action, note);
  }
  async function download() {
    setBusy(true);
    setFailure(null);
    try {
      window.location.assign(await handoverUrl(request.id));
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function toggleHistory() {
    if (events) return setEvents(null);
    if (historyBusy) return;
    setHistoryBusy(true);
    setFailure(null);
    try {
      setEvents(await listEvents(request.id));
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setHistoryBusy(false);
    }
  }

  return (
    <article aria-label={`Đề nghị ${shortId(request.id)}`} className="dx-card dx-card-hover rounded-lg p-4 sm:p-5 relative">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-content">{DEVICE_LABELS[request.device_type]} × {request.quantity}</h3>
          <p className="text-xs text-muted mt-0.5">
            Mã {shortId(request.id)} · gửi {formatTime(request.created_at)} · đơn vị {request.department}
          </p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[request.status]}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOTS[request.status]}`} aria-hidden="true" />
          {STATUS_LABELS[request.status]}
        </span>
      </div>
      <p className="mt-2.5 whitespace-pre-wrap break-words text-sm text-content leading-relaxed">{request.reason}</p>
      <DeviceWorkflowStepper request={request} />

      {rejecting && (
        <div className="mt-3 rounded-md border border-edge bg-surface-warm/40 p-3">
          <label htmlFor={`note-${request.id}`} className="text-sm font-medium text-content">Lý do từ chối</label>
          <textarea id={`note-${request.id}`} rows={2} maxLength={2000} value={note} onChange={event => setNote(event.target.value)}
            aria-invalid={!!noteError} aria-describedby={noteError ? `note-error-${request.id}` : undefined}
            placeholder="Nhập lý do từ chối (tối thiểu 5 ký tự)…"
            className="mt-1.5 w-full rounded-md border border-edge bg-surface px-3 py-2 text-sm text-content focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all " />
          {noteError && <p id={`note-error-${request.id}`} className="mt-1 text-xs text-danger">{noteError}</p>}
        </div>
      )}
      {failure && <p role="alert" className="mt-3 rounded-md border border-danger-edge bg-danger-tint p-2 text-sm text-danger">{failure}</p>}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {actions.filter(action => !rejecting || action.needsNote).map(action => (
          <button key={action.to} type="button" disabled={busy} onClick={() => choose(action)}
            className={action.to === 'rejected'
              ? 'rounded-md border border-danger-edge bg-surface px-3.5 py-1.5 text-xs font-semibold text-danger hover:bg-danger-tint disabled:opacity-60 transition-all '
              : 'rounded-md bg-primary px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover active:bg-primary-active disabled:opacity-60 transition-all '}>
            {rejecting && action.needsNote ? 'Xác nhận từ chối' : action.label}
          </button>
        ))}
        {rejecting && (
          <button type="button" onClick={() => { setRejecting(false); setNoteError(null); }}
            className="rounded-md border border-edge bg-surface px-3 py-1.5 text-xs font-medium hover:bg-surface-warm transition-all ">Hủy</button>
        )}
        {request.status === 'handed_over' && (request.requester_id === user.id || request.decided_by === user.id || user.roles.includes('Agent')) && (
          <button type="button" disabled={busy} onClick={() => void download()}
            className="rounded-md border border-primary-edge bg-primary-tint px-3.5 py-1.5 text-xs font-semibold text-primary-text hover:bg-surface disabled:opacity-60 transition-all ">
            Tải biên bản (PDF)
          </button>
        )}
        <button type="button" disabled={historyBusy} onClick={() => void toggleHistory()} aria-expanded={!!events}
          className="rounded-md border border-edge bg-surface px-3 py-1.5 text-xs font-medium hover:bg-surface-warm disabled:opacity-60 transition-all ">
          {events ? 'Ẩn lịch sử' : historyBusy ? 'Đang tải…' : 'Lịch sử'}
        </button>
      </div>
      {events && (
        <ul className="mt-3.5 grid gap-1.5 border-t border-edge pt-3 text-xs text-muted" aria-label="Lịch sử xử lý">
          {events.map(event => (
            <li key={event.id} className="rounded-md border border-edge-subtle bg-surface-warm/40 px-3 py-1.5">
              {formatTime(event.created_at)} - {event.from_status ? STATUS_LABELS[event.to_status] : 'Gửi đề nghị'} -{' '}
              {event.actor_type === 'user' ? event.actor_name || 'Người dùng' : 'Hệ thống'}
              {event.note ? ` - ${event.note}` : ''}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
