import { BUILTIN_SOURCES } from './index'
import { getUserApiList } from '@/utils/data'
import settingState from '@/store/setting/state'
import { setApiSource } from '@/core/apiSource'
import { setUserApiStatus } from '@/core/userApi'
import { updateSetting } from '@/core/common'
import { log } from '@/utils/log'
import { state as userApiState } from '@/store/userApi/state'
import { recordSourceHealth } from './health'

const PROBE_TIMEOUT = 6_000
const POLL_INTERVAL = 150
const MAX_PROBE_COUNT = 5

const waitApiStatus = async(promise: Promise<boolean>): Promise<boolean> => {
  let timer: ReturnType<typeof setTimeout> | null = null
  const result = await Promise.race([
    promise,
    new Promise<boolean>(resolve => {
      timer = setTimeout(() => { resolve(false) }, PROBE_TIMEOUT)
    }),
  ])
  if (timer) clearTimeout(timer)
  if (result) return true
  const startAt = Date.now()
  while (Date.now() - startAt < PROBE_TIMEOUT) {
    if (global.lx.apiInitPromise[1]) return true
    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL))
  }
  return false
}

const isBuiltinId = (id: string) => BUILTIN_SOURCES.some(def => def.id === id)

export const autoPickApiSource = async(): Promise<void> => {
  const list = await getUserApiList()
  if (!list.length) {
    log.warn('auto pick user api: empty list')
    global.lx.apiInitPromise[1] = true
    global.lx.apiInitPromise[0] = Promise.resolve(true)
    setUserApiStatus(false, 'failed')
    return
  }
  const builtinIds = BUILTIN_SOURCES.map(def => def.id).filter(id => list.some(api => api.id === id))
  const customIds = list.map(api => api.id).filter(id => !isBuiltinId(id))
  const order = [...builtinIds, ...customIds]
  if (!order.length) {
    log.warn('auto pick user api: empty order')
    return
  }

  const manual = settingState.setting['common.autoPickApiSource'] === false
  if (!global.lx.apiInitPromise[1] && settingState.setting['common.apiSource']) {
    await waitApiStatus(global.lx.apiInitPromise[0])
  }
  const current = settingState.setting['common.apiSource']
  if (current && order.includes(current) && global.lx.apiInitPromise[1]) {
    log.info('auto pick user api: keep current ' + current)
    void global.lx.apiInitPromise[0].then(ok => {
      setUserApiStatus(!!ok, ok ? '' : 'failed')
    })
    return
  }
  if (manual && current && order.includes(current) && !global.lx.apiInitPromise[1]) {
    log.info('auto pick user api: manual mode, probe only ' + current)
    setApiSource(current)
    const ok = await waitApiStatus(global.lx.apiInitPromise[0])
    setUserApiStatus(ok, ok ? '' : 'failed')
    if (!ok) log.warn('auto pick user api: manual source still failing ' + current)
    return
  }

  const probeList = order.slice(0, MAX_PROBE_COUNT)
  for (const id of probeList) {
    log.info('auto pick user api: try ' + id)
    const startedAt = Date.now()
    setApiSource(id)
    const ok = await waitApiStatus(global.lx.apiInitPromise[0])
    recordSourceHealth(id, {
      ok,
      ms: Date.now() - startedAt,
      at: Date.now(),
      msg: ok ? '' : (userApiState.status.message || 'failed'),
    })
    if (ok) {
      settingState.setting['common.apiSource'] = id
      updateSetting({ 'common.apiSource': id })
      log.info('auto pick user api: ready ' + id)
      return
    }
    log.warn('auto pick user api: failed ' + id)
    setUserApiStatus(false, 'failed')
  }

  log.warn('auto pick user api: none available')
  global.lx.apiInitPromise[1] = true
  global.lx.apiInitPromise[0] = Promise.resolve(true)
  setUserApiStatus(false, 'failed')
}
