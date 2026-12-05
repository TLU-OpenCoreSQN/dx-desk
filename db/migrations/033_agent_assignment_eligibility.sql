-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- Only the trusted directory synchronizer may declare technician eligibility.
-- Existing memberships fail closed until refreshed from Keycloak realm roles.
ALTER TABLE private.team_members ADD COLUMN agent_eligible boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION private.sync_roster(p_members jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE member jsonb; changed integer:=0;
BEGIN
 PERFORM private.require_automation();
 IF jsonb_typeof(p_members) IS DISTINCT FROM 'array' OR jsonb_array_length(p_members)>100
 THEN RAISE sqlstate '22023' USING MESSAGE='Invalid roster batch'; END IF;
 FOR member IN SELECT value FROM jsonb_array_elements(p_members) LOOP
   IF jsonb_typeof(member) IS DISTINCT FROM 'object' OR NOT EXISTS(
     SELECT 1 FROM public.teams WHERE id=(member->>'team_id')::uuid AND active)
     OR coalesce(length(btrim(member->>'display_name')),0) NOT BETWEEN 1 AND 255
     OR jsonb_typeof(member->'active') IS DISTINCT FROM 'boolean'
     OR (member ? 'agent_eligible' AND jsonb_typeof(member->'agent_eligible') IS DISTINCT FROM 'boolean')
   THEN RAISE sqlstate '22023' USING MESSAGE='Invalid roster member'; END IF;
   INSERT INTO private.team_members(team_id,user_id,display_name,active,agent_eligible)
   VALUES((member->>'team_id')::uuid,(member->>'user_id')::uuid,btrim(member->>'display_name'),
     (member->>'active')::boolean,coalesce((member->>'agent_eligible')::boolean,false))
   ON CONFLICT(team_id,user_id) DO UPDATE SET display_name=excluded.display_name,
     active=excluded.active,agent_eligible=excluded.agent_eligible;
   changed:=changed+1;
 END LOOP;
 RETURN changed;
END $$;

CREATE OR REPLACE FUNCTION private.staff_teams() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'authenticated' OR NOT private.is_staff()
 THEN RAISE sqlstate '42501' USING MESSAGE='Staff role required'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'active',t.active,
 'members',(SELECT coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'display_name',m.display_name,
   'active',m.active,'agent_eligible',m.agent_eligible)
 ORDER BY m.display_name,m.user_id),'[]'::jsonb) FROM private.team_members m WHERE m.team_id=t.id)) ORDER BY t.name),'[]'::jsonb)
 FROM public.teams t);
END $$;

CREATE OR REPLACE FUNCTION private.assign_ticket(p_id uuid,p_assignee uuid,p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE ticket public.tickets;
BEGIN
 IF current_setting('role',true) IS DISTINCT FROM 'authenticated' OR NOT private.has_role('Manager')
 THEN RAISE sqlstate '42501' USING MESSAGE='Manager role required'; END IF;
 IF p_assignee=private.user_id() AND NOT private.has_role('Agent')
 THEN RAISE sqlstate '42501' USING MESSAGE='Manager cannot claim without Agent role'; END IF;
 SELECT * INTO ticket FROM public.tickets WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE sqlstate 'PT404' USING MESSAGE='Ticket not found'; END IF;
 IF ticket.status NOT IN ('assigned','in_progress','waiting_user')
 THEN RAISE sqlstate 'PT409' USING MESSAGE='Ticket not assignable'; END IF;
 IF coalesce(length(btrim(p_note)),0) NOT BETWEEN 5 AND 2000
 THEN RAISE sqlstate '22023' USING MESSAGE='Assignment reason required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.team_members m JOIN public.teams t ON t.id=m.team_id
   WHERE m.team_id=ticket.assigned_team_id AND m.user_id=p_assignee AND m.active AND m.agent_eligible AND t.active)
 THEN RAISE sqlstate '42501' USING MESSAGE='Active technician of routed team required'; END IF;
 PERFORM set_config('app.ticket_operation','claim',true);
 PERFORM set_config('app.status_note',btrim(p_note),true);
 UPDATE public.tickets SET assigned_to=p_assignee WHERE id=p_id;
END $$;
