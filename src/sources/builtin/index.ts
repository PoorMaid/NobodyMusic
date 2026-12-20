import { BUNDLED_MAP, BUNDLED_SOURCES, type BundledSource } from './bundled'

export const URL_OVERRIDE: Record<string, string> = {
  xinghai: 'https://zrcdy.dpdns.org/lx/xinghai-music-sourcev2.3.19.js',
}

export interface BuiltinSourceDef {
  key: string
  id: string
  name: string
  url: string
}

const NAME_MAP: Record<string, string> = {
  fish: 'Fish',
  juhe: '聚合',
  grass: 'Grass',
  flower: 'Flower',
  huibq: 'Huibq',
  qdy: 'qdy',
  yuningxi: 'Yun',
  qingliang: '清凉',
  xinghai: '星海',
  suyin: '随音',
  xinglan: '星岚',
  jiexiang: '解耦',
  hyw: 'H氪',
  huanyin: '幻音',
  helloworld: 'Hello',
  feichangdao: '非常道',
  changqing: '长青',
}

export const KEYS = [
  'fish',
  'juhe', 'grass', 'flower', 'huibq', 'qdy',
  'yuningxi', 'qingliang', 'xinghai', 'suyin', 'xinglan', 'jiexiang',
  'hyw', 'huanyin', 'helloworld', 'feichangdao', 'changqing',
]

const RAW = 'https://raw.githubusercontent.com/pdone/lx-music-source/main'

const def = (key: string): BuiltinSourceDef => {
  const bundled = BUNDLED_MAP[key]
  return {
    key,
    id: `user_api_builtin_${key}`,
    name: (bundled && bundled.name) || NAME_MAP[key] || key,
    url: URL_OVERRIDE[key] || (bundled && bundled.url) || `${RAW}/${key}/latest.js`,
  }
}

export const BUILTIN_SOURCES: BuiltinSourceDef[] = KEYS.filter(key => !!BUNDLED_MAP[key]).map(def)

export const BUILTIN_SOURCE_IDS = BUILTIN_SOURCES.map(s => s.id)

export const BUILTIN_UPDATE_FILE = 'builtin_sources_urls.json'

export const BUILTIN_UPDATE_URLS = [
  `https://raw.githubusercontent.com/PoorMaid/NobodyMusic/master/${BUILTIN_UPDATE_FILE}`,
  `https://cdn.jsdelivr.net/gh/PoorMaid/NobodyMusic@master/${BUILTIN_UPDATE_FILE}`,
]

export const getBundledSource = (key: string): BundledSource | undefined => BUNDLED_MAP[key]

export const isBuiltinSourceId = (id: string): boolean => id.startsWith('user_api_builtin_')

export const builtinKeyOf = (id: string): string => id.replace('user_api_builtin_', '')

export const BUNDLED_SOURCE_COUNT = BUNDLED_SOURCES.length

export type { BundledSource }
