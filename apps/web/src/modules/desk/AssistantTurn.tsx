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

import Markdown from 'react-markdown';
import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Pencil, ExternalLink, LoaderCircle, Pause, Play, Bot, Volume2, VolumeX } from 'lucide-react';
import { Alert } from '../../components/common/Alert';
import { Button } from '../../components/common/Button';
import type { AssistantTurn as Turn, WikiSource,AgentMode } from './assistantApi';
import type { PlaybackPhase } from './useAssistantVoice';
import { isTicketStatus, statusLabel } from '../../lib/ticketWorkflow';
import { AssistantLink, isDeskPath, remarkDeskLinks } from './assistantLinks';
import {actionText,turnActions,visibleAnswer,visiblePlan} from './assistantText';

function displayField(key: string, value: string) {
  if(key==='device_type')return ({laptop:'Máy tính xách tay',monitor:'Màn hình',keyboard:'Bàn phím',mouse:'Chuột',other:'Thiết bị khác'} as Record<string,string>)[value]??value;
  if(key==='fields'){
    try{return Object.values(JSON.parse(value) as Record<string,unknown>).filter(item=>typeof item==='string').join(' · ');}catch{return 'Cần kiểm tra lại thông tin bổ sung.';}
  }
  if (!['to','expected_status'].includes(key)) return value;
  if (isTicketStatus(value)) return statusLabel(value);
  return ({pending:'Chờ duyệt',approved:'Đã duyệt',rejected:'Đã từ chối',preparing:'Đang chuẩn bị',handed_over:'Đã bàn giao'} as Record<string,string>)[value] ?? value;
}

const fieldLabels: Record<string, string> = {
  device_type:'Loại thiết bị',device_name:'Tên thiết bị',quantity:'Số lượng',reason:'Lý do đề nghị',
  category: 'Danh mục',
  title: 'Tiêu đề',
  description: 'Nội dung',
  id: 'Mã phiếu / đề nghị',
  message: 'Phản hồi sẽ gửi',
  to: 'Trạng thái mới',
  note: 'Lý do / ghi chú',
  resolution_note: 'Kết quả khắc phục',
  assignee_id: 'Kỹ thuật viên được phân công',
  expected_status: 'Trạng thái đã kiểm tra',
};
function safeSource(source: WikiSource) {
  try {
    const url = new URL(source.url);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const AssistantTurn = memo(function AssistantTurn({
  turn,
  busy,
  onDecide,
  onRead,
  speechSupported = false,
  playbackPhase = 'idle',
  onToggleRead,
  onStopRead,
  onEdit,
  currentMode,
}: {
  turn: Turn;
  busy: boolean;
  onDecide: (turn: Turn, approve: boolean) => void;
  onRead?: (turn: Turn) => void;
  speechSupported?: boolean;
  playbackPhase?: PlaybackPhase;
  onToggleRead?: () => void;
  onStopRead?: () => void;
  onEdit?: (turn:Turn)=>void;
  currentMode?:AgentMode;
}) {
  const answer=visibleAnswer(turn);
  const plan=visiblePlan(turn);
  const applied=turnActions(turn).filter(action=>action.status==='applied');
  const [copied,setCopied]=useState<'question'|'answer'|null>(null);
  const [copyError,setCopyError]=useState('');
  async function copy(kind:'question'|'answer'){
    try{await navigator.clipboard.writeText(kind==='question'?turn.question:answer);setCopied(kind);setCopyError('');}
    catch{setCopyError('Chưa sao chép được. Bạn có thể chọn nội dung và sao chép thủ công.');}
  }
  const sentAt=new Date(turn.created_at);
  const actionButton='inline-flex h-11 w-11 items-center lg:h-8 lg:w-8 justify-center rounded-md text-content-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40';
  const proposal = turn.metadata.proposal;
  const expired = proposal?.expires_at && Date.parse(proposal.expires_at) <= Date.now();
  const pending = proposal && (!proposal.status || proposal.status === 'pending') && !expired;
  const previousModePreview=currentMode==='autonomous'&&pending&&proposal.agent_mode!=='autonomous';
  const result = proposal?.result;
  const sources = (turn.metadata.sources ?? []).filter(safeSource);
  return (
    <li className="space-y-4 py-4 sm:py-5">
      <div className="ml-auto max-w-[92%] rounded-lg rounded-tr-md bg-primary-tint px-3.5 py-2.5 sm:max-w-[80%]">
        <h2 className="sr-only">{turn.question}</h2>
        <p className="whitespace-pre-wrap break-words text-sm leading-6">{turn.question}</p>
        <div className="mt-2 flex items-center justify-end gap-1">
          {!Number.isNaN(sentAt.getTime())&&<time dateTime={turn.created_at} className="mr-1 text-xs text-content-muted">{sentAt.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</time>}
          <button type="button" aria-label="Sao chép tin nhắn" title="Sao chép tin nhắn" className={actionButton} onClick={()=>void copy('question')}>
            {copied==='question'?<Check size={14}/>:<Copy size={14}/>}</button>
          {onEdit&&<button type="button" aria-label="Sửa và gửi lại tin nhắn" title="Sửa và gửi lại tin nhắn" disabled={busy} className={actionButton} onClick={()=>onEdit(turn)}><Pencil size={14}/></button>}
        </div>
      </div>
      <div className="flex min-w-0 gap-3">
        <span
          className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-white"
          aria-hidden="true"
        >
          <Bot size={15} />
        </span>
        <div className="min-w-0 flex-1 space-y-2.5 text-sm">
          <p className="font-semibold">Trợ lý AI</p>
          {(turn.metadata.input_question||turn.metadata.work?.status==='needs_input')&&<p role="status" className="font-medium text-primary-ink">Cần bổ sung thông tin</p>}
          {plan.length>0&&<details className="rounded-lg border border-edge p-3" open={turn.status==='pending'||plan.some(step=>step.status!=='complete')}>
            <summary className="cursor-pointer font-medium">Tiến độ: {plan.filter(step=>step.status==='complete').length}/{plan.length} việc đã hoàn tất</summary>
            <ul aria-label="Kế hoạch công việc" className="mt-2 space-y-2 text-content-muted">{plan.map((step,index)=><li key={index}>
              {step.status==='complete'?'Đã xong':step.status==='blocked'?'Chưa xử lý được':'Đang chờ'} · {step.goal}{step.reason?' — '+step.reason:''}
            </li>)}</ul>
          </details>}
          {answer && (
            <div className="assistant-response overflow-x-auto break-words leading-6">
              <Markdown
                disallowedElements={['img']}
                remarkPlugins={[remarkGfm,remarkDeskLinks]}
                components={{
                  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                  ol: ({ children }) => <ol className="mb-3 list-decimal space-y-2 pl-5">{children}</ol>,
                  ul: ({ children }) => <ul className="mb-3 list-disc space-y-2 pl-5">{children}</ul>,
                  h1: ({ children }) => <h3 className="mb-3 text-lg font-semibold">{children}</h3>,
                  h2: ({ children }) => <h3 className="mb-3 text-base font-semibold">{children}</h3>,
                  h3: ({ children }) => <h3 className="mb-2 font-semibold">{children}</h3>,
                  a: ({ children, href }) => <AssistantLink href={href??''}>{children}</AssistantLink>,
                  pre: ({ children }) => (
                    <pre className="my-3 overflow-x-auto rounded-lg border border-edge bg-surface-muted p-4 text-xs">
                      {children}
                    </pre>
                  ),
                  code: ({ children }) => isDeskPath(String(children))?<AssistantLink href={String(children)}>{children}</AssistantLink>:<code className="rounded-sm bg-surface-muted px-1 font-mono text-[0.9em]">{children}</code>,
                  table: ({ children }) => (
                    <table className="my-3 w-full border-collapse text-left text-xs">{children}</table>
                  ),
                  th: ({ children }) => (
                    <th className="border border-edge bg-surface-muted p-2">{children}</th>
                  ),
                  td: ({ children }) => <td className="border border-edge p-2">{children}</td>,
                }}
              >
                {answer}
              </Markdown>
            </div>
          )}
          {turn.status === 'pending' && !turn.answer && (
            <p role="status" aria-label="Thinking" className="inline-flex items-center gap-2 text-content-muted">
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />Thinking<span className="animate-pulse" aria-hidden="true">…</span>
            </p>
          )}
          {turn.status !== 'pending' && (Boolean(turn.answer) || sources.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {turn.answer && (
                <button type="button" aria-label="Sao chép câu trả lời" title="Sao chép câu trả lời" className={actionButton} onClick={() => void copy('answer')}>
                  {copied === 'answer' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              )}
              {speechSupported && onRead && turn.answer && (
                playbackPhase === 'idle' ? (
                  <button type="button" disabled={busy} aria-label="Đọc câu trả lời" onClick={() => onRead({ ...turn, answer })}
                    className="inline-flex min-h-11 lg:min-h-8 items-center gap-1.5 rounded-md border border-edge bg-surface px-2.5 text-xs text-content-muted hover:bg-state-hover hover:text-content disabled:opacity-40">
                    <Volume2 size={14} aria-hidden="true" />Nghe câu trả lời
                  </button>
                ) : (
                  <>
                    <button type="button" aria-label={playbackPhase === 'paused' ? 'Tiếp tục đọc câu trả lời' : 'Tạm dừng đọc câu trả lời'} onClick={onToggleRead}
                      className="inline-flex min-h-11 lg:min-h-8 items-center gap-1.5 rounded-md border border-edge bg-surface px-2.5 text-xs">
                      {playbackPhase === 'paused' ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
                      {playbackPhase === 'paused' ? 'Tiếp tục đọc' : 'Tạm dừng đọc'}
                    </button>
                    <button type="button" aria-label="Dừng đọc câu trả lời" onClick={onStopRead}
                      className="inline-flex min-h-11 lg:min-h-8 items-center gap-1.5 rounded-md border border-edge bg-surface px-2.5 text-xs">
                      <VolumeX size={14} aria-hidden="true" />Dừng đọc
                    </button>
                  </>
                )
              )}
              {sources.length > 0 && (
                <ul aria-label="Bài Wiki tham chiếu" className="flex flex-wrap items-center gap-1.5">
                  {sources.map((source) => (
                    <li key={source.url}>
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-edge bg-surface-muted px-2.5 text-xs font-medium text-primary-ink hover:bg-state-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:min-h-8"
                      >
                        {source.title}
                        <ExternalLink size={12} aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <span role="status" className="sr-only">{copied?'Đã sao chép '+(copied==='question'?'tin nhắn.':'câu trả lời.'):''}</span>
          {copyError&&<p role="alert" className="text-xs text-status-danger">{copyError}</p>}
          {applied.length>0&&<section aria-label="Hành động Agent đã thực hiện" className="space-y-2.5 rounded-lg border border-edge bg-background p-3.5">
            <ul className="space-y-2">{applied.map(action=><li key={action.id}>
              <p>{actionText(action)}</p>
              {action.fields.message&&<p className="mt-1 whitespace-pre-wrap text-content-muted">Phản hồi đã gửi: {action.fields.message}</p>}
            </li>)}</ul>
          </section>}
          {proposal && pending && proposal.execution!=='automatic' && (
            <section
              aria-label={pending?'Hành động cần xác nhận':'Hành động Agent đã thực hiện'}
              className="space-y-3 rounded-lg border border-edge bg-background p-3.5"
            >
              <h3 className="text-sm font-semibold">{proposal.label}</h3>
              {previousModePreview&&<p className="text-xs leading-relaxed text-content-muted">Đề xuất này được tạo trước khi bật Toàn quyền và chưa được thực hiện. Gửi yêu cầu làm tiếp để Agent đọc lại dữ liệu và xử lý theo chế độ mới.</p>}
              <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                {Object.entries(proposal.fields).filter(([key, value]) => key!=='expected_version' && value.trim()).map(([key, value]) => {
                  const wide = ['description', 'message', 'reason', 'note', 'resolution_note', 'fields'].includes(key) || value.length > 50;
                  return (
                    <div key={key} className={wide ? 'sm:col-span-2' : 'min-w-0'}>
                      <dt className="text-xs font-medium text-content-muted">{fieldLabels[key] ?? 'Thông tin bổ sung'}</dt>
                      <dd className="mt-0.5 whitespace-pre-wrap break-words text-[0.8125rem] font-medium text-content">{displayField(key,value)}</dd>
                    </div>
                  );
                })}
              </dl>
              {pending && !previousModePreview && <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" disabled={busy} onClick={() => onDecide(turn, true)}>
                  Xác nhận
                </Button>
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => onDecide(turn, false)}>
                  Hủy đề xuất
                </Button>
              </div>}
            </section>
          )}
          {proposal?.status==='failed'&&<Alert type="error">{proposal.error??'Chưa thực hiện được thao tác này. Bạn có thể yêu cầu kiểm tra lại và làm tiếp.'}</Alert>}
          {proposal && !pending && proposal.status!=='failed' && (
            <p role="status" className="flex items-center gap-2 text-xs text-content-muted">
              <Check size={14} aria-hidden="true" />
              {expired && proposal.status === 'pending'
                ? 'Đề xuất đã hết hạn.'
                : proposal.status === 'cancelled'
                  ? 'Đã hủy đề xuất.'
                  : result?.approval_mode && result.approval_mode!=='confirm'
                    ? 'Agent đã tự thực hiện theo chế độ đã chọn.'
                    : result?.action
                    ? 'Đã thực hiện thao tác được xác nhận.'
                    : result?.ticket_id
                    ? 'Đã tạo phiếu.'
                    : result
                      ? 'Đã tạo công việc.'
                      : 'Đã thực hiện.'}
            </p>
          )}
          {result?.ticket_id && (
            <Link
              className="inline-block text-primary-ink underline"
              to={'/tickets/' + encodeURIComponent(result.ticket_id)}
            >
              {result.action ? 'Xem phiếu đã cập nhật' : 'Xem phiếu vừa tạo'}
            </Link>
          )}
          {result?.resource_type === 'device_request' && (
            <Link to="/device-requests" className="inline-block text-primary-ink underline">Xem yêu cầu thiết bị</Link>
          )}
          {turn.metadata.error && (
            <Alert type="error">{turn.metadata.error}</Alert>
          )}
          {turn.status === 'interrupted' && !turn.metadata.error && (
            <p className="text-xs text-content-muted">Đã dừng trả lời. Bấm nút tiếp tục hoặc gửi tin nhắn mới.</p>
          )}
        </div>
      </div>
    </li>
  );
});
