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

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { PoolClient } from 'pg';
import { AuthRequest, JwtGuard, type UserClaims } from './auth';
import { Database } from './database';
import { agentMode } from './agent-policy';
import { mergeAssistantMetadata } from './assistant-ledger';

export function requireAssistantProof(
  owner: string,
  scope: string,
  body: unknown,
  proof: string | undefined,
) {
  const key = process.env.ASSISTANT_ACTION_KEY;
  if (!key || key.length < 32 || !proof || !/^[a-f0-9]{64}$/.test(proof))
    throw new ForbiddenException('Yêu cầu phải qua dịch vụ trợ lý.');
  const expected = createHmac('sha256', key)
    .update(JSON.stringify([owner, scope, body]))
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(proof, 'hex')))
    throw new ForbiddenException('Chữ ký trợ lý không hợp lệ.');
}

const EXPIRED_TURN_MESSAGE = 'Phiên trả lời đã bị gián đoạn. Bạn có thể gửi tiếp tin nhắn.';
async function defaultMode(client:PoolClient,request:AuthRequest){
  const stored=(await client.query('SELECT agent_mode FROM private.assistant_preferences WHERE owner_id=$1',[request.claims.sub])).rows[0]?.agent_mode;
  return stored??'autonomous';
}
async function rememberMode(client:PoolClient,mode:string){
  await client.query(`INSERT INTO private.assistant_preferences(agent_mode) VALUES($1)
    ON CONFLICT(owner_id) DO UPDATE SET agent_mode=excluded.agent_mode,updated_at=now()`,[mode]);
}

async function lockSession(client: PoolClient, id: string) {
  const session = (
    await client.query('SELECT * FROM private.assistant_sessions WHERE id=$1 FOR UPDATE', [id])
  ).rows[0];
  if (!session) throw new NotFoundException('Cuộc trò chuyện không tồn tại.');
  await client.query(
    `UPDATE private.assistant_turns SET status='interrupted',finished_at=now(),
    metadata=metadata||jsonb_build_object('error',$2::text,'phase','finished')
    WHERE session_id=$1 AND status='pending' AND lease_until<=now()`,
    [id, EXPIRED_TURN_MESSAGE],
  );
  return session;
}

function offsetValue(raw: string | undefined) {
  if (raw === undefined) return 0;
  if (!/^\d{1,9}$/.test(raw)) throw new BadRequestException('Vị trí trang không hợp lệ.');
  return Number(raw);
}

@Controller('api/assistant-sessions')
@UseGuards(JwtGuard)
export class AssistantSessionsController {
  constructor(private readonly db: Database) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() request: AuthRequest, @Query('offset') raw?: string) {
    const offset = offsetValue(raw);
    return this.db.asUser(request.claims, async (client) => {
      const rows = (
        await client.query(
          `SELECT s.id,s.title,s.agent_mode,s.created_at,s.updated_at,
          (SELECT t.id FROM private.assistant_turns t WHERE t.session_id=s.id AND t.status='pending'
            AND t.lease_until>now() LIMIT 1) AS active_turn_id FROM private.assistant_sessions s
        ORDER BY updated_at DESC,id LIMIT 51 OFFSET $1`,
          [offset],
        )
      ).rows;
      return { data: rows.slice(0, 50), has_more: rows.length > 50,default_agent_mode:await defaultMode(client,request) };
    });
  }

  @Post()
  create(@Req() request: AuthRequest, @Body() body: Record<string, unknown>) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key=>key!=='agent_mode'))
      throw new BadRequestException('Cuộc trò chuyện mới nhận nội dung rỗng.');
    return this.db.asUser(
      request.claims,
      async (client) => {
        const mode=agentMode(body.agent_mode??await defaultMode(client,request),request.claims);
        if(body.agent_mode!==undefined)await rememberMode(client,mode);
        return (await client.query(`INSERT INTO private.assistant_sessions(agent_mode) VALUES($1)
          RETURNING id,title,agent_mode,created_at,updated_at`,[mode])).rows[0];
      },
    );
  }

  @Get('proposals/:proposalId')
  @Header('Cache-Control', 'no-store')
  proposal(@Req() request: AuthRequest, @Param('proposalId', ParseUUIDPipe) id: string) {
    return this.db.asUser(request.claims, async (client) => {
      const row = (
        await client.query(
          `SELECT t.session_id,t.metadata->'proposal' AS proposal,s.agent_mode AS current_agent_mode FROM private.assistant_turns t
          JOIN private.assistant_sessions s ON s.id=t.session_id
        WHERE t.metadata->'proposal'->>'id'=$1 AND t.status='complete'`,
          [id],
        )
      ).rows[0];
      if (row?.proposal.status === 'applied') {
        return { id, session_id: row.session_id, tool: row.proposal.tool, args: row.proposal.fields,
          status: 'applied', result: row.proposal.result };
      }
      if (!row || row.proposal.status !== 'pending' || Date.parse(row.proposal.expires_at) <= Date.now()) {
        throw new NotFoundException('Đề xuất đã hết hạn hoặc đã được xử lý.');
      }
      return { id, session_id: row.session_id, tool: row.proposal.tool, args: row.proposal.fields,
        execution:row.proposal.execution,agent_mode:row.proposal.agent_mode,current_agent_mode:row.current_agent_mode };
    });
  }

  @Post('proposals/:proposalId/cancel')
  @HttpCode(200)
  cancel(@Req() request: AuthRequest, @Param('proposalId', ParseUUIDPipe) id: string) {
    return this.db.asUser(request.claims, async (client) => {
      // Serialize cancellation with approval on the same conversation row.
      const row = (
        await client.query(
          `SELECT session_id FROM private.assistant_turns
        WHERE metadata->'proposal'->>'id'=$1`,
          [id],
        )
      ).rows[0];
      if (!row) throw new NotFoundException();
      await lockSession(client, row.session_id);
      const changed = await client.query(
        `UPDATE private.assistant_turns SET metadata=jsonb_set(metadata,'{proposal,status}','"cancelled"')
        WHERE metadata->'proposal'->>'id'=$1 AND metadata->'proposal'->>'status'='pending'`,
        [id],
      );
      if (!changed.rowCount) throw new ConflictException('Đề xuất đã được xử lý.');
      return { status: 'cancelled' };
    });
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  read(
    @Req() request: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('before') before?: string,
  ) {
    if (before && !/^\d{1,18}$/.test(before)) throw new BadRequestException('Mốc lịch sử không hợp lệ.');
    return this.db.asUser(request.claims, async (client) => {
      const session = (await client.query(
        'SELECT id,title,agent_mode,created_at,updated_at FROM private.assistant_sessions WHERE id=$1', [id],
      )).rows[0];
      if (!session) throw new NotFoundException('Cuộc trò chuyện không tồn tại.');
      const rows = (
        await client.query(
          `SELECT id,ordinal,question,answer,created_at,
          CASE WHEN status='pending' AND lease_until<=now() THEN 'interrupted' ELSE status END AS status,
          CASE WHEN status='pending' AND lease_until<=now()
            THEN metadata||jsonb_build_object('error',$3::text,'phase','finished') ELSE metadata END AS metadata
        FROM private.assistant_turns
        WHERE session_id=$1 AND ($2::bigint IS NULL OR ordinal<$2) ORDER BY ordinal DESC LIMIT 41`,
          [id, before ?? null, EXPIRED_TURN_MESSAGE],
        )
      ).rows;
      return {
        session: { id, title: session.title, agent_mode:session.agent_mode, created_at: session.created_at, updated_at: session.updated_at },
        turns: rows.slice(0, 40).reverse(),
        has_more: rows.length > 40,
      };
    });
  }

  @Patch(':id')
  rename(
    @Req() request: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { title?: unknown; agent_mode?: unknown },
  ) {
    if (body && Object.keys(body).length===1 && Object.hasOwn(body,'agent_mode')) {
      const mode=agentMode(body.agent_mode,request.claims);
      return this.db.asUser(request.claims,async client=>{
        await lockSession(client,id);
        if((await client.query("SELECT id FROM private.assistant_turns WHERE session_id=$1 AND status='pending'",[id])).rowCount)
          throw new ConflictException('Chờ hoặc dừng câu trả lời trước khi đổi chế độ Agent.');
        await rememberMode(client,mode);
        return (await client.query('UPDATE private.assistant_sessions SET agent_mode=$2,updated_at=now() WHERE id=$1 RETURNING id,title,agent_mode,created_at,updated_at',[id,mode])).rows[0];
      });
    }
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    if (!title || title.length > 100 || Object.keys(body).length !== 1)
      throw new BadRequestException('Tên hội thoại cần từ 1 đến 100 ký tự.');
    return this.db.asUser(request.claims, async (client) => {
      const row = (
        await client.query(
          `UPDATE private.assistant_sessions SET title=$2,automatic_title=false,updated_at=now()
        WHERE id=$1 RETURNING id,title,agent_mode,created_at,updated_at`,
          [id, title],
        )
      ).rows[0];
      if (!row) throw new NotFoundException();
      return row;
    });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    await this.db.asUser(request.claims, async (client) => {
      if (!(await client.query('DELETE FROM private.assistant_sessions WHERE id=$1', [id])).rowCount)
        throw new NotFoundException();
    });
  }

  @Post(':id/turns/start')
  @HttpCode(200)
  begin(
    @Req() request: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('x-dxdesk-assistant-proof') proof: string | undefined,
    @Body() body: { request_id?: unknown; question?: unknown },
  ) {
    requireAssistantProof(request.claims.sub, 'start:' + id, body, proof);
    if (
      typeof body.request_id !== 'string' ||
      !/^[a-f0-9-]{36}$/i.test(body.request_id) ||
      typeof body.question !== 'string' ||
      !body.question.trim() ||
      body.question.length > 8000 ||
      Object.keys(body).length !== 2
    ) {
      throw new BadRequestException('Tin nhắn không hợp lệ.');
    }
    const question = body.question;
    const requestId = body.request_id;
    return this.db.asUser(request.claims, async (client) => {
      const session = await lockSession(client, id);
      const existing = (
        await client.query('SELECT * FROM private.assistant_turns WHERE id=$1 AND session_id=$2', [
          requestId,
          id,
        ])
      ).rows[0];
      if (existing) {
        if (existing.question !== question) throw new ConflictException('Mã tin nhắn đã được sử dụng.');
        if (existing.status === 'pending') throw new ConflictException('Tin nhắn này đang được xử lý.');
        return { replay: existing };
      }
      const pending = await client.query(
        "SELECT id FROM private.assistant_turns WHERE session_id=$1 AND status='pending'",
        [id],
      );
      if (pending.rowCount)
        throw new ConflictException(
          'Cuộc trò chuyện đang có câu trả lời. Vui lòng chờ hoặc dừng trước khi gửi tiếp.',
        );
      const history = (
        await client.query(
          `SELECT ordinal,question,answer,status,metadata FROM private.assistant_turns
        WHERE session_id=$1 AND ordinal>$2 ORDER BY ordinal`,
          [id, session.summarized_through],
        )
      ).rows;
      const previousWork=(await client.query(`SELECT metadata->'work' AS work,metadata->'actions' AS actions FROM private.assistant_turns
        WHERE session_id=$1 AND metadata ? 'work' ORDER BY ordinal DESC LIMIT 1`,[id])).rows[0];
      const turn = (
        await client.query(
          `INSERT INTO private.assistant_turns(id,session_id,question) VALUES($1,$2,$3)
        RETURNING id,ordinal,created_at`,
          [requestId, id, question],
        )
      ).rows[0];
      if (session.automatic_title && !history.length && Number(session.summarized_through) === 0) {
        session.title = question.trim().replace(/\s+/g, ' ').slice(0, 80);
      }
      await client.query('UPDATE private.assistant_sessions SET title=$2,updated_at=now() WHERE id=$1', [
        id,
        session.title,
      ]);
      return {
        turn,
        session: { id, title: session.title, agent_mode:session.agent_mode },
        history,
        work:previousWork?.work,
        work_actions:previousWork?.actions,
        summary: session.context_summary,
        summarized_through: session.summarized_through,
      };
    });
  }

  @Post(':id/turns/:turnId/finish')
  @HttpCode(200)
  finish(
    @Req() request: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('turnId', ParseUUIDPipe) turnId: string,
    @Headers('x-dxdesk-assistant-proof') proof: string | undefined,
    @Body()
    body: {
      answer?: unknown;
      status?: unknown;
      metadata?: unknown;
      summary?: unknown;
      summarized_through?: unknown;
    },
  ) {
    requireAssistantProof(request.claims.sub, 'finish:' + id + ':' + turnId, body, proof);
    return persistAssistantTurn(this.db, request.claims, id, turnId, body);
  }
}

interface AssistantTurnResult {
  answer?: unknown;
  status?: unknown;
  metadata?: unknown;
  summary?: unknown;
  summarized_through?: unknown;
}

function persistAssistantTurn(db: Database, claims: UserClaims, id: string, turnId: string, body: AssistantTurnResult) {
  if (
    typeof body.answer !== 'string' ||
    body.answer.length > 16000 ||
    !['complete', 'error', 'interrupted'].includes(String(body.status)) ||
    !body.metadata ||
    typeof body.metadata !== 'object' ||
    Array.isArray(body.metadata) ||
    JSON.stringify(body.metadata).length > 96000 ||
    (body.summary !== undefined && (typeof body.summary !== 'string' || body.summary.length > 12000)) ||
    (body.summarized_through !== undefined && !/^\d{1,18}$/.test(String(body.summarized_through)))
  ) {
    throw new BadRequestException('Phản hồi trợ lý không hợp lệ.');
  }
  return db.asUser(claims, async (client) => {
    await lockSession(client, id);
    const turn = (
      await client.query('SELECT * FROM private.assistant_turns WHERE id=$1 AND session_id=$2', [
        turnId,
        id,
      ])
    ).rows[0];
    if (!turn) throw new NotFoundException();
    if (turn.status !== 'pending') {
      if (turn.status === body.status && turn.answer === body.answer) return { status: turn.status };
      throw new ConflictException('Lượt trả lời đã kết thúc.');
    }
    const metadata=mergeAssistantMetadata(turn.metadata,body.metadata);
    await client.query(
      `UPDATE private.assistant_turns SET answer=$2,status=$3,metadata=$4::jsonb,finished_at=now()
      WHERE id=$1`,
      [turnId, body.answer, body.status, JSON.stringify(metadata)],
    );
    if (body.summary !== undefined && body.summarized_through !== undefined) {
      await client.query(
        `UPDATE private.assistant_sessions SET context_summary=$2,summarized_through=$3
        WHERE id=$1 AND summarized_through<=$3 AND $3::bigint<$4::bigint`,
        [id, body.summary, String(body.summarized_through), turn.ordinal],
      );
    }
    await client.query('UPDATE private.assistant_sessions SET updated_at=now() WHERE id=$1', [id]);
    return { status: body.status };
  });
}

// Only finalizes an already authorized turn. Service HMAC binds the owner, session, turn and
// exact result; user RLS remains active. This path is internal and never renews a user JWT.
@Controller('internal/assistant-sessions')
export class InternalAssistantSessionsController {
  constructor(private readonly db: Database) {}

  @Post(':id/turns/:turnId/checkpoint')
  @HttpCode(200)
  checkpoint(
    @Param('id',ParseUUIDPipe) id:string,
    @Param('turnId',ParseUUIDPipe) turnId:string,
    @Headers('x-dxdesk-assistant-proof') proof:string|undefined,
    @Body() body:{owner_id?:unknown;result?:AssistantTurnResult},
  ) {
    const owner=body?.owner_id;
    const result=body?.result;
    if(!body||Object.keys(body).length!==2||typeof owner!=='string'||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner)||
      !result||Object.keys(result).some(key=>!['answer','status','metadata'].includes(key))||
      result.status!=='pending'||typeof result.answer!=='string'||result.answer.length>16000||
      !result.metadata||typeof result.metadata!=='object'||Array.isArray(result.metadata)||JSON.stringify(result.metadata).length>96000||
      !['thinking','responding','executing'].includes(String((result.metadata as Record<string,unknown>).phase)))
      throw new BadRequestException('Tiến độ hội thoại không hợp lệ.');
    requireAssistantProof(owner,'checkpoint:'+id+':'+turnId,result,proof);
    return this.db.asUser({sub:owner,role:'authenticated',realm_access:{roles:['Employee']}},async client=>{
      await lockSession(client,id);
      const previous=(await client.query('SELECT metadata FROM private.assistant_turns WHERE id=$1 AND session_id=$2',[turnId,id])).rows[0]?.metadata;
      const changed=await client.query(`UPDATE private.assistant_turns SET answer=$3,metadata=$4::jsonb,lease_until=now()+interval '5 minutes'
        WHERE id=$1 AND session_id=$2 AND status='pending' RETURNING id`,[turnId,id,result.answer,JSON.stringify(mergeAssistantMetadata(previous,result.metadata))]);
      if(!changed.rowCount)throw new ConflictException('Lượt trả lời đã kết thúc hoặc không tồn tại.');
      return {status:'pending'};
    });
  }

  @Post(':id/turns/:turnId/finish')
  @HttpCode(200)
  finish(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('turnId', ParseUUIDPipe) turnId: string,
    @Headers('x-dxdesk-assistant-proof') proof: string | undefined,
    @Body() body: { owner_id?: unknown; result?: AssistantTurnResult },
  ) {
    const owner = body?.owner_id;
    if (!body || typeof owner !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner) ||
        Object.keys(body).length !== 2 || !body.result || typeof body.result !== 'object' || Array.isArray(body.result)) {
      throw new BadRequestException('Kết quả hội thoại nội bộ không hợp lệ.');
    }
    requireAssistantProof(owner, 'finish:' + id + ':' + turnId, body.result, proof);
    return persistAssistantTurn(this.db, { sub: owner, role: 'authenticated', realm_access: { roles: ['Employee'] } }, id, turnId, body.result);
  }
}
