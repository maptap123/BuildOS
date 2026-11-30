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
}

export interface ChatDetail {
  chat: { id: string; name: string; fixer_mode: FixerMode; muted: boolean }
  members: ChatPerson[]
  messages: ChatMessage[]
  has_more: boolean
  fixer: { thinking: boolean; online: boolean }
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const MAX_BODY = 8000
