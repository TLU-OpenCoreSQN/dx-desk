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

type Item=Record<string,unknown>;
const object=(value:unknown):Item=>value&&typeof value==='object'&&!Array.isArray(value)?value as Item:{};
export function compactActionResult(value:unknown):Item {
  const result=object(value);
  const projection:Item=Object.fromEntries(['id','ticket_id','action','resource_id','resource_type','approval_mode'].filter(key=>result[key]!==undefined).map(key=>[key,result[key]]));
  const record=object(result.record);
  if(Object.keys(record).length)projection.record=Object.fromEntries(['id','title','status','ticket_version','assignee_name','team_name','device_type','device_name','quantity'].filter(key=>record[key]!==undefined).map(key=>[key,record[key]]));
  return projection;
}
export function mergeAssistantMetadata(stored:unknown,incoming:unknown):Item {
  const previous=object(stored),next={...object(incoming)};
  const items=(metadata:Item)=>[...(Array.isArray(metadata.actions)?metadata.actions:[]),metadata.proposal].map(object).filter(item=>typeof item.id==='string');
  const applied=new Map(items(previous).filter(item=>item.status==='applied').map(item=>[item.id,{...item,result:compactActionResult(item.result)}]));
  const actions=new Map(items(next).map(item=>[item.id,applied.get(item.id)??(item.status==='applied'?{...item,result:compactActionResult(item.result)}:item)]));
  for(const [id,item] of applied)if(!actions.has(id))actions.set(id,item);
  if(actions.size)next.actions=[...actions.values()];
  const alias=object(next.proposal);
  if(alias.id&&applied.has(alias.id))next.proposal=applied.get(alias.id);
  // A checkpoint arriving after a committed action may not restore a pending preview.
  return next;
}
