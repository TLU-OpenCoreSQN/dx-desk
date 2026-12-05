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

import test from "node:test";
import assert from "node:assert/strict";
import {
  agentWriteArgs,
  AgentReadController,
  performAgentWrite,
  presentAgentData,
} from "../dist/agent-tools.js";
import { AssistantToolsController } from "../dist/assistant-tools.js";
const id = "10000000-0000-4000-8000-000000000001";
test('agent timestamps carry Vietnam offset without changing the instant or user strings',()=>{
  const date=new Date('2026-12-03T19:46:00Z');
  const original={created_at:date,request_fields:{typed_date:'2026-12-03T19:46:00Z'},events:[{created_at:date}]};
  const result=presentAgentData(original);
  assert.equal(result.created_at,'2026-12-04T02:46:00.000+07:00');
  assert.equal(Date.parse(result.created_at),date.getTime());
  assert.equal(result.events[0].created_at,result.created_at);
  assert.equal(result.request_fields.typed_date,original.request_fields.typed_date);
  assert.ok(original.created_at instanceof Date);
});
const user = (role) => ({
  claims: { sub: id, role: "authenticated", realm_access: { roles: [role] } },
});
test("staff tools are not exposed to employees and Manager does not inherit Agent claim capability", (t) => {
  const previous = process.env.ASSISTANT_ACTION_KEY;
  process.env.ASSISTANT_ACTION_KEY = "0123456789abcdef0123456789abcdef";
  t.after(() => {
    if (previous === undefined) delete process.env.ASSISTANT_ACTION_KEY;
    else process.env.ASSISTANT_ACTION_KEY = previous;
  });
  const controller = new AssistantToolsController({});
  assert.ok(controller.list(user("Employee")).tools.includes("get_ticket"));
  assert.ok(controller.list(user("Employee")).tools.includes("reply_ticket"));
  assert.ok(controller.list(user("Employee")).tools.includes("create_device_request"));
  assert.ok(!controller.list(user("Employee")).tools.includes("operations_report"));
  assert.ok(controller.list(user("Agent")).tools.includes("claim_ticket"));
  assert.ok(!controller.list(user("Agent")).tools.includes("assign_ticket"));
  assert.ok(controller.list(user("Manager")).tools.includes("assign_ticket"));
  assert.ok(!controller.list(user("Manager")).tools.includes("claim_ticket"));
});
test("read endpoint rejects staff-only reference access for Employee outside the catalogue", () => {
  const controller = new AgentReadController({
    asUser: () => assert.fail("must not reach database"),
  });
  assert.throws(
    () =>
      controller.read(user("Employee"), "agent_reference", {}),
    /kỹ thuật viên/,
  );
});
test("write parameters reject identity/SQL injection, missing versions and unknown keys", () => {
  const valid = {
    id,
    expected_version: "2",
    message: "Thông tin bổ sung từ kỹ thuật viên.",
  };
  for (const args of [
    { ...valid, role: "Manager" },
    { ...valid, id: "' OR true --" },
    { ...valid, expected_version: "" },
    { ...valid, message: "a" },
  ])
    assert.throws(() =>
      agentWriteArgs("reply_ticket", args, user("Agent").claims),
    );
  assert.throws(
    () =>
      agentWriteArgs(
        "assign_ticket",
        { id, expected_version: "2", assignee_id: id, note: "Phân công lại" },
        user("Agent").claims,
      ),
    /quản lý/,
  );
});
test("changed ticket version blocks the entire effect before calling a mutating function", async () => {
  const queries = [];
  const client = {
    query: async (sql) => {
      queries.push(sql);
      return { rows: [{ id, ticket_version: 3, status: "assigned" }] };
    },
  };
  await assert.rejects(
    () =>
      performAgentWrite(client, user("Agent").claims, "claim_ticket", {
        id,
        expected_version: "2",
      }),
    /đã thay đổi/,
  );
  assert.ok(!queries.some((sql) => sql.includes("private.claim_ticket")));
});
