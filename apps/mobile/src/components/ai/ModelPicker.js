// 画面の上に置くモデル選び。押すと一覧が開き、落としたモデルを選べる。一覧からそのまま落とせる。
import React, { useState } from 'react'
import {
  Modal,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { modelSize, quantOf } from '../../ai/catalogView'
import { useModelStatuses } from '../../ai/modelManager'
import ModelRow from './ModelRow'

// 文字が大きいときは名前を省略せずに折り返す。画面の上に固定されるので、拡大は 2 倍まで
const MAX_SCALE = 2

// label: バーの上の小さな見出し（既定は「モデル」）
// row: Apple の設定のような 1 行（左に見出し、右に名前）で出す。まとまりの中に並べて使う
export default function ModelPicker({
  models,
  model,
  onSelect,
  status,
  label,
  testID = 'model-picker',
  row,
  style,
}) {
  const { t } = useTranslation()
  const large = useWindowDimensions().fontScale > 1.2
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

  const state = !!stateLabel && (
    <Text style={styles.barState} maxFontSizeMultiplier={MAX_SCALE}>
      {stateLabel}
    </Text>
  )
  const name = model
    ? [model.displayName, quantOf(model), modelSize(model)]
        .filter(Boolean)
        .join(' · ')
    : t('picker.none')

  return (
    <>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={[label ?? t('picker.model'), name, stateLabel]
          .filter(Boolean)
          .join(', ')}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          row ? styles.row : styles.bar,
          style,
          pressed && styles.pressed,
        ]}
      >
        {row ? (
          <>
            <Text style={styles.rowLabel} maxFontSizeMultiplier={MAX_SCALE}>
              {label ?? t('picker.model')}
            </Text>
            <View style={styles.rowValue}>
              <Text
                style={styles.rowName}
                numberOfLines={large ? undefined : 1}
                maxFontSizeMultiplier={MAX_SCALE}
              >
                {model?.displayName ?? t('picker.none')}
              </Text>
              {!!stateLabel && (
                <Text style={styles.rowState} maxFontSizeMultiplier={MAX_SCALE}>
                  {stateLabel}
                </Text>
              )}
            </View>
            <Ionicons
              name="chevron-expand"
              size={17}
              color={colors.iosLabel2}
            />
          </>
        ) : (
          <>
            <View style={styles.barBody}>
              <Text style={styles.barLabel} maxFontSizeMultiplier={MAX_SCALE}>
                {label ?? t('picker.model')}
              </Text>
              <Text
                style={styles.barName}
                numberOfLines={large ? undefined : 1}
                maxFontSizeMultiplier={MAX_SCALE}
              >
                {name}
              </Text>
              {large && state}
            </View>
            {!large && state}
            <Ionicons name="chevron-expand" size={17} color={colors.iosLabel2} />
          </>
        )}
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
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              hitSlop={10}
            >
              <Text style={styles.close}>{t('common.done')}</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>{t('picker.hint')}</Text>
          <SectionList
            stickySectionHeadersEnabled={false}
            contentContainerStyle={styles.list}
            sections={sections}
            keyExtractor={(m) => m.id}
            renderSectionHeader={({ section }) =>
              sections.length > 1 ? (
                <Text style={styles.sectionTitle}>{section.title}</Text>
              ) : null
            }
            renderItem={({ item, index, section }) => (
              <ModelRow
                first={index === 0}
                last={index === section.data.length - 1}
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

const styles = themed((colors) =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 16,
      marginVertical: 8,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 22,
      backgroundColor: colors.graySixth,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 48,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    rowLabel: { fontSize: 17, color: colors.black },
    rowValue: { flex: 1, alignItems: 'flex-end' },
    rowName: { fontSize: 17, color: colors.iosLabel2, textAlign: 'right' },
    rowState: { fontSize: 12, color: colors.iosBlue },
    pressed: { opacity: 0.6 },
    barBody: { flex: 1 },
    barLabel: { fontSize: 11, color: colors.grayPrimary },
    barName: { fontSize: 15, fontWeight: '600', color: colors.black },
    barState: { fontSize: 12, color: colors.accentText },
    sheet: { flex: 1, backgroundColor: colors.background },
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
      color: colors.grayPrimary,
      paddingHorizontal: 32,
      paddingTop: 18,
      paddingBottom: 8,
    },
    list: { paddingTop: 4, paddingBottom: 32 },
  }),
)
