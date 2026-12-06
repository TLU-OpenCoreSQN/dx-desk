// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Thông báo trong ứng dụng. Quyền đọc do RLS (migration 042) quyết định; API chỉ gộp trạng thái đã đọc.
import { Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { AuthRequest, JwtGuard } from './auth';
import { Database } from './database';
import { ListQuery } from './dto';

export const NOTIFICATION_GROUPS = {
  ticket: ['ticket_routed', 'ticket_assigned', 'ticket_assigned_requester', 'ticket_status', 'ticket_waiting_user',
    'ticket_reopened', 'approval_requested', 'approval_rejected'],
  sla: ['sla_warning', 'sla_breached'],
  device: ['device_created', 'device_approved', 'device_rejected', 'device_handed_over'],
  account: ['account_changed'],
} as const;

export class NotificationListQuery extends ListQuery {
  @IsOptional() @Transform(({ value }) => value === '1' || value === 'true') unread?: boolean;
  @IsOptional() @IsIn(Object.keys(NOTIFICATION_GROUPS)) group?: keyof typeof NOTIFICATION_GROUPS;
}

const LIST_SELECT = `SELECT n.id, n.kind, n.title, n.subject, n.ticket_id, n.request_id, n.created_at,
  (r.read_at IS NOT NULL) AS read, r.read_at
  FROM public.notifications n
  LEFT JOIN public.notification_reads r ON r.notification_id = n.id AND r.user_id = $1`;

@Controller('api/notifications')
@UseGuards(JwtGuard)
export class NotificationsController {
  constructor(private readonly db: Database) {}

  @Get()
  list(@Req() request: AuthRequest, @Query() query: NotificationListQuery) {
    const where: string[] = [];
    const params: unknown[] = [request.claims.sub];
    if (query.unread) where.push('r.read_at IS NULL');
    if (query.group) { params.push([...NOTIFICATION_GROUPS[query.group]]); where.push(`n.kind = ANY($${params.length}::text[])`); }
    const filter = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    params.push(query.limit, query.offset);
    return this.db.asUser(request.claims, async client => {
      const rows = (await client.query(
        `${LIST_SELECT}${filter} ORDER BY n.created_at DESC, n.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params)).rows;
      const total = (await client.query(
        `SELECT count(*)::int AS n FROM public.notifications n LEFT JOIN public.notification_reads r
          ON r.notification_id = n.id AND r.user_id = $1${filter}`, params.slice(0, params.length - 2))).rows[0].n;
      return { data: rows, total, limit: query.limit, offset: query.offset };
    });
  }

  @Get('unread-count')
  unreadCount(@Req() request: AuthRequest) {
    return this.db.asUser(request.claims, async client => ({
      count: (await client.query(
        `SELECT count(*)::int AS n FROM public.notifications n LEFT JOIN public.notification_reads r
          ON r.notification_id = n.id AND r.user_id = $1 WHERE r.read_at IS NULL`, [request.claims.sub])).rows[0].n,
    }));
  }

  @Post('read-all') @HttpCode(200)
  readAll(@Req() request: AuthRequest) {
    return this.db.asUser(request.claims, async client => ({
      marked: (await client.query(
        `INSERT INTO public.notification_reads(notification_id, user_id)
         SELECT n.id, $1 FROM public.notifications n
          WHERE NOT EXISTS (SELECT 1 FROM public.notification_reads r WHERE r.notification_id = n.id AND r.user_id = $1)
         ON CONFLICT DO NOTHING`, [request.claims.sub])).rowCount ?? 0,
    }));
  }

  @Post(':id/read') @HttpCode(200)
  markRead(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.db.asUser(request.claims, async client => {
      // RLS chỉ để lộ thông báo người gọi được xem: không thấy thì coi như không tồn tại.
      const visible = (await client.query('SELECT 1 FROM public.notifications WHERE id = $1', [id])).rowCount;
      if (!visible) throw new NotFoundException('Không tìm thấy thông báo.');
      await client.query(
        `INSERT INTO public.notification_reads(notification_id, user_id) VALUES ($2, $1) ON CONFLICT DO NOTHING`,
        [request.claims.sub, id]);
      return { id, read: true };
    });
  }
}
