import type { ChatPerson } from './types'

/** What someone types after the @ to reach this person. A first name is enough unless two people share it. */
export function mentionHandle(person: ChatPerson, people: ChatPerson[]) {
  const first = person.full_name.trim().split(/\s+/)[0]
  const shared = people.filter(p => p.full_name.trim().split(/\s+/)[0].toLowerCase() === first.toLowerCase()).length > 1
  return shared ? person.full_name.trim() : first
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Every way a message can address someone, longest first so "Jason Smith" beats "Jason". */
function handles(people: ChatPerson[], extra: string[]) {
  const map = new Map<string, ChatPerson | null>()
  for (const p of people) {
    const full = p.full_name.trim()
    if (full) map.set(full.toLowerCase(), p)
  }
  for (const p of people) {
    const first = p.full_name.trim().split(/\s+/)[0]?.toLowerCase()
    if (!first) continue
    // A first name two people share addresses nobody.
    const existing = map.get(first)
    map.set(first, map.has(first) && existing?.id !== p.id ? null : p)
  }
  for (const e of extra) map.set(e.toLowerCase(), null)
  return map
}

function matcher(map: Map<string, ChatPerson | null>) {
  const keys = [...map.keys()].sort((a, b) => b.length - a.length).map(escape)
  if (keys.length === 0) return null
  return new RegExp(`(^|[^\\w@])@(${keys.join('|')})(?![\\w])`, 'gi')
}

/** The members a message @-mentions. */
export function findMentions(body: string, people: ChatPerson[]): ChatPerson[] {
  const map = handles(people, [])
  const re = matcher(map)
  if (!re) return []
  const found = new Map<string, ChatPerson>()
  for (const m of body.matchAll(re)) {
    const person = map.get(m[2].toLowerCase())
    if (person) found.set(person.id, person)
  }
  return [...found.values()]
}

export type Piece = { text: string; mention: boolean }

/** Splits text so the @-mentions (and @Fixer) can be styled. */
export function splitMentions(text: string, people: ChatPerson[], extra: string[] = ['Fixer']): Piece[] {
  const re = matcher(handles(people, extra))
  if (!re) return [{ text, mention: false }]
  const pieces: Piece[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    const start = (m.index ?? 0) + m[1].length
    if (start > last) pieces.push({ text: text.slice(last, start), mention: false })
    pieces.push({ text: `@${m[2]}`, mention: true })
    last = start + 1 + m[2].length
  }
  if (last < text.length) pieces.push({ text: text.slice(last), mention: false })
  return pieces
}
