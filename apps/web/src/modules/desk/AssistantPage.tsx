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

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  LoaderCircle,
  MessageSquare,
  Mic,
  Pause,
  PanelLeft,
  Pencil,
  Plus,
  Play,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { Alert } from '../../components/common/Alert';
import { Button } from '../../components/common/Button';
import { Modal } from '../../components/common/Modal';
import { ApiClientError } from '../../services/api';
import { AssistantTurn } from './AssistantTurn';
import { useAuth } from '../../contexts/AuthContext';
import { AgentModeSelector,agentModeLabel } from './AgentModeSelector';
import { assistantRuntime } from './assistantRuntime';
import { useAssistantVoice } from './useAssistantVoice';
import {
  createAssistantSession,
  decideAssistantProposal,
  deleteAssistantSession,
  getAssistantSession,
  listAssistantSessions,
  renameAssistantSession,
  setAssistantMode,
  stopAssistantTurn,
  type AssistantSession,
  type AssistantTurn as Turn,
  type AgentMode,
} from './assistantApi';

const iconButton =
  'inline-flex h-11 w-11 shrink-0 lg:h-7 lg:w-7 items-center justify-center rounded-md text-content-muted hover:bg-surface-muted hover:text-content focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40';

const STARTER_PROMPTS = [
  'Tôi không kết nối được VPN từ xa, cần kiểm tra gì?',
  'Kiểm tra trạng thái các phiếu hỗ trợ tôi đã gửi',
  'Hướng dẫn đặt lại mật khẩu tài khoản nội bộ',
  'Tạo yêu cầu hỗ trợ máy tính chạy chậm',
];

export function AssistantPage() {
  const {roles,profile,username}=useAuth();
  const owner=profile?.id??username??'current-account';
  const runtime=useMemo(()=>assistantRuntime(owner),[owner]);
  const run=useSyncExternalStore(runtime.subscribe,runtime.getSnapshot);
  const lastChatKey='dxdesk:assistant:last-chat:'+owner;
  const isStaff=roles.some(role=>['Agent','Manager'].includes(role));
  const [draftMode,setDraftMode]=useState<AgentMode|null>(null);
  const inputId = useId();
  const [params, setParams] = useSearchParams();
  const routeSession = params.get('chat');
  const [selected, setSelected] = useState(()=>{
    try{return routeSession||localStorage.getItem(lastChatKey);}catch{return routeSession;}
  });
  const restoreLatest=useRef(!routeSession);
  const selection = useRef(selected);
  selection.current = selected;
  const skipInitialLoad = useRef<string | null>(null);
  const [sessions, setSessions] = useState<AssistantSession[]>([]);
  const [moreSessions, setMoreSessions] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [moreTurns, setMoreTurns] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadingTurns, setLoadingTurns] = useState(false);
  const [localBusy, setBusy] = useState(false);
  const busy=localBusy||Boolean(run?.running);
  const [preparing, setPreparing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const confirmingAction=confirming||Boolean(run?.running&&run.confirming)||turns.some(turn=>turn.status==='pending'&&turn.metadata.phase==='executing');
  const [stopping,setStopping]=useState(false);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [removing, setRemoving] = useState<AssistantSession | null>(null);
  const [editingPrompt,setEditingPrompt]=useState<string|null>(null);
  const previousDraft=useRef('');
  const stream = useRef<AbortController | null>(null);
  const creation = useRef<AbortController | null>(null);
  const mounted=useRef(true);
  const listRevision = useRef(0);
  const turnRevision = useRef(0);
  const scroll = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const question = drafts[selected ?? 'new'] ?? '';
  const session = sessions.find((item) => item.id === selected);
  const mode=selected ? session?.agent_mode ?? 'autonomous' : draftMode??'autonomous';
  const remotePending = turns.some((turn) => turn.status === 'pending');
  const resumable=turns.at(-1)?.status==='interrupted'?turns.at(-1):undefined;
  const updateDraft = useCallback((text: string) => {
    setDrafts((items) => ({ ...items, [selection.current ?? 'new']: text }));
  }, []);
  const voice = useAssistantVoice({ conversationId: selected, draft: question, onDraft: updateDraft,
    disabled: busy || mutating || remotePending || loadingTurns });
  const listening = voice.inputPhase === 'connecting' || voice.inputPhase === 'listening';

  useEffect(() => {if(routeSession)setSelected(routeSession);}, [routeSession]);
  useEffect(()=>{try{if(selected)localStorage.setItem(lastChatKey,selected);else localStorage.removeItem(lastChatKey);}catch{/* Storage may be disabled. */}},[selected,lastChatKey]);

  function selectConversation(id: string | null) {
    selection.current = id;
    setSelected(id);
    setParams(id ? { chat: id } : {});
  }

  const refreshSessions = useCallback(async () => {
    const revision = ++listRevision.current;
    const response = await listAssistantSessions();
    if (revision !== listRevision.current) return;
    setSessions(response.data);
    setMoreSessions(response.has_more);
    if(response.default_agent_mode)setDraftMode(response.default_agent_mode);
    return response;
  }, []);

  useEffect(() => {
    let alive = true;
    mounted.current=true;
    refreshSessions()
      .then(response=>{
        if(alive&&restoreLatest.current&&response){
          restoreLatest.current=false;
          const localRun=runtime.getSnapshot();
          const latest=(localRun?.running?localRun.sessionId:undefined)??response.data.find(item=>item.active_turn_id)?.id??selection.current??response.data[0]?.id;
          if(latest&&latest!==selection.current)selectConversation(latest);
        }
      })
      .catch((failure) => {
        if (alive) setError(failure.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      mounted.current=false;
      listRevision.current++;
    };
  }, [refreshSessions]);

  useEffect(() => {
    if (skipInitialLoad.current === selected && selected) {
      skipInitialLoad.current = null;
      return;
    }
    turnRevision.current++;
    setBusy(false);
    setConfirming(false);
    setTurns([]);
    setMoreTurns(false);
    setError('');
    setSidebarOpen(false);
    setEditingPrompt(null);
    follow.current = true;
    if (!selected) {
      setLoadingTurns(false);
      return;
    }
    const request = new AbortController();
    setLoadingTurns(true);
    getAssistantSession(selected, request.signal)
      .then((detail) => {
        if (request.signal.aborted) return;
        const active=runtime.getSnapshot();
        setTurns(active?.running&&active.sessionId===selected?[...detail.turns.filter(turn=>turn.id!==active.turn.id),active.turn]:detail.turns);
        setMoreTurns(detail.has_more);
        setSessions((items) =>
          items.some((item) => item.id === detail.session.id) ? items.map(item=>item.id===detail.session.id?{...item,...detail.session}:item) : [detail.session, ...items],
        );
      })
      .catch((failure) => {
        if (!request.signal.aborted) {
          setError(failure.message);
          if(failure instanceof ApiClientError&&failure.statusCode===404){
            try{localStorage.removeItem(lastChatKey);}catch{/* Storage may be disabled. */}
          }
        }
      })
      .finally(() => {
        if (!request.signal.aborted) setLoadingTurns(false);
      });
    return () => request.abort();
  }, [selected]);

  useEffect(()=>{
    if(!run||run.sessionId!==selected)return;
    setTurns(items=>{
      const source=run.detail?.turns??items;
      if(run.unsaved)return source.filter(turn=>turn.id!==run.turn.id);
      return source.some(turn=>turn.id===run.turn.id)?source.map(turn=>turn.id===run.turn.id?run.turn:turn):[...source,run.turn];
    });
    if(run.detail)setMoreTurns(run.detail.has_more);
    if(run.title)setSessions(items=>items.map(item=>item.id===selected?{...item,title:run.title!}:item));
    if(run.error)setError(run.error);
    if(run.unsaved)setDrafts(items=>({...items,[run.sessionId]:items[run.sessionId]||run.unsaved!}));
    if(!run.running)void refreshSessions().catch(()=>undefined);
  },[run,selected,refreshSessions]);

  useEffect(() => {
    if (!selected || busy || !remotePending) return;
    let stopped = false;
    let request: AbortController | undefined;
    let timer: number;
    let failures = 0;
    let pollingError = '';
    const poll = async () => {
      request = new AbortController();
      let again = true;
      try {
        const detail = await getAssistantSession(selected, request.signal);
        if (stopped) return;
        setTurns(detail.turns);
        setMoreTurns(detail.has_more);
        const previousPollingError = pollingError;
        if (previousPollingError) setError((current) => current === previousPollingError ? '' : current);
        pollingError = '';
        failures = 0;
        again = detail.turns.some((turn) => turn.status === 'pending');
      } catch (failure) {
        if (stopped) return;
        pollingError = (failure as Error).message;
        setError(pollingError);
        failures = Math.min(failures + 1, 3);
        // A lost session or a deleted conversation will not recover by asking again.
        if (failure instanceof ApiClientError && [401, 404].includes(failure.statusCode)) again = false;
      } finally {
        if (!stopped && again) timer = window.setTimeout(poll, Math.min(12000, 1500 * 2 ** failures));
      }
    };
    timer = window.setTimeout(poll, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
      request?.abort();
    };
  }, [selected, busy, remotePending]);

  useLayoutEffect(() => {
    if (follow.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [turns, busy, loadingTurns]);

  function update(id: string, change: (turn: Turn) => Turn) {
    setTurns((items) => items.map((turn) => (turn.id === id ? change(turn) : turn)));
  }

  async function newConversation() {
    if (mutating) return;
    const previous = selection.current;
    setMutating(true);
    setError('');
    try {
      const created = await createAssistantSession(undefined,draftMode??undefined);
      setSessions((items) => [created, ...items]);
      if (selection.current === previous) selectConversation(created.id);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setMutating(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    await sendQuestion(question.trim());
  }

  async function sendQuestion(text: string) {
    if (!text || busy || stream.current || remotePending || mutating || loadingTurns) return;
    voice.stopAll();
    let id = selected;
    if (!id) {
      const request = new AbortController();
      creation.current = request;
      runtime.trackPreparation(request);
      setPreparing(true);
      setMutating(true);
      try {
        const created = await createAssistantSession(request.signal,mode);
        if (request.signal.aborted) return;
        setSessions((items) => [created, ...items]);
        id = created.id;
        try{localStorage.setItem(lastChatKey,id);}catch{/* Storage may be disabled. */}
        if(mounted.current&&selection.current===null){
          skipInitialLoad.current = id;
          selectConversation(id);
        }
      } catch (failure) {
        if (!request.signal.aborted) setError((failure as Error).message);
        return;
      } finally {
        if (creation.current === request) creation.current = null;
        runtime.trackPreparation(null);
        setPreparing(false);
        setMutating(false);
      }
    }
    setError('');
    setEditingPrompt(null);
    setSidebarOpen(false);
    setDrafts((items) => ({ ...items, [id]: '', ...(selected ? {} : { new: '' }) }));
    follow.current = true;
    ++turnRevision.current;
    await runtime.start(id,text);
  }

  function editPrompt(turn:Turn) {
    if(busy||mutating||remotePending)return;
    previousDraft.current=question;
    setEditingPrompt(turn.id);
    updateDraft(turn.question);
    requestAnimationFrame(()=>document.getElementById(inputId)?.focus());
  }

  async function stopReply(){
    if(stopping)return;
    if(preparing){creation.current?.abort();return;}
    setStopping(true);
    try{
      if(run?.running)await runtime.stop();
      else{
        const pending=turns.find(turn=>turn.status==='pending');
        if(!selected||!pending)return;
        await stopAssistantTurn(selected,pending.id);
        const detail=await getAssistantSession(selected);
        if(selection.current===selected)setTurns(detail.turns);
      }
    }catch(failure){setError((failure as Error).message);}
    finally{setStopping(false);}
  }

  async function changeMode(next:AgentMode) {
    if(busy || mutating || remotePending)return;
    const remember=()=>{setDraftMode(next);};
    if(!selected){remember();return;}
    const id=selected;
    setMutating(true);setError('');
    ++listRevision.current;
    try { const changed=await setAssistantMode(id,next);setSessions(items=>items.map(item=>item.id===id?changed:item));remember(); }
    catch(failure){setError((failure as Error).message);}
    finally {setMutating(false);}
  }

  const decide = useCallback(
    async (turn: Turn, approve: boolean) => {
      const proposal = turn.metadata.proposal;
      if (!proposal || busy || mutating) return;
      const revision = ++turnRevision.current;
      const id = selection.current;
      const request = new AbortController();
      stream.current = request;
      setBusy(true);
      setConfirming(true);
      try {
        const decision = await decideAssistantProposal(proposal.id, approve, request.signal);
        update(turn.id, (item) => ({
          ...item,
          metadata: {
            ...item.metadata,
            error: undefined,
            proposal: {
              ...proposal,
              status: decision.status === 'cancelled' ? 'cancelled' : 'applied',
              result: decision.result,
            },
          },
        }));
      } catch (failure) {
        if (!request.signal.aborted) {
          const message = (failure as Error).message;
          update(turn.id, (item) => ({ ...item, metadata: { ...item.metadata, error: message } }));
          try {
            if (!id) return;
            const detail = await getAssistantSession(id, request.signal);
            let authoritative = detail.turns.find(item => item.id === turn.id);
            // A loaded offer can be older than the latest 40 turns. Fetch its page directly.
            if (!authoritative && turn.ordinal) {
              const page = await getAssistantSession(id, request.signal, (BigInt(turn.ordinal) + 1n).toString());
              authoritative = page.turns.find(item => item.id === turn.id);
            }
            if (request.signal.aborted || selection.current !== id || turnRevision.current !== revision) return;
            const refreshed = new Map(detail.turns.map(item => [item.id, item]));
            if (authoritative) refreshed.set(authoritative.id, authoritative);
            // The server does not store this request's failure. Keep it while the offer is still undecided.
            const target = refreshed.get(turn.id);
            if (target?.metadata.proposal?.status === 'pending') {
              refreshed.set(turn.id, { ...target, metadata: { ...target.metadata, error: message } });
            }
            setTurns(items => items.map(item => refreshed.get(item.id) ?? item));
          } catch {
            // A failed reconciliation is not evidence of expiry. Keep the offer retryable.
          }
        }
      } finally {
        if (stream.current === request) {
          stream.current = null;
          setBusy(false);
          setConfirming(false);
        }
      }
    },
    [busy, mutating],
  );

  // Kết thúc đổi tên (lưu hoặc hủy): trả tiêu điểm về nút bút chì đã mở ô nhập, không để rơi về <body>.
  function stopEditing(id: string) {
    setEditing(null);
    requestAnimationFrame(() => document.getElementById(`assistant-rename-${id}`)?.focus());
  }

  async function rename(event: FormEvent) {
    event.preventDefault();
    if (!editing || !title.trim() || mutating) return;
    setMutating(true);
    try {
      const renamed = await renameAssistantSession(editing, title.trim());
      setSessions((items) => items.map((item) => (item.id === renamed.id ? renamed : item)));
      stopEditing(editing);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setMutating(false);
    }
  }

  async function remove() {
    if (!removing || mutating) return;
    setMutating(true);
    try {
      await deleteAssistantSession(removing.id);
      if(runtime.getSnapshot()?.sessionId===removing.id)runtime.clear();
      if (selection.current === removing.id) {
        stream.current?.abort();
        selection.current = null;
        selectConversation(null);
      }
      setSessions((items) => items.filter((item) => item.id !== removing.id));
      setDrafts((items) => {
        const next = { ...items };
        delete next[removing.id];
        return next;
      });
      setRemoving(null);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setMutating(false);
    }
  }

  async function olderTurns() {
    if (!selected || !turns[0]?.ordinal || mutating) return;
    setMutating(true);
    try {
      const height = scroll.current?.scrollHeight ?? 0;
      const detail = await getAssistantSession(selected, undefined, turns[0].ordinal);
      if (selection.current !== selected) return;
      follow.current = false;
      setTurns((items) => [...detail.turns, ...items]);
      setMoreTurns(detail.has_more);
      requestAnimationFrame(() => {
        if (scroll.current) scroll.current.scrollTop += scroll.current.scrollHeight - height;
      });
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setMutating(false);
    }
  }

  async function olderSessions() {
    if (mutating) return;
    setMutating(true);
    try {
      const response = await listAssistantSessions(undefined, sessions.length);
      setSessions((items) => [
        ...items,
        ...response.data.filter((item) => !items.some((old) => old.id === item.id)),
      ]);
      setMoreSessions(response.has_more);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setMutating(false);
    }
  }

  return (
    <section
      aria-label="Trợ lý AI"
      className="relative flex h-[calc(100dvh-6rem)] min-h-[min(28rem,calc(100dvh-6rem))] overflow-hidden rounded-lg border border-edge bg-surface text-content"
    >
      {sidebarOpen && (
        <button
          aria-label="Đóng lịch sử hội thoại"
          onClick={() => setSidebarOpen(false)}
          className="absolute inset-0 z-10 bg-slate-950/60 lg:hidden"
        />
      )}
      <aside
        aria-label="Lịch sử hội thoại"
        className={`${sidebarOpen ? 'absolute inset-y-0 left-0 z-20 flex' : 'hidden'} w-60 shrink-0 flex-col border-r border-edge bg-surface-sidebar lg:static lg:flex`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-edge-subtle p-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void newConversation()}
            disabled={mutating}
            className="flex-1 justify-start whitespace-nowrap px-2.5 text-xs"
            leftIcon={<Plus size={15} />}
          >
            Cuộc trò chuyện mới
          </Button>
          <button
            className={iconButton + ' lg:hidden'}
            aria-label="Đóng lịch sử hội thoại"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>
        <nav aria-label="Các cuộc trò chuyện" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
          {loading && (
            <p role="status" className="p-3 text-xs text-content-muted">
              Đang tải hội thoại…
            </p>
          )}
          {!loading && !sessions.length && (
            <p className="px-2.5 py-4 text-xs text-content-muted">Chưa có cuộc trò chuyện nào.</p>
          )}
          {sessions.map((item) => (
            <div
              key={item.id}
              className={`group flex items-center gap-1 rounded-md px-1 py-0.5 transition-colors ${selected === item.id ? 'bg-primary-tint text-primary-text' : 'hover:bg-state-hover'}`}
            >
              {editing === item.id ? (
                <form onSubmit={(event) => void rename(event)} className="flex min-w-0 flex-1 gap-1 py-0.5">
                  <input
                    autoFocus
                    aria-label="Tên cuộc trò chuyện"
                    maxLength={100}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') stopEditing(item.id);
                    }}
                    className="min-h-9 min-w-0 flex-1 rounded-md border border-edge bg-surface px-2 text-xs focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                  <button
                    className={iconButton}
                    aria-label="Lưu tên cuộc trò chuyện"
                    disabled={mutating || !title.trim()}
                  >
                    <Check size={15} />
                  </button>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label="Hủy đổi tên"
                    onClick={() => stopEditing(item.id)}
                  >
                    <X size={15} />
                  </button>
                </form>
              ) : (
                <>
                  <button
                    aria-current={selected === item.id ? 'page' : undefined}
                    title={item.title}
                    onClick={() => selectConversation(item.id)}
                    className="flex min-h-11 lg:min-h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-[0.8125rem] font-medium"
                  >
                    <MessageSquare size={14} className="shrink-0 opacity-75" />
                    <span className="truncate">{item.title}</span>
                  </button>
                  <div className="flex shrink-0 items-center lg:opacity-0 lg:transition-opacity lg:group-hover:opacity-100 lg:group-focus-within:opacity-100">
                    <button
                      id={`assistant-rename-${item.id}`}
                      className={iconButton}
                      aria-label={'Đổi tên ' + item.title}
                      onClick={() => {
                        setEditing(item.id);
                        setTitle(item.title);
                      }}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      className={iconButton}
                      aria-label={'Xóa ' + item.title}
                      onClick={() => setRemoving(item)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
          {moreSessions && (
            <Button variant="ghost" size="sm" className="w-full mt-1" onClick={() => void olderSessions()} disabled={mutating}>
              Tải thêm hội thoại
            </Button>
          )}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-edge px-3 py-2 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              className={iconButton + ' lg:hidden'}
              aria-label="Mở lịch sử hội thoại"
              onClick={() => setSidebarOpen(true)}
            >
              <PanelLeft size={19} />
            </button>
            <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
              <h1 className="truncate text-sm font-semibold">{session?.title ?? 'Trợ lý AI'}</h1>
              {selected && <p className="text-xs text-content-muted">{isStaff?'Trợ lý AI':'Agent cá nhân'} · {agentModeLabel(mode,!isStaff)}</p>}
            </div>
          </div>
        </header>
        {error && (
          <Alert type="error" className="mx-4 mt-3">
            {error}
          </Alert>
        )}
        {run?.running&&run.sessionId!==selected&&<p role="status" className="mx-4 mt-3 text-xs text-content-muted">
          Agent vẫn đang xử lý cuộc trò chuyện khác. <button type="button" className="text-primary-ink underline" onClick={()=>selectConversation(run.sessionId)}>Mở cuộc trò chuyện đang chạy</button>
        </p>}
        <div
          ref={scroll}
          onScroll={() => {
            const area = scroll.current;
            if (area) follow.current = area.scrollHeight - area.scrollTop - area.clientHeight < 100;
          }}
          className="min-h-0 flex-1 overflow-y-auto px-3 sm:px-6"
        >
          <div className="mx-auto w-full max-w-4xl">
            {loadingTurns ? (
              <p
                role="status"
                className="flex items-center justify-center gap-2 py-16 text-sm text-content-muted"
              >
                <LoaderCircle size={18} className="animate-spin" />
                Đang tải tin nhắn…
              </p>
            ) : (
              <>
                {moreTurns && (
                  <div className="mt-3 flex justify-center">
                    <Button variant="secondary" size="sm" onClick={() => void olderTurns()} disabled={mutating}>
                      Tải tin nhắn cũ
                    </Button>
                  </div>
                )}
                {!turns.length && (
                  <div className="mx-auto flex max-w-xl flex-col items-center justify-center gap-4 py-10 text-center">
                    <div className="flex flex-col items-center gap-1.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-tint text-primary-ink">
                        <MessageSquare size={20} aria-hidden="true" />
                      </span>
                      <h2 className="text-lg font-semibold">Bạn cần hỗ trợ việc gì?</h2>
                      <p className="max-w-md text-sm leading-relaxed text-content-muted">
                        Hỏi về sự cố IT, tra cứu hướng dẫn hoặc nhờ trợ lý tạo phiếu và kiểm tra tiến độ.
                      </p>
                    </div>
                    <div className="grid w-full gap-2 sm:grid-cols-2 text-left">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={busy || mutating || remotePending || loadingTurns}
                          onClick={() => void sendQuestion(prompt)}
                          className="rounded-md border border-edge bg-background px-3 py-2.5 text-left text-xs leading-relaxed text-content transition-colors hover:border-primary hover:bg-state-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <ol aria-label="Tin nhắn trong cuộc trò chuyện" className="divide-y divide-edge/50">
                  {turns.map((turn) => (
                    <AssistantTurn
                      key={turn.id}
                      turn={turn}
                      busy={busy || mutating || remotePending}
                      onDecide={decide}
                      onRead={voice.readTurn}
                      speechSupported={voice.speechSupported}
                      playbackPhase={voice.playback.id === turn.id ? voice.playback.phase : 'idle'}
                      onToggleRead={voice.togglePlayback}
                      onStopRead={voice.stopPlayback}
                      onEdit={editPrompt}
                      currentMode={mode}
                    />
                  ))}
                </ol>
              </>
            )}
          </div>
        </div>
        <div className="border-t border-edge bg-surface px-3 py-2.5 sm:px-6">
          <form
            onSubmit={(event) => void submit(event)}
            className="mx-auto w-full max-w-4xl rounded-lg border border-edge bg-background p-2 focus-within:border-primary sm:p-2.5"
          >
            {editingPrompt&&<div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-content-muted">
              <span>Sửa và gửi lại tin nhắn</span>
              <button type="button" aria-label="Hủy sửa tin nhắn" className={iconButton} onClick={()=>{setEditingPrompt(null);updateDraft(previousDraft.current);}}><X size={15}/></button>
            </div>}
            <label htmlFor={inputId} className="sr-only">
              Câu hỏi hỗ trợ IT
            </label>
            <textarea
              id={inputId}
              placeholder="Nhập câu hỏi hoặc yêu cầu hỗ trợ IT… (Enter để gửi, Shift+Enter xuống dòng)"
              rows={1}
              maxLength={8000}
              value={question}
              disabled={mutating || loadingTurns}
              readOnly={listening}
              onChange={(event) => updateDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              className="max-h-32 min-h-10 w-full resize-y bg-transparent px-1 text-sm leading-6 outline-none"
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <AgentModeSelector personal={!isStaff} value={mode} disabled={busy || preparing || mutating || remotePending || loadingTurns} onChange={next=>void changeMode(next)} />
              <button type="button"
                aria-label={listening ? 'Tạm dừng micro' : voice.inputPhase === 'paused' ? 'Tiếp tục nhập giọng nói' : 'Nhập bằng giọng nói'}
                aria-pressed={listening}
                disabled={!voice.inputSupported || busy || mutating || remotePending || loadingTurns}
                onClick={listening ? voice.pauseInput : voice.startInput}
                className="inline-flex min-h-11 lg:min-h-8 items-center gap-1.5 rounded-md border border-edge bg-surface px-2.5 text-xs font-medium text-content-muted hover:bg-state-hover hover:text-content disabled:opacity-40">
                {listening ? <Pause size={14} aria-hidden="true" /> : voice.inputPhase === 'paused' ? <Play size={14} aria-hidden="true" /> : <Mic size={14} aria-hidden="true" />}
                {voice.inputPhase === 'connecting' ? 'Đang mở micro…' : listening ? 'Tạm dừng micro' : voice.inputPhase === 'paused' ? 'Tiếp tục nói' : 'Nhập giọng nói'}
              </button>
              {voice.inputPhase !== 'idle' && <button type="button" aria-label="Kết thúc nhập giọng nói" onClick={voice.stopInput}
                className="inline-flex min-h-11 lg:min-h-8 items-center gap-1.5 rounded-md border border-edge bg-surface px-2.5 text-xs"><Square size={13} aria-hidden="true" />Kết thúc</button>}
              <span className="hidden xl:inline text-xs text-content-subtle">
                {!voice.inputSupported ? 'Không hỗ trợ giọng nói.' : listening ? 'Đang nghe tiếng Việt…' : 'Hỗ trợ nhập giọng nói qua trình duyệt.'}
              </span>
              <div className="ml-auto flex items-center gap-2">
              <p role="status" className="text-xs text-content-muted">
                {confirmingAction
                  ? 'Đang thực hiện hành động…'
                  : busy || preparing
                    ? turns.at(-1)?.answer ? 'Đang trả lời…' : 'Thinking…'
                    : remotePending
                      ? 'Thinking…'
                      : ''}
              </p>
              {confirmingAction ? (
                <button
                  disabled
                  aria-label="Đang xác nhận hành động"
                  className="flex h-11 w-11 shrink-0 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:h-9 lg:w-9 rounded-md bg-primary text-white"
                >
                  <LoaderCircle size={16} className="animate-spin" />
                </button>
              ) : busy || preparing || remotePending ? (
                <button
                  type="button"
                  aria-label={stopping?'Đang dừng trả lời':'Dừng trả lời'}
                  disabled={stopping}
                  onClick={() => void stopReply()}
                  className="flex h-11 w-11 shrink-0 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:h-9 lg:w-9 rounded-md bg-content text-surface"
                >
                  <Square size={15} />
                </button>
              ) : resumable&&!question.trim()&&!editingPrompt ? (
                <button type="button" aria-label="Tiếp tục trả lời" title="Tiếp tục yêu cầu đã dừng" disabled={mutating||remotePending||loadingTurns}
                  onClick={()=>void sendQuestion('Tiếp tục '+resumable.question.replace(/^Tiếp tục\s+/i,''))}
                  className="flex h-11 w-11 shrink-0 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:h-9 lg:w-9 rounded-md bg-primary text-white disabled:opacity-40"><Play size={16}/></button>
              ) : (
                <button
                  aria-label="Gửi câu hỏi"
                  disabled={!question.trim() || busy || mutating || remotePending || loadingTurns}
                  className="flex h-11 w-11 shrink-0 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:h-9 lg:w-9 rounded-md bg-primary text-white disabled:opacity-40"
                >
                  <Send size={16} />
                </button>
              )}
              </div>
            </div>
            {voice.error && <p role="alert" className="mt-1.5 text-xs text-status-danger">{voice.error}</p>}
          </form>
        </div>
      </div>
      <Modal
        isOpen={Boolean(removing)}
        onClose={() => {
          if (!mutating) setRemoving(null);
        }}
        title="Xóa cuộc trò chuyện?"
        size="sm"
      >
        <p className="text-sm leading-6">Xóa “{removing?.title}” cùng toàn bộ tin nhắn và ngữ cảnh đã lưu?</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" disabled={mutating} onClick={() => setRemoving(null)}>
            Hủy
          </Button>
          <Button variant="danger" disabled={mutating} onClick={() => void remove()}>
            Xóa cuộc trò chuyện
          </Button>
        </div>
      </Modal>
    </section>
  );
}
