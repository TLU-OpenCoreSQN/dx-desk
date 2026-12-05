-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- API agents inherit user permissions; confirmations and effects are one transaction.
ALTER TABLE private.assistant_actions DROP CONSTRAINT assistant_actions_kind_check;
ALTER TABLE private.assistant_actions ADD CONSTRAINT assistant_actions_kind_check CHECK
 (kind IN ('create_ticket','create_task','claim_ticket','reply_ticket','transition_ticket','assign_ticket','transition_device_request'));
ALTER TABLE private.assistant_actions ADD COLUMN result jsonb;
GRANT UPDATE(result) ON private.assistant_actions TO authenticated;
DROP POLICY assistant_owner_write ON private.assistant_actions;
CREATE POLICY assistant_owner_write ON private.assistant_actions FOR INSERT TO authenticated
 WITH CHECK(owner_id=private.user_id() AND (kind='create_ticket' OR private.has_role('Manager')
   OR (private.has_role('Agent') AND kind IN ('claim_ticket','reply_ticket','transition_ticket','transition_device_request'))));

ALTER TABLE public.ticket_events DROP CONSTRAINT ticket_events_event_type_check;
ALTER TABLE public.ticket_events ADD CONSTRAINT ticket_events_event_type_check CHECK(event_type IN
 ('created','status_changed','assignment_changed','routing_unresolved','sla_warning','sla_breached','ai_suggestion_applied','comment_added'));

-- Comments also invalidate pending agent proposals. This trigger runs after the
-- existing state guards and is reached only through the narrowly scoped RPC.
CREATE FUNCTION private.advance_comment_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF current_setting('app.ticket_operation',true)='comment' THEN
   NEW.ticket_version:=OLD.ticket_version+1;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.advance_comment_revision() FROM PUBLIC;
CREATE TRIGGER zzz_ticket_comment_revision BEFORE UPDATE ON public.tickets
 FOR EACH ROW EXECUTE FUNCTION private.advance_comment_revision();

CREATE FUNCTION private.add_ticket_comment(p_id uuid,p_message text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ticket public.tickets; event_id uuid;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'authenticated' OR private.user_id() IS NULL
 THEN RAISE sqlstate '42501' USING MESSAGE='User identity required'; END IF;
 SELECT * INTO ticket FROM public.tickets WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR NOT(ticket.requester_id=private.user_id() OR private.is_staff())
 THEN RAISE sqlstate 'PT404' USING MESSAGE='Ticket not found'; END IF;
 IF NOT(ticket.requester_id=private.user_id() OR private.has_role('Manager')
   OR (private.has_role('Agent') AND ticket.assigned_to=private.user_id()))
 THEN RAISE sqlstate '42501' USING MESSAGE='Only requester, assignee or manager can reply'; END IF;
 IF ticket.status IN ('closed','cancelled') THEN RAISE sqlstate 'PT409' USING MESSAGE='Ticket is terminal'; END IF;
 IF coalesce(length(btrim(p_message)),0) NOT BETWEEN 5 AND 2000
 THEN RAISE sqlstate '22023' USING MESSAGE='Invalid comment'; END IF;
 PERFORM set_config('app.ticket_operation','comment',true);
 UPDATE public.tickets SET updated_at=clock_timestamp() WHERE id=p_id;
 PERFORM set_config('app.ticket_operation','',true);
 INSERT INTO public.ticket_events(ticket_id,actor_id,event_type,payload,actor_type,actor_name)
 VALUES(p_id,private.user_id(),'comment_added',jsonb_build_object('note',btrim(p_message)),
   CASE WHEN session_user='api_login' AND current_setting('app.assistant_action',true)='reply_ticket' THEN 'ai' ELSE 'user' END,
   private.event_actor_name()) RETURNING id INTO event_id;
 RETURN event_id;
END $$;

-- A manager may select an active member of the existing routed team. This does
-- not change team, SLA, priority, requester, or the ticket state machine.
CREATE FUNCTION private.assign_ticket(p_id uuid,p_assignee uuid,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ticket public.tickets;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'authenticated' OR NOT private.has_role('Manager')
 THEN RAISE sqlstate '42501' USING MESSAGE='Manager role required'; END IF;
 SELECT * INTO ticket FROM public.tickets WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE sqlstate 'PT404' USING MESSAGE='Ticket not found'; END IF;
 IF ticket.status NOT IN ('assigned','in_progress','waiting_user')
 THEN RAISE sqlstate 'PT409' USING MESSAGE='Ticket not assignable'; END IF;
 IF coalesce(length(btrim(p_note)),0) NOT BETWEEN 5 AND 2000
 THEN RAISE sqlstate '22023' USING MESSAGE='Assignment reason required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.team_members m JOIN public.teams t ON t.id=m.team_id
   WHERE m.team_id=ticket.assigned_team_id AND m.user_id=p_assignee AND m.active AND t.active)
 THEN RAISE sqlstate '42501' USING MESSAGE='Active member of routed team required'; END IF;
 PERFORM set_config('app.ticket_operation','claim',true);
 PERFORM set_config('app.status_note',btrim(p_note),true);
 UPDATE public.tickets SET assigned_to=p_assignee WHERE id=p_id;
END $$;
REVOKE ALL ON FUNCTION private.add_ticket_comment(uuid,text),private.assign_ticket(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.add_ticket_comment(uuid,text),private.assign_ticket(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION private.audit_ticket_status_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.ticket_events(ticket_id,actor_id,event_type,payload,actor_type,actor_name)
 VALUES(NEW.id,private.user_id(),'status_changed',
   jsonb_build_object('from',OLD.status,'to',NEW.status,'note',private.status_note())
   || CASE WHEN NEW.status='resolved' THEN jsonb_build_object('resolution_note',NEW.resolution_note) ELSE '{}'::jsonb END,
   CASE WHEN current_setting('role',true)='ticket_automation' THEN 'system'
     WHEN session_user='api_login' AND current_setting('app.assistant_action',true)='transition_ticket' THEN 'ai' ELSE 'user' END,
   private.event_actor_name());
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION private.audit_ticket_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.ticket_events(ticket_id,actor_id,event_type,payload,actor_type,actor_name)
 VALUES(NEW.id,private.user_id(),'assignment_changed',
   jsonb_build_object('team_id',NEW.assigned_team_id,'assigned_to',NEW.assigned_to,'note',private.status_note()),
   CASE WHEN current_setting('role',true)='ticket_automation' THEN 'system'
     WHEN session_user='api_login' AND current_setting('app.assistant_action',true) IN ('claim_ticket','assign_ticket') THEN 'ai' ELSE 'user' END,
   private.event_actor_name());
 RETURN NEW;
END $$;

CREATE FUNCTION private.stamp_device_agent_actor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 NEW.actor_type:=CASE WHEN session_user='api_login' AND current_setting('app.assistant_action',true)='transition_device_request' THEN 'ai' ELSE 'user' END;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.stamp_device_agent_actor() FROM PUBLIC;
CREATE TRIGGER device_event_agent_actor BEFORE INSERT ON public.device_request_events
 FOR EACH ROW EXECUTE FUNCTION private.stamp_device_agent_actor();
