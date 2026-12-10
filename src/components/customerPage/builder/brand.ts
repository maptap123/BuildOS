import { Cormorant_Garamond, DM_Sans } from 'next/font/google'

// The look August picked for the Customer Page (#11, "C · The App"), scoped to the builder:
// the rest of BuildOS keeps its own fonts. Colors: navy #091b37, gold #f2b900 (text on gold is
// navy), slate #465462 for secondary text.

export const headingFont = Cormorant_Garamond({ subsets: ['latin'], weight: '600', display: 'swap' })
export const bodyFont = DM_Sans({ subsets: ['latin'], display: 'swap' })

/** "Rosie" from "Rosie Swanson-Hall"; "the Client" when the page has no name yet. */
export const clientFirstName = (name: string) => name.trim().split(/\s+/)[0] || 'the Client'
