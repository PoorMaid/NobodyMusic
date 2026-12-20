export interface SourceHealth {
  ok: boolean
  ms: number
  at: number
  msg: string
}

const healthMap = new Map<string, SourceHealth>()
const listeners = new Set<() => void>()

const notify = () => {
  for (const listener of listeners) {
    try {
      listener()
    } catch {}
  }
}

export const recordSourceHealth = (id: string, health: SourceHealth) => {
  healthMap.set(id, health)
  notify()
}

export const getSourceHealth = (id: string): SourceHealth | undefined => healthMap.get(id)

export const getSourceHealthSnapshot = (): Record<string, SourceHealth> => {
  const out: Record<string, SourceHealth> = {}
  for (const [id, health] of healthMap) out[id] = health
  return out
}

export const clearSourceHealth = () => {
  healthMap.clear()
  notify()
}

export const subscribeSourceHealth = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const formatHealth = (health?: SourceHealth): string => {
  if (!health) return ''
  const sec = (health.ms / 1000).toFixed(1)
  if (health.ok) return `✓ ${health.ms < 1000 ? `${health.ms}ms` : `${sec}s`}`
  const msg = health.msg === 'timeout' ? '超时' : (health.msg || '失败')
  return `✗ ${msg} (${sec}s)`
}
