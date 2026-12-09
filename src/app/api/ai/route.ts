import { requireAccess } from '@/lib/access/server'
import { NextResponse } from 'next/server'
import { summarizeDailyLog } from '@/lib/ai/summarize'

/**
 * POST /api/ai
 *
 * Daily log summarising, and nothing else. The estimate-drafting actions that
 * used to live here called Claude directly; estimating now goes through Fixer,
 * which reaches JDC's historical pricing with its own tools on /api/agent.
 */
export async function POST(request: Request) {
  const auth = await requireAccess()
  if ('error' in auth) return auth.error

  const canUseAi = auth.access.can('ai', 'view')
  if (!canUseAi) return NextResponse.json({ error: 'AI module access not granted' }, { status: 403 })

  const body = await request.json()
  const { action, text } = body

  if (!action) {
    return NextResponse.json({ error: 'action is required' }, { status: 400 })
  }

  try {
    if (action === 'summarize_log') {
      if (!text) return NextResponse.json({ error: 'text is required' }, { status: 400 })
      const result = await summarizeDailyLog(text)
      return NextResponse.json({ result })
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'AI error' }, { status: 500 })
  }
}
