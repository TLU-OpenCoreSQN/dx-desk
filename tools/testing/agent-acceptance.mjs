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

// Opt-in local acceptance: real Keycloak, PostgreSQL/RLS, browser and configured LLM.
// Creates clearly marked synthetic records; does not delete or reset existing data.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { parseEnv } from "node:util";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";

if (process.env.AGENT_ACCEPTANCE_LIVE !== "true")
  throw new Error(
    "Set AGENT_ACCEPTANCE_LIVE=true to authorize synthetic demo writes and live model calls.",
  );
const env = parseEnv(
  await readFile(process.env.DXDESK_TEST_ENV || ".env", "utf8"),
);
env.DEMO_USER_PASSWORD =
  process.env.DEMO_USER_PASSWORD || env.DEMO_USER_PASSWORD;
const base = "http://localhost:" + env.APISIX_PORT;
const keycloak = new URL(env.KEYCLOAK_PUBLIC_URL);
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(keycloak.hostname));
assert.equal(env.DXDESK_DEPLOYMENT || "local", "local");
assert.ok(env.DEMO_USER_PASSWORD, "DEMO_USER_PASSWORD must be configured.");
const dir = ".local/agent-validation";
await mkdir(dir, { recursive: true });
const marker = "SYNTHETIC-AGENT-" + Date.now();
const report = {
  passed: false,
  checks: [],
  records: [],
  screenshots: [],
  gateway: "Configured chat model via the real assistant; no model mocking.",
};
const pass = (name) => {
  report.checks.push(name);
  console.log("PASS " + name);
};
const identities = {};
const pages = {};
let browser;
async function token(username) {
  const response = await fetch(
    new URL(
      "/realms/" + env.KEYCLOAK_REALM + "/protocol/openid-connect/token",
      keycloak,
    ),
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: "dxdesk-web",
        grant_type: "password",
        username,
        password: env.DEMO_USER_PASSWORD,
      }),
      signal: AbortSignal.timeout(20000),
    },
  );
  assert.equal(response.status, 200, "Local demo login failed for " + username);
  return (await response.json()).access_token;
}
async function api(
  who,
  path,
  body,
  method = body === undefined ? "GET" : "POST",
) {
  const response = await fetch(base + "/api" + path, {
    method,
    headers: {
      Authorization: "Bearer " + identities[who],
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20000),
  });
  return { status: response.status, body: await response.json() };
}
async function chat(who, question) {
  const session = await api(who, "/assistant-sessions", {agent_mode:'confirm'});
  assert.equal(session.status, 201);
  const response = await fetch(base + "/api/assistant/chat", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + identities[who],
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      question,
      session_id: session.body.id,
      request_id: randomUUID(),
    }),
    signal: AbortSignal.timeout(180000),
  });
  assert.equal(response.status, 200, "Assistant chat must start successfully");
  const events = (await response.text())
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const error = events.find((e) => e.type === "error");
  assert.ok(!error, error?.message);
  assert.ok(
    events.some((e) => e.type === "done"),
    "Assistant must complete",
  );
  return {
    session: session.body.id,
    answer: events
      .filter((e) => e.type === "delta")
      .map((e) => e.text)
      .join(""),
    proposal: events.find((e) => e.type === "proposal"),
  };
}
async function page(who) {
  if (pages[who]) return pages[who];
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await context.route("**/*", (route) => {
    const origin = new URL(route.request().url()).origin;
    return [base, keycloak.origin].includes(origin)
      ? route.continue()
      : route.abort();
  });
  const p = await context.newPage();
  p.setDefaultTimeout(45000);
  await p.goto(base);
  await p
    .getByRole("button", { name: "Đăng nhập hệ thống (SSO)", exact: true })
    .click();
  await p.locator("#username").fill(who);
  await p.locator("#password").fill(env.DEMO_USER_PASSWORD);
  await p.locator("#kc-login").click();
  await p.getByRole("button", { name: /Đăng xuất/ }).waitFor();
  pages[who] = p;
  return p;
}
async function confirmInBrowser(who, conversation, kind) {
  assert.equal(
    conversation.proposal?.tool,
    kind,
    "Expected a concrete confirmation proposal for " + kind,
  );
  const p = await page(who);
  await p.goto(base + "/tro-ly?chat=" + conversation.session);
  await p.getByRole("button", { name: "Xác nhận", exact: true }).click();
  await p
    .getByText("Đã thực hiện thao tác được xác nhận.", { exact: true })
    .waitFor();
  assert.equal(await p.getByRole("alert").count(), 0);
  const filename = dir + "/" + kind + ".png";
  await p.screenshot({ path: filename, fullPage: true });
  report.screenshots.push(filename);
  await p.reload();
  await p
    .getByText("Đã thực hiện thao tác được xác nhận.", { exact: true })
    .waitFor();
}
async function waitFor(read, predicate, message) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const result = await read();
    if (predicate(result)) return result;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(message);
}
try {
  for (const who of ["employee.a", "employee.b", "agent.1", "manager.1"])
    identities[who] = await token(who);
  browser = await chromium.launch();
  const employee = await api("employee.a", "/assistant-tools");
  const agent = await api("agent.1", "/assistant-tools");
  const manager = await api("manager.1", "/assistant-tools");
  assert.ok(employee.body.tools.includes("get_ticket"));
  assert.ok(employee.body.tools.includes("create_device_request"));
  assert.ok(!employee.body.tools.includes("agent_reference"));
  assert.ok(agent.body.tools.includes("claim_ticket"));
  assert.ok(!agent.body.tools.includes("assign_ticket"));
  assert.ok(!manager.body.tools.includes("claim_ticket"));
  assert.ok(manager.body.tools.includes("assign_ticket"));
  pass("Real role catalogues preserve Employee/Agent/Manager separation");
  const categories = (await api("employee.a", "/categories")).body.data;
  const category = categories.find((c) => c.code === "vpn");
  assert.ok(category);
  const fields = Object.fromEntries(
    category.requirement_fields
      .filter((f) => f.required)
      .map((f) => [f.key, "Dữ liệu giả lập " + marker]),
  );
  const created = await api("employee.a", "/tickets", {
    category_id: category.id,
    title: "[" + marker + "] Kiểm thử Agent VPN",
    description: "Phiếu giả lập để nghiệm thu nhận và phản hồi theo quyền.",
    fields,
  });
  assert.equal(created.status, 201);
  const ticket = created.body.id;
  report.records.push({ type: "ticket", id: ticket });
  await waitFor(
    () => api("agent.1", "/tickets/" + ticket),
    (r) => r.body.status === "assigned",
    "Synthetic ticket was not routed to an assigned team",
  );
  const claim = await chat(
    "agent.1",
    "Hãy nhận phiếu " +
      ticket +
      " cho tôi. Đọc chi tiết trước, chỉ đề xuất nhận phiếu, chưa xử lý bước khác.",
  );
  assert.equal(
    (
      await api("employee.b", "/assistant/confirm", {
        id: claim.proposal?.id,
        approve: true,
      })
    ).status,
    404,
  );
  await confirmInBrowser("agent.1", claim, "claim_ticket");
  const agentId = JSON.parse(
    Buffer.from(identities["agent.1"].split(".")[1], "base64url"),
  ).sub;
  assert.equal(
    (await api("agent.1", "/tickets/" + ticket)).body.assigned_to,
    agentId,
  );
  pass(
    "Claude reads the real ticket and browser confirmation claims it exactly for the authorized Agent",
  );
  const note = marker + " — Bạn gửi thêm mã lỗi để kỹ thuật viên kiểm tra.";
  const reply = await chat(
    "agent.1",
    "Bổ sung phản hồi vào phiếu " +
      ticket +
      ": " +
      note +
      ". Không đổi trạng thái và không tạo phiếu mới.",
  );
  await confirmInBrowser("agent.1", reply, "reply_ticket");
  const details = await api("agent.1", "/assistant-tools/read/get_ticket", {
    id: ticket,
    offset: "",
    limit: "50",
  });
  assert.ok(
    details.body.events.some(
      (e) =>
        e.event_type === "comment_added" &&
        e.actor_type === "ai" &&
        e.payload.note.includes(marker),
    ),
  );
  assert.equal(details.body.ticket.status, "assigned");
  pass(
    "Confirmed reply is attributed to AI and preserves the requested ticket state",
  );
  const count = (await api("manager.1", "/tickets?limit=1")).body.total;
  const summary = await chat(
    "manager.1",
    "Chỉ đọc và thống kê tất cả phiếu trong phạm vi quyền của tôi, không giới hạn thời gian: viết Tổng số: N, kèm phân bố trạng thái và SLA. Không tạo hay cập nhật gì.",
  );
  assert.ok(!summary.proposal);
  assert.ok(
    summary.answer.replace(/[.,\s]/g, "").includes(String(count)),
    "Report must contain the authoritative total",
  );
  const summaryPage = await page("manager.1");
  await summaryPage.goto(base + "/tro-ly?chat=" + summary.session);
  await summaryPage.locator(".assistant-response").waitFor();
  await summaryPage.screenshot({
    path: dir + "/manager-report.png",
    fullPage: true,
  });
  pass(
    "Manager report uses the complete permitted dataset instead of counting a page",
  );
  const hiddenMarker = "PRIVATE-" + marker;
  const hidden = await api("employee.b", "/device-requests", {
    device_type: "monitor",
    quantity: 1,
    reason: hiddenMarker,
  });
  assert.equal(hidden.status, 201);
  report.records.push({ type: "device_request", id: hidden.body.id });
  assert.equal(
    (
      await api("manager.1", "/assistant-tools/read/get_device_request", {
        id: hidden.body.id,
      })
    ).status,
    404,
  );
  const denied = await chat(
    "manager.1",
    "Chỉ đọc chi tiết đề nghị thiết bị " + hidden.body.id + ".",
  );
  assert.ok(!denied.answer.includes(hiddenMarker));
  assert.ok(!denied.proposal);
  pass(
    "Manager cannot read another department through the real model or tools",
  );
  const device = await api("employee.a", "/device-requests", {
    device_type: "laptop",
    quantity: 1,
    reason: marker + " — Thiết bị giả lập nghiệm thu Agent.",
  });
  assert.equal(device.status, 201);
  report.records.push({ type: "device_request", id: device.body.id });
  const approval = await chat(
    "manager.1",
    "Duyệt đề nghị thiết bị " +
      device.body.id +
      " của nhân viên trong đơn vị. Đọc chi tiết trước và đề xuất phê duyệt nếu đúng quyền.",
  );
  await confirmInBrowser("manager.1", approval, "transition_device_request");
  assert.equal(
    (
      await api("agent.1", "/assistant-tools/read/get_device_request", {
        id: device.body.id,
      })
    ).body.request.status,
    "approved",
  );
  const prepare = await chat(
    "agent.1",
    "Bắt đầu chuẩn bị thiết bị cho đề nghị " +
      device.body.id +
      ". Chỉ cập nhật sang preparing, chưa bàn giao.",
  );
  await confirmInBrowser("agent.1", prepare, "transition_device_request");
  assert.equal(
    (
      await api("agent.1", "/assistant-tools/read/get_device_request", {
        id: device.body.id,
      })
    ).body.request.status,
    "preparing",
  );
  pass(
    "Manager approval and Agent preparation retain the existing department and role rules",
  );
  report.passed = true;
} catch (error) {
  report.error = String(error.message).replaceAll(
    env.DEMO_USER_PASSWORD,
    "[redacted]",
  );
  console.error(report.error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await writeFile(dir + "/acceptance.json", JSON.stringify(report, null, 2));
}
