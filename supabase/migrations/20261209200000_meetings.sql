-- Meetings: recorded or uploaded office conversations, their Transcripts, and
-- what Fixer did with them. Only the office team reads them (enforced in the
-- API: every table here is service-role only).

CREATE TABLE IF NOT EXISTS public.meetings (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title           text,
  held_at         timestamptz NOT NULL DEFAULT now(),
  -- recording: still being recorded · transcribing · processing: Fixer is reading it
  -- ready: done · failed: see error
  status          text NOT NULL DEFAULT 'recording'
                  CHECK (status IN ('recording', 'transcribing', 'processing', 'ready', 'failed')),
  source          text NOT NULL CHECK (source IN ('recording', 'audio_upload', 'text_upload')),
  -- An old meeting uploaded for the record: searchable, but Fixer takes no actions on it.
  is_backfill     boolean NOT NULL DEFAULT false,
  -- [{ segment, speaker, text, start_ms }] for audio; null for pasted text.
  utterances      jsonb,
  -- The Transcript as plain text, "Name: words" per line. What Fixer reads and search matches.
  transcript      text NOT NULL DEFAULT '',
  -- Speaker label ("1A") → person's name, filled by Fixer and correctable.
  speakers        jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary         text,
  -- What Fixer did: to-dos made, questions answered or left open, schedule cards.
  outcomes        jsonb NOT NULL DEFAULT '[]'::jsonb,
  error           text,
  chat_message_id uuid REFERENCES public.team_chat_messages(id) ON DELETE SET NULL,
  -- Background work: transcription bookkeeping and the Fixer lease.
  transcripts     jsonb NOT NULL DEFAULT '[]'::jsonb,   -- [{ segment, id, status }]
  lease           uuid,
  lease_until     timestamptz,
  attempts        int NOT NULL DEFAULT 0,
  last_part_at    timestamptz,
  audio_deleted_at timestamptz,
  created_by      uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  search          tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '') || ' ' || coalesce(summary, '')), 'A') ||
    setweight(to_tsvector('english', transcript), 'B')
  ) STORED
);

CREATE INDEX IF NOT EXISTS idx_meetings_held_at ON public.meetings (held_at DESC);
CREATE INDEX IF NOT EXISTS idx_meetings_status  ON public.meetings (status) WHERE status <> 'ready';
CREATE INDEX IF NOT EXISTS idx_meetings_search  ON public.meetings USING gin (search);

-- Each 30-second piece of a recording, as it arrives. A segment is one unbroken
-- run of the recorder; resuming after an interruption starts the next segment.
CREATE TABLE IF NOT EXISTS public.meeting_audio_parts (
  meeting_id  uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  segment     int  NOT NULL CHECK (segment >= 1),
  part        int  NOT NULL CHECK (part >= 0),
  path        text NOT NULL,
  bytes       int  NOT NULL,
  mime        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (meeting_id, segment, part)
);

-- The Jobs and Leads a Meeting discussed.
CREATE TABLE IF NOT EXISTS public.meeting_links (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id  uuid NOT NULL REFERENCES public.meetings(id) ON DELETE CASCADE,
  job_id      uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  lead_id     uuid REFERENCES public.leads(id) ON DELETE CASCADE,
  CHECK ((job_id IS NULL) <> (lead_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_links_job  ON public.meeting_links (meeting_id, job_id)  WHERE job_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_meeting_links_lead ON public.meeting_links (meeting_id, lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_meeting_links_job  ON public.meeting_links (job_id)  WHERE job_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_meeting_links_lead ON public.meeting_links (lead_id) WHERE lead_id IS NOT NULL;

ALTER TABLE public.meetings            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_audio_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_links       ENABLE ROW LEVEL SECURITY;
-- No policies: only the service role (BuildOS API) reads or writes these.

-- The chat a Meeting's results are posted to.
ALTER TABLE public.team_chats ADD COLUMN IF NOT EXISTS meeting_posts boolean NOT NULL DEFAULT false;
UPDATE public.team_chats SET meeting_posts = true WHERE name = 'Office';

-- Schedule cards drafted from a Meeting have no chat question behind them.
ALTER TABLE public.team_chat_proposals ALTER COLUMN fixer_job_id DROP NOT NULL;
ALTER TABLE public.team_chat_proposals ADD COLUMN IF NOT EXISTS meeting_id uuid REFERENCES public.meetings(id) ON DELETE CASCADE;
ALTER TABLE public.team_chat_proposals DROP CONSTRAINT IF EXISTS team_chat_proposals_source_check;
ALTER TABLE public.team_chat_proposals ADD CONSTRAINT team_chat_proposals_source_check
  CHECK (fixer_job_id IS NOT NULL OR meeting_id IS NOT NULL);

-- A to-do from a Meeting is often not about any one Job.
ALTER TABLE public.tasks ALTER COLUMN job_id DROP NOT NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS meeting_id uuid REFERENCES public.meetings(id) ON DELETE SET NULL;

-- Private audio storage.
INSERT INTO storage.buckets (id, name, public)
VALUES ('meetings', 'meetings', false)
ON CONFLICT (id) DO NOTHING;

-- Deleting a Meeting is for August alone: its own permission row, never implied by office.
ALTER TABLE public.user_permissions DROP CONSTRAINT IF EXISTS user_permissions_module_check;
ALTER TABLE public.user_permissions ADD CONSTRAINT user_permissions_module_check CHECK (module = ANY (ARRAY[
  'jobs', 'leads', 'contacts', 'vendors', 'budget', 'finance', 'profitability', 'estimates', 'schedule',
  'tasks', 'logs', 'photos', 'documents', 'time_clock', 'admin', 'ai', 'owners', 'selections', 'meetings']));
INSERT INTO public.user_permissions (user_id, module, can_view, can_create, can_edit, can_delete, can_export, can_manage)
SELECT u.id, 'meetings', true, true, true, true, false, false
FROM public.users u WHERE u.full_name = 'August Cox'
ON CONFLICT DO NOTHING;

-- Comments follow their to-do, which may have no Job.
ALTER TABLE public.task_comments ALTER COLUMN job_id DROP NOT NULL;
