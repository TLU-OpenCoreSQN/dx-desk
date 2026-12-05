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

import { getAssistantSession, stopAssistantTurn, streamAssistant,
  type AssistantEvent, type AssistantTurn, type SessionDetail } from './assistantApi';

export interface AssistantRun {
  sessionId: string;
  turn: AssistantTurn;
  running: boolean;
  confirming: boolean;
  title?: string;
  detail?: SessionDetail;
  error?: string;
  unsaved?: string;
}

function applyEvent(turn: AssistantTurn, event: AssistantEvent): AssistantTurn {
  switch(event.type) {
    case 'delta': return {...turn,answer:turn.answer+event.text};
    case 'step': return {...turn,metadata:{...turn.metadata,steps:[...turn.metadata.steps,event.label]}};
    case 'sources': return {...turn,metadata:{...turn.metadata,sources:event.items}};
    case 'proposal': return {...turn,metadata:{...turn.metadata,proposal:event,actions:[...(turn.metadata.actions??[]).filter(item=>item.id!==event.id),event]}};
    case 'done': return {...turn,status:'complete'};
    case 'phase': return {...turn,metadata:{...turn.metadata,phase:event.phase}};
    case 'plan': return {...turn,metadata:{...turn.metadata,plan:event.items}};
    case 'input_required':return {...turn,metadata:{...turn.metadata,input_question:event.question}};
    default: return turn;
  }
}

// A run belongs to the signed-in account, not to the lifetime of a route component.
// Navigation only unsubscribes the view. Closing the reader does not cancel the server job.
class AssistantRuntime {
  private current: AssistantRun | null=null;
  private controller: AbortController | null=null;
  private preparation: AbortController | null=null;
  private listeners=new Set<()=>void>();
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return ()=>{this.listeners.delete(listener);};};
  getSnapshot=()=>this.current;
  private publish(value:AssistantRun|null){this.current=value;this.listeners.forEach(listener=>listener());}
  stop=async()=>{
    const current=this.current;
    if(!current||current.confirming)return;
    try{await stopAssistantTurn(current.sessionId,current.turn.id);this.controller?.abort();}
    catch(error){if(this.current===current)this.publish({...current,error:(error as Error).message});}
  };
  trackPreparation=(controller:AbortController|null)=>{this.preparation=controller;};
  clear=()=>{this.preparation?.abort();this.preparation=null;this.controller?.abort();this.controller=null;this.publish(null);};

  async start(sessionId:string,question:string) {
    if(this.current?.running)return;
    const controller=new AbortController();
    const requestId=crypto.randomUUID();
    this.controller=controller;
    let run:AssistantRun={sessionId,running:true,confirming:false,turn:{id:requestId,question,answer:'',
      status:'pending',created_at:new Date().toISOString(),metadata:{steps:[],sources:[]}}};
    const update=(change:Partial<AssistantRun>)=>{
      run={...run,...change};
      if(this.controller===controller)this.publish(run);
    };
    this.publish(run);
    let failure:string|undefined;
    try {
      await streamAssistant(question,controller.signal,event=>{
        if(controller.signal.aborted)return;
        update({turn:applyEvent(run.turn,event),...(event.type==='turn'&&event.title?{title:event.title}:{}),
          ...(event.type==='phase'?{confirming:event.phase==='executing'}:{})});
      },{session_id:sessionId,request_id:requestId});
    } catch(error) {
      failure=(error as Error).message;
      update({turn:{...run.turn,status:controller.signal.aborted?'interrupted':'error',metadata:{...run.turn.metadata,
        proposal:undefined,...(!controller.signal.aborted?{error:failure}:{})}}});
    } finally {
      if(this.controller===controller){
        update({running:false,confirming:false});
        try {
          const detail=await getAssistantSession(sessionId);
          const saved=detail.turns.find(turn=>turn.id===requestId);
          const turn=saved??run.turn;
          update({detail,turn,...(failure&&!saved?{unsaved:question,...(!controller.signal.aborted?{error:failure}:{})}:{})});
        } catch(error){update({error:(error as Error).message});}
      }
    }
  }
}

const runtimes=new Map<string,AssistantRuntime>();
export function assistantRuntime(owner:string){
  let runtime=runtimes.get(owner);
  if(!runtime){runtime=new AssistantRuntime();runtimes.set(owner,runtime);}
  return runtime;
}
export function clearAssistantRuns(){runtimes.forEach(runtime=>runtime.clear());runtimes.clear();}
