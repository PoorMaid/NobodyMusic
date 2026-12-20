import { NativeModules, Platform } from 'react-native'

export interface EqualizerStatus {
  supported: boolean
  attached: boolean
  enabled: boolean
  sessionId: number
  error: string | null
  nativeBands: number[]
  minLevel: number
  maxLevel: number
  gains: number[]
}

export interface EqualizerBridge {
  setEnabled: (enabled: boolean) => Promise<void>
  setGains: (gains: number[]) => Promise<void>
  getGains: () => Promise<number[]>
  isEnabled: () => Promise<boolean>
  getBandLabels: () => Promise<string[]>
  getStatus: () => Promise<EqualizerStatus | null>
  apply: (enabled: boolean, gains: number[]) => Promise<EqualizerStatus | null>
}

interface NativeEqualizer {
  apply: (enabled: boolean, gains: number[]) => Promise<EqualizerStatus>
  setEnabled: (enabled: boolean) => Promise<EqualizerStatus>
  getStatus: () => Promise<EqualizerStatus>
  release: () => Promise<EqualizerStatus>
}

const emptyStatus: EqualizerStatus = {
  supported: false,
  attached: false,
  enabled: false,
  sessionId: 0,
  error: '当前平台不支持原生均衡器',
  nativeBands: [],
  minLevel: -1500,
  maxLevel: 1500,
  gains: [],
}

const nativeEq: NativeEqualizer | undefined = Platform.OS === 'android'
  ? NativeModules.NBMusicEqualizer as NativeEqualizer | undefined
  : undefined

let lastGains: number[] = []
let lastEnabled = false
let lastStatus: EqualizerStatus = nativeEq
  ? { ...emptyStatus, error: '尚未挂载' }
  : emptyStatus
let warned = false

const normalize = (gains: number[]): number[] => gains.map(v => {
  const num = Number(v)
  return Number.isFinite(num) ? num : 0
})

const mergeStatus = (status: EqualizerStatus): EqualizerStatus => {
  lastStatus = { ...emptyStatus, ...status }
  lastEnabled = lastStatus.enabled
  if (lastStatus.gains.length) lastGains = lastStatus.gains
  return lastStatus
}

const bridge: EqualizerBridge = {
  async setEnabled(enabled) {
    lastEnabled = enabled
    if (!nativeEq) return
    try {
      mergeStatus(await nativeEq.setEnabled(enabled))
    } catch (err) {
      if (!warned) {
        warned = true
        console.warn('equalizer setEnabled error', err)
      }
    }
  },
  async setGains(gains) {
    lastGains = normalize(gains)
    if (!nativeEq) return
    try {
      mergeStatus(await nativeEq.apply(lastEnabled, lastGains))
    } catch (err) {
      if (!warned) {
        warned = true
        console.warn('equalizer setGains error', err)
      }
    }
  },
  async getGains() {
    if (!nativeEq) return lastGains
    try {
      const status = mergeStatus(await nativeEq.getStatus())
      return status.gains.length ? status.gains : lastGains
    } catch {
      return lastGains
    }
  },
  async isEnabled() {
    if (!nativeEq) return false
    try {
      const status = mergeStatus(await nativeEq.getStatus())
      return status.enabled
    } catch {
      return lastEnabled
    }
  },
  async getBandLabels() {
    const bands = lastStatus.nativeBands
    if (!bands.length) return ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k']
    return bands.map(freq => freq >= 1000 ? `${Math.round(freq / 100) / 10}k` : `${Math.round(freq)}`)
  },
  async getStatus() {
    if (!nativeEq) return lastStatus
    try {
      return mergeStatus(await nativeEq.getStatus())
    } catch (err) {
      lastStatus = { ...lastStatus, error: (err as Error).message }
      return lastStatus
    }
  },
  async apply(enabled, gains) {
    lastEnabled = enabled
    lastGains = normalize(gains)
    if (!nativeEq) return lastStatus
    try {
      return mergeStatus(await nativeEq.apply(enabled, lastGains))
    } catch (err) {
      if (!warned) {
        warned = true
        console.warn('equalizer apply error', err)
      }
      lastStatus = { ...lastStatus, error: (err as Error).message }
      return lastStatus
    }
  },
}

export const isEqualizerSupported = (): boolean => !!nativeEq

export const getLastEqualizerStatus = (): EqualizerStatus => lastStatus

let bridgeInstance: EqualizerBridge | null = null

export const getEqualizerBridge = (): EqualizerBridge => {
  if (!bridgeInstance) bridgeInstance = bridge
  return bridgeInstance
}
