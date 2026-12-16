// モデルのタブ。ジャンルごとの一覧、ダウンロード、削除、使っている容量。
import React, { useCallback, useMemo, useState } from 'react'
import { SectionList, StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import * as FileSystem from 'expo-file-system/legacy'
import ScreenTemplate from '../../components/ScreenTemplate'
import ModelRow from '../../components/ai/ModelRow'
import PresetSets from '../../components/ai/PresetSets'
import { colors, fontSize, themed } from '../../theme'
import {
  APP_MODELS,
  GENRE_ORDER,
  fmtBytes,
  modelsOfGenre,
} from '../../ai/catalogView'
import { useModelStatuses } from '../../ai/modelManager'

export default function Models() {
  const { t } = useTranslation()
  const statuses = useModelStatuses(APP_MODELS)
  const [freeBytes, setFreeBytes] = useState(null)

  useFocusEffect(
    useCallback(() => {
      FileSystem.getFreeDiskStorageAsync()
        .then(setFreeBytes)
        .catch(() => setFreeBytes(null))
    }, []),
  )

  const sections = useMemo(
    () =>
      GENRE_ORDER.map((genre) => ({
        genre,
        title: t(`models.genres.${genre}`),
        data: modelsOfGenre(genre),
      })).filter((s) => s.data.length > 0),
    [t],
  )

  const used = APP_MODELS.reduce((sum, m) => {
    const s = statuses[m.id]
    if (!s || s.state === 'none' || s.state === 'unknown') return sum
    return sum + (s.downloadedBytes ?? 0)
  }, 0)
  const downloadedCount = APP_MODELS.filter(
    (m) => statuses[m.id]?.state === 'downloaded',
  ).length

  return (
    <ScreenTemplate>
      <SectionList
        testID="models-list"
        sections={sections}
        keyExtractor={(m) => m.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title} maxFontSizeMultiplier={1.5}>{t('screens.models.title')}</Text>
            <Text style={styles.summary}>
              {t('models.summary', {
                count: downloadedCount,
                used: fmtBytes(used),
                free: fmtBytes(freeBytes),
              })}
            </Text>
            <Text style={styles.summary}>{t('common.wifiHint')}</Text>
            <Text style={styles.presetTitle}>{t('presets.title')}</Text>
            <Text style={styles.summary}>{t('presets.note')}</Text>
            <View style={styles.presets}>
              <PresetSets />
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderItem={({ item, index, section }) => (
          <ModelRow
            model={item}
            status={statuses[item.id]}
            first={index === 0}
            last={index === section.data.length - 1}
          />
        )}
        contentContainerStyle={styles.content}
      />
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  content: { paddingBottom: 32 },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: fontSize.xxxLarge, fontWeight: '700', paddingHorizontal: 4 },
  summary: { fontSize: 13, color: colors.grayPrimary, marginTop: 4, paddingHorizontal: 4 },
  presetTitle: { fontSize: 22, fontWeight: '700', marginTop: 20, paddingHorizontal: 4 },
  presets: { marginTop: 10, marginBottom: 8 },
  sectionTitle: {
    fontSize: 13,
    color: colors.grayPrimary,
    paddingHorizontal: 32,
    paddingTop: 20,
    paddingBottom: 8,
  },
}))
