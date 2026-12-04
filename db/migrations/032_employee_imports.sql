-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- Only the guarded API can read/write import reports. Not exposed through PostgREST.
CREATE TABLE private.employee_imports (
 id uuid PRIMARY KEY, owner_id uuid NOT NULL, file_name text NOT NULL,
 state text NOT NULL CHECK(state IN ('validating','ready','running','completed','interrupted')),
 report jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX employee_imports_owner_idx ON private.employee_imports(owner_id,created_at DESC);
REVOKE ALL ON private.employee_imports FROM PUBLIC,authenticated,anon,ticket_automation;
GRANT USAGE ON SCHEMA private TO api_login;
GRANT SELECT,INSERT,UPDATE ON private.employee_imports TO api_login;

CREATE FUNCTION private.employee_import_teams() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'active',t.active,
 'members',(SELECT coalesce(jsonb_agg(m.user_id),'[]'::jsonb) FROM private.team_members m WHERE m.team_id=t.id AND m.active))), '[]'::jsonb)
 FROM public.teams t
$$;
CREATE FUNCTION private.employee_import_roster(p_user uuid,p_name text,p_teams uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE team uuid;
BEGIN
 IF length(btrim(p_name)) NOT BETWEEN 1 AND 255 OR p_user IS NULL OR cardinality(p_teams)>100
 THEN RAISE sqlstate '22023' USING MESSAGE='Invalid import member'; END IF;
 FOREACH team IN ARRAY p_teams LOOP
   IF NOT EXISTS(SELECT 1 FROM public.teams WHERE id=team AND active)
   THEN RAISE sqlstate '22023' USING MESSAGE='Inactive import team'; END IF;
   INSERT INTO private.team_members(team_id,user_id,display_name,active) VALUES(team,p_user,p_name,true)
   ON CONFLICT(team_id,user_id) DO UPDATE SET display_name=excluded.display_name,active=true;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION private.employee_import_teams(),private.employee_import_roster(uuid,text,uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.employee_import_teams(),private.employee_import_roster(uuid,text,uuid[]) TO api_login;
