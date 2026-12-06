-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
--
-- Dọn thông báo hết hạn. Migration 042 chỉ ẩn thông báo quá 30 ngày (RLS) nên bảng lớn dần mãi.
-- Không có job định kỳ chạy ở mọi profile (OutboxDispatcher chỉ bật khi AUTOMATION_ENABLED), nên dọn
-- dần ngay khi ghi thông báo mới: mỗi lần tối đa 100 bản ghi, SKIP LOCKED để hai transaction ghi
-- đồng thời không chờ khóa của nhau. Thông báo quá 30 ngày không ai đọc được nữa nên xóa không mất gì;
-- notification_reads đi theo nhờ ON DELETE CASCADE.
CREATE INDEX notifications_created_idx ON public.notifications(created_at);

CREATE OR REPLACE FUNCTION private.push_notification(p_kind text, p_title text, p_subject text, p_ticket uuid, p_request uuid,
  p_user uuid, p_role text, p_department text, p_actor uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  DELETE FROM public.notifications WHERE id IN (
    SELECT id FROM public.notifications WHERE created_at < now() - interval '30 days'
    ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED);
  INSERT INTO public.notifications(kind, title, subject, ticket_id, request_id, user_id, audience_role, department, actor_id)
  VALUES (p_kind, p_title, left(p_subject, 120), p_ticket, p_request, p_user, p_role, p_department, p_actor)
$$;
