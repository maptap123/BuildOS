import { NextResponse } from 'next/server'
import { officeUser, pageById } from '@/lib/customerPages/auth'
import { customerEmailEnabled, sendCustomerEmail, textToHtml } from '@/lib/email/customerMail'

// "Email the customer?": sends the office's (edited) message from customerservice@ and
// records it on the Customer Page. Refused while sending isn't allowed (Mail.Send).

type Params = { params: Promise<{ id: string }> }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: Request, { params }: Params) {
  const g = await officeUser('can_edit')
  if ('error' in g) return g.error
  const { id } = await params
  const page = await pageById(g.admin, id)
  if (!page) return NextResponse.json({ error: 'Customer Page not found' }, { status: 404 })
  if (!customerEmailEnabled()) {
    return NextResponse.json({ error: 'BuildOS can’t send email yet. Copy the link and send it yourself.' }, { status: 409 })
  }
  const body = await request.json().catch(() => ({}))
  const to = typeof body.to === 'string' ? body.to.trim() : ''
  const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 200) : ''
  const text = typeof body.body === 'string' ? body.body.trim().slice(0, 10000) : ''
  if (!EMAIL_RE.test(to)) return NextResponse.json({ error: 'Enter the customer’s email address.' }, { status: 400 })
  if (!subject || !text) return NextResponse.json({ error: 'The email needs a subject and a message.' }, { status: 400 })

  const sent = await sendCustomerEmail({ to, subject, html: textToHtml(text) })
  await g.admin.from('customer_page_emails').insert({
    customer_page_id: page.id, to_address: to, subject, body: text,
    status: sent.ok ? 'sent' : 'failed', error: sent.ok ? null : sent.error, sent_by: g.user.id,
  })
  if (!sent.ok) return NextResponse.json({ error: `The email wasn’t sent: ${sent.error}` }, { status: 502 })
  return NextResponse.json({ ok: true })
}
