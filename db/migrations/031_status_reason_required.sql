-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- #84: cancellation, information requests and requester replies require a reason.
CREATE FUNCTION private.guard_status_reason() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE reason text;
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND (
       NEW.status = 'cancelled'
       OR (OLD.status = 'in_progress' AND NEW.status = 'waiting_user')
       OR (OLD.status = 'waiting_user' AND NEW.status = 'in_progress'
           AND private.user_id() = OLD.requester_id AND NOT private.is_staff()))
  THEN
    reason := coalesce(private.status_note(), '');
    IF length(reason) NOT BETWEEN 5 AND 2000 THEN
      RAISE sqlstate '45008' USING MESSAGE = 'Status change reason required';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_status_reason() FROM PUBLIC;
CREATE TRIGGER zz_ticket_status_reason_guard BEFORE UPDATE ON public.tickets
FOR EACH ROW EXECUTE FUNCTION private.guard_status_reason();
