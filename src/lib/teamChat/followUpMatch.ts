/** Deciding whether an incoming email is from someone a chat is following. */

const GENERIC = new Set([
  'and', 'the', 'job', 'new', 'house', 'home', 'family', 'client', 'clients', 'neighbor', 'neighbors',
  'mr', 'mrs', 'ms', 'dr', 'llc', 'inc', 'company', 'construction', 'remodeling', 'supply', 'services',
  'design', 'estimate', 'contract', 'project',
])
/** Shared mail providers: two addresses there have nothing in common. */
const PUBLIC_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'aol.com', 'icloud.com', 'me.com',
  'mac.com', 'comcast.net', 'att.net', 'sbcglobal.net', 'verizon.net', 'bellsouth.net', 'fuse.net', 'zoomtown.com',
  'cinci.rr.com', 'roadrunner.com', 'protonmail.com', 'proton.me', 'frontier.com', 'etczone.com',
])
const MACHINE = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|notifications?|newsletter|marketing|alerts?)([+._-]|@)/i

/** The distinctive words in a person's or company's name. */
export function nameWords(name: string): string[] {
  return name.toLowerCase().split(/[^\p{L}\p{N}'-]+/u)
    .map(w => w.replace(/'s$/, ''))
    .filter(w => w.length >= 2 && !GENERIC.has(w))
}

export function followUpMatches(
  follow: { name: string; addresses: string[] },
  mail: { from: string; from_name: string },
): boolean {
  const from = mail.from.toLowerCase()
  if (!from || MACHINE.test(from)) return false
  if (follow.addresses.includes(from)) return true
  // Someone else at the same company.
  const domain = from.split('@')[1] ?? ''
  if (domain && !PUBLIC_DOMAINS.has(domain) && follow.addresses.some(a => a.split('@')[1] === domain)) return true
  // A different address of theirs: their surname (the last word) in the sender's name.
  const surname = nameWords(follow.name).at(-1)
  if (!surname || surname.length < 4) return false
  return nameWords(mail.from_name).includes(surname)
}
