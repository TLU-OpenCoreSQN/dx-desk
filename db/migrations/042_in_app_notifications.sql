-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
--
-- Thông báo trong ứng dụng (chuông ở Header). Nguồn là chính các sự kiện đã được ghi vào
-- ticket_events / device_request_events, nên thông báo cùng transaction với thao tác gốc.
--
-- Người nhận có hai dạng, vì DB không có danh bạ vai trò (vai trò nằm ở Keycloak):
--   * user_id        : gửi thẳng cho một người (người gửi phiếu, Agent được giao, thành viên nhóm).
--   * audience_role  : gửi theo vai trò Manager/Admin (kèm department nếu có), đọc qua RLS bằng JWT.
-- Trạng thái đã đọc nằm riêng theo từng người (notification_reads) nên thông báo theo vai trò
-- vẫn đọc độc lập. Người thực hiện hành động không nhận thông báo của chính hành động đó.
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN (
    'ticket_routed','ticket_assigned','ticket_assigned_requester','ticket_status','ticket_waiting_user',
    'ticket_reopened','approval_requested','approval_rejected','sla_warning','sla_breached',
    'device_created','device_approved','device_rejected','device_handed_over','account_changed')),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  subject text CHECK (subject IS NULL OR length(subject) <= 120),
  ticket_id uuid REFERENCES public.tickets(id),
  request_id uuid REFERENCES public.device_requests(id),
  user_id uuid,
  audience_role text CHECK (audience_role IN ('Manager','Admin')),
  department text,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(user_id, audience_role) = 1),
  CHECK (department IS NULL OR audience_role = 'Manager')
);
CREATE INDEX notifications_user_idx ON public.notifications(user_id, created_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX notifications_audience_idx ON public.notifications(audience_role, created_at DESC) WHERE audience_role IS NOT NULL;

CREATE TABLE public.notification_reads (
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

-- Admin mang đủ Employee/Agent/Manager trong claims, nhưng chỉ nhận thông báo gửi thẳng và theo vai trò Admin,
-- để không bị ngập bởi thông báo của từng đơn vị.
CREATE FUNCTION private.notification_visible(p_user uuid, p_role text, p_department text, p_actor uuid, p_created timestamptz)
RETURNS boolean LANGUAGE sql STABLE SET search_path = pg_catalog AS $$
  SELECT p_created > now() - interval '30 days'
    AND p_actor IS DISTINCT FROM private.user_id()
    AND coalesce(
      (p_user IS NOT NULL AND p_user = private.user_id())
      OR (p_role = 'Admin' AND private.has_role('Admin'))
      OR (p_role = 'Manager' AND private.has_role('Manager') AND NOT private.has_role('Admin')
          AND (p_department IS NULL OR p_department = private.department())),
      false)
$$;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY notifications_read ON public.notifications FOR SELECT TO authenticated
  USING (private.notification_visible(user_id, audience_role, department, actor_id, created_at));
CREATE POLICY notification_reads_read ON public.notification_reads FOR SELECT TO authenticated
  USING (user_id = private.user_id());
CREATE POLICY notification_reads_insert ON public.notification_reads FOR INSERT TO authenticated
  WITH CHECK (user_id = private.user_id() AND EXISTS (SELECT 1 FROM public.notifications n WHERE n.id = notification_id));
GRANT SELECT ON public.notifications TO authenticated;
GRANT SELECT, INSERT ON public.notification_reads TO authenticated;

-- Người nhận xử lý: người được giao, nếu chưa có thì mọi thành viên đang hoạt động của nhóm.
CREATE FUNCTION private.ticket_handlers(p_ticket public.tickets) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT p_ticket.assigned_to WHERE p_ticket.assigned_to IS NOT NULL
  UNION
  SELECT m.user_id FROM private.team_members m
   WHERE p_ticket.assigned_to IS NULL AND p_ticket.assigned_team_id IS NOT NULL
     AND m.team_id = p_ticket.assigned_team_id AND m.active
$$;

CREATE FUNCTION private.push_notification(p_kind text, p_title text, p_subject text, p_ticket uuid, p_request uuid,
  p_user uuid, p_role text, p_department text, p_actor uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  INSERT INTO public.notifications(kind, title, subject, ticket_id, request_id, user_id, audience_role, department, actor_id)
  VALUES (p_kind, p_title, left(p_subject, 120), p_ticket, p_request, p_user, p_role, p_department, p_actor)
$$;

CREATE FUNCTION private.notify_ticket_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE t public.tickets; handler uuid; to_status text := NEW.payload->>'to'; from_status text := NEW.payload->>'from';
BEGIN
  IF private.importing_demo_history() THEN RETURN NEW; END IF;
  SELECT * INTO t FROM public.tickets WHERE id = NEW.ticket_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  IF NEW.event_type = 'created' THEN
    IF t.status = 'pending_approval' THEN
      PERFORM private.push_notification('approval_requested', 'Có phiếu đang chờ bạn phê duyệt', t.title, t.id, NULL, NULL, 'Manager', NULL, NEW.actor_id);
    END IF;
  ELSIF NEW.event_type = 'status_changed' THEN
    IF to_status = 'pending_approval' THEN
      PERFORM private.push_notification('approval_requested', 'Có phiếu đang chờ bạn phê duyệt', t.title, t.id, NULL, NULL, 'Manager', NULL, NEW.actor_id);
    ELSIF from_status = 'pending_approval' AND to_status = 'new' THEN
      PERFORM private.push_notification('approval_rejected', 'Phiếu bị quản lý từ chối phê duyệt', t.title, t.id, NULL, h, NULL, NULL, NEW.actor_id)
        FROM private.ticket_handlers(t) AS h;
    ELSIF from_status = 'resolved' AND to_status = 'in_progress' THEN
      PERFORM private.push_notification('ticket_reopened', 'Phiếu được mở lại để xử lý', t.title, t.id, NULL, h, NULL, NULL, NEW.actor_id)
        FROM private.ticket_handlers(t) AS h;
    END IF;
    IF to_status IS NOT NULL AND to_status <> 'pending_approval' THEN
      PERFORM private.push_notification(
        CASE to_status WHEN 'waiting_user' THEN 'ticket_waiting_user' ELSE 'ticket_status' END,
        CASE to_status
          WHEN 'waiting_user' THEN 'Phiếu của bạn cần bạn phản hồi'
          WHEN 'in_progress' THEN 'Phiếu của bạn đang được xử lý'
          WHEN 'resolved' THEN 'Phiếu của bạn đã được giải quyết'
          WHEN 'closed' THEN 'Phiếu của bạn đã đóng'
          WHEN 'cancelled' THEN 'Phiếu của bạn đã bị hủy'
          ELSE 'Phiếu của bạn có cập nhật trạng thái' END,
        t.title, t.id, NULL, t.requester_id, NULL, NULL, NEW.actor_id);
    END IF;
  ELSIF NEW.event_type = 'assignment_changed' THEN
    IF t.assigned_to IS NOT NULL THEN
      PERFORM private.push_notification('ticket_assigned', 'Bạn được giao xử lý một phiếu', t.title, t.id, NULL, t.assigned_to, NULL, NULL, NEW.actor_id);
      PERFORM private.push_notification('ticket_assigned_requester', 'Phiếu của bạn đã có người nhận xử lý', t.title, t.id, NULL, t.requester_id, NULL, NULL, NEW.actor_id);
    ELSE
      PERFORM private.push_notification('ticket_routed', 'Có phiếu mới được chuyển tới nhóm của bạn', t.title, t.id, NULL, h, NULL, NULL, NEW.actor_id)
        FROM private.ticket_handlers(t) AS h;
    END IF;
  ELSIF NEW.event_type = 'sla_warning' THEN
    PERFORM private.push_notification('sla_warning', 'Phiếu đã dùng 80% thời hạn SLA', t.title, t.id, NULL, h, NULL, NULL, NEW.actor_id)
      FROM private.ticket_handlers(t) AS h;
    PERFORM private.push_notification('sla_warning', 'Phiếu đã dùng 80% thời hạn SLA', t.title, t.id, NULL, NULL, 'Manager', NULL, NEW.actor_id);
  ELSIF NEW.event_type = 'sla_breached' THEN
    PERFORM private.push_notification('sla_breached', 'Phiếu đã quá hạn SLA', t.title, t.id, NULL, h, NULL, NULL, NEW.actor_id)
      FROM private.ticket_handlers(t) AS h;
    PERFORM private.push_notification('sla_breached', 'Phiếu đã quá hạn SLA', t.title, t.id, NULL, NULL, 'Manager', NULL, NEW.actor_id);
    PERFORM private.push_notification('sla_breached', 'Phiếu đã quá hạn SLA', t.title, t.id, NULL, NULL, 'Admin', NULL, NEW.actor_id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ticket_event_notify AFTER INSERT ON public.ticket_events
FOR EACH ROW EXECUTE FUNCTION private.notify_ticket_event();

CREATE FUNCTION private.notify_device_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE r public.device_requests; subject text; member uuid;
BEGIN
  IF private.importing_demo_history() THEN RETURN NEW; END IF;
  SELECT * INTO r FROM public.device_requests WHERE id = NEW.request_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  subject := coalesce(r.device_name, r.device_type) || ' × ' || r.quantity;
  IF NEW.from_status IS NULL AND NEW.to_status = 'pending' THEN
    PERFORM private.push_notification('device_created', 'Có đề nghị thiết bị đang chờ bạn duyệt', subject, NULL, r.id, NULL, 'Manager', r.department, NEW.actor_id);
  ELSIF NEW.to_status = 'approved' THEN
    PERFORM private.push_notification('device_approved', 'Đề nghị thiết bị đã được duyệt — cần chuẩn bị', subject, NULL, r.id, m.user_id, NULL, NULL, NEW.actor_id)
      FROM private.team_members m JOIN public.teams tm ON tm.id = m.team_id AND tm.code = 'support' AND tm.active WHERE m.active;
    PERFORM private.push_notification('device_approved', 'Đề nghị thiết bị của bạn đã được duyệt', subject, NULL, r.id, r.requester_id, NULL, NULL, NEW.actor_id);
  ELSIF NEW.to_status = 'rejected' THEN
    PERFORM private.push_notification('device_rejected', 'Đề nghị thiết bị của bạn không được duyệt', subject, NULL, r.id, r.requester_id, NULL, NULL, NEW.actor_id);
  ELSIF NEW.to_status = 'handed_over' THEN
    PERFORM private.push_notification('device_handed_over', 'Thiết bị của bạn đã được bàn giao', subject, NULL, r.id, r.requester_id, NULL, NULL, NEW.actor_id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER device_event_notify AFTER INSERT ON public.device_request_events
FOR EACH ROW EXECUTE FUNCTION private.notify_device_event();

-- API gọi sau khi tạo / đổi vai trò tài khoản; chỉ api_login được gọi.
CREATE FUNCTION private.notify_admins(p_title text, p_subject text, p_actor uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT private.push_notification('account_changed', left(p_title, 200), p_subject, NULL, NULL, NULL, 'Admin', NULL, p_actor)
$$;

REVOKE ALL ON FUNCTION private.notification_visible(uuid, text, text, uuid, timestamptz), private.ticket_handlers(public.tickets),
  private.push_notification(text, text, text, uuid, uuid, uuid, text, text, uuid), private.notify_ticket_event(),
  private.notify_device_event(), private.notify_admins(text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.notification_visible(uuid, text, text, uuid, timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION private.notify_admins(text, text, uuid) TO api_login;
