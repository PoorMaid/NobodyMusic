const RAW_HOST = 'raw.githubusercontent.com'

export interface MirrorRule {
  test: (url: string) => boolean
  build: (url: string) => string | null
}

const rules: MirrorRule[] = [
  { test: () => true, build: url => url },
  {
    test: url => url.includes(RAW_HOST),
    build: url => {
      const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/.exec(url)
      return m ? `https://cdn.jsdelivr.net/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}` : null
    },
  },
  {
    test: url => url.includes(RAW_HOST),
    build: url => {
      const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/.exec(url)
      return m ? `https://raw.gitmirror.com/${m[1]}/${m[2]}/${m[3]}/${m[4]}` : null
    },
  },
  {
    test: url => url.includes(RAW_HOST),
    build: url => `https://ghfast.top/${url}`,
  },
  {
    test: url => url.includes(RAW_HOST),
    build: url => `https://gh-proxy.com/${url}`,
  },
  {
    test: url => url.includes(RAW_HOST),
    build: url => `https://ghproxy.net/${url}`,
  },
]

export const expandMirrors = (url: string): string[] => {
  const list: string[] = []
  for (const rule of rules) {
    if (!rule.test(url)) continue
    const candidate = rule.build(url)
    if (candidate && !list.includes(candidate)) list.push(candidate)
  }
  return list
}

export const isLikelyScript = (text: unknown): text is string => {
  if (typeof text !== 'string') return false
  if (text.length < 200 || text.length > 9_000_000) return false
  if (/^\s*</.test(text)) return false
  return text.includes('EVENT_NAMES') || text.includes('globalThis.lx')
}
