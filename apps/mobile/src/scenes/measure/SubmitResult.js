// 計測結果を「みんなの結果」に登録する。送る前に、送る中身をそのまま見せて同意を取る（企画書のプライバシーの項）。
// 登録したあとは取り消せる（端末の秘密で、自分の結果だけを消す）。
import React, { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors, themed } from '../../theme'
import {
  payloadOf,
  resultUrl,
  submitResult,
  withdrawResult,
} from '../../bench/submit'
import { setSubmitted } from '../../bench/history'

// result: 履歴の 1 件（id は手元の履歴の id）。onChanged: 登録や取り消しのあとに呼ぶ
export default function SubmitResult({ result, onChanged }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [showJson, setShowJson] = useState(false)
  const submitted = result.submitted

  const send = async () => {
    setBusy(true)
    setError(null)
    try {
      const s = await submitResult(result)
      await setSubmitted(result.id, s)
      setOpen(false)
      onChanged && onChanged({ ...result, submitted: s })
    } catch (e) {
      setError(t('submit.failed', { error: e?.message ?? String(e) }))
    } finally {
      setBusy(false)
    }
  }

  const withdraw = () =>
    Alert.alert(t('submit.withdrawTitle'), t('submit.withdrawBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('submit.withdraw'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true)
          setError(null)
          try {
            await withdrawResult(submitted.id)
            await setSubmitted(result.id, null)
            onChanged && onChanged({ ...result, submitted: undefined })
          } catch (e) {
            setError(t('submit.failed', { error: e?.message ?? String(e) }))
          } finally {
            setBusy(false)
          }
        },
      },
    ])

  const env = result.env ?? {}
  const rows = [
    [
      t('submit.fields.device'),
      `${env.device ?? '—'}（${env.deviceId ?? '—'}）· ${env.os ?? ''}`,
    ],
    [
      t('submit.fields.ram'),
      env.ramBytes ? `${(env.ramBytes / 1024 ** 3).toFixed(1)} GB` : '—',
    ],
    [
      t('submit.fields.model'),
      `${result.model?.name ?? result.model?.id} ${result.model?.quant ?? ''}`,
    ],
    [
      t('submit.fields.runtime'),
      `${env.runtime ?? ''} ${env.runtimeVersion ?? ''} · app ${
        env.appVersion ?? ''
      }`,
    ],
    [
      t('submit.fields.state'),
      `${env.thermalAtStart ?? '—'} · ${t(
        env.chargingAtStart ? 'submit.charging' : 'submit.notCharging',
      )}`,
    ],
    [
      t('submit.fields.numbers'),
      t(
        result.kind === 'decision'
          ? 'submit.decisionNumbers'
          : 'submit.standardNumbers',
      ),
    ],
  ]

  return (
    <View style={styles.wrap}>
      {submitted ? (
        <View style={styles.row}>
          <Pressable
            style={styles.flex}
            hitSlop={6}
            onPress={() =>
              Linking.openURL(resultUrl(submitted.id)).catch(() => {})
            }
          >
            <Text style={styles.done} testID="submit-done">
              {t('submit.done', { id: submitted.id })}{' '}
              <Text style={styles.link}>{t('submit.open')}</Text>
            </Text>
          </Pressable>
          {busy ? (
            <ActivityIndicator color={colors.purple} />
          ) : (
            <Pressable testID="submit-withdraw" onPress={withdraw} hitSlop={8}>
              <Text style={styles.withdraw}>{t('submit.withdraw')}</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <Pressable
          testID="submit-open"
          onPress={() => setOpen(true)}
          style={styles.button}
        >
          <Text style={styles.buttonText}>{t('submit.button')}</Text>
        </Pressable>
      )}
      {!open && !!error && <Text style={styles.error}>{error}</Text>}

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView style={styles.sheet} edges={['bottom']}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('submit.title')}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10}>
              <Text style={styles.cancel}>{t('common.cancel')}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.lead}>{t('submit.lead')}</Text>
            {env.isDevice === false && (
              <Text style={styles.warn}>{t('submit.simulator')}</Text>
            )}
            <View style={styles.table}>
              {rows.map(([k, v]) => (
                <View key={k} style={styles.tableRow}>
                  <Text style={styles.key}>{k}</Text>
                  <Text style={styles.value}>{v}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.note}>{t('submit.notSent')}</Text>
            <Pressable onPress={() => setShowJson((v) => !v)} hitSlop={6}>
              <Text style={styles.link}>
                <Ionicons name={showJson ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('submit.raw')}
              </Text>
            </Pressable>
            {showJson && (
              <Text style={styles.json} selectable>
                {JSON.stringify(payloadOf(result), null, 2)}
              </Text>
            )}
            {!!error && <Text style={styles.error}>{error}</Text>}
          </ScrollView>
          <Pressable
            testID="submit-send"
            onPress={send}
            disabled={busy}
            style={[styles.send, busy && styles.disabled]}
          >
            {busy ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.buttonText}>{t('submit.send')}</Text>
            )}
          </Pressable>
        </SafeAreaView>
      </Modal>
    </View>
  )
}

const styles = themed((colors) => StyleSheet.create({
  wrap: { marginTop: 10, gap: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  flex: { flex: 1 },
  done: { fontSize: 12, color: colors.accentText },
  withdraw: { fontSize: 13, color: colors.redPrimary },
  button: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  error: { fontSize: 12, color: colors.redSecondary },
  sheet: { flex: 1, backgroundColor: colors.background, padding: 20, gap: 12 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 17, fontWeight: '600', color: colors.black },
  cancel: { fontSize: 17, color: colors.accentText },
  body: { gap: 12, paddingBottom: 12 },
  lead: { fontSize: 13, color: colors.grayPrimary, lineHeight: 19 },
  warn: { fontSize: 13, color: colors.redSecondary, lineHeight: 19 },
  table: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    padding: 16,
    gap: 8,
  },
  tableRow: { gap: 2 },
  key: { fontSize: 11, color: colors.grayPrimary },
  value: { fontSize: 14, color: colors.black },
  note: { fontSize: 12, color: colors.grayPrimary, lineHeight: 18 },
  link: { fontSize: 15, color: colors.accentText },
  json: {
    fontFamily: 'Menlo',
    fontSize: 11,
    color: colors.black,
    backgroundColor: colors.graySixth,
    padding: 10,
    borderRadius: 8,
  },
  send: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  disabled: { opacity: 0.4 },
}))
