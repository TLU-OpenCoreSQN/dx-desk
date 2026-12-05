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

export function ticketInputQuestion(args,categories){
  const category=categories?.find(item=>item.code===args.category);
  if(!category)return 'Bạn muốn tạo phiếu thuộc danh mục nào? Hãy mô tả vấn đề để mình chọn đúng biểu mẫu.';
  let fields;try{fields=JSON.parse(args.fields??'{}');}catch{return 'Thông tin bổ sung chưa hợp lệ. Bạn cung cấp lại các thông tin của biểu mẫu nhé.';}
  if(!fields||typeof fields!=='object'||Array.isArray(fields))return 'Bạn cung cấp thông tin bổ sung của biểu mẫu bằng nội dung cụ thể nhé.';
  const missing=(category.requirement_fields??[]).filter(spec=>spec.required&&(typeof fields[spec.key]!=='string'||!fields[spec.key].trim()||/^(?:chưa cung cấp|không rõ|unknown|n\/a)$/i.test(fields[spec.key].trim())));
  return missing.length?'Để tạo phiếu “'+args.title+'”, bạn bổ sung giúp mình: '+missing.map(spec=>spec.label??spec.key).join('; ')+'. Mình đã giữ nội dung yêu cầu, chưa tạo phiếu khi thiếu thông tin.':null;
}
export function deviceInputQuestion(args){
  const missing=[];
  if(!['laptop','monitor','keyboard','mouse','other'].includes(args.device_type))missing.push('loại thiết bị (máy tính xách tay, màn hình, bàn phím, chuột hoặc loại khác)');
  if(args.device_type==='other'&&(typeof args.device_name!=='string'||args.device_name.trim().length<2))missing.push('tên thiết bị cụ thể (ví dụ máy chiếu mini, tai nghe)');
  if(!/^(?:[1-9]|10)$/.test(args.quantity??''))missing.push('số lượng từ 1 đến 10');
  if(typeof args.reason!=='string'||args.reason.trim().length<10||/^(?:chưa cung cấp|không rõ|unknown|n\/a)$/i.test(args.reason.trim()))missing.push('lý do cần cấp thiết bị');
  return missing.length?'Để tạo đề nghị cấp thiết bị, bạn bổ sung: '+missing.join('; ')+'. Mình giữ thông tin đã có và chưa gửi đề nghị khi thiếu dữ kiện.':null;
}
