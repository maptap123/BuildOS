-- Marking a team chat message as completed (shown struck through).
ALTER TABLE public.team_chat_messages
  ADD COLUMN completed_at timestamptz,
  ADD COLUMN completed_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX team_chat_messages_completed ON public.team_chat_messages(chat_id, seq DESC) WHERE completed_at IS NOT NULL;
