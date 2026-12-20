import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import CheckBox from '@/components/common/CheckBox'
import { clipboardWriteText, createStyle, toast } from '@/utils/tools'
import { setApiSource } from '@/core/apiSource'
import { useI18n } from '@/lang'
import apiSourceInfo from '@/utils/musicSdk/api-source-info'
import { useSettingValue } from '@/store/setting/hook'
import { useStatus, useUserApiList } from '@/store/userApi'
import { BUNDLED_SOURCE_COUNT } from '@/sources/builtin'
import { formatHealth, getSourceHealthSnapshot, subscribeSourceHealth, type SourceHealth } from '@/sources/builtin/health'
import { getData } from '@/plugins/storage'
import Button from '../../components/Button'
import UserApiEditModal, { type UserApiEditModalType } from './UserApiEditModal'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
// import { importUserApi, removeUserApi } from '@/core/userApi'

const REFRESH_AT_KEY = 'builtin_sources_refresh_at'
const HEALTH_OK_COLOR = '#43b581'
const HEALTH_FAIL_COLOR = '#e05a5a'

const apiSourceList = apiSourceInfo.map(api => ({
  id: api.id,
  name: api.name,
  disabled: api.disabled,
}))

const formatTime = (time: number): string => {
  if (!time) return '从未'
  const date = new Date(time)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const useActive = (id: string) => {
  const activeLangId = useSettingValue('common.apiSource')
  const isActive = useMemo(() => activeLangId == id, [activeLangId, id])
  return isActive
}

const Item = ({ id, name, desc, statusLabel, health, change }: {
  id: string
  name: string
  desc?: string
  statusLabel?: string
  health?: SourceHealth
  change: (id: string) => void
}) => {
  const isActive = useActive(id)
  const theme = useTheme()
  const healthLabel = formatHealth(health)
  // const [toggleCheckBox, setToggleCheckBox] = useState(false)
  return (
    <CheckBox marginBottom={5} check={isActive} onChange={() => { change(id) }} need>
      <Text style={styles.sourceLabel}>
        {name}
        {
          desc ? <Text style={styles.sourceDesc} color={theme['c-500']} size={13}>  {desc}</Text> : null
        }
        {
          healthLabel
            ? <Text style={styles.sourceStatus} color={health?.ok ? HEALTH_OK_COLOR : HEALTH_FAIL_COLOR} size={13}>  {healthLabel}</Text>
            : null
        }
        {
          statusLabel ? <Text style={styles.sourceStatus} size={13}>  {statusLabel}</Text> : null
        }
      </Text>
    </CheckBox>
  )
}

export default memo(() => {
  const t = useI18n()
  const list = useMemo(() => apiSourceList.map(s => ({
    // @ts-expect-error
    name: t(`setting_basic_source_${s.id}`) || s.name,
    id: s.id,
  })), [t])
  const setApiSourceId = useCallback((id: string) => {
    setApiSource(id)
  }, [])
  const userApiListRaw = useUserApiList()
  const apiStatus = useStatus()
  const apiSourceSetting = useSettingValue('common.apiSource')

  const [health, setHealth] = useState(getSourceHealthSnapshot())
  useEffect(() => subscribeSourceHealth(() => { setHealth(getSourceHealthSnapshot()) }), [])

  const [refreshAt, setRefreshAt] = useState(0)
  useEffect(() => {
    void getData<number>(REFRESH_AT_KEY).then(time => { setRefreshAt(time || 0) }).catch(() => {})
  }, [])

  const userApiList = useMemo(() => {
    const getApiStatus = () => {
      let status
      if (apiStatus.status) status = t('setting_basic_source_status_success')
      else if (apiStatus.message == 'initing') status = t('setting_basic_source_status_initing')
      else status = t('setting_basic_source_status_failed')

      return status
    }
    return userApiListRaw.map(api => {
      const statusLabel = api.id == apiSourceSetting ? `[${getApiStatus()}]` : ''
      return {
        id: api.id,
        name: api.name,
        label: `${api.name}${statusLabel}`,
        desc: [/^\d/.test(api.version) ? `v${api.version}` : api.version].filter(Boolean).join(', '),
        statusLabel,
        health: health[api.id],
      }
    })
  }, [userApiListRaw, apiStatus, apiSourceSetting, t, health])

  const modalRef = useRef<UserApiEditModalType>(null)
  const handleShow = () => {
    modalRef.current?.show()
  }

  const [rebuilding, setRebuilding] = useState(false)
  const handleRebuild = useCallback(async() => {
    if (rebuilding) return
    setRebuilding(true)
    try {
      const { rebuildBuiltinSources } = await import('@/sources/builtin/ensure')
      const result = await rebuildBuiltinSources()
      const okCount = result.total - result.failed.length
      if (result.failed.length) {
        toast(`内置音源已恢复 ${okCount}/${result.total} 个，失败：${result.failed.join('、')}`, 'long')
      } else {
        toast(`内置音源已就绪 ${okCount} 个（更新 ${result.updated} 个）`, 'long')
      }
      setRefreshAt(Date.now())
      if (!apiStatus.status) {
        const { autoPickApiSource } = await import('@/sources/builtin/autoPick')
        void autoPickApiSource()
      }
    } catch (err) {
      toast('重建内置音源失败：' + (err as Error).message, 'long')
    } finally {
      setRebuilding(false)
    }
  }, [rebuilding, apiStatus.status])

  const handleCopyDiag = useCallback(() => {
    const snapshot = getSourceHealthSnapshot()
    const lines: string[] = []
    lines.push('Nobody Music 音源诊断')
    lines.push('版本: ' + String((process.versions as Record<string, string | undefined>).app || 'unknown'))
    lines.push(`内置脚本: ${BUNDLED_SOURCE_COUNT} 个（随包离线）`)
    lines.push('上次联网刷新: ' + formatTime(refreshAt))
    lines.push('当前音源: ' + (apiSourceSetting || '未选择') + ` [${apiStatus.status ? '正常' : (apiStatus.message || '异常')}]`)
    lines.push('')
    lines.push('音源列表:')
    for (const api of userApiListRaw) {
      const h = snapshot[api.id]
      const state = !h ? '未探测' : (h.ok ? `可用 ${h.ms}ms` : `失败 ${h.msg} ${h.ms}ms`)
      const active = api.id === apiSourceSetting ? ' ← 当前' : ''
      lines.push(`- ${api.name} (${api.id}) ${state}${active}`)
    }
    clipboardWriteText(lines.join('\n'))
    toast('音源诊断已复制，可直接粘贴给我', 'long')
  }, [apiSourceSetting, apiStatus, refreshAt, userApiListRaw])

  return (
    <SubTitle title={t('setting_basic_source')}>
      <View style={styles.list}>
        {
          list.map(({ id, name }) => <Item name={name} id={id} key={id} change={setApiSourceId} />)
        }
        {
          userApiList.map(({ id, name, desc, statusLabel, health: itemHealth }) => <Item name={name} desc={desc} statusLabel={statusLabel} health={itemHealth} id={id} key={id} change={setApiSourceId} />)
        }
      </View>
      <View style={styles.btn}>
        <Button onPress={handleShow}>{t('setting_basic_source_user_api_btn')}</Button>
        <Button onPress={handleCopyDiag}>复制诊断</Button>
      </View>
      <View style={styles.btn}>
        <Button onPress={() => { void handleRebuild() }} disabled={rebuilding}>
          {rebuilding ? '正在重建内置音源…' : `重建内置音源（离线 ${BUNDLED_SOURCE_COUNT} 个）`}
        </Button>
      </View>
      <Text style={styles.tip} size={12} color="#888">
        {`内置脚本随包分发，断网也能用；联网刷新最多每 12 小时一次。上次刷新：${formatTime(refreshAt)}`}
      </Text>
      <UserApiEditModal ref={modalRef} />
    </SubTitle>
  )
})

const styles = createStyle({
  list: {
    flexGrow: 0,
    flexShrink: 1,
    // flexDirection: 'row',
    // flexWrap: 'wrap',
  },
  btn: {
    marginTop: 10,
    flexDirection: 'row',
  },
  tip: {
    marginTop: 6,
    lineHeight: 16,
  },
  sourceLabel: {

  },
  sourceDesc: {

  },
  sourceStatus: {

  },
})
