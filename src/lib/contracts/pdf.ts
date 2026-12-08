import fs from 'node:fs/promises'
import path from 'node:path'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { COMPANY_NAME, money } from './wording'

export interface ContractSnapshot {
  version: string
  title: string
  clauses: string[]
  estimate: {
    title: string
    total: number
    showAmounts: boolean
    groups: { phase: string; lines: { description: string; amount: number | null }[] }[]
  }
}

export interface SignedParty {
  name: string
  signature_png: string // data:image/png;base64,...
  signed_at: string
}

export interface ContractPdfInput {
  snapshot: ContractSnapshot
  ownerNames: string
  jdcSignerName: string
  signers: SignedParty[]
  consentText: string
  signedIp: string | null
  contractId: string
  /** A Change Order has no Specifications page; its wording says what changed. Default: contract. */
  documentKind?: 'contract' | 'change_order'
}

const SIG_FONT = path.join(process.cwd(), 'src/lib/contracts/fonts/GreatVibes-Regular.ttf')

// Helvetica can only draw WinAnsi characters; anything else (emoji, odd quotes) becomes "?".
const safe = (s: string) =>
  s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = []
  for (const para of safe(text).split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) <= width) line = next
      else {
        if (line) out.push(line)
        line = word
      }
    }
    out.push(line)
  }
  return out
}

const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZone: 'America/New_York', timeZoneName: 'short',
  })

export async function renderContractPdf(input: ContractPdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`${input.snapshot.title} - ${input.ownerNames}`)
  pdf.setAuthor(COMPANY_NAME)
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const script = await pdf.embedFont(await fs.readFile(SIG_FONT), { subset: true })

  const W = 612, H = 792, M = 54
  const ink = rgb(0.08, 0.13, 0.24)
  const grey = rgb(0.42, 0.45, 0.5)
  let page: PDFPage = pdf.addPage([W, H])
  let y = H - M

  const need = (h: number) => {
    if (y - h < M) {
      page = pdf.addPage([W, H])
      y = H - M
    }
  }
  const para = (text: string, opts: { size?: number; f?: PDFFont; color?: typeof ink; gap?: number; indent?: number } = {}) => {
    const size = opts.size ?? 10
    const f = opts.f ?? font
    const lh = size * 1.35
    for (const line of wrap(text, f, size, W - 2 * M - (opts.indent ?? 0))) {
      need(lh)
      page.drawText(line, { x: M + (opts.indent ?? 0), y: y - size, size, font: f, color: opts.color ?? ink })
      y -= lh
    }
    y -= opts.gap ?? 6
  }
  const row = (left: string, right: string, size = 9.5, f: PDFFont = font) => {
    const lines = wrap(left, f, size, W - 2 * M - 110)
    for (let i = 0; i < lines.length; i++) {
      need(size * 1.35)
      page.drawText(lines[i], { x: M + 8, y: y - size, size, font: f, color: ink })
      if (i === 0 && right) {
        const r = safe(right)
        page.drawText(r, { x: W - M - f.widthOfTextAtSize(r, size), y: y - size, size, font: f, color: ink })
      }
      y -= size * 1.35
    }
  }

  // Header
  page.drawText(COMPANY_NAME, { x: M, y: y - 11, size: 11, font: bold, color: grey })
  y -= 30
  para(input.snapshot.title, { size: 18, f: bold, gap: 12 })

  for (const clause of input.snapshot.clauses) para(clause, { gap: 8 })

  // Signatures
  y -= 10
  need(150)
  para('Signatures', { size: 12, f: bold, gap: 8 })

  const sigBlock = async (label: string, name: string, when: string, draw: () => Promise<void>) => {
    need(90)
    const top = y
    await draw()
    y = top - 46
    page.drawLine({ start: { x: M, y }, end: { x: M + 260, y }, thickness: 0.7, color: grey })
    y -= 4
    para(`${label}: ${name}`, { size: 9.5, f: bold, gap: 0 })
    para(`Signed ${when}`, { size: 8.5, color: grey, gap: 14 })
  }

  const firstSigned = input.signers[0]?.signed_at ?? new Date().toISOString()
  await sigBlock(COMPANY_NAME, input.jdcSignerName, fmtWhen(firstSigned), async () => {
    page.drawText(safe(input.jdcSignerName), { x: M + 6, y: y - 38, size: 30, font: script, color: ink })
  })
  for (const s of input.signers) {
    await sigBlock('Owner', s.name, fmtWhen(s.signed_at), async () => {
      const b64 = s.signature_png.replace(/^data:image\/png;base64,/, '')
      const img = await pdf.embedPng(Buffer.from(b64, 'base64'))
      const scale = Math.min(250 / img.width, 44 / img.height)
      page.drawImage(img, { x: M + 4, y: y - 44, width: img.width * scale, height: img.height * scale })
    })
  }

  para(
    `Signed electronically. ${input.consentText} Owner signature recorded ${fmtWhen(firstSigned)}` +
      `${input.signedIp ? ` from ${input.signedIp}` : ''}. ${COMPANY_NAME}'s signature was applied by BuildOS. ${input.documentKind === 'change_order' ? 'Change order' : 'Contract'} ID ${input.contractId}.`,
    { size: 7.5, color: grey, gap: 10 },
  )

  function specifications() {
    page = pdf.addPage([W, H])
    y = H - M
    para(`Specifications: ${input.snapshot.estimate.title}`, { size: 14, f: bold, gap: 10 })
    for (const g of input.snapshot.estimate.groups) {
      if (g.phase) {
        need(24)
        y -= 4
        para(g.phase, { size: 9, f: bold, color: grey, gap: 2 })
      }
      for (const l of g.lines) {
        row(l.description, input.snapshot.estimate.showAmounts && l.amount !== null ? money(l.amount) : '')
      }
    }
    y -= 8
    need(20)
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: grey })
    y -= 6
    row('Total', money(input.snapshot.estimate.total), 11, bold)
  }

  // The estimate the contract refers to
  if (input.documentKind !== 'change_order') specifications()

  // Page numbers
  const pages = pdf.getPages()
  pages.forEach((p, i) => {
    const t = `Page ${i + 1} of ${pages.length}`
    p.drawText(t, { x: W - M - font.widthOfTextAtSize(t, 8), y: 28, size: 8, font, color: grey })
  })

  return pdf.save()
}
