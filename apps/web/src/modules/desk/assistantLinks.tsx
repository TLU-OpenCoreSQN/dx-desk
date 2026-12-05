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

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

const deskPath=/^\/(?:thiet-bi\/|device-requests\/?|tickets(?:\/new|\/[0-9a-f-]{36})?\/?|work-queue\/?|approvals\/?|du-lieu\/?|tro-ly\/?)$/i;
function localPath(value:string){
  if(deskPath.test(value))return value;
  try{const url=new URL(value);if(url.origin===window.location.origin&&!url.username&&!url.password&&deskPath.test(url.pathname))return url.pathname+url.search+url.hash;}catch{/* Not an absolute local URL. */}
  return null;
}
export const isDeskPath=(value:string)=>localPath(value)!==null;
export function screenName(value:string){
  const path=(localPath(value)??value).split(/[?#]/)[0].replace(/\/$/,'');
  if(path==='/thiet-bi')return 'Xin cấp thiết bị';
  return ({'/device-requests':'Yêu cầu cấp thiết bị','/tickets':'Danh sách phiếu','/tickets/new':'Tạo phiếu hỗ trợ',
    '/work-queue':'Bảng việc kỹ thuật viên','/approvals':'Phê duyệt phiếu hỗ trợ','/du-lieu':'Danh mục dữ liệu','/tro-ly':'Trợ lý AI'} as Record<string,string>)[path]??'Xem chi tiết phiếu';
}
export function AssistantLink({href,children}:{href:string;children:ReactNode}) {
  const className='text-primary-ink underline';
  const path=localPath(href);
  const label=path?screenName(path):children;
  if(path&&!path.startsWith('/thiet-bi/'))return <Link to={path} className={className}>{label}</Link>;
  // The second application is a separate document. Keep this chat alive in its tab.
  return <a href={path??href} target="_blank" rel="noopener noreferrer" className={className}>{label}</a>;
}

interface Node {type:string;value?:string;url?:string;children?:Node[]}
export function remarkDeskLinks(){
  return (tree:Node)=>{
    const visit=(node:Node)=>{
      if(!node.children||['link','linkReference','code','inlineCode'].includes(node.type))return;
      node.children=node.children.flatMap(child=>{
        if(child.type!=='text'||!child.value){visit(child);return [child];}
        const text=child.value;
        const parts:Node[]=[];
        let end=0;
        for(const match of text.matchAll(/(?<![\w/:])\/(?:thiet-bi\/|device-requests\/?|tickets(?:\/new|\/[0-9a-f-]{36})?\/?|work-queue\/?|approvals\/?|du-lieu\/?|tro-ly\/?)(?=$|[\s).,!?;:])/gi)){
          const start=match.index!;
          if(start>end)parts.push({type:'text',value:text.slice(end,start)});
          parts.push({type:'link',url:match[0],children:[{type:'text',value:match[0]}]});
          end=start+match[0].length;
        }
        if(!parts.length)return [child];
        if(end<text.length)parts.push({type:'text',value:text.slice(end)});
        return parts;
      });
    };
    visit(tree);
  };
}
