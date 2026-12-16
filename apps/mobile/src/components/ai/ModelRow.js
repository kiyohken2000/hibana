// モデル 1 つ分の行。名前、量子化、サイズ、メモ、状態と操作のボタン。
// モデルのタブと、各画面のモデル選びで使う。
import React from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { canRunOnDevice } from '../../ai/llama/models'
import { fmtBytes, modelSize, noteOf, quantOf } from '../../ai/catalogView'
import {
  pauseDownload,
  removeModel,
  startDownload,
} from '../../ai/modelManager'

function ActionButton({ label, name, onPress, kind = 'primary', testID }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${name}`}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.action,
        kind === 'primary' && styles.actionPrimary,
        kind === 'danger' && styles.actionDanger,
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.actionText,
          kind === 'primary' && styles.actionTextPrimary,
          kind === 'danger' && styles.actionTextDanger,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  )
}

// first、last: まとまりの最初と最後の行（角を丸める）
// status: modelManager の状態。onSelect があれば、落としたモデルの行を押すと選べる。
export default function ModelRow({ model, status, selected, onSelect, first, last }) {
  const { t, i18n } = useTranslation()
  const fit = canRunOnDevice(model)
  const state = status?.state ?? 'unknown'
  const progress =
    status?.expectedBytes > 0
      ? Math.min(1, (status.downloadedBytes ?? 0) / status.expectedBytes)
      : 0

  const confirmDelete = () =>
    Alert.alert(
      t('models.deleteTitle', { name: model.displayName }),
      t('models.deleteBody', { size: modelSize(model) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('models.delete'),
          style: 'destructive',
          onPress: () => removeModel(model),
        },
      ],
    )

  const download = () => {
    if (fit.ok) {
      startDownload(model)
      return
    }
    Alert.alert(t('models.tooBigTitle'), t('models.tooBigBody', { gb: model.minRamGB }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('models.downloadAnyway'), onPress: () => startDownload(model) },
    ])
  }

  let action = null
  if (state === 'downloading') {
    action = (
      <ActionButton
        testID={`pause-${model.id}`}
        label={t('models.pause')}
        name={model.displayName}
        kind="secondary"
        onPress={() => pauseDownload(model)}
      />
    )
  } else if (state === 'downloaded') {
    action = (
      <ActionButton
        testID={`delete-${model.id}`}
        label={t('models.delete')}
        name={model.displayName}
        kind="danger"
        onPress={confirmDelete}
      />
    )
  } else if (state !== 'unknown') {
    action = (
      <ActionButton
        testID={`download-${model.id}`}
        label={state === 'partial' ? t('models.resume') : t('models.download')}
        name={model.displayName}
        onPress={download}
      />
    )
  }

  const selectable = onSelect && state === 'downloaded'
  const meta = [quantOf(model), modelSize(model), model.license]
    .filter(Boolean)
    .join(' · ')

  return (
    <Pressable
      testID={`model-${model.id}`}
      // 選べる行はまとめて 1 つのボタンとして読み上げる（中の「削除」は操作として出す）。
      // 選べない行はまとめない。まとめると、中の「ダウンロード」に読み上げで届かない
      accessible={!!selectable}
      accessibilityRole={selectable ? 'button' : undefined}
      accessibilityState={selectable ? { selected: !!selected } : undefined}
      accessibilityActions={
        selectable ? [{ name: 'delete', label: t('models.delete') }] : undefined
      }
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'delete') confirmDelete()
      }}
      disabled={!selectable}
      onPress={() => onSelect?.(model)}
      style={({ pressed }) => [
        styles.row,
        first && styles.first,
        last && styles.last,
        selected && styles.rowSelected,
        selectable && pressed && styles.pressed,
      ]}
    >
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text style={styles.name} numberOfLines={1}>
            {model.displayName}
          </Text>
          {/* 考えてから答えられるモデル。true は設定の「答え方」でオンにでき、'always' はいつも考える */}
          {!!model.thinking && (
            <Text style={styles.tag} testID={`thinking-${model.id}`}>
              {t(
                model.thinking === 'always'
                  ? 'models.thinkingAlwaysTag'
                  : 'models.thinkingTag',
              )}
            </Text>
          )}
          {selected && <Ionicons name="checkmark" size={18} color={colors.accentText} />}
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {meta}
        </Text>
        {!!noteOf(model, i18n.language) && (
          <Text style={styles.note}>{noteOf(model, i18n.language)}</Text>
        )}
        {!fit.ok && (
          <Text style={styles.warn}>
            {t('models.needsRam', { gb: model.minRamGB })}
          </Text>
        )}
        {(state === 'downloading' || state === 'partial') && (
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
            </View>
            <Text style={styles.progressText}>
              {fmtBytes(status.downloadedBytes)} / {modelSize(model)}
            </Text>
          </View>
        )}
        {state === 'error' && (
          <Text style={styles.warn} numberOfLines={2}>
            {t('models.failed', { error: status.error })}
          </Text>
        )}
      </View>
      {action}
    </Pressable>
  )
}

const styles = themed((colors) => StyleSheet.create({
  first: { borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  last: { borderBottomLeftRadius: 22, borderBottomRightRadius: 22, borderBottomWidth: 0 },
  row: {
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.grayFifth,
  },
  rowSelected: { backgroundColor: colors.lightGrayPurple },
  pressed: { opacity: 0.6 },
  body: { flex: 1 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 17, fontWeight: '600', color: colors.black, flexShrink: 1 },
  tag: {
    fontSize: 11,
    color: colors.purple,
    borderWidth: 1,
    borderColor: colors.purple,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  meta: { fontSize: 12, color: colors.grayPrimary, marginTop: 2 },
  note: { fontSize: 13, color: colors.black, marginTop: 4 },
  warn: { fontSize: 12, color: colors.redSecondary, marginTop: 4 },
  progressWrap: { marginTop: 6 },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.grayFifth,
    overflow: 'hidden',
  },
  progressFill: { height: 4, backgroundColor: colors.purple },
  progressText: { fontSize: 11, color: colors.grayPrimary, marginTop: 2 },
  action: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: colors.fill,
  },
  actionPrimary: { backgroundColor: colors.fill },
  actionDanger: { backgroundColor: colors.fill },
  actionText: { fontSize: 13, fontWeight: '600', color: colors.black },
  actionTextPrimary: { color: colors.accentText },
  actionTextDanger: { color: colors.redPrimary },
}))
