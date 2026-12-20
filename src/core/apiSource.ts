// import { setUserApi as setUserApiAction } from '@renderer/utils/ipc'
import musicSdk from '@/utils/musicSdk'
// import apiSourceInfo from '@renderer/utils/musicSdk/api-source-info'
import { updateSetting } from './common'
import settingState from '@/store/setting/state'
import { destroyUserApi, setUserApi, setUserApiStatus } from './userApi'
import apiSourceInfo from '@/utils/musicSdk/api-source-info'

const INIT_TIMEOUT = 12_000

// Nobody Music: 每次切换音源都递增，旧的超时/旧脚本回调据此判定自己已过期，避免互相干扰
let switchSeq = 0
let pendingId = ''

export const getPendingApiSource = (): string => pendingId

export const isPendingApiSource = (id: string): boolean => !pendingId || id === pendingId

const settle = (seq: number, result: boolean, message?: string) => {
  if (seq !== switchSeq) return
  if (global.lx.apiInitPromise[1]) return
  global.lx.apiInitPromise[1] = true
  global.lx.apiInitPromise[2](result)
  if (!result) setUserApiStatus(false, message || 'failed')
}

export const setApiSource = (apiId: string) => {
  const isUserApi = /^user_api/.test(apiId)
  console.log('[NBSRC] click ' + apiId + ' cur=' + String(settingState.setting['common.apiSource']) + ' initFlag=' + String(global.lx.apiInitPromise[1]))

  const seq = ++switchSeq

  if (isUserApi) {
    pendingId = apiId
    global.lx.apiInitPromise[0] = new Promise(resolve => {
      global.lx.apiInitPromise[1] = false
      global.lx.apiInitPromise[2] = (result: boolean) => {
        global.lx.apiInitPromise[1] = true
        resolve(result)
      }
    })
    global.lx.qualityList = {}
    // Nobody Music: 脚本可能永不回调 init（网络/脚本异常），超时按失败处理，不再假装成功
    setTimeout(() => {
      if (seq !== switchSeq) return
      if (global.lx.apiInitPromise[1]) return
      console.log('[NBSRC] init timeout ' + apiId)
      settle(seq, false, 'timeout')
    }, INIT_TIMEOUT)
  } else {
    pendingId = ''
    global.lx.apiInitPromise[0] = Promise.resolve(true)
    global.lx.apiInitPromise[1] = true
    global.lx.apiInitPromise[2] = () => {}
    // @ts-expect-error
    global.lx.qualityList = musicSdk.supportQuality[apiId] ?? {}
    destroyUserApi()
  }

  if (settingState.setting['common.apiSource'] !== apiId) {
    updateSetting({ 'common.apiSource': apiId })
  }

  requestAnimationFrame(() => {
    global.state_event.apiSourceUpdated(apiId)
  })

  if (isUserApi) {
    setUserApi(apiId).catch(err => {
      console.log('[NBSRC] load fail ' + apiId + ': ' + (err as Error).message)
      // Nobody Music: 失败按失败落定，避免“显示成功但播放不了”
      settle(seq, false, (err as Error).message)
    })
  }
}
