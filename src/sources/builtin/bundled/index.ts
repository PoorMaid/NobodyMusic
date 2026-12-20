// 该文件由 tools/fetch-builtin-sources.mjs 自动生成，请勿手改。
import fish from './fish.json'
import juhe from './juhe.json'
import grass from './grass.json'
import flower from './flower.json'
import huibq from './huibq.json'
import qdy from './qdy.json'
import yuningxi from './yuningxi.json'
import qingliang from './qingliang.json'
import xinghai from './xinghai.json'
import suyin from './suyin.json'
import xinglan from './xinglan.json'
import jiexiang from './jiexiang.json'
import hyw from './hyw.json'
import huanyin from './huanyin.json'
import helloworld from './helloworld.json'
import feichangdao from './feichangdao.json'
import changqing from './changqing.json'

export interface BundledSource {
  key: string
  name: string
  url: string
  sha256: string
  fetchedAt: string
  script: string
}

export const BUNDLED_SOURCES: BundledSource[] = [
  fish as BundledSource,
  juhe as BundledSource,
  grass as BundledSource,
  flower as BundledSource,
  huibq as BundledSource,
  qdy as BundledSource,
  yuningxi as BundledSource,
  qingliang as BundledSource,
  xinghai as BundledSource,
  suyin as BundledSource,
  xinglan as BundledSource,
  jiexiang as BundledSource,
  hyw as BundledSource,
  huanyin as BundledSource,
  helloworld as BundledSource,
  feichangdao as BundledSource,
  changqing as BundledSource,
]

export const BUNDLED_MAP: Record<string, BundledSource> = Object.fromEntries(BUNDLED_SOURCES.map(s => [s.key, s]))

export const BUNDLED_SIGNATURE = 'c215d305859469ea'
