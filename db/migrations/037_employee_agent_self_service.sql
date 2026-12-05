-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
ALTER TABLE private.assistant_actions DROP CONSTRAINT assistant_actions_kind_check;
ALTER TABLE private.assistant_actions ADD CONSTRAINT assistant_actions_kind_check CHECK
 (kind IN ('create_ticket','create_device_request','create_task','claim_ticket','reply_ticket','transition_ticket','assign_ticket','transition_device_request'));
DROP POLICY assistant_owner_write ON private.assistant_actions;
CREATE POLICY assistant_owner_write ON private.assistant_actions FOR INSERT TO authenticated
 WITH CHECK(owner_id=private.user_id() AND (kind IN ('create_ticket','create_device_request','reply_ticket')
   OR private.has_role('Manager')
   OR (private.has_role('Agent') AND kind IN ('claim_ticket','transition_ticket','transition_device_request'))));
-- Replies use the existing requester/assignee/manager RPC, which locks the row,
-- checks ownership/status and advances its version. No new ticket visibility.
CREATE OR REPLACE FUNCTION private.stamp_device_agent_actor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 NEW.actor_type:=CASE WHEN session_user='api_login' AND current_setting('app.assistant_action',true)
   IN ('create_device_request','transition_device_request') THEN 'ai' ELSE 'user' END;
 RETURN NEW;
END $$;
