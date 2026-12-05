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

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { decideDeviceRequest, getDeviceApprovals, ApiClientError } from '../../../services/api';
import type { DeviceRequest } from '../../../types/api';
import { useAuth } from '../../../contexts/AuthContext';
import { Button } from '../../../components/common/Button';
import { Modal } from '../../../components/common/Modal';
import { fieldClass } from '../../../components/common/FormField';
import { ErrorMessage } from '../../../components/common/ErrorMessage';
import { LoadingSpinner } from '../../../components/common/LoadingSpinner';
import { AccessNotice } from '../../../components/common/AccessNotice';
import { FilterBar, FilterField, DEVICE_TYPE_FILTER_OPTIONS, withAll } from '../../../components/common/FilterBar';
import { useDebounced, useUrlFilters } from '../../../lib/useUrlFilters';

const LABELS: Record<string,string> = {laptop:'Laptop',monitor:'Màn hình',keyboard:'Bàn phím',mouse:'Chuột',other:'Thiết bị khác'};
const PAGE_SIZE = 25;
export function DeviceApprovalsView() {
  const { roles } = useAuth();
  const allowed = roles.includes('Manager');
  const [params,setParams] = useSearchParams();
  const page = Math.max(1,Number.parseInt(params.get('device_page') || '1',10) || 1);
  const filterState = useUrlFilters(['dq', 'dtype', 'dfrom', 'dto'], ['device_page']);
  const debouncedQ = useDebounced(filterState.values.dq.trim(), 300);
  const filterKey = [debouncedQ, filterState.values.dtype, filterState.values.dfrom, filterState.values.dto].join('|');
  const filtersActive = Object.values(filterState.values).some(Boolean);
  const [items,setItems] = useState<DeviceRequest[]>([]), [total,setTotal] = useState(0);
  const [loading,setLoading] = useState(true), [error,setError] = useState<unknown>(null);
  const [decision,setDecision] = useState<{item:DeviceRequest;to:'approved'|'rejected'}|null>(null);
  const [note,setNote] = useState(''), [busy,setBusy] = useState(false), [notice,setNotice] = useState('');
  const [mutationError,setMutationError] = useState<unknown>(null);
  const revision = useRef(0), lock = useRef(false);
  const load = useCallback(async () => {
    if (!allowed) return;
    const current = ++revision.current; setLoading(true); setError(null);
    try { const f = filterState.values; const result = await getDeviceApprovals(PAGE_SIZE,(page-1)*PAGE_SIZE,{q:debouncedQ,device_type:f.dtype,created_from:f.dfrom,created_to:f.dto});
      if (current === revision.current) {setItems(result.data);setTotal(result.total ?? result.data.length);}
    } catch(e) {if(current === revision.current) setError(e);}
    finally {if(current === revision.current) setLoading(false);}
  },[allowed,page,filterKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {void load(); return () => {revision.current++;};},[load]);
  if (!allowed) return <AccessNotice message="Chỉ quản lý được phê duyệt yêu cầu thiết bị." />;
  const move = (value:number) => setParams(previous => {const next=new URLSearchParams(previous);next.set('device_page',String(value));return next;});
  const submit = async () => {
    if (!decision || lock.current || (decision.to === 'rejected' && note.trim().length < 5)) return;
    lock.current=true;setBusy(true);setMutationError(null);setNotice('');
    try {
      await decideDeviceRequest(decision.item.id,decision.to,note);
      setNotice(decision.to === 'approved' ? 'Đã duyệt yêu cầu thiết bị.' : 'Đã từ chối yêu cầu thiết bị.');
      setDecision(null);await load();
    } catch(e) {setMutationError(e);if(e instanceof ApiClientError && e.statusCode === 409) {setDecision(null);await load();}}
    finally {lock.current=false;setBusy(false);}
  };
  return <section className="space-y-3" aria-label="Phê duyệt yêu cầu thiết bị">
    <header className="flex flex-wrap items-center justify-between gap-3 border-t border-edge pt-4"><div><h2 className="dx-section-title">Yêu cầu cấp thiết bị chờ duyệt</h2>
      <p className="mt-0.5 text-xs sm:text-sm text-content-muted">Yêu cầu thuộc đơn vị của bạn; không bao gồm yêu cầu do bạn tự gửi.</p></div>
      <Button variant="secondary" size="sm" disabled={loading} leftIcon={<RefreshCw size={15}/>} onClick={() => void load()}>Làm mới thiết bị</Button></header>
    <FilterBar ariaLabel="Bộ lọc yêu cầu thiết bị chờ duyệt" fields={[
      { key: 'dq', kind: 'search', label: 'Tìm kiếm', ariaLabel: 'Tìm yêu cầu thiết bị chờ duyệt', placeholder: 'Tìm lý do, tên thiết bị, mã hoặc người gửi…' },
      { key: 'dtype', kind: 'select', label: 'Loại thiết bị', options: withAll('Tất cả loại', DEVICE_TYPE_FILTER_OPTIONS) },
      { key: 'dfrom', kind: 'date', label: 'Gửi từ ngày' },
      { key: 'dto', kind: 'date', label: 'Gửi đến ngày' },
    ] as FilterField[]} values={filterState.values} onChange={filterState.set} onReset={() => filterState.reset()} />
    {notice && <p role="status" className="rounded-md bg-status-success-bg p-3 text-sm text-status-success">{notice}</p>}
    {!!mutationError && !decision && <ErrorMessage error={mutationError} />}
    {loading ? <LoadingSpinner label="Đang tải yêu cầu thiết bị chờ duyệt…"/> : error ? <ErrorMessage error={error} onRetry={() => void load()}/> : <>
      <p className="text-[0.8125rem] text-content-muted">{total} yêu cầu chờ duyệt · Trang {page}/{Math.max(1,Math.ceil(total/PAGE_SIZE))}</p>
      {items.length === 0 && <p className="rounded-lg border border-edge bg-surface p-5 text-sm text-content-muted">{filtersActive ? 'Không có yêu cầu thiết bị nào khớp bộ lọc.' : 'Không có yêu cầu thiết bị chờ duyệt.'}</p>}
      <div className={`grid gap-3 ${items.length > 1 ? 'xl:grid-cols-2' : 'grid-cols-1'}`}>
      {items.map(item => <article key={item.id} className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-edge bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge-subtle pb-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="font-semibold text-content">{LABELS[item.device_type]}{item.device_name ? `: ${item.device_name}` : ''} × {item.quantity}</h3>
            <span className="font-mono text-xs text-content-muted">#{item.id.slice(0,8)}</span>
          </div>
          <span className="rounded-sm bg-surface-muted px-2 py-0.5 text-xs font-medium text-content-muted">{item.department}</span>
        </div>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-content">{item.reason}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-content-muted">Người gửi: <strong className="font-medium text-content">{item.requester_name || 'Nhân viên của đơn vị'}</strong> · {new Date(item.created_at).toLocaleString('vi-VN')}</p>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => {setDecision({item,to:'approved'});setNote('');setMutationError(null);}}>Duyệt yêu cầu</Button>
            <Button size="sm" disabled={busy} variant="secondary" onClick={() => {setDecision({item,to:'rejected'});setNote('');setMutationError(null);}}>Từ chối</Button>
          </div>
        </div>
      </article>)}
      </div>
      {(page>1 || page*PAGE_SIZE<total) && <nav aria-label="Phân trang yêu cầu thiết bị chờ duyệt" className="flex gap-3">
        <Button variant="secondary" disabled={page===1} onClick={() => move(page-1)}>Trang trước</Button>
        <Button variant="secondary" disabled={page*PAGE_SIZE>=total} onClick={() => move(page+1)}>Trang sau</Button></nav>}
    </>}
    <Modal isOpen={!!decision} onClose={() => {if(!busy) setDecision(null);}} closeOnBackdropClick={false}
      title={decision?.to === 'rejected' ? 'Từ chối yêu cầu thiết bị' : 'Duyệt yêu cầu thiết bị'}
      footer={<><Button variant="secondary" disabled={busy} onClick={() => setDecision(null)}>Hủy</Button>
        <Button isLoading={busy} disabled={decision?.to === 'rejected' && note.trim().length<5} onClick={() => void submit()}>Xác nhận quyết định</Button></>}>
      {decision && <div className="space-y-3"><p className="text-sm">{LABELS[decision.item.device_type]}{decision.item.device_name ? `: ${decision.item.device_name}` : ''} × {decision.item.quantity} · #{decision.item.id.slice(0,8)}</p>
        <p className="whitespace-pre-wrap text-sm">{decision.item.reason}</p>
        <label className="block text-sm font-medium">Lý do / ghi chú{decision.to === 'rejected' && ' (tối thiểu 5 ký tự)'}
          <textarea maxLength={2000} className={`${fieldClass(false)} mt-1 block min-h-24 w-full`} value={note} onChange={e => setNote(e.target.value)} disabled={busy}/></label>
        {!!mutationError && <ErrorMessage error={mutationError}/>}</div>}
    </Modal>
  </section>;
}
