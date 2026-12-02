#!/usr/bin/env tsx
/**
 * Proposal page tooling (used by Claude when August asks for a page to be built).
 *
 *   npx tsx scripts/proposal-page.ts list                 pages with no HTML yet (and recent ones)
 *   npx tsx scripts/proposal-page.ts brief <id|name>      everything needed to write the page
 *   npx tsx scripts/proposal-page.ts set <id> <file.html> store the page HTML (status -> built)
 *   npx tsx scripts/proposal-page.ts comments <id|name>   customer/team comments on the page
 *
 * `set` never publishes — August publishes from the lead page after previewing.
 */
import { createClient } from '@supabase/supabase-js'
import * as fs from 'fs'
import * as path from 'path'

// .env.local is CRLF — split on \r?\n or every var silently parses as empty.
const envFile = path.resolve(__dirname, '../.env.local')
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function findPage(key: string) {
  const q = sb.from('proposal_pages').select('*')
  const { data } = UUID.test(key) ? await q.eq('id', key) : await q.ilike('name', `%${key}%`)
  if (!data?.length) throw new Error(`No proposal page matches "${key}"`)
  if (data.length > 1) throw new Error(`Several pages match "${key}":\n` + data.map(p => `  ${p.id}  ${p.name}`).join('\n'))
  return data[0]
}

async function main() {
  const [cmd, a, b] = process.argv.slice(2)

  if (cmd === 'list') {
    const { data } = await sb
      .from('proposal_pages')
      .select('id, name, status, created_at, leads(title)')
      .order('created_at', { ascending: false })
      .limit(20)
    for (const p of data ?? []) {
      const lead = (p.leads as unknown as { title: string } | null)?.title
      console.log(`${p.status.padEnd(9)} ${p.id}  ${p.name}  (${lead ?? 'no lead'})`)
    }
    return
  }

  if (cmd === 'brief') {
    const page = await findPage(a)
    const { data: lead } = await sb.from('leads').select('title, client_name, address, notes, estimated_value').eq('id', page.lead_id).single()
    const { data: assets } = await sb.from('proposal_page_assets').select('*').eq('page_id', page.id).order('sort_order').order('created_at')
    console.log(`PAGE ${page.id}  "${page.name}"  status=${page.status}`)
    console.log(`LEAD ${JSON.stringify(lead)}`)
    console.log(`\nBRIEF FROM AUGUST:\n${page.brief ?? '(none)'}`)
    console.log(`\nPRICING MODE: ${page.price_mode}${page.price_note ? `  — ${page.price_note}` : ''}`)
    if (page.price_mode === 'estimate' && page.estimate_id) {
      const { data: est } = await sb
        .from('estimates')
        .select('title, version, status, markup_pct, estimate_lines(description, phase, quantity, uom, unit_cost, markup_pct, client_visible, sort_order)')
        .eq('id', page.estimate_id)
        .single()
      const lines = ((est?.estimate_lines ?? []) as { description: string; phase: string | null; quantity: number; uom: string; unit_cost: number; markup_pct: number; client_visible: boolean | null; sort_order: number }[])
        .filter(l => l.client_visible !== false)
        .sort((x, y) => x.sort_order - y.sort_order)
      const total = lines.reduce((s, l) => s + Number(l.quantity) * Number(l.unit_cost) * (1 + Number(l.markup_pct) / 100), 0)
      console.log(`ESTIMATE "${est?.title}" v${est?.version} (${est?.status}) — client total $${total.toFixed(2)}`)
      for (const l of lines) {
        const t = Number(l.quantity) * Number(l.unit_cost) * (1 + Number(l.markup_pct) / 100)
        console.log(`  [${l.phase ?? 'Project'}] ${l.description} — ${l.quantity} ${l.uom} — $${t.toFixed(2)}`)
      }
    }
    const media = (assets ?? []).filter(x => x.bucket === 'proposal-assets')
    const info = (assets ?? []).filter(x => x.bucket !== 'proposal-assets')
    if (page.sharepoint_folder_url) console.log(`\nLINKED FOLDER: ${page.sharepoint_folder_path}\n  ${page.sharepoint_folder_url}`)
    console.log(`\nMEDIA (${media.length}) — public URLs, use directly in <img>/<video>:`)
    for (const x of media) {
      const url = sb.storage.from('proposal-assets').getPublicUrl(x.storage_path).data.publicUrl
      console.log(`  ${x.mime_type ?? '?'}  ${x.file_name}${x.caption ? ` — "${x.caption}"` : ''}\n    ${url}`)
    }
    if (info.length) {
      console.log(`\nINFO DOCUMENTS (${info.length}) — private, for reading only (never link these on the page). Download with: docs ${page.id}`)
      for (const x of info) console.log(`  ${x.file_name}`)
    }
    console.log(`\nHAS HTML ALREADY: ${page.html ? `yes (${page.html.length} chars) — dump with: set/--dump` : 'no'}`)
    return
  }

  if (cmd === 'docs') {
    // Downloads the page's private info documents (PDFs, spreadsheets, notes imported from the
    // linked folder) into <dir> so they can be read. Usage: docs <id|name> [dir]
    const page = await findPage(a)
    const dir = path.resolve(b ?? path.join(process.env.TEMP ?? '.', `proposal-docs-${page.id.slice(0, 8)}`))
    fs.mkdirSync(dir, { recursive: true })
    const { data: assets } = await sb.from('proposal_page_assets').select('*').eq('page_id', page.id).neq('bucket', 'proposal-assets')
    for (const x of assets ?? []) {
      const { data, error } = await sb.storage.from(x.bucket).download(x.storage_path)
      if (error || !data) { console.log(`FAILED ${x.file_name}: ${error?.message}`); continue }
      const out = path.join(dir, x.file_name.replace(/[\\/:*?"<>|]+/g, '_'))
      fs.writeFileSync(out, Buffer.from(await data.arrayBuffer()))
      console.log(out)
    }
    if (!assets?.length) console.log('No info documents on this page.')
    return
  }

  if (cmd === 'dump') {
    const page = await findPage(a)
    process.stdout.write(page.html ?? '')
    return
  }

  if (cmd === 'set') {
    const page = await findPage(a)
    const html = fs.readFileSync(path.resolve(b), 'utf8')
    if (!html.trim()) throw new Error('HTML file is empty')
    // Published pages stay published when revised; a first build lands as "built".
    const status = page.status === 'published' ? 'published' : 'built'
    const { error } = await sb.from('proposal_pages').update({ html, status, updated_at: new Date().toISOString() }).eq('id', page.id)
    if (error) throw error
    console.log(`Saved ${html.length} chars to "${page.name}" — status ${status}. Preview: /p/${page.public_token}`)
    return
  }

  if (cmd === 'comments') {
    const page = await findPage(a)
    const { data } = await sb.from('proposal_page_comments').select('*').eq('page_id', page.id).order('created_at')
    const photos = (c: { attachments?: string[] | null }) =>
      (c.attachments ?? []).map(p => `\n       photo: ${sb.storage.from('proposal-assets').getPublicUrl(p).data.publicUrl}`).join('')
    const roots = (data ?? []).filter(c => !c.parent_id)
    roots.forEach((c, i) => {
      console.log(`#${i + 1}${c.resolved ? ' (resolved)' : ''} ${c.author_name}${c.is_staff ? ' [JDC]' : ''}: ${c.body}   @ ${c.anchor_path ?? '?'}${photos(c)}`)
      for (const r of (data ?? []).filter(x => x.parent_id === c.id)) console.log(`     ↳ ${r.author_name}${r.is_staff ? ' [JDC]' : ''}: ${r.body}${photos(r)}`)
    })
    if (!roots.length) console.log('No comments yet.')
    return
  }

  console.log('Usage: proposal-page.ts list | brief <id|name> | docs <id|name> [dir] | set <id> <file.html> | dump <id|name> | comments <id|name>')
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
