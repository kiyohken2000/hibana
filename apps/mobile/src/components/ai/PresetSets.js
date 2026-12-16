// おすすめセット（梅・竹・松）のカード。モデルのタブの先頭と、初めて開いたときの画面で使う。
// この端末で動かないセットは押せない。おすすめ（動く中で一番大きいもの）に印を付ける。
import React, { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { fmtBytes, modelSize } from '../../ai/catalogView'
import { useModelStatuses } from '../../ai/modelManager'
import {
  PRESETS,
  downloadPreset,
  presetBytes,
  presetFits,
  recommendedPreset,
  stopPreset,
} from '../../ai/presets'

// セットの名前と説明。カタログに書いてあればそれを、なければ画面の言葉（presets.<key>.name など）
const presetText = (preset, field, t, language) =>
  preset[field]?.[language] ?? preset[field]?.en ?? t(`presets.${preset.key}.${field}`)

// カタログは起動時に入れ替わることがあるので、使うときに集める
const allPresetModels = () => [
  ...new Map(PRESETS.flatMap((p) => p.models).map((m) => [m.id, m])).values(),
]

// 使いみちの見出し。Gemma 4 のように文も写真もこなすものは「会話・写真」
const useKey = (m) =>
  (m.genres ?? []).includes('text') && m.genre === 'vlm' ? 'textVlm' : m.genre

// 「中身を見る」で開く、セットのモデルの一覧（名前、サイズ、使いみち、入っていれば ✓）
function PresetContents({ preset, statuses }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <View>
      <Pressable
        testID={`preset-contents-${preset.key}`}
        onPress={() => setOpen((v) => !v)}
        hitSlop={6}
        style={styles.contentsToggle}
      >
        <Text style={styles.contentsToggleText}>
          <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('presets.contents')}
        </Text>
      </Pressable>
      {open &&
        preset.models.map((m) => {
          const have = statuses[m.id]?.state === 'downloaded'
          return (
            <View key={m.id} style={styles.modelLine}>
              <View style={styles.modelCheck}>
                {have && <Ionicons name="checkmark" size={14} color={colors.accentText} />}
              </View>
              <Text style={styles.modelName} numberOfLines={1}>
                {m.displayName}
              </Text>
              <Text style={styles.modelSize}>{modelSize(m)}</Text>
              <Text style={styles.modelUse} numberOfLines={1}>
                {t(`presets.use.${useKey(m)}`, { defaultValue: '' })}
              </Text>
            </View>
          )
        })}
    </View>
  )
}

// onStarted: セットを落とし始めたあとに呼ぶ（初めての画面を閉じるのに使う）
export default function PresetSets({ onStarted }) {
  const { t, i18n } = useTranslation()
  const presetModels = useMemo(allPresetModels, [])
  const statuses = useModelStatuses(presetModels)
  const recommended = recommendedPreset()

  return (
    <View style={styles.wrap}>
      {PRESETS.map((preset) => {
        const fits = presetFits(preset)
        const total = presetBytes(preset)
        const states = preset.models.map((m) => statuses[m.id] ?? {})
        const have = states.filter((s) => s.state === 'downloaded').length
        const all = preset.models.length
        const downloading = states.some((s) => s.state === 'downloading')
        // 落とした分（途中のものも含む）
        const done = preset.models.reduce((sum, m, i) => {
          const s = states[i]
          if (s.state === 'downloaded' || s.state === 'downloading' || s.state === 'partial')
            return sum + (s.downloadedBytes ?? 0)
          return sum
        }, 0)
        const progress = total > 0 ? Math.min(1, done / total) : 0
        const complete = have === all

        let label = t('presets.install')
        if (complete) label = t('presets.installed')
        else if (downloading) label = t('presets.pause')
        else if (have > 0 || done > 0) label = t('presets.installRest')

        const onPress = () => {
          if (complete || !fits) return
          if (downloading) {
            stopPreset(preset)
            return
          }
          downloadPreset(preset, statuses)
          onStarted?.(preset)
        }

        return (
          <View
            key={preset.key}
            testID={`preset-${preset.key}`}
            style={[styles.card, !fits && styles.cardDisabled]}
          >
            <View style={styles.titleLine}>
              <Text style={styles.name}>{presetText(preset, 'name', t, i18n.language)}</Text>
              {recommended?.key === preset.key && (
                <Text style={styles.badge}>{t('presets.recommended')}</Text>
              )}
            </View>
            <Text style={styles.desc}>{presetText(preset, 'desc', t, i18n.language)}</Text>
            <Text style={styles.meta}>
              {t('presets.meta', {
                size: fmtBytes(total),
                gb: preset.minRamGB,
                have,
                all,
              })}
            </Text>
            {!fits && <Text style={styles.warn}>{t('presets.tooBig')}</Text>}
            <PresetContents preset={preset} statuses={statuses} />
            {(downloading || (done > 0 && !complete)) && (
              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: `${progress * 100}%` }]}
                />
              </View>
            )}
            <Pressable
              testID={`preset-action-${preset.key}`}
              disabled={complete || !fits}
              onPress={onPress}
              style={({ pressed }) => [
                styles.action,
                (complete || downloading) && styles.actionSecondary,
                (!fits || complete) && styles.actionDisabled,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  (complete || downloading) && styles.actionTextSecondary,
                ]}
              >
                {downloading
                  ? `${label}（${Math.round(progress * 100)}%）`
                  : label}
              </Text>
            </Pressable>
          </View>
        )
      })}
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  wrap: { gap: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 16,
  },
  cardDisabled: { opacity: 0.45 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 17, fontWeight: '700', color: colors.black },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.white,
    backgroundColor: colors.purple,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  desc: { fontSize: 13, color: colors.black, marginTop: 6 },
  meta: { fontSize: 12, color: colors.grayPrimary, marginTop: 6 },
  warn: { fontSize: 12, color: colors.redSecondary, marginTop: 4 },
  contentsToggle: { marginTop: 8, alignSelf: 'flex-start' },
  contentsToggleText: { fontSize: 13, fontWeight: '600', color: colors.accentText },
  modelLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 3,
  },
  modelCheck: { width: 16 },
  modelName: { flex: 1, fontSize: 13, color: colors.black },
  modelSize: {
    width: 62,
    fontSize: 12,
    color: colors.grayPrimary,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  modelUse: { width: 92, fontSize: 12, color: colors.grayPrimary },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.grayFifth,
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: { height: 4, backgroundColor: colors.purple },
  action: {
    marginTop: 10,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.darkPurple,
  },
  actionSecondary: { backgroundColor: colors.fill },
  actionDisabled: { opacity: 0.6 },
  pressed: { opacity: 0.6 },
  actionText: { fontSize: 14, fontWeight: '600', color: colors.white },
  actionTextSecondary: { color: colors.black },
}))
