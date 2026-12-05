-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0

-- The reporting views stay private to the reporting reader. This narrow RPC
-- gives authenticated Managers the same system-wide aggregates, never raw records.
CREATE FUNCTION public.analytics_snapshot() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb;
BEGIN
  IF current_setting('role',true) IS DISTINCT FROM 'authenticated' OR NOT private.has_role('Manager') THEN
    RAISE sqlstate '42501' USING MESSAGE='Manager required';
  END IF;
  WITH bounds AS (
    SELECT date_trunc('week',now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS current_week
  ), weeks AS (
    SELECT s::date AS week_start FROM bounds,
      generate_series(current_week-56,current_week-7,interval '7 days') s
  ), weekly AS (
    SELECT w.week_start,coalesce(v.tickets,0) AS tickets,
      coalesce(a.steps,0) AS steps,coalesce(a.human_steps,0) AS human_steps,
      coalesce(a.system_steps,0) AS system_steps,coalesce(a.ai_steps,0) AS ai_steps,
      a.manual_percent,coalesce(ss.resolutions,0) AS self_service
    FROM weeks w LEFT JOIN reporting.ticket_volume_weekly v USING(week_start)
    LEFT JOIN reporting.automation_weekly a USING(week_start)
    LEFT JOIN (SELECT week_start,sum(resolutions) AS resolutions FROM reporting.self_service_weekly GROUP BY week_start) ss USING(week_start)
  ), comparison AS (
    SELECT current_week-7 AS latest_week,current_week-14 AS previous_week,
      coalesce((SELECT tickets FROM weekly WHERE week_start=current_week-7),0) AS latest_tickets,
      coalesce((SELECT tickets FROM weekly WHERE week_start=current_week-14),0) AS previous_tickets
    FROM bounds
  ), categories AS (
    SELECT category_code,category_name,sum(tickets) AS tickets FROM reporting.ticket_distribution
    GROUP BY category_code,category_name ORDER BY sum(tickets) DESC,category_code LIMIT 6
  ), teams AS (
    SELECT coalesce(g.id::text,'unassigned') AS team_id,coalesce(g.name,'Chưa phân nhóm') AS team_name,
      count(*) AS tickets,count(*) FILTER(WHERE t.status NOT IN ('resolved','closed','cancelled')) AS open_tickets,
      count(*) FILTER(WHERE t.status IN ('triaged','assigned') AND t.assigned_to IS NULL) AS unclaimed_tickets
    FROM public.tickets t LEFT JOIN public.teams g ON g.id=t.assigned_team_id
    GROUP BY g.id,g.name ORDER BY count(*) FILTER(WHERE t.status NOT IN ('resolved','closed','cancelled')) DESC,g.id LIMIT 8
  )
  SELECT jsonb_build_object(
    'version',1,'scope','system','generated_at',now(),'timezone','Asia/Ho_Chi_Minh',
    'contains_synthetic',current_database() ~ '^dxdesk_(demo|test)' OR EXISTS(SELECT 1 FROM private.synthetic_runs),
    'current_week_start',(SELECT current_week FROM bounds),
    'totals',(SELECT to_jsonb(o) FROM reporting.ticket_overview o) || jsonb_build_object(
      'tickets',(SELECT count(*) FROM public.tickets),
      'pending_approval',(SELECT count(*) FROM public.tickets WHERE status='pending_approval'),
      'ready_unclaimed',(SELECT count(*) FROM public.tickets WHERE status IN ('triaged','assigned') AND assigned_to IS NULL),
      'devices',(SELECT count(*) FROM public.device_requests),
      'pending_devices',(SELECT count(*) FROM public.device_requests WHERE status='pending'),
      'self_service',(SELECT count(*) FROM public.self_service_resolutions)),
    'comparison',(SELECT to_jsonb(c) || jsonb_build_object(
      'change',latest_tickets-previous_tickets,
      'change_percent',round(100.0*(latest_tickets-previous_tickets)/nullif(previous_tickets,0),1)) FROM comparison c),
    'weekly',coalesce((SELECT jsonb_agg(to_jsonb(w) ORDER BY week_start) FROM weekly w),'[]'::jsonb),
    'categories',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM categories c),'[]'::jsonb),
    'teams',coalesce((SELECT jsonb_agg(to_jsonb(t)) FROM teams t),'[]'::jsonb),
    'devices',coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY device_type,status) FROM
      (SELECT * FROM reporting.device_requests_summary ORDER BY device_type,status LIMIT 24) d),'[]'::jsonb),
    'vpn',(SELECT to_jsonb(v) FROM reporting.vpn_demo_scenario v)
  ) INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.analytics_snapshot() FROM PUBLIC,anon,ticket_automation;
GRANT EXECUTE ON FUNCTION public.analytics_snapshot() TO authenticated;
