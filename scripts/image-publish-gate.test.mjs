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

import test from 'node:test';
import assert from 'node:assert/strict';
import { imagePublishGate } from './image-publish-gate.mjs';
const sha='a'.repeat(40);
function fixture(runs) {
  const outputs={}, calls=[];
  const core={setOutput:(key,value)=>outputs[key]=value,info:()=>{},summary:{addLink(){return this},addRaw(){return this},async write(){}}};
  const github={rest:{actions:{listWorkflowRuns:async query=>{calls.push(query);return {data:{workflow_runs:runs}}}}}};
  const context={eventName:'push',ref:'refs/tags/v0.5.1',sha,repo:{owner:'TLU-OpenCoreSQN',repo:'dx-desk'},payload:{repository:{full_name:'TLU-OpenCoreSQN/dx-desk'}}};
  let clock=0;
  const dependencies={git:(_,args)=>args[0]==='rev-parse'?sha:'',now:()=>clock,pause:async()=>{clock+=26*60*1000}};
  return {args:{core,github,context},dependencies,outputs,calls};
}
test('publication uses successful push CI on main for the exact checkout SHA',async()=>{
  const f=fixture([{id:1,head_sha:sha,status:'completed',conclusion:'success',html_url:'https://example.test/ci'}]);
  await imagePublishGate(f.args,f.dependencies);
  assert.deepEqual(f.outputs,{version:'0.5.1',namespace:'tlu-opencoresqn',sha});
  assert.deepEqual(f.calls[0],{owner:'TLU-OpenCoreSQN',repo:'dx-desk',workflow_id:'ci.yml',head_sha:sha,event:'push',branch:'main',per_page:20});
});
test('failed CI, another SHA and commits outside main cannot publish',async()=>{
  for(const runs of [
    [{id:1,head_sha:sha,status:'completed',conclusion:'failure'}],
    [{id:1,head_sha:'b'.repeat(40),status:'completed',conclusion:'success'}],
    [],
  ]) {
    const f=fixture(runs);
    await assert.rejects(imagePublishGate(f.args,f.dependencies),/CI/);
    assert.deepEqual(f.outputs,{});
  }
  const f=fixture([]);
  f.dependencies.git=(_,args)=>{if(args[0]==='merge-base')throw new Error('not in main');return args[0]==='rev-parse'?sha:''};
  await assert.rejects(imagePublishGate(f.args,f.dependencies),/not in main/);
  assert.deepEqual(f.calls,[]);
});
