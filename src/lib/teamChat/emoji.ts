/** The row shown first when reacting, as in Google Messages. */
export const QUICK_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '😡', '👎']

export const MORE_EMOJI = [
  '✅', '👌', '🙏', '👏', '💪', '🙌', '🤝', '🎉', '🔥', '💯',
  '😀', '😁', '🤣', '😊', '😉', '😍', '😎', '🤔', '🙄', '😬',
  '😅', '😭', '😤', '🤯', '🫡', '👀', '🤷', '🤦', '‼️', '❓',
  '⚠️', '❌', '⏰', '📅', '📸', '🔨', '🛠️', '🏠', '💰', '🚚',
]

/** Exactly one emoji (including skin tones, flags and joined sequences). */
export function isEmoji(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 16) return false
  const graphemes = [...new Intl.Segmenter().segment(value)]
  return graphemes.length === 1 && /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(value)
}
