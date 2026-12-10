import { test, expect, type Page } from '@playwright/test'
import { adminClient } from './helpers/supabase-admin'
import { applyAction, ensureCustomerPage, loadCustomerPage, type EmailDraft, type OfficeAction } from '../src/lib/customerPages/server'
import { draftDefaults, loadEstimate } from '../src/lib/contracts/server'

/**
 * Customer Page, end to end (docs/specs/customer-page.md, "Testing Decisions").
 *
 * Office side goes through the same server module the office API routes call (so each
 * change's "Email the customer?" draft is checked); Homeowner side drives the real public
 * page in a browser. Seeds its own [TEST] Lead and deletes everything it made.
 *
 * Start the app with CONTRACT_OFFICE_CHAT_NAME set to a chat that doesn't exist so signing
 * never posts in the real Office chat, e.g.
 *   CONTRACT_OFFICE_CHAT_NAME=no-such-chat npx next start -p 3000
 */

const admin = adminClient()
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

test.describe('Customer Page: one link for the whole project', () => {
  test.skip(!admin, 'SUPABASE_SERVICE_ROLE_KEY not available — cannot seed test data')
  test.describe.configure({ mode: 'serial' })

  const ids = {
    user: '', lead: '', job: '', est1: '', est2: '', opt1: '', opt2: '', contract: '',
    log: '', pickedPhoto: '', otherPhoto: '', cpToken: '', opt1Token: '', opt2Token: '',
    co1: '', co1Token: '', co2: '',
  }
  const storagePaths: string[] = []

  test.beforeAll(async () => {
    const db = admin!
    const stamp = Date.now()
    const { data: user } = await db.from('users').select('id').eq('is_active', true).limit(1).single()
    ids.user = user!.id

    const { data: lead, error: leadErr } = await db.from('leads').insert({
      title: `[TEST] Customer Page ${stamp}`, client_name: 'Pat Tester', address: '1 Test Lane', created_by: ids.user,
    }).select('id').single()
    if (leadErr) throw new Error(leadErr.message)
    ids.lead = lead!.id

    // A Job already exists for this Lead (as for Rosie), so Daily Log photos can be picked.
    const { data: job, error: jobErr } = await db.from('jobs').insert({
      name: `[TEST] Customer Page Job ${stamp}`, job_number: `TEST-CP-${stamp}`, status: 'active', lead_id: ids.lead, created_by: ids.user, client_name: 'Pat Tester', site_address: '1 Test Lane',
    }).select('id').single()
    if (jobErr) throw new Error(jobErr.message)
    ids.job = job!.id
    await db.from('leads').update({ converted_job_id: ids.job }).eq('id', ids.lead)

    for (const [n, key] of [[1, 'est1'], [2, 'est2']] as const) {
      const { data: est, error } = await db.from('estimates').insert({
        lead_id: ids.lead, job_name: `[TEST] Option ${n}`, title: `Option ${n} test`, version: n, status: 'draft', created_by: ids.user,
      }).select('id').single()
      if (error) throw new Error(error.message)
      ids[key] = est!.id
      const { error: lineErr } = await db.from('estimate_lines').insert({
        estimate_id: est!.id, lead_id: ids.lead, description: `Option ${n} work`, quantity: 1,
        unit_cost: 1000 * n, material_cost: 1000 * n, markup_pct: 50, sort_order: 0,
      })
      if (lineErr) throw new Error(lineErr.message)
    }

    for (const [n, key, est] of [[1, 'opt1', ids.est1], [2, 'opt2', ids.est2]] as const) {
      const { data: pp, error } = await db.from('proposal_pages').insert({
        lead_id: ids.lead, name: `Option ${n}`, estimate_id: est, status: 'built', sort_order: n,
        html: `<!doctype html><html><body><h1>Proposal option ${n} body</h1></body></html>`, created_by: ids.user,
      }).select('id, public_token').single()
      if (error) throw new Error(error.message)
      ids[key] = pp!.id
      ids[key === 'opt1' ? 'opt1Token' : 'opt2Token'] = pp!.public_token
    }

    const est2 = await loadEstimate(db, { id: ids.est2 })
    const { data: contract, error: cErr } = await db.from('contracts').insert({
      ...draftDefaults(est2), site_address: '1 Test Lane', estimate_id: ids.est2, lead_id: ids.lead, job_id: ids.job, created_by: ids.user,
    }).select('id').single()
    if (cErr) throw new Error(cErr.message)
    ids.contract = contract!.id

    const { data: log } = await db.from('daily_logs').insert({ job_id: ids.job, log_date: '2026-12-07', work_performed: 'Test log', created_by: ids.user }).select('id').single()
    ids.log = log!.id
    for (const key of ['pickedPhoto', 'otherPhoto'] as const) {
      const path = `test-customer-page/${stamp}-${key}.png`
      await db.storage.from('job-photos').upload(path, TINY_PNG, { contentType: 'image/png' })
      storagePaths.push(path)
      const { data: ph } = await db.from('log_photos').insert({ log_id: ids.log, job_id: ids.job, file_name: `${key}.png`, storage_path: path, uploaded_by: ids.user }).select('id').single()
      ids[key] = ph!.id
    }
  })

  test.afterAll(async () => {
    const db = admin!
    if (!ids.lead) return
    await db.from('customer_pages').delete().eq('lead_id', ids.lead)
    const { data: docs } = await db.from('documents').select('id, file_path').eq('job_id', ids.job)
    if (docs?.length) {
      await db.storage.from('documents').remove(docs.map(d => d.file_path))
      await db.from('documents').delete().in('id', docs.map(d => d.id))
    }
    await db.from('contracts').delete().eq('lead_id', ids.lead)
    await db.from('estimates').update({
      status: 'draft', is_locked: false, client_approved_at: null, client_rejected_at: null,
      client_name: null, client_signature: null, client_response_note: null,
    }).eq('lead_id', ids.lead)
    await db.from('estimate_lines').delete().eq('lead_id', ids.lead)
    await db.from('estimates').delete().eq('lead_id', ids.lead)
    await db.from('proposal_pages').delete().eq('lead_id', ids.lead)
    await db.from('log_photos').delete().eq('job_id', ids.job)
    await db.from('daily_logs').delete().eq('job_id', ids.job)
    if (storagePaths.length) await db.storage.from('job-photos').remove(storagePaths)
    await db.from('schedule_items').delete().eq('job_id', ids.job)
    await db.from('budget_lines').delete().eq('job_id', ids.job)
    await db.from('lead_activities').delete().eq('lead_id', ids.lead)
    await db.from('leads').update({ converted_job_id: null }).eq('id', ids.lead)
    await db.from('jobs').delete().eq('id', ids.job)
    await db.from('leads').delete().eq('id', ids.lead)
  })

  async function office(a: OfficeAction): Promise<EmailDraft | null> {
    const db = admin!
    const page = await ensureCustomerPage(db, ids.lead, ids.user)
    ids.cpToken = page.public_token
    return applyAction(db, await loadCustomerPage(db, page), ids.user, a)
  }
  async function itemId(kind: string, ref: string) {
    const page = await ensureCustomerPage(admin!, ids.lead, ids.user)
    const loaded = await loadCustomerPage(admin!, page)
    return loaded.items.find(i => i.kind === kind && (i.proposal_page_id ?? i.contract_id ?? i.update_id ?? i.change_order_id) === ref)!.id
  }
  const expectPrompt = (d: EmailDraft | null) => {
    expect(d, 'every change the customer can see offers "Email the customer?"').not.toBeNull()
    expect(d!.subject.length).toBeGreaterThan(0)
    expect(d!.body).toContain(`/c/${ids.cpToken}`)
  }

  test('an empty Customer Page (just opened by the office) leaves already-sent links alone', async ({ page }) => {
    await ensureCustomerPage(admin!, ids.lead, ids.user)
    await admin!.from('proposal_pages').update({ status: 'published' }).eq('id', ids.opt1)
    await page.goto(`/p/${ids.opt1Token}`)
    await expect(page.getByText('Proposal option 1 body')).toBeVisible()
  })

  test('office builds the page: both options, Option 2 chosen, Option 1 hidden, contract shown, an Update', async () => {
    await office({ action: 'add_proposal', proposal_page_id: ids.opt1 })
    await office({ action: 'add_proposal', proposal_page_id: ids.opt2 })
    expectPrompt(await office({ action: 'show', item_id: await itemId('proposal', ids.opt1) }))
    expectPrompt(await office({ action: 'show', item_id: await itemId('proposal', ids.opt2) }))
    expectPrompt(await office({ action: 'choose', proposal_page_id: ids.opt2 }))
    expectPrompt(await office({ action: 'hide', item_id: await itemId('proposal', ids.opt1) }))

    await office({ action: 'add_contract', contract_id: ids.contract })
    const contractDraft = await office({ action: 'show', item_id: await itemId('contract', ids.contract) })
    expectPrompt(contractDraft)
    expect(contractDraft!.subject).toMatch(/contract/i)
    const { data: est } = await admin!.from('estimates').select('status').eq('id', ids.est2).single()
    expect(est!.status, 'showing the contract offers it for signing').toBe('sent')

    expectPrompt(await office({
      action: 'add_update', body: 'Cabinets arrived this week.', photos: [{ source: 'log_photo', log_photo_id: ids.pickedPhoto }],
    }))
  })

  test('Homeowner sees only what the office showed, with the attention notice', async ({ page }) => {
    // Home: the "Needs you" card, and the tab bar; the tab lives in the link.
    await page.goto(`/c/${ids.cpToken}`)
    await expect(page.getByRole('region', { name: 'Needs your attention' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign your contract' })).toBeVisible()
    await page.getByRole('link', { name: 'Sign your contract' }).click()
    await expect(page).toHaveURL(/\?tab=documents#contract$/)
    await expect(page.getByRole('button', { name: 'Sign contract' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Sign contract' }), 'a refresh stays on the tab').toBeVisible()

    await page.getByRole('navigation', { name: 'Your project' }).getByRole('link', { name: 'Proposal' }).click()
    await expect(page.getByRole('heading', { name: 'Option 2' })).toBeVisible()
    await expect(page.getByText('Your choice')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Option 1' })).toHaveCount(0)
    // The shown proposal renders inside the page; the hidden one never does.
    await expect(page.frameLocator('iframe[title="Option 2"]').getByText('Proposal option 2 body')).toBeVisible()

    await page.goto(`/c/${ids.cpToken}?tab=updates`)
    await expect(page.getByText('Cabinets arrived this week.')).toBeVisible()
    await expect(page.getByAltText('Project photo')).toHaveCount(1)

    const picked = await page.request.get(`/api/public/customer-pages/${ids.cpToken}/photos/${await updatePhotoId()}`)
    expect(picked.status()).toBe(200)
    const unpicked = await page.request.get(`/api/public/customer-pages/${ids.cpToken}/photos/${ids.otherPhoto}`)
    expect(unpicked.status(), 'a Daily Log photo nobody picked never reaches the Homeowner').toBe(404)
  })

  test('old Proposal Page links open the Customer Page', async ({ page }) => {
    await page.goto(`/p/${ids.opt1Token}`)
    await expect(page).toHaveURL(new RegExp(`/c/${ids.cpToken}$`))
    await page.goto(`/p/${ids.opt1Token}?embed=1`)
    await expect(page, 'a hidden option is not served even with embed').toHaveURL(new RegExp(`/c/${ids.cpToken}$`))
  })

  test('hiding the contract withdraws it from signing, even on the estimate link', async () => {
    const item = await itemId('contract', ids.contract)
    await office({ action: 'hide', item_id: item })
    const { data: hidden } = await admin!.from('estimates').select('status').eq('id', ids.est2).single()
    expect(hidden!.status).toBe('draft')
    await office({ action: 'show', item_id: item })
    const { data: shown } = await admin!.from('estimates').select('status').eq('id', ids.est2).single()
    expect(shown!.status).toBe('sent')
  })

  test('Homeowner signs on the page; the notice goes away and the PDF downloads', async ({ page }) => {
    await page.goto(`/c/${ids.cpToken}?tab=documents`)
    await page.getByPlaceholder(/Full name/).first().fill('Pat Tester')
    await drawSignature(page)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Sign contract' }).click()
    await expect(page.getByText('Contract signed')).toBeVisible({ timeout: 30_000 })
    await expectNothingNeedsAttention(page)

    const pdf = await page.request.get(`/api/public/customer-pages/${ids.cpToken}/contract-pdf`)
    expect(pdf.status()).toBe(200)
    expect(pdf.headers()['content-type']).toContain('application/pdf')

    const { data: c } = await admin!.from('contracts').select('status, job_id, signers').eq('id', ids.contract).single()
    expect(c!.status).toBe('signed')
    expect(c!.job_id).toBe(ids.job)
    expect((c!.signers as { name: string }[])[0].name).toBe('Pat Tester')
  })

  test('office shows a change order: it is offered for signing and asks for attention', async ({ page }) => {
    for (const [key, n, title, amount] of [['co1', 1, 'Add a window', 1500], ['co2', 2, 'Swap the vanity', 400]] as const) {
      const { data: co, error } = await admin!.from('change_orders').insert({
        job_id: ids.job, co_number: `CO-00${n}`, title, description: `${title} (test).`, type: 'additive', amount, status: 'draft', created_by: ids.user,
      }).select('id, client_token').single()
      if (error) throw new Error(error.message)
      ids[key] = co!.id
      if (key === 'co1') ids.co1Token = co!.client_token
      await office({ action: 'add_change_order', change_order_id: co!.id })
    }
    const draft = await office({ action: 'show', item_id: await itemId('change_order', ids.co1) })
    expectPrompt(draft)
    expect(draft!.subject).toMatch(/change order/i)
    const { data: co } = await admin!.from('change_orders').select('status').eq('id', ids.co1).single()
    expect(co!.status, 'showing a change order offers it for signing').toBe('submitted')

    await page.goto(`/c/${ids.cpToken}`)
    await expect(page.getByRole('link', { name: 'Sign change order CO-001: Add a window' })).toBeVisible()
    await page.goto(`/c/${ids.cpToken}?tab=documents`)
    await expect(page.getByText('Add a window').first()).toBeVisible()
    await expect(page.getByText('Swap the vanity'), 'a hidden change order is not on the page').toHaveCount(0)
    // Signed contract $3,000 (Option 2) + this $1,500 change.
    await expect(page.getByText('New contract price')).toBeVisible()
    await expect(page.getByText('$4,500.00').first()).toBeVisible()
  })

  test('the change order’s own older link opens the Customer Page', async ({ page }) => {
    await page.goto(`/co/${ids.co1Token}`)
    await expect(page).toHaveURL(new RegExp(`/c/${ids.cpToken}`))
  })

  test('Homeowner signs the change order; it is approved, filed, frozen and downloadable', async ({ page }) => {
    await page.goto(`/c/${ids.cpToken}?tab=documents`)
    const card = page.locator(`#co-${ids.co1}`)
    await card.getByPlaceholder(/Full name/).fill('Pat Tester')
    await drawSignature(page)
    await card.getByRole('checkbox').check()
    await card.getByRole('button', { name: 'Sign change order' }).click()
    await expect(page.getByText('Change order signed')).toBeVisible({ timeout: 30_000 })
    await expectNothingNeedsAttention(page)

    const pdf = await page.request.get(`/api/public/customer-pages/${ids.cpToken}/change-orders/${ids.co1}/pdf`)
    expect(pdf.status()).toBe(200)
    expect(pdf.headers()['content-type']).toContain('application/pdf')

    const { data: co } = await admin!.from('change_orders').select('status, signed_at, signers, pdf_path, wording_snapshot').eq('id', ids.co1).single()
    expect(co!.status).toBe('approved')
    expect(co!.signed_at).not.toBeNull()
    expect((co!.signers as { name: string }[])[0].name).toBe('Pat Tester')
    expect((co!.wording_snapshot as { summary: { newTotal: number } }).summary.newTotal).toBe(4500)
    const { data: doc } = await admin!.from('documents').select('folder').eq('related_record_id', ids.co1).single()
    expect(doc!.folder).toBe('Change Orders')

    const { error: changeErr } = await admin!.from('change_orders').update({ amount: 1 }).eq('id', ids.co1)
    expect(changeErr?.message, 'a signed change order can’t be changed').toMatch(/signed by the customer/)
    const { error: delErr } = await admin!.from('change_orders').delete().eq('id', ids.co1)
    expect(delErr?.message, 'or deleted on its own').toMatch(/signed by the customer/)

    const hiddenSign = await page.request.post(`/api/public/customer-pages/${ids.cpToken}/change-orders/${ids.co2}`, {
      data: { action: 'sign', seen: '2000-01-01T00:00:00Z', consent: true, signers: [] },
    })
    expect(hiddenSign.status(), 'a hidden change order can’t be signed').toBe(404)

    const again = await page.request.post(`/api/public/customer-pages/${ids.cpToken}/change-orders/${ids.co1}`, { data: { action: 'decline' } })
    expect(again.status(), 'a signed change order can’t be declined afterwards').toBe(409)
  })

  test('signing is refused when the office changed the change order since the page loaded', async ({ page }) => {
    const item = await itemId('change_order', ids.co2)
    await office({ action: 'show', item_id: item })
    await page.goto(`/c/${ids.cpToken}?tab=documents`)
    await admin!.from('change_orders').update({ amount: 450 }).eq('id', ids.co2)
    const card = page.locator(`#co-${ids.co2}`)
    await card.getByPlaceholder(/Full name/).fill('Pat Tester')
    await drawSignature(page)
    await card.getByRole('checkbox').check()
    await card.getByRole('button', { name: 'Sign change order' }).click()
    await expect(card.getByText(/just updated by JDC/)).toBeVisible()
    const { data: co } = await admin!.from('change_orders').select('signed_at').eq('id', ids.co2).single()
    expect(co!.signed_at).toBeNull()
  })

  test('Homeowner can decline a change order; hiding one closes it everywhere', async ({ page }) => {
    const item = await itemId('change_order', ids.co2)
    await page.goto(`/c/${ids.cpToken}?tab=documents`)
    page.once('dialog', d => d.accept())
    await page.locator(`#co-${ids.co2}`).getByRole('button', { name: 'I don’t want this change' }).click()
    await expect(page.getByText('You declined this change.')).toBeVisible()
    await expectNothingNeedsAttention(page)
    const { data: declined } = await admin!.from('change_orders').select('client_rejected_at').eq('id', ids.co2).single()
    expect(declined!.client_rejected_at).not.toBeNull()

    await office({ action: 'hide', item_id: item })
    const res = await page.request.post(`/api/public/customer-pages/${ids.cpToken}/change-orders/${ids.co2}`, { data: { action: 'decline' } })
    expect(res.status(), 'a hidden change order can’t be acted on').toBe(404)
    const { data: co2 } = await admin!.from('change_orders').select('client_token').eq('id', ids.co2).single()
    const own = await page.request.post(`/api/change-orders/client/${co2!.client_token}`, { data: { action: 'decline' } })
    expect(own.status(), 'nor on its own older link').toBe(404)
    await page.goto(`/co/${co2!.client_token}`)
    await expect(page.getByText('This change order isn’t available')).toBeVisible()
  })

  test('turning the link off closes the page', async ({ page }) => {
    await office({ action: 'link_disable' })
    await page.goto(`/c/${ids.cpToken}`)
    await expect(page.getByText('This page isn’t available')).toBeVisible()
    await expect(page.getByText('Cabinets arrived this week.')).toHaveCount(0)
  })

  test('a new link stops the old page link and the old proposal links', async ({ page }) => {
    const oldToken = ids.cpToken
    await office({ action: 'link_enable' })
    await office({ action: 'link_replace' })
    const fresh = await ensureCustomerPage(admin!, ids.lead, ids.user)
    expect(fresh.public_token).not.toBe(oldToken)
    await page.goto(`/c/${oldToken}`)
    await expect(page.getByText('This page isn’t available')).toBeVisible()
    await page.goto(`/p/${ids.opt2Token}`)
    await expect(page.getByText('This page isn’t available')).toBeVisible()
    await page.goto(`/c/${fresh.public_token}?tab=updates`)
    await expect(page.getByText('Cabinets arrived this week.')).toBeVisible()
  })

  async function updatePhotoId() {
    const page = await ensureCustomerPage(admin!, ids.lead, ids.user)
    return (await loadCustomerPage(admin!, page)).photos[0].id
  }
})

/** Home, where the "Needs you" card lives, has nothing left to sign. */
async function expectNothingNeedsAttention(page: Page) {
  await page.goto(page.url().replace(/[?#].*$/, ''))
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Needs your attention' })).toHaveCount(0)
}

async function drawSignature(page: Page) {
  const pad = page.getByLabel('Draw your signature').first()
  await pad.scrollIntoViewIfNeeded()
  const box = (await pad.boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 40)
  await page.mouse.down()
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 20 + i * 15, box.y + 40 + (i % 2 ? 25 : -10))
  await page.mouse.up()
}
