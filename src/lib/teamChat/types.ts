export type FixerMode = 'off' | 'mention' | 'auto'

export interface ChatSummary {
  id: string
  name: string
  fixer_mode: FixerMode
  muted: boolean
  unread: number
  last_seq: number | null
  last_body: string | null
  last_has_photo: boolean | null
  last_is_fixer: boolean | null
  last_sender_id: string | null
  last_at: string
}

export interface ChatPerson {
  id: string
  full_name: string
}

export interface ChatMessage {
  id: string
  seq: number
  sender_id: string | null
  sender_name: string
  is_fixer: boolean
  body: string
  photo_url: string | null
  created_at: string
  reply: ReplyRef | null
}

/** The message being answered. `seq` is null when it isn't in this chat. */
export interface ReplyRef {
  id: string | null
  seq: number | null
  name: string
  text: string
}

export interface ChatReaction {
  message_id: string
  user_id: string
  name: string
  emoji: string
}

/** A message someone marked completed, and who did it. */
export interface ChatDone {
  message_id: string
  name: string
}

export type ProposalAction =
  | 'update_schedule_item' | 'add_schedule_item'
  | 'add_task' | 'update_task'
  | 'add_daily_log' | 'add_lead_note'

export type ProposalStatus = 'pending' | 'applying' | 'applied' | 'declined' | 'failed'

/** A change Fixer drafted, shown as a card under its reply. */
export interface ChatProposal {
  id: string
  message_id: string
  title: string
  lines: string[]
  status: ProposalStatus | 'expired'
  decided_by_name: string | null
  error: string | null
  can_approve: boolean
  can_decline: boolean
}

export interface ChatDetail {
  chat: { id: string; name: string; fixer_mode: FixerMode; muted: boolean; follow_replies: boolean }
  members: ChatPerson[]
  messages: ChatMessage[]
  proposals: ChatProposal[]
  /** Every reaction on the messages from the oldest one the viewer has loaded. */
  reactions: ChatReaction[]
  /** Completed messages, over the same span as the reactions. */
  done: ChatDone[]
  has_more: boolean
  fixer: { thinking: boolean; online: boolean }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const MAX_BODY = 8000
