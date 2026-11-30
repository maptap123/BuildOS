-- Team chat: group conversations inside BuildOS, with Fixer as an optional
-- participant. Every table is service-role only; all access goes through API
-- routes that check membership.
-- (chat_messages already exists and belongs to the estimate builder.)

CREATE TABLE public.team_chats (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  -- off: Fixer cannot see the chat. mention: answers when asked by name.
  -- auto: also answers easy questions on its own.
  fixer_mode  text NOT NULL DEFAULT 'auto' CHECK (fixer_mode IN ('off', 'mention', 'auto')),
  created_by  uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.team_chat_members (
  chat_id       uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  last_read_seq bigint NOT NULL DEFAULT 0,
  muted         boolean NOT NULL DEFAULT false,
  joined_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, user_id)
);
CREATE INDEX team_chat_members_user ON public.team_chat_members(user_id);

CREATE TABLE public.team_chat_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq         bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  chat_id     uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  sender_id   uuid REFERENCES public.users(id) ON DELETE SET NULL,
  is_fixer    boolean NOT NULL DEFAULT false,
  body        text NOT NULL DEFAULT '' CHECK (char_length(body) <= 8000),
  photo_path  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (body <> '' OR photo_path IS NOT NULL)
);
CREATE INDEX team_chat_messages_chat_seq ON public.team_chat_messages(chat_id, seq DESC);

CREATE TABLE public.team_chat_fixer_jobs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id     uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  message_id  uuid NOT NULL UNIQUE REFERENCES public.team_chat_messages(id) ON DELETE CASCADE,
  -- Asked by name: Fixer must reply. Otherwise it may stay quiet.
  mentioned   boolean NOT NULL,
  status      text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'passed', 'failed')),
  lease       uuid,
  lease_until timestamptz,
  -- Unprompted answers wait a moment so a person can answer first.
  not_before  timestamptz NOT NULL DEFAULT now(),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_chat_fixer_jobs_open ON public.team_chat_fixer_jobs(status, created_at)
  WHERE status IN ('queued', 'running');

CREATE TABLE public.push_subscriptions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  endpoint    text NOT NULL UNIQUE,
  p256dh      text NOT NULL,
  auth        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_user ON public.push_subscriptions(user_id);

ALTER TABLE public.team_chats           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_chat_members    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_chat_messages   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_chat_fixer_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions   ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_chats, public.team_chat_members, public.team_chat_messages,
  public.team_chat_fixer_jobs, public.push_subscriptions FROM anon, authenticated;

-- The chat list for one person: latest message and unread count per chat.
CREATE FUNCTION public.team_chat_overview(p_user uuid)
RETURNS TABLE (
  id uuid, name text, fixer_mode text, muted boolean, unread bigint,
  last_seq bigint, last_body text, last_has_photo boolean, last_is_fixer boolean,
  last_sender_id uuid, last_at timestamptz
)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT c.id, c.name, c.fixer_mode, m.muted,
    (SELECT count(*) FROM team_chat_messages x
      WHERE x.chat_id = c.id AND x.seq > m.last_read_seq AND x.sender_id IS DISTINCT FROM p_user),
    l.seq, l.body, l.photo_path IS NOT NULL, l.is_fixer, l.sender_id, COALESCE(l.created_at, c.created_at)
  FROM team_chat_members m
  JOIN team_chats c ON c.id = m.chat_id
  LEFT JOIN LATERAL (
    SELECT * FROM team_chat_messages x WHERE x.chat_id = c.id ORDER BY x.seq DESC LIMIT 1
  ) l ON true
  WHERE m.user_id = p_user
  ORDER BY COALESCE(l.created_at, c.created_at) DESC
$$;

-- Hand the oldest ready job to the worker. One running job per chat, so Fixer
-- never answers the same conversation twice at once.
CREATE FUNCTION public.claim_team_chat_job()
RETURNS SETOF public.team_chat_fixer_jobs
LANGUAGE sql SET search_path = public AS $$
  UPDATE team_chat_fixer_jobs j
  SET status = 'running', lease = gen_random_uuid(), lease_until = now() + interval '4 minutes'
  WHERE j.id = (
    SELECT q.id FROM team_chat_fixer_jobs q
    JOIN team_chats c ON c.id = q.chat_id AND c.fixer_mode <> 'off'
    WHERE q.status = 'queued' AND q.not_before <= now()
      AND NOT EXISTS (
        SELECT 1 FROM team_chat_fixer_jobs r
        WHERE r.chat_id = q.chat_id AND r.status = 'running' AND r.lease_until > now())
    ORDER BY q.mentioned DESC, q.created_at
    LIMIT 1
    FOR UPDATE OF q SKIP LOCKED
  )
  RETURNING j.*
$$;

-- Close a job and post its reply in one step. Returns the new message id, or NULL
-- when nothing was posted (stale lease, Fixer switched off, or nothing to say).
CREATE FUNCTION public.finish_team_chat_job(p_id uuid, p_lease uuid, p_status text, p_reply text)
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
  RETURN v_message;
END
$$;

REVOKE ALL ON FUNCTION public.team_chat_overview(uuid), public.claim_team_chat_job(),
  public.finish_team_chat_job(uuid, uuid, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.team_chat_overview(uuid), public.claim_team_chat_job(),
  public.finish_team_chat_job(uuid, uuid, text, text) TO service_role;

INSERT INTO storage.buckets (id, name, public) VALUES ('team-chat', 'team-chat', false)
ON CONFLICT (id) DO NOTHING;

-- Starter chat for the office group that currently happens over text.
WITH chat AS (
  INSERT INTO public.team_chats (name, created_by)
  SELECT 'Office', u.id FROM public.users u WHERE u.id = '0160288f-29a2-4135-9dbc-e28d23779d2b'
  RETURNING id
)
INSERT INTO public.team_chat_members (chat_id, user_id)
SELECT chat.id, u.id FROM chat, public.users u
WHERE u.id IN (
  '0160288f-29a2-4135-9dbc-e28d23779d2b',  -- August
  'ed1d11e5-5b16-4d8b-998e-a003dd6ad388',  -- Jason
  'faef0d74-d670-4465-b342-ca21db2c8a76'   -- Lisa
);
