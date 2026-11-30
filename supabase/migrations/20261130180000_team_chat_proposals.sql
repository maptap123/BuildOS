-- Changes Fixer drafts in a team chat. Nothing is applied until a member with the
-- matching permission approves the card.
CREATE TABLE public.team_chat_proposals (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id             uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  fixer_job_id        uuid NOT NULL REFERENCES public.team_chat_fixer_jobs(id) ON DELETE CASCADE,
  -- Set when Fixer's reply posts; drafts without a message are never shown.
  message_id          uuid REFERENCES public.team_chat_messages(id) ON DELETE CASCADE,
  requested_by        uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action              text NOT NULL CHECK (action IN ('update_schedule_item','add_schedule_item','add_task','update_task','add_daily_log','add_lead_note')),
  record_id           uuid,
  payload             jsonb NOT NULL,
  expected_updated_at timestamptz,
  title               text NOT NULL,
  lines               jsonb NOT NULL,
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','applying','applied','declined','failed')),
  decided_by          uuid REFERENCES public.users(id) ON DELETE SET NULL,
  decided_at          timestamptz,
  error               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz NOT NULL DEFAULT now() + interval '48 hours'
);
CREATE INDEX team_chat_proposals_chat ON public.team_chat_proposals(chat_id, created_at DESC);
CREATE INDEX team_chat_proposals_job ON public.team_chat_proposals(fixer_job_id);
ALTER TABLE public.team_chat_proposals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_chat_proposals FROM anon, authenticated;

-- Posting Fixer's reply also reveals the cards drafted while writing it.
CREATE OR REPLACE FUNCTION public.finish_team_chat_job(p_id uuid, p_lease uuid, p_status text, p_reply text)
RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_job team_chat_fixer_jobs;
  v_message uuid;
BEGIN
  UPDATE team_chat_fixer_jobs SET status = p_status, lease = NULL, lease_until = NULL
  WHERE id = p_id AND lease = p_lease AND status = 'running' AND lease_until > now()
  RETURNING * INTO v_job;
  IF NOT FOUND OR COALESCE(btrim(p_reply), '') = '' THEN RETURN NULL; END IF;

  INSERT INTO team_chat_messages (chat_id, is_fixer, body)
  SELECT c.id, true, left(btrim(p_reply), 8000) FROM team_chats c
  WHERE c.id = v_job.chat_id AND c.fixer_mode <> 'off'
  RETURNING id INTO v_message;

  IF v_message IS NOT NULL AND p_status = 'done' THEN
    UPDATE team_chat_proposals SET message_id = v_message
    WHERE fixer_job_id = p_id AND message_id IS NULL;
  END IF;
  RETURN v_message;
END
$$;
