-- Replies and emoji reactions in team chat.
ALTER TABLE public.team_chat_messages
  ADD COLUMN reply_to_id uuid REFERENCES public.team_chat_messages(id) ON DELETE SET NULL,
  -- {name, text} for an imported reply whose original message isn't in the chat.
  ADD COLUMN reply_snapshot jsonb;

CREATE INDEX team_chat_messages_reply_to ON public.team_chat_messages(reply_to_id) WHERE reply_to_id IS NOT NULL;

-- One reaction per person per message; reacting again replaces it.
CREATE TABLE public.team_chat_reactions (
  message_id  uuid NOT NULL REFERENCES public.team_chat_messages(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  chat_id     uuid NOT NULL REFERENCES public.team_chats(id) ON DELETE CASCADE,
  -- The message's seq, so a page of messages can fetch its reactions in one query.
  message_seq bigint NOT NULL,
  emoji       text NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
CREATE INDEX team_chat_reactions_chat_seq ON public.team_chat_reactions(chat_id, message_seq DESC);
ALTER TABLE public.team_chat_reactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_chat_reactions FROM anon, authenticated;
