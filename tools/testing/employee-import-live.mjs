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

// Isolated PostgreSQL + mock identity service; never sends real activation emails.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { createServer as netServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID } from 'node:crypto';
import EmbeddedPostgres from 'embedded-postgres';
import pg from '../../apps/api/node_modules/pg/lib/index.js';
import { EmployeeImportService } from '../../apps/api/dist/employee-import.js';

const root = resolve(import.meta.dirname, '../..');
await mkdir(resolve(root, '.local'), { recursive: true });
const directory = await mkdtemp(resolve(root, '.local/employee-import-test-'));
const probe = netServer(); await new Promise(r => probe.listen(0, '127.0.0.1', r));
const port = probe.address().port; await new Promise(r => probe.close(r));
const cluster = new EmbeddedPostgres({ databaseDir: resolve(directory, 'pg'), user: 'postgres', password: 'test-only', port,
  persistent: true, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {}, onError: () => {} });
const users = new Map(); let created = 0, invitations = 0;
const identity = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://test'); let body = '';
    for await (const chunk of request) body += chunk;
    const send = (value, status = 200) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(value)); };
    if (path.pathname.endsWith('/token')) return send({ access_token: 'test-token', expires_in: 300 });
    if (request.headers.authorization !== 'Bearer test-token') return send({}, 401);
    if (path.pathname.endsWith('/users') && request.method === 'POST') {
      const user = JSON.parse(body);
      if (users.has(user.username)) return send({}, 409);
      user.id = randomUUID(); user.roles = []; users.set(user.username, user); created++;
      return send(null, 201);
    }
    if (path.pathname.endsWith('/users')) return send([...users.values()].filter(user => user.username === path.searchParams.get('username') || user.email === path.searchParams.get('email')));
    if (path.pathname.includes('/roles/')) return send({ id: 'role', name: path.pathname.split('/').at(-1) });
    const user = [...users.values()].find(user => path.pathname.includes(user.id));
    if (!user) return send({}, 404);
    if (path.pathname.endsWith('/role-mappings/realm')) {
      if (request.method === 'POST') { user.roles = JSON.parse(body); return send(null); }
      return send(user.roles);
    }
    if (path.pathname.endsWith('/execute-actions-email')) {
      invitations++;
      if (user.username === 'partial') return send({}, 400);
      return send(null);
    }
    if (request.method === 'PUT') Object.assign(user, JSON.parse(body));
    return send(user);
  } catch { response.writeHead(500); response.end(); }
});
let admin, api;
try {
  await cluster.initialise(); await cluster.start();
  admin = new pg.Pool({ host: '127.0.0.1', port, database: 'postgres', user: 'postgres', password: 'test-only' });
  await admin.query(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE ticket_automation;
    CREATE ROLE api_login LOGIN NOINHERIT PASSWORD 'test-api'; CREATE SCHEMA private;
    REVOKE ALL ON SCHEMA private FROM PUBLIC;
    CREATE TABLE public.teams(id uuid PRIMARY KEY,name text,active boolean);
    CREATE TABLE private.team_members(team_id uuid REFERENCES public.teams,user_id uuid,display_name text,active boolean,agent_eligible boolean NOT NULL DEFAULT false,PRIMARY KEY(team_id,user_id));
    INSERT INTO public.teams VALUES ('30000000-0000-4000-8000-000000000001','IT Support',true);`);
  await admin.query(await readFile(resolve(root, 'db/migrations/032_employee_imports.sql'), 'utf8'));
  await admin.query(await readFile(resolve(root, 'db/migrations/036_employee_import_agent_eligibility.sql'), 'utf8'));
  const acl = await admin.query("SELECT has_table_privilege('authenticated','private.employee_imports','SELECT') AS reports, has_function_privilege('authenticated','private.employee_import_roster(uuid,text,uuid[],boolean)','EXECUTE') AS roster");
  assert.deepEqual(acl.rows[0], { reports: false, roster: false });
  console.log('PASS migration and restricted database grants');
  api = new pg.Pool({ host: '127.0.0.1', port, database: 'postgres', user: 'api_login', password: 'test-api', max: 5 });
  await new Promise(r => identity.listen(0, '127.0.0.1', r));
  process.env.EMPLOYEE_IMPORT_KEYCLOAK_URL = `http://127.0.0.1:${identity.address().port}`;
  process.env.KEYCLOAK_REALM = 'test'; process.env.EMPLOYEE_IMPORT_CLIENT_SECRET = 'fake-secret';
  const service = new EmployeeImportService({ pool: api }); const owner = randomUUID();
  const wait = async (id, state) => {
    for (let i = 0; i < 100; i++) { const job = await service.get(owner, id); if (job.state === state) return job; await delay(50); }
    assert.fail('Job did not reach ' + state);
  };
  const input = 'tai_khoan,ho_ten,email,vai_tro,nhom_xu_ly,don_vi\n' +
    'good,Valid Person,good@example.com,Agent,IT Support,phong-it\npartial,Partial Person,partial@example.com,Employee,,\nbad,Invalid Person,invalid,Employee,,\n';
  const allowedRoles = ['Employee', 'Agent', 'Manager'];
  const preview = await service.preview(owner, { file_name: 'test.csv', csv: input }, allowedRoles);
  const ready = await wait(preview.id, 'ready');
  assert.equal(created, 0); assert.equal(ready.rows.length, 3); assert.equal(ready.rows[2].status, 'failed');
  await assert.rejects(service.get(randomUUID(), preview.id), e => e.getStatus() === 404);
  await assert.rejects(service.confirm(owner, preview.id, false, allowedRoles), e => e.getStatus() === 400);
  await service.confirm(owner, preview.id, true, allowedRoles);
  const complete = await wait(preview.id, 'completed');
  assert.deepEqual(complete.summary, { total: 3, success: 1, partial: 1, failed: 1, skipped: 0, unknown: 0, pending: 0 });
  assert.equal(created, 2); assert.equal(invitations, 2);
  assert.equal((await admin.query('SELECT count(*)::int AS n FROM private.team_members')).rows[0].n, 1);
  console.log('PASS preview without writes, skip-invalid consent, ownership and mixed detailed results');
  await service.confirm(owner, preview.id, true);
  assert.equal(created, 2); assert.equal(invitations, 2);
  const secondInstance = new EmployeeImportService({ pool: api });
  assert.equal((await secondInstance.get(owner, preview.id)).rows[1].steps.at(-1).status, 'failed');
  console.log('PASS duplicate confirmation is idempotent and results survive a service instance change');
  const restricted = await service.preview(owner, { file_name: 'restricted.csv', csv: input }, allowedRoles);
  await wait(restricted.id, 'ready');
  await assert.rejects(service.confirm(owner, restricted.id, false, ['Employee']), e => e.getStatus() === 400);
  await service.confirm(owner, restricted.id, true, ['Employee']);
  const restrictedResult = await wait(restricted.id, 'completed');
  assert.equal(restrictedResult.rows[0].status, 'failed');
  assert.ok(restrictedResult.rows[0].errors.some(message => message.includes('không có quyền')));
  assert.equal(created, 2);
  console.log('PASS confirmation rechecks changed role scope and never provisions a higher role');
  const orphan = randomUUID();
  await api.query("INSERT INTO private.employee_imports(id,owner_id,file_name,state,report) VALUES($1,$2,'orphan.csv','running',$3)", [orphan, owner, JSON.stringify({ rows: [{ ...ready.rows[0], status: 'pending', steps: [{ name: 'account', status: 'running', message: 'Creating' }] }] })]);
  const recovered = await secondInstance.get(owner, orphan);
  assert.equal(recovered.state, 'interrupted'); assert.equal(recovered.rows[0].status, 'unknown'); assert.equal(recovered.rows[0].steps[0].status, 'unknown');
  assert.equal(created, 2);
  console.log('PASS interrupted external write is reported unknown and never replayed automatically');
  const lock = await api.connect(); await lock.query('SELECT pg_advisory_lock(732032)');
  try { await assert.rejects(service.preview(owner, {file_name: 'x.csv', csv: input}), e => e.getStatus() === 409); }
  finally { await lock.query('SELECT pg_advisory_unlock(732032)'); lock.release(); }
  console.log('PASS concurrent imports are rejected across connections');
} finally {
  await api?.end(); await admin?.end();
  identity.closeAllConnections(); await new Promise(r => identity.close(r));
  await cluster.stop();
}
