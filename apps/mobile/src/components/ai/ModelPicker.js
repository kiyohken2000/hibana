// 画面の上に置くモデル選び。押すと一覧が開き、落としたモデルを選べる。一覧からそのまま落とせる。
import React, { useState } from 'react'
import {
  Modal,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { modelSize, quantOf } from '../../ai/catalogView'
import { useModelStatuses } from '../../ai/modelManager'
import ModelRow from './ModelRow'

// label: バーの上の小さな見出し（既定は「モデル」）
export default function ModelPicker({
  models,
  model,
  onSelect,
  status,
  label,
  testID = 'model-picker',
  style,
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const statuses = useModelStatuses(models)

  const sectionOf = (m) => m.pickerGenre ?? m.genre
  const sections = [...new Set(models.map(sectionOf))].map((genre) => ({
    title: t(`models.genres.${genre}`),
    data: models.filter((m) => sectionOf(m) === genre),
  }))

  let stateLabel = ''
  if (status?.state === 'downloading') stateLabel = t('models.downloading')
  else if (
    status &&
    status.state !== 'downloaded' &&
    status.state !== 'unknown'
  )
    stateLabel = t('models.notDownloaded')

  return (
    <>
      <Pressable
        testID={testID}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.bar,
          style,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.barBody}>
          <Text style={styles.barLabel}>{label ?? t('picker.model')}</Text>
          <Text style={styles.barName} numberOfLines={1}>
            {model
              ? [model.displayName, quantOf(model), modelSize(model)]
                  .filter(Boolean)
                  .join(' · ')
              : t('picker.none')}
          </Text>
        </View>
        {!!stateLabel && <Text style={styles.barState}>{stateLabel}</Text>}
        <Text style={styles.chevron}>▾</Text>
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{t('picker.title')}</Text>
            <Pressable
              testID="picker-close"
              onPress={() => setOpen(false)}
              hitSlop={10}
            >
              <Text style={styles.close}>{t('common.done')}</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>{t('picker.hint')}</Text>
          <SectionList
            sections={sections}
            keyExtractor={(m) => m.id}
            renderSectionHeader={({ section }) =>
              sections.length > 1 ? (
                <Text style={styles.sectionTitle}>{section.title}</Text>
              ) : null
            }
            renderItem={({ item }) => (
              <ModelRow
                model={item}
                status={statuses[item.id]}
                selected={item.id === model?.id}
                onSelect={(m) => {
                  onSelect(m.id)
                  setOpen(false)
                }}
              />
            )}
          />
        </SafeAreaView>
      </Modal>
    </>
  )
}

const styles = themed((colors) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginVertical: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.graySixth,
  },
  pressed: { opacity: 0.6 },
  barBody: { flex: 1 },
  barLabel: { fontSize: 11, color: colors.grayPrimary },
  barName: { fontSize: 15, fontWeight: '600', color: colors.black },
  barState: { fontSize: 12, color: colors.purple },
  chevron: { fontSize: 14, color: colors.grayPrimary },
  sheet: { flex: 1, backgroundColor: colors.surface },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 4,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700' },
  close: { fontSize: 16, color: colors.bluePrimary, fontWeight: '600' },
  hint: {
    fontSize: 13,
    color: colors.grayPrimary,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.grayPrimary,
    backgroundColor: colors.graySixth,
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
}))
