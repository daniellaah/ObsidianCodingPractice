export type Link = { slug: string; url: string }

/** A public LeetCode problem link, in its canonical form. */
export function parseLink(value: string): Link {
  let url: URL
  try { url = new URL(value.trim()) } catch { throw new Error('Enter a LeetCode problem link') }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) throw new Error('Use a public problem link')
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  if (host === 'leetcode.com' || host === 'leetcode.cn') {
    const slug = /^\/problems\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:\/|$)/.exec(url.pathname)?.[1]
    if (slug) return { slug, url: `https://leetcode.com/problems/${slug}/` }
  }
  throw new Error('Use a LeetCode problem link')
}

export function problemNumber(id: unknown) {
  if (typeof id !== 'string') return null
  const number = Number(/^leetcode:([1-9]\d*)$/.exec(id)?.[1])
  return Number.isSafeInteger(number) ? number : null
}
