// モデルがまだ使えないときの案内（未ダウンロード、ダウンロード中、読み込み中、失敗）。
import React from 'react'
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import Mascot from '../Mascot'
import { fmtBytes, modelSize } from '../../ai/catalogView'
import { canRunOnDevice } from '../../ai/llama/models'
import { pauseDownload, startDownload } from '../../ai/modelManager'

// llm: useLlamaRnLLM の戻り値。使える状態なら何も出さない。
// ios: Apple 風の画面で使う配色
export default function ModelGate({ model, status, llm, ios }) {
  const { t } = useTranslation()
  if (!model) {
    return <Text style={styles.text}>{t('picker.none')}</Text>
  }
  const state = status?.state ?? 'unknown'
  if (state === 'unknown') return null

  if (state !== 'downloaded') {
    const downloading = state === 'downloading'
    const progress =
      status.expectedBytes > 0
        ? (status.downloadedBytes ?? 0) / status.expectedBytes
        : 0
    const fit = canRunOnDevice(model)
    return (
      <View style={[styles.box, ios && styles.iosBox]}>
        {downloading && <Mascot mood="work" size={72} style={styles.mascot} />}
        <Text style={styles.text}>
          {downloading
            ? t('gate.downloading', {
                done: fmtBytes(status.downloadedBytes),
                total: modelSize(model),
              })
            : t('gate.needDownload', {
                name: model.displayName,
                size: modelSize(model),
              })}
        </Text>
        {!downloading && (
          <Text style={styles.hint}>{t('common.wifiHint')}</Text>
        )}
        {!fit.ok && (
          <Text style={styles.warn}>
            {t('models.needsRam', { gb: model.minRamGB })}
          </Text>
        )}
        {downloading && (
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                ios && styles.iosFill,
                { width: `${Math.min(1, progress) * 100}%` },
              ]}
            />
          </View>
        )}
        <Pressable
          testID={downloading ? 'gate-pause' : 'gate-download'}
          onPress={() =>
            downloading ? pauseDownload(model) : startDownload(model)
          }
          style={({ pressed }) => [
            styles.button,
            ios && styles.iosFill,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.buttonText}>
            {downloading
              ? t('models.pause')
              : state === 'partial'
              ? t('models.resume')
              : t('models.download')}
          </Text>
        </Pressable>
      </View>
    )
  }

  if (llm?.error) {
    return (
      <View style={[styles.box, ios && styles.iosBox, styles.row]}>
        <Mascot mood="error" size={56} />
        <Text style={[styles.warn, styles.flex]}>
          {t('gate.loadFailed', {
            error: llm.error?.message ?? String(llm.error),
          })}
        </Text>
      </View>
    )
  }
  if (llm && !llm.isReady) {
    return (
      <View style={[styles.box, ios && styles.iosBox, styles.row]}>
        <ActivityIndicator color={ios ? colors.iosLabel2 : colors.purple} />
        <Text style={[styles.text, styles.flex]}>
          {t('gate.loading', { name: model.displayName })}
        </Text>
      </View>
    )
  }
  return null
}

const styles = themed((colors) => StyleSheet.create({
  box: {
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.lightGrayPurple,
    gap: 8,
  },
  iosBox: {
    marginHorizontal: 0,
    marginBottom: 0,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.iosCell,
  },
  iosFill: { backgroundColor: colors.iosBlue },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  mascot: { alignSelf: 'center' },
  text: { fontSize: 14, color: colors.black, paddingHorizontal: 2 },
  hint: { fontSize: 12, color: colors.grayPrimary, paddingHorizontal: 2 },
  warn: { fontSize: 13, color: colors.redSecondary },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.grayFifth,
    overflow: 'hidden',
  },
  fill: { height: 4, backgroundColor: colors.purple },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: colors.darkPurple,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pressed: { opacity: 0.6 },
  buttonText: { color: colors.white, fontWeight: '600' },
}))
