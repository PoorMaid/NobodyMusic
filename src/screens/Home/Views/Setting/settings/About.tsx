import { memo, useCallback } from 'react'
import { View, TouchableOpacity } from 'react-native'

import Section from '../components/Section'
import Button from '../components/Button'

import { createStyle, openUrl, clipboardWriteText, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { showPactModal } from '@/core/common'
import { BUNDLED_SOURCE_COUNT } from '@/sources/builtin'

const REPO_URL = 'https://github.com/PoorMaid/NobodyMusic'
const RELEASE_URL = 'https://github.com/PoorMaid/NobodyMusic/releases'
const ISSUE_URL = 'https://github.com/PoorMaid/NobodyMusic/issues'
const SOURCE_DOC_URL = 'https://github.com/PoorMaid/NobodyMusic/blob/master/doc/%E5%86%85%E7%BD%AE%E9%9F%B3%E6%BA%90%E8%AF%B4%E6%98%8E.md'
const UPSTREAM_URL = 'https://github.com/lyswhut/lx-music-mobile'

const FEATURES = [
  '内置音源随包分发，断网也能起音源，不再卡在「初始化中」',
  `启动自动探测音源可用性，逐个记录耗时与失败原因，可一键复制诊断`,
  '原生 AudioEffect 均衡器：10 段可调，内置 8 组预设，真机上真有声音变化',
  '多音源聚合搜索、歌词与桌面歌词、无损下载、备份与恢复',
  '深色/浅色主题、自定义音源、播放队列与随机、单曲循环等常规播放能力',
]

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()

  const openLink = useCallback((url: string) => {
    void openUrl(url)
  }, [])

  const copyInfo = useCallback(() => {
    const lines = [
      'Nobody Music 运行信息',
      `版本: ${process.versions.app || 'unknown'}`,
      `内置音源: ${BUNDLED_SOURCE_COUNT} 个`,
      `平台: ${process.platform || 'android'}`,
      `仓库: ${REPO_URL}`,
    ]
    clipboardWriteText(lines.join('\n'))
    toast('运行信息已复制', 'long')
  }, [])

  const textLinkStyle = {
    ...styles.text,
    textDecorationLine: 'underline',
    color: theme['c-primary-font'],
  } as const

  return (
    <Section title={t('setting_about')}>
      <View style={styles.head}>
        <Text style={styles.appName}>Nobody Music</Text>
        <Text style={styles.version} color={theme['c-500']}>{`v${process.versions.app || ''}  ·  内置音源 ${BUNDLED_SOURCE_COUNT} 个`}</Text>
        <Text style={styles.slogan} color={theme['c-500']}>基于 LX Music Mobile 二次开发的安卓音乐播放器，专注「装好就能听」</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.blockTitle}>这个版本做了什么</Text>
        {
          FEATURES.map(item => (
            <View key={item} style={styles.bulletRow}>
              <Text style={styles.bulletDot} color={theme['c-primary-font']}>•</Text>
              <Text style={styles.bulletText}>{item}</Text>
            </View>
          ))
        }
      </View>

      <View style={styles.part}>
        <Text style={styles.text}>开源仓库：</Text>
        <TouchableOpacity onPress={() => { openLink(REPO_URL) }}>
          <Text style={textLinkStyle}>github.com/PoorMaid/NobodyMusic</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>最新版本下载：</Text>
        <TouchableOpacity onPress={() => { openLink(RELEASE_URL) }}>
          <Text style={textLinkStyle}>GitHub Releases（含 SHA256 校验文件）</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>问题反馈：</Text>
        <TouchableOpacity onPress={() => { openLink(ISSUE_URL) }}>
          <Text style={textLinkStyle}>提交 Issue</Text>
        </TouchableOpacity>
        <Text style={styles.text}>（附带「设置 → 音源 → 复制诊断」的结果会更快定位）</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>内置音源说明：</Text>
        <TouchableOpacity onPress={() => { openLink(SOURCE_DOC_URL) }}>
          <Text style={textLinkStyle}>工作原理与更新方式</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.btnRow}>
        <Button onPress={copyInfo}>复制运行信息</Button>
      </View>

      <View style={styles.block}>
        <Text style={styles.blockTitle}>免责声明</Text>
        <Text style={styles.paragraph}>本软件仅供个人学习与技术研究使用，不提供、不存储、不分发任何音频内容。搜索与播放能力由用户自行启用或导入的第三方音源脚本提供，内容版权归各自权利人所有，请勿用于商业用途，并请在试用后删除相关缓存。</Text>
        <Text style={styles.paragraph}>软件完全免费且开源，未在任何应用商店发布同名应用，也没有公众号、交流群之类的「官方渠道」。若你看到收费、广告、引流或要求关注才能使用的版本，那一定是第三方修改版。</Text>
        <Text style={styles.paragraph}>升级时提示「签名不一致」，说明你手机上的旧版或新版本中有一方被二次打包过，请从上面的 Release 地址重新下载。</Text>
      </View>

      <View style={styles.block}>
        <Text style={styles.blockTitle}>致谢</Text>
        <Text style={styles.paragraph}>
          上游项目
          <TouchableOpacity onPress={() => { openLink(UPSTREAM_URL) }}>
            <Text style={styles.inlineLink} color={theme['c-primary-font']}> LX Music Mobile（落雪无痕）</Text>
          </TouchableOpacity>
          提供了完整的播放器骨架与多音源架构；播放内核使用 react-native-track-player（media3/ExoPlayer）；内置脚本来自社区公开音源作者。本项目的改动集中在音源可用性、原生均衡器、诊断与交付链路。
        </Text>
      </View>

      <View style={styles.part}>
        <Text style={styles.text}>你已签署本软件的</Text>
        <TouchableOpacity onPress={showPactModal}><Text style={styles.text} color={theme['c-primary-font']}>许可协议</Text></TouchableOpacity>
        <Text style={styles.text}>（沿用上游 Apache-2.0 授权）。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>By: </Text>
        <Text style={styles.text}>PoorMaid</Text>
      </View>
    </Section>
  )
})

const styles = createStyle({
  head: {
    marginHorizontal: 15,
    marginBottom: 14,
  },
  appName: {
    fontSize: 22,
    fontWeight: 'bold',
  },
  version: {
    fontSize: 13,
    marginTop: 4,
  },
  slogan: {
    fontSize: 12,
    marginTop: 6,
    lineHeight: 18,
  },
  block: {
    marginHorizontal: 15,
    marginBottom: 14,
  },
  blockTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  bulletDot: {
    fontSize: 13,
    marginRight: 6,
    lineHeight: 19,
  },
  bulletText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  paragraph: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 8,
  },
  inlineLink: {
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  btnRow: {
    flexDirection: 'row',
    marginHorizontal: 15,
    marginBottom: 16,
  },
  part: {
    marginLeft: 15,
    marginRight: 15,
    marginBottom: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  text: {
    fontSize: 14,
    textAlignVertical: 'bottom',
  },
})
