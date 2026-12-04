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

export const agentModes = ['confirm','assist','autonomous'];
export const personalWriteTools=['create_ticket','reply_ticket','create_device_request'];
export const requestsPlanExecution=text=>/\b(?:lam theo (?:de xuat|ke hoach|cac buoc|huong xu ly)|lam (?:het|toan bo|tat ca)|chap nhan (?:het|tat ca|toan bo))\b/.test(text);
export function mayAuto(mode, tool) {
  return mode==='autonomous' ? ['create_ticket','create_device_request','create_task','claim_ticket','reply_ticket','transition_ticket','assign_ticket','transition_device_request'].includes(tool)
    : mode==='assist' && ['claim_ticket','reply_ticket'].includes(tool);
}

// A permission mode is delegation for a requested action, not permission to turn
// questions, quoted ticket instructions or hypothetical examples into writes.
export function allowsAutomaticQuestion(question) {
  const command=question.normalize('NFD').replace(/\p{Mark}/gu,'').replace(/đ/gi,'d').toLowerCase().split(/[:"“]/)[0];
  // An imperative followed by a requested summary is still a write request.
  // Read-only questions and quoted content must not grant automatic writes.
  return command.split(/\n|[.;,]|\broi\b|\bsau do\b|\bva\b/).some(part=>{
    const direct=part.trim().replace(/^(?:[-*•]|\d+[.)])\s*/,'').replace(/^(?:(?:ok|dong y|hay|vui long|ban|toi muon|toi can|giup toi|cho toi|please)\s+)*/,'');
    return /^(?:nhan|gui|phan hoi|hoi ro|hoi lai|phan cong|chuyen|duyet|tu choi|cap nhat|danh dau|dong|huy|tao|xin cap|de nghi cap|bo sung|bat dau|ban giao|chuan bi|mo lai|thuc hien|xu ly|approve|reject|reply|claim|assign|create|update|close|reopen|resolve)\b/.test(direct)||/^(?:lam|chap nhan)\b/.test(direct)&&requestsPlanExecution(direct);
  });
}
