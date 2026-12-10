import { BUILDOS_GUIDE } from '../guide'
import { fail, ok, type FixerTool } from './types'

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
  {
    name: 'describe_tool',
    description: 'The exact parameters a BuildOS tool takes (its JSON schema) and what it does. Call it before using a tool you haven\'t used yet, or when a call comes back with an error, instead of guessing parameter names.',
    input_schema: {
      type: 'object',
      properties: { tool: { type: 'string', description: 'The tool name, e.g. change_customer_page' } },
      required: ['tool'],
    },
    scopes: ['agent'],
    async run(_ctx, params) {
      // Lazy: the registry imports this file.
      const { getTool } = await import('./index')
      const def = getTool(params.tool)
      if (!def) return fail(`No tool named ${String(params.tool)}. get_buildos_guide names every tool.`, 404)
      return ok({ name: def.name, description: def.description, parameters: def.input_schema, needs_a_draft_request: !def.scopes.includes('agent') })
    },
  },
]
