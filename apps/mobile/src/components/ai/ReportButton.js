// 生成物の横に置く ⚑。押すと理由を選ぶシートが開き、確認してから送る。送ったら onReported を呼ぶ（呼ぶ側で隠す）。
// getReport: () => { screen, kind, output, input, model }（押したときの中身）
import React, { useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import { REPORT_REASONS, sendReport } from '../../report/sendReport'

export default function ReportButton({
  getReport,
  onReported,
  testID = 'report-button',
  style,
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(null)
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [report, setReport] = useState(null)

  const show = () => {
    setReport(getReport())
    setReason(null)
    setComment('')
    setError(null)
    setOpen(true)
  }

  const submit = async () => {
    if (!reason || sending) return
    setSending(true)
    setError(null)
    try {
      await sendReport({ ...report, reason, comment })
      setOpen(false)
      onReported?.()
    } catch (e) {
      setError(t('report.failed', { error: e?.message ?? String(e) }))
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <Pressable
        testID={testID}
        onPress={show}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('report.button')}
        style={[styles.flag, style]}
      >
        <Ionicons name="flag-outline" size={16} color={colors.grayPrimary} />
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('report.title')}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10}>
              <Text style={styles.cancel}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
          <Text style={styles.lead}>{t('report.lead')}</Text>
          <View style={styles.reasons}>
            {REPORT_REASONS.map((r) => (
              <Pressable
                key={r}
                testID={`report-reason-${r}`}
                onPress={() => setReason(r)}
                style={[styles.reason, reason === r && styles.reasonOn]}
              >
                <Text
                  style={[
                    styles.reasonText,
                    reason === r && styles.reasonTextOn,
                  ]}
                >
                  {t(`report.reasons.${r}`)}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            testID="report-comment"
            value={comment}
            onChangeText={setComment}
            placeholder={t('report.comment')}
            maxLength={500}
            multiline
            style={styles.comment}
          />
          {!!report?.output && (
            <View style={styles.preview}>
              <Text style={styles.previewLabel}>{t('report.willSend')}</Text>
              <Text style={styles.previewText} numberOfLines={6}>
                {report.output}
              </Text>
              {!!report.input && (
                <Text style={styles.previewInput} numberOfLines={3}>
                  {t('report.yourInput', { input: report.input })}
                </Text>
              )}
            </View>
          )}
          {!!error && <Text style={styles.error}>{error}</Text>}
          <Pressable
            testID="report-send"
            onPress={submit}
            disabled={!reason || sending}
            style={[styles.send, (!reason || sending) && styles.disabled]}
          >
            {sending ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.sendText}>{t('report.send')}</Text>
            )}
          </Pressable>
        </SafeAreaView>
      </Modal>
    </>
  )
}

// 通報したあと、生成物の代わりに出す一行
export function ReportedNote({ style }) {
  const { t } = useTranslation()
  return <Text style={[styles.hidden, style]}>{t('report.hidden')}</Text>
}

const styles = themed((colors) => StyleSheet.create({
  flag: { padding: 2 },
  sheet: { flex: 1, backgroundColor: colors.background, padding: 20, gap: 14 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 17, fontWeight: '600', color: colors.black },
  cancel: { fontSize: 17, color: colors.accentText },
  lead: { fontSize: 13, color: colors.grayPrimary, lineHeight: 19 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reason: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.graySixth,
  },
  reasonOn: { backgroundColor: colors.darkPurple },
  reasonText: { fontSize: 15, color: colors.black },
  reasonTextOn: { color: colors.white },
  comment: {
    minHeight: 70,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    padding: 16,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  preview: {
    borderRadius: 22,
    backgroundColor: colors.lightGrayPurple,
    padding: 16,
    gap: 4,
  },
  previewLabel: { fontSize: 11, color: colors.grayPrimary },
  previewText: { fontSize: 14, color: colors.black, lineHeight: 20 },
  previewInput: { fontSize: 12, color: colors.grayPrimary },
  error: { fontSize: 13, color: colors.redSecondary },
  send: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pink,
  },
  sendText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  disabled: { opacity: 0.4 },
  hidden: { fontSize: 13, color: colors.grayPrimary, fontStyle: 'italic' },
}))
