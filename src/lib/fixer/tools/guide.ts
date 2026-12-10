import { BUILDOS_GUIDE } from '../guide'
import { ok, type FixerTool } from './types'

/** Serves the BuildOS guide (src/lib/fixer/guide.ts) from the deployed app, so Fixer only sees what is live. */
export const GUIDE_TOOLS: FixerTool[] = [
  {
    name: 'get_buildos_guide',
    description: 'What BuildOS can do, live from the deployed app: every feature, what it is, which pages it lives on, and what you (Fixer) can read or do there, plus a dated "what\'s new" list. Use this, not your own notes, whenever someone asks what BuildOS can do, where something is, whether a feature exists, or what changed lately.',
    input_schema: { type: 'object', properties: {} },
    scopes: ['agent'],
    async run() {
      return ok({
        features: BUILDOS_GUIDE.features.map(({ id, name, what, pages, outsidePages, fixer }) => ({
          id, name, what, pages, outside_pages: outsidePages ?? [], fixer,
        })),
        whats_new: BUILDOS_GUIDE.whatsNew,
      })
    },
  },
]
