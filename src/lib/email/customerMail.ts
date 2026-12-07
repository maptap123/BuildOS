import { graphFetch, isGraphConfigured } from '@/lib/integrations/microsoft/graphClient'

// Email to Homeowners, sent as customerservice@jdcremodeling.com through Microsoft Graph.
// Shared by the signed-Contract email and the Customer Page "Email the customer?" prompt.
//
// Sending needs the Mail.Send application permission (with admin consent) on the BuildOS
// Azure app. Until August grants it, CUSTOMER_EMAIL_ENABLED stays unset and the office is
// offered "Copy link" instead of a send button.

export const CUSTOMER_MAILBOX = process.env.CONTRACT_EMAIL_FROM || 'customerservice@jdcremodeling.com'

/** Whether the office should be offered a Send button at all. */
export function customerEmailEnabled(): boolean {
  return process.env.CUSTOMER_EMAIL_ENABLED === '1' && isGraphConfigured()
}

export interface MailAttachment { name: string; contentType: string; bytes: Uint8Array }

export async function sendCustomerEmail(m: {
  to: string
  subject: string
  html: string
  attachments?: MailAttachment[]
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!m.to.trim()) return { ok: false, error: 'no customer email on file' }
  if (!isGraphConfigured()) return { ok: false, error: 'email sending is not set up' }
  try {
    const res = await graphFetch(`/users/${encodeURIComponent(CUSTOMER_MAILBOX)}/sendMail`, {
      method: 'POST',
      body: JSON.stringify({
        message: {
          subject: m.subject,
          body: { contentType: 'HTML', content: m.html },
          toRecipients: [{ emailAddress: { address: m.to.trim() } }],
          attachments: (m.attachments ?? []).map(a => ({
            '@odata.type': '#microsoft.graph.fileAttachment',
            name: a.name,
            contentType: a.contentType,
            contentBytes: Buffer.from(a.bytes).toString('base64'),
          })),
        },
        saveToSentItems: true,
      }),
    })
    if (res.ok) return { ok: true }
    return { ok: false, error: res.status === 403 ? 'BuildOS is not allowed to send email yet' : `email failed (${res.status})` }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!))

/** Plain text the office typed, as simple HTML paragraphs with the link made clickable. */
export function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`)
    .join('')
}
