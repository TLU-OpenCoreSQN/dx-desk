-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- Replace the employee roster atomically so CRUD edits can remove old teams.
CREATE OR REPLACE FUNCTION private.employee_import_roster(p_user uuid,p_name text,p_teams uuid[],p_agent_eligible boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p_agent_eligible IS NULL OR p_user IS NULL OR cardinality(p_teams)>100
 THEN RAISE sqlstate '22023' USING MESSAGE='Invalid roster'; END IF;
 UPDATE private.team_members SET active=false, display_name=btrim(p_name), agent_eligible=p_agent_eligible WHERE user_id=p_user;
 PERFORM private.employee_import_roster(p_user,p_name,p_teams);
 UPDATE private.team_members SET active=true, agent_eligible=p_agent_eligible WHERE user_id=p_user AND team_id=ANY(p_teams);
END $$;
REVOKE ALL ON FUNCTION private.employee_import_roster(uuid,text,uuid[],boolean) FROM PUBLIC,authenticated,anon,ticket_automation;
GRANT EXECUTE ON FUNCTION private.employee_import_roster(uuid,text,uuid[],boolean) TO api_login;
