import TrackPlayer from 'react-native-track-player'
import { updateOptions, setVolume, setPlaybackRate, migratePlayerCache } from './utils'
import { getEqualizerBridge } from './equalizer'

// const listenEvent = () => {
//   TrackPlayer.addEventListener('playback-error', err => {
//     console.log('playback-error', err)
//   })
//   TrackPlayer.addEventListener('playback-state', info => {
//     console.log('playback-state', info)
//   })
//   TrackPlayer.addEventListener('playback-track-changed', info => {
//     console.log('playback-track-changed', info)
//   })
//   TrackPlayer.addEventListener('playback-queue-ended', info => {
//     console.log('playback-queue-ended', info)
//   })
// }

const initial = async({ volume, playRate, cacheSize, isHandleAudioFocus, isEnableAudioOffload, eqEnabled, eqGains }: {
  volume: number
  playRate: number
  cacheSize: number
  isHandleAudioFocus: boolean
  isEnableAudioOffload: boolean
  eqEnabled?: boolean
  eqGains?: number[]
}) => {
  if (global.lx.playerStatus.isIniting || global.lx.playerStatus.isInitialized) return
  global.lx.playerStatus.isIniting = true
  console.log('Cache Size', cacheSize * 1024)
  await migratePlayerCache()
  await TrackPlayer.setupPlayer({
    maxCacheSize: cacheSize * 1024,
    maxBuffer: 1000,
    waitForBuffer: true,
    handleAudioFocus: isHandleAudioFocus,
    audioOffload: isEnableAudioOffload && !eqEnabled,
    autoUpdateMetadata: false,
  })
  global.lx.playerStatus.isInitialized = true
  global.lx.playerStatus.isIniting = false
  await updateOptions()
  await setVolume(volume)
  await setPlaybackRate(playRate)
  // listenEvent()

  const gains = Array.isArray(eqGains) ? eqGains : []
  if (eqEnabled || gains.some(g => g !== 0)) {
    const status = await getEqualizerBridge().apply(!!eqEnabled, gains)
    if (status && !status.supported) {
      // 音频会话在首次播放前可能还没建立，稍后重试几次
      let retry = 0
      const timer = () => {
        if (retry >= 5 || !global.lx.playerStatus.isInitialized) return
        retry += 1
        void getEqualizerBridge().apply(!!eqEnabled, gains).then(result => {
          if (result && result.supported) return
          setTimeout(timer, 1200)
        })
      }
      setTimeout(timer, 1500)
    }
  }
}


const isInitialized = () => global.lx.playerStatus.isInitialized

const applyEqualizer = async(enabled: boolean, gains: number[]) => {
  if (!global.lx.playerStatus.isInitialized) return null
  return getEqualizerBridge().apply(enabled, gains)
}


export {
  initial,
  isInitialized,
  applyEqualizer,
  setVolume,
  setPlaybackRate,
}

export {
  setResource,
  setPause,
  setPlay,
  setCurrentTime,
  getDuration,
  setStop,
  resetPlay,
  getPosition,
  updateMetaData,
  onStateChange,
  isEmpty,
  useBufferProgress,
  initTrackInfo,
} from './utils'
