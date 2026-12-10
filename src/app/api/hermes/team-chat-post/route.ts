import { randomUUID, timingSafeEqual } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { readableChats } from '@/lib/teamChat/fixerAccess'
import { postAsFixer, type ChatLink } from '@/lib/teamChat/fixerPost'
import { UUID } from '@/lib/teamChat/types'

export const maxDuration = 30

const BUCKET = 'documents'
const FOLDER = 'Sent by Fixer'
const MAX_FILE_BYTES = 50_000_000
const FILE_TYPES: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
}

function authorized(request: Request) {
  const key = process.env.FIXER_OWNER_CHAT_POST_KEY?.trim()
  const supplied = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
  return !!key && key.length >= 32 && Buffer.byteLength(key) === Buffer.byteLength(supplied)
    && timingSafeEqual(Buffer.from(key), Buffer.from(supplied))
}

const bad = (error: string, status = 400) => Response.json({ error }, { status })

/** Upload paths this endpoint hands out: <job id>/fixer-<uuid>-<name>. */
const UPLOAD_PATH = /^([0-9a-f-]{36})\/fixer-[0-9a-f-]{36}-[\w.() -]{1,120}$/i

/**
 * The owner asking Fixer (Discord or the Hermes app) to post in a team chat.
 * Only the Hermes `team-chats` plugin holds this key, and it calls only after
 * checking the live session is the owner's and they approved the text. A
 * separate key from chat search, which a scheduled job may also use.
 *
 *   prepare_upload {job_id, file_name, content_type, size} → {path, upload_url}
 *   post {chat_id, text, uploads?: [{path, file_name}], document_ids?, links?}
 *
 * Uploads become BuildOS Documents on the job, linked under the message.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return bad('Unauthorized', 401)
  const owner = process.env.FIXER_OWNER_USER_ID?.trim()
  if (!owner) return bad('Chat posting is not set up', 503)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return bad('Invalid request')
  const admin = createAdminClient()

  try {
    if (body.action === 'prepare_upload') {
      const jobId = String(body.job_id ?? '')
      const type = String(body.content_type ?? '')
      const size = Number(body.size)
      if (!UUID.test(jobId)) return bad('job_id must be a BuildOS job id')
      if (!FILE_TYPES[type]) return bad('Only PDF, JPG, PNG or WebP files can be sent')
      if (!(size > 0 && size <= MAX_FILE_BYTES)) return bad('Files must be under 50 MB')
      const { data: job } = await admin.from('jobs').select('id').eq('id', jobId).maybeSingle()
      if (!job) return bad('No BuildOS job with that id', 404)
      const name = String(body.file_name ?? '').replace(/[^\w.() -]+/g, '_').slice(0, 120) || `file.${FILE_TYPES[type]}`
      const path = `${jobId}/fixer-${randomUUID()}-${name}`
      const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path)
      if (error || !data) throw error ?? new Error('No upload URL')
      return Response.json({ path, upload_url: data.signedUrl }, { headers: { 'Cache-Control': 'no-store' } })
    }

    if (body.action !== 'post') return bad('Unknown action')
    const chats = await readableChats(admin, owner)
    const chat = chats.find(c => c.chat_id === body.chat_id)
    if (!chat) {
      return Response.json({ error: 'That chat is not available', chats }, { status: 403 })
    }

    const documentIds: string[] = Array.isArray(body.document_ids) ? body.document_ids.map(String) : []
    const uploads: unknown[] = Array.isArray(body.uploads) ? body.uploads.slice(0, 10) : []
    for (const raw of uploads) {
      const upload = raw as { path?: unknown; file_name?: unknown }
      const path = String(upload.path ?? '')
      const match = UPLOAD_PATH.exec(path)
      if (!match) return bad(`Not an upload from prepare_upload: ${path}`)
      // A retried post reuses the document it already made.
      const { data: existing } = await admin.from('documents').select('id').eq('storage_bucket', BUCKET).eq('file_path', path).maybeSingle()
      if (existing) { documentIds.push(existing.id); continue }
      const slash = path.indexOf('/')
      const { data: listed, error: listError } = await admin.storage.from(BUCKET)
        .list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 5 })
      if (listError) throw listError
      const object = listed?.find(o => o.name === path.slice(slash + 1))
      if (!object) return bad(`The file was not uploaded: ${path}`)
      const meta = (object.metadata ?? {}) as { size?: number; mimetype?: string }
      const { data: doc, error } = await admin.from('documents').insert({
        job_id: match[1],
        module: 'job',
        folder: FOLDER,
        file_name: String(upload.file_name ?? '').trim().slice(0, 200) || path.slice(slash + 1 + 'fixer-'.length + 37),
        file_path: path,
        file_type: meta.mimetype ?? 'application/octet-stream',
        file_size: Number(meta.size ?? 0),
        storage_bucket: BUCKET,
        uploaded_by: owner,
      }).select('id').single()
      if (error || !doc) throw error ?? new Error('Document did not save')
      documentIds.push(doc.id)
    }

    const links: ChatLink[] = Array.isArray(body.links)
      ? body.links.filter((l: unknown): l is ChatLink => !!l && typeof l === 'object' && typeof (l as ChatLink).url === 'string')
        .map((l: ChatLink) => ({ label: String(l.label ?? ''), url: l.url }))
      : []
    const result = await postAsFixer(admin, { id: chat.chat_id, name: chat.name }, {
      text: typeof body.text === 'string' ? body.text : '',
      documentIds,
      links,
    })
    if (!result.ok) return bad(result.error, result.status)
    return Response.json({ posted: result.posted }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[team-chat post]', err)
    return bad('Could not post to the chat', 503)
  }
}
