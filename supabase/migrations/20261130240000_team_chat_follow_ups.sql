-- Fixer follows who a team chat is waiting on and says when they email back.
ALTER TABLE public.team_chats
  ADD COLUMN follow_replies boolean NOT NULL DEFAULT false,
  -- Chat messages up to here have been read for people to follow.
  ADD COLUMN followups_scanned_seq bigint NOT NULL DEFAULT 0,
  ADD COLUMN followups_checked_at timestamptz;

CREATE TABLE public.team_chat_follow_ups (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id           uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  name              text NOT NULL,
  waiting_for       text NOT NULL DEFAULT '',
  source_message_id uuid REFERENCES public.team_chat_messages(id) ON DELETE SET NULL,
  addresses         text[] NOT NULL DEFAULT '{}',
  -- Only email received after this counts.
  since             timestamptz NOT NULL,
  mail_checked_at   timestamptz,
  reported_at       timestamptz,
  expires_at        timestamptz NOT NULL,
  closed_at         timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX team_chat_follow_ups_open ON public.team_chat_follow_ups(chat_id, lower(name)) WHERE closed_at IS NULL;

-- Which emails have been seen, so each is announced once. No email text is kept.
CREATE TABLE public.team_chat_follow_up_emails (
  chat_id      uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  email_id     text NOT NULL,
  follow_up_id uuid NOT NULL REFERENCES public.team_chat_follow_ups(id) ON DELETE CASCADE,
  mailbox      text NOT NULL,
  received_at  timestamptz NOT NULL,
  handled_at   timestamptz,
  PRIMARY KEY (chat_id, email_id)
);
CREATE INDEX team_chat_follow_up_emails_waiting ON public.team_chat_follow_up_emails(follow_up_id) WHERE handled_at IS NULL;

CREATE TABLE public.team_chat_follow_up_jobs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id      uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('scan', 'reply')),
  follow_up_id uuid REFERENCES public.team_chat_follow_ups(id) ON DELETE CASCADE,
  from_seq     bigint,
  to_seq       bigint,
  -- Emails this reply job covers.
  email_ids    text[] NOT NULL DEFAULT '{}',
  status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  lease        uuid,
  lease_until  timestamptz,
  attempts     int NOT NULL DEFAULT 0,
  -- Fixer's one-line update, or '' when it chose not to post one.
  summary      text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_chat_follow_up_jobs_open ON public.team_chat_follow_up_jobs(status, created_at) WHERE status IN ('queued', 'running');

ALTER TABLE public.team_chat_follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_chat_follow_up_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_chat_follow_up_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_chat_follow_ups, public.team_chat_follow_up_emails, public.team_chat_follow_up_jobs FROM anon, authenticated;
