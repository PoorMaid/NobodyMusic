import { BUILTIN_SOURCES, BUILTIN_UPDATE_URLS, URL_OVERRIDE, isBuiltinSourceId, getBundledSource, type BuiltinSourceDef } from './index'
import { BUNDLED_SOURCES, type BundledSource } from './bundled'
import { expandMirrors, isLikelyScript } from './mirrors'
import { getUserApiList, getUserApiScript, removeUserApi, saveBuiltinUserApi } from '@/utils/data'
import { setUserApiList } from '@/core/userApi'
import { httpFetch } from '@/utils/request'
import { log } from '@/utils/log'

const LIST_TIMEOUT = 8_000
const SCRIPT_TIMEOUT = 12_000
const REMOTE_CONCURRENCY = 3

export interface BuiltinResult {
  total: number
  seeded: number
  updated: number
  unchanged: number
  failed: string[]
}

const normalize = (raw: any): BuiltinSourceDef | null => {
  if (!raw || typeof raw !== 'object') return null
  const key = typeof raw.key === 'string' ? raw.key.trim() : ''
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  const url = typeof raw.url === 'string' ? raw.url.trim() : ''
  if (!key && !name) return null
  if (!/^https?:\/\//.test(url)) return null
  const k = key || name.toLowerCase().replace(/[^a-z0-9]/g, '')
  return { key: k, id: `user_api_builtin_${k}`, name: name || k, url }
}

const fetchText = async(url: string, timeout: number): Promise<string | null> => {
  try {
    const { promise } = httpFetch(url, { timeout })
    const resp = await promise
    const body: any = resp.body
    if (body == null) return null
    return typeof body === 'string' ? body : String(body)
  } catch (err) {
    log.warn('builtin fetch failed ' + url + ' ' + (err as Error).message)
    return null
  }
}

const loadRemoteDefs = async(): Promise<BuiltinSourceDef[] | null> => {
  for (const url of BUILTIN_UPDATE_URLS) {
    for (const mirror of expandMirrors(url)) {
      const text = await fetchText(mirror, LIST_TIMEOUT)
      if (!text) continue
      try {
        const data = JSON.parse(text)
        const arr = Array.isArray(data) ? data : (Array.isArray(data?.sources) ? data.sources : [])
        const defs: BuiltinSourceDef[] = []
        const seen = new Set<string>()
        for (const item of arr) {
          const d = normalize(item)
          if (!d || seen.has(d.id)) continue
          seen.add(d.id)
          defs.push(d)
        }
        if (defs.length) {
          log.info(`builtin sources: remote list ${mirror} (${defs.length})`)
          return defs
        }
      } catch (err) {
        log.warn('builtin sources: bad list body ' + mirror)
      }
    }
  }
  return null
}

const candidatesOf = (def: BuiltinSourceDef): string[] => {
  const list: string[] = []
  const push = (url?: string | null) => {
    if (!url) return
    for (const u of expandMirrors(url)) {
      if (!list.includes(u)) list.push(u)
    }
  }
  push(def.url)
  const bundled = getBundledSource(def.key)
  if (bundled) push(bundled.url)
  push(URL_OVERRIDE[def.key])
  return list
}

const fetchScript = async(def: BuiltinSourceDef): Promise<string | null> => {
  for (const url of candidatesOf(def)) {
    const text = await fetchText(url, SCRIPT_TIMEOUT)
    if (isLikelyScript(text)) return text
  }
  return null
}

const writeOne = async(def: BuiltinSourceDef, script: string, oldScript: string | null): Promise<'updated' | 'unchanged'> => {
  if (oldScript === script) return 'unchanged'
  await saveBuiltinUserApi({
    id: def.id,
    name: def.name,
    description: '',
    author: '',
    homepage: '',
    version: 'latest',
    allowShowUpdateAlert: false,
  }, script)
  return 'updated'
}

const defOfBundled = (item: BundledSource): BuiltinSourceDef => ({
  key: item.key,
  id: `user_api_builtin_${item.key}`,
  name: item.name || item.key,
  url: item.url,
})

const collectOldScripts = async(): Promise<Map<string, string>> => {
  const oldMap = new Map<string, string>()
  for (const api of await getUserApiList()) {
    if (!isBuiltinSourceId(api.id)) continue
    const script = await getUserApiScript(api.id)
    if (script) oldMap.set(api.id, script)
  }
  return oldMap
}

const cleanupDeadBuiltin = async(): Promise<number> => {
  const valid = new Set(BUNDLED_SOURCES.map(item => `user_api_builtin_${item.key}`))
  const list = await getUserApiList()
  const dead = list.filter(api => isBuiltinSourceId(api.id) && !valid.has(api.id)).map(api => api.id)
  if (!dead.length) return 0
  const left = await removeUserApi(dead)
  await setUserApiList(left)
  log.info(`builtin sources: 清理失效内置音源 ${dead.join(',')}`)
  return dead.length
}

export const seedBundledSources = async(): Promise<BuiltinResult> => {
  await cleanupDeadBuiltin()
  const oldMap = await collectOldScripts()
  const result: BuiltinResult = { total: BUNDLED_SOURCES.length, seeded: 0, updated: 0, unchanged: 0, failed: [] }
  for (const item of BUNDLED_SOURCES) {
    const def = defOfBundled(item)
    try {
      const state = await writeOne(def, item.script, oldMap.get(def.id) || null)
      if (state === 'unchanged') result.unchanged++
      else {
        result.seeded++
        result.updated++
      }
    } catch (err) {
      log.warn('builtin seed failed ' + def.key + ' ' + (err as Error).message)
      result.failed.push(def.key)
    }
  }
  if (result.updated > 0) await setUserApiList(await getUserApiList())
  log.info(`builtin sources: 本地内置写入 ${result.updated}/${result.total}`)
  return result
}

const reloadActiveIfUpdated = async(updatedIds: string[]): Promise<void> => {
  if (!updatedIds.length) return
  try {
    const settingState = (await import('@/store/setting/state')).default
    const active = settingState.setting['common.apiSource']
    if (!active || !updatedIds.includes(active)) return
    const { setApiSource } = await import('@/core/apiSource')
    log.info('builtin sources: 当前音源脚本已更新，重新加载 ' + active)
    setApiSource(active)
  } catch (err) {
    log.warn('builtin sources: 重载当前音源失败 ' + (err as Error).message)
  }
}

export const refreshBuiltinSourcesFromRemote = async(): Promise<BuiltinResult> => {
  const remote = await loadRemoteDefs()
  const defs = remote ?? BUILTIN_SOURCES
  const oldMap = await collectOldScripts()
  const result: BuiltinResult = { total: defs.length, seeded: 0, updated: 0, unchanged: 0, failed: [] }
  const updatedIds: string[] = []
  let cursor = 0
  const worker = async() => {
    while (cursor < defs.length) {
      const def = defs[cursor++]
      const script = await fetchScript(def)
      if (!script) {
        result.failed.push(def.key)
        continue
      }
      try {
        const state = await writeOne(def, script, oldMap.get(def.id) || null)
        if (state === 'unchanged') result.unchanged++
        else {
          result.updated++
          updatedIds.push(def.id)
        }
      } catch (err) {
        log.warn('builtin refresh save failed ' + def.key + ' ' + (err as Error).message)
        result.failed.push(def.key)
      }
    }
  }
  await Promise.all(new Array(Math.min(REMOTE_CONCURRENCY, defs.length)).fill(0).map(worker))
  if (result.updated > 0) await setUserApiList(await getUserApiList())
  await reloadActiveIfUpdated(updatedIds)
  log.info(`builtin sources: 远程刷新 更新 ${result.updated} 未变 ${result.unchanged} 失败 ${result.failed.length}`)
  return result
}

export const ensureBuiltinSources = async(): Promise<BuiltinResult> => {
  const seeded = await seedBundledSources()
  void refreshBuiltinSourcesFromRemote().catch(err => {
    log.warn('builtin sources: 远程刷新失败 ' + (err as Error).message)
  })
  return seeded
}

export const rebuildBuiltinSources = async(): Promise<BuiltinResult> => {
  const seeded = await seedBundledSources()
  const refreshed = await refreshBuiltinSourcesFromRemote()
  return {
    total: refreshed.total,
    seeded: seeded.seeded,
    updated: refreshed.updated,
    unchanged: refreshed.unchanged,
    failed: refreshed.failed,
  }
}
