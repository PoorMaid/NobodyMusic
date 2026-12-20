import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const LIST_FILE = path.join(ROOT, 'builtin_sources_urls.json')
const OUT_DIR = path.join(ROOT, 'src/sources/builtin/bundled')

const TIMEOUT = 25000

const MIRRORS = [
  url => url,
  url => {
    const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/.exec(url)
    return m ? `https://cdn.jsdelivr.net/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}` : null
  },
  url => {
    const m = /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/.exec(url)
    return m ? `https://raw.gitmirror.com/${m[1]}/${m[2]}/${m[3]}/${m[4]}` : null
  },
  url => `https://ghfast.top/${url}`,
  url => `https://gh-proxy.com/${url}`,
  url => `https://ghproxy.net/${url}`,
]

const isValidScript = text => {
  if (typeof text !== 'string' || text.length < 200 || text.length > 9_000_000) return false
  if (/^\s*</.test(text)) return false
  return text.includes('EVENT_NAMES') || text.includes("globalThis.lx")
}

const withTimeout = async(url, ms) => {
  const ac = new AbortController()
  const timer = setTimeout(() => { ac.abort() }, ms)
  try {
    const resp = await fetch(url, { signal: ac.signal, redirect: 'follow', headers: { 'User-Agent': 'nobody-music-build' } })
    if (!resp.ok) throw new Error('HTTP ' + resp.status)
    return await resp.text()
  } finally {
    clearTimeout(timer)
  }
}

const fetchScript = async rawUrl => {
  for (const build of MIRRORS) {
    const url = build(rawUrl)
    if (!url) continue
    try {
      const text = await withTimeout(url, TIMEOUT)
      if (!isValidScript(text)) throw new Error('invalid script body')
      return { script: text, from: url }
    } catch (err) {
      console.warn(`  miss ${url} (${err.message})`)
    }
  }
  return null
}

const main = async() => {
  const raw = JSON.parse(await readFile(LIST_FILE, 'utf8'))
  const sources = Array.isArray(raw) ? raw : raw.sources
  if (!Array.isArray(sources)) throw new Error('builtin_sources_urls.json 格式错误')

  await rm(OUT_DIR, { recursive: true, force: true })
  await mkdir(OUT_DIR, { recursive: true })

  const ok = []
  for (const item of sources) {
    const key = String(item.key || '').trim()
    const name = String(item.name || key).trim()
    const url = String(item.url || '').trim()
    if (!key || !/^https?:\/\//.test(url)) {
      console.warn(`skip ${key || '?'}`)
      continue
    }
    process.stdout.write(`fetch ${key} ... `)
    const got = await fetchScript(url)
    if (!got) {
      console.warn('FAILED')
      continue
    }
    const sha256 = createHash('sha256').update(got.script).digest('hex')
    await writeFile(path.join(OUT_DIR, `${key}.json`), JSON.stringify({
      key,
      name,
      url,
      mirror: got.from,
      sha256,
      fetchedAt: new Date().toISOString(),
      script: got.script,
    }, null, 0) + '\n', 'utf8')
    ok.push({ key, name, url, size: got.script.length, sha256 })
    console.log(`ok ${got.script.length} bytes`)
  }

  if (!ok.length) throw new Error('没有任何音源下载成功，放弃写入')

  const signature = createHash('sha256').update(ok.map(s => `${s.key}:${s.sha256}`).join('|')).digest('hex').slice(0, 16)
  const names = ok.map(s => s.key)
  const lines = []
  lines.push('// 该文件由 tools/fetch-builtin-sources.mjs 自动生成，请勿手改。')
  for (const s of names) lines.push(`import ${s} from './${s}.json'`)
  lines.push('')
  lines.push('export interface BundledSource {')
  lines.push('  key: string')
  lines.push('  name: string')
  lines.push('  url: string')
  lines.push('  sha256: string')
  lines.push('  fetchedAt: string')
  lines.push('  script: string')
  lines.push('}')
  lines.push('')
  lines.push('export const BUNDLED_SOURCES: BundledSource[] = [')
  for (const s of names) lines.push(`  ${s} as BundledSource,`)
  lines.push(']')
  lines.push('')
  lines.push('export const BUNDLED_MAP: Record<string, BundledSource> = Object.fromEntries(BUNDLED_SOURCES.map(s => [s.key, s]))')
  lines.push('')
  lines.push(`export const BUNDLED_SIGNATURE = '${signature}'`)
  lines.push('')
  await writeFile(path.join(OUT_DIR, 'index.ts'), lines.join('\n'), 'utf8')

  await writeFile(LIST_FILE, JSON.stringify({
    ...(Array.isArray(raw) ? {} : raw),
    sources: ok.map(s => ({ key: s.key, name: s.name, url: s.url })),
  }, null, 2) + '\n', 'utf8')

  const files = await readdir(OUT_DIR)
  console.log(`\n完成：${ok.length}/${sources.length} 个音源已内置，共 ${(ok.reduce((a, b) => a + b.size, 0) / 1024).toFixed(0)} KB，文件 ${files.length} 个`)
  const failed = sources.filter(s => !ok.some(o => o.key === s.key)).map(s => s.key)
  if (failed.length) console.log('失败：' + failed.join(', ') + '（已从清单移除）')
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
