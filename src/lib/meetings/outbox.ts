'use client'
/**
 * The phone's own copy of a recording until BuildOS has it.
 *
 * Every 30-second piece is written here (IndexedDB) the moment the recorder hands it
 * over, then sent. A piece leaves the outbox only after BuildOS confirms it, so a
 * dropped signal, a closed app or a dead battery loses at most the piece being
 * recorded. A "finish" waits here too until all of its meeting's pieces are sent.
 */

const DB = 'buildos-meetings'
const PIECES = 'pieces'
const FINISHES = 'finishes'

export interface Piece {
  key: string
  meetingId: string
  segment: number
  part: number
  mime: string
  blob: Blob
  savedAt: number
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(PIECES)) db.createObjectStore(PIECES, { keyPath: 'key' })
      if (!db.objectStoreNames.contains(FINISHES)) db.createObjectStore(FINISHES, { keyPath: 'meetingId' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode)
      const req = fn(tx.objectStore(store))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

const pieceKey = (meetingId: string, segment: number, part: number) =>
  `${meetingId}:${String(segment).padStart(3, '0')}:${String(part).padStart(6, '0')}`

export function savePiece(p: Omit<Piece, 'key' | 'savedAt'>) {
  return run(PIECES, 'readwrite', s => s.put({ ...p, key: pieceKey(p.meetingId, p.segment, p.part), savedAt: Date.now() }))
}

export function allPieces(): Promise<Piece[]> {
  return run(PIECES, 'readonly', s => s.getAll() as IDBRequest<Piece[]>)
}

export function dropPiece(key: string) {
  return run(PIECES, 'readwrite', s => s.delete(key))
}

export function queueFinish(meetingId: string) {
  return run(FINISHES, 'readwrite', s => s.put({ meetingId, at: Date.now() }))
}

export async function allFinishes(): Promise<string[]> {
  const rows = await run(FINISHES, 'readonly', s => s.getAll() as IDBRequest<{ meetingId: string }[]>)
  return rows.map(r => r.meetingId)
}

export function dropFinish(meetingId: string) {
  return run(FINISHES, 'readwrite', s => s.delete(meetingId))
}

let flushing: Promise<{ left: number }> | null = null

/**
 * Sends everything waiting, oldest first, then any finish whose pieces are all in.
 * Stops at the first network failure; the next call carries on from there.
 */
export function flushOutbox(): Promise<{ left: number }> {
  flushing ??= (async () => {
    try {
      const pieces = (await allPieces()).sort((a, b) => a.key.localeCompare(b.key))
      let left = pieces.length
      for (const p of pieces) {
        let response: Response
        try {
          response = await fetch(`/api/meetings/${p.meetingId}/parts?segment=${p.segment}&part=${p.part}`, {
            method: 'POST', body: p.blob, headers: { 'content-type': p.mime || 'audio/webm' },
          })
        } catch {
          return { left }
        }
        // 404/403/409: BuildOS will never take this piece (deleted, or finished long ago).
        if (response.ok || response.status === 404 || response.status === 403 || response.status === 409) {
          await dropPiece(p.key)
          left--
        } else {
          return { left }
        }
      }
      const waiting = new Set((await allPieces()).map(p => p.meetingId))
      for (const meetingId of await allFinishes()) {
        if (waiting.has(meetingId)) continue
        try {
          const response = await fetch(`/api/meetings/${meetingId}/finish`, { method: 'POST' })
          if (response.ok || response.status === 404 || response.status === 403) await dropFinish(meetingId)
        } catch {
          return { left }
        }
      }
      return { left }
    } finally {
      flushing = null
    }
  })()
  return flushing
}
