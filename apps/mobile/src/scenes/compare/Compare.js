// 「比べる」タブ: みんなが登録した計測結果（サイトの /api/rankings）を、機種とモデルの組ごとの中央値で並べる。
// - 上に「あなたの端末」: 手元の履歴の最新値を、同じ機種のみんなの中央値と比べる（企画書の「自分の位置」）
// - 機種とモデルで絞り込める。この端末の行は色を変える
// - 取ってくるのは種類ごとの全件。絞り込みは手元でする（サイトのランキングと同じ）
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import * as Device from 'expo-device'
import ScreenTemplate from '../../components/ScreenTemplate'
import { colors, fontSize, themed } from '../../theme'
import { listResults } from '../../bench/history'
import { LANDING_PAGE_URL } from '../../utils/links'

const KINDS = ['standard', 'decision']
const MY_DEVICE_ID = Device.modelId ?? null
const IS_DEVICE = Device.isDevice !== false

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const fmtRate = (v) => (isNum(v) ? v.toFixed(v >= 100 ? 0 : 1) : '—')
const fmtMs = (v) => (!isNum(v) ? '—' : v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`)
const fmtPct = (v) => (isNum(v) ? `${Math.round(v * 100)}%` : '—')
const fmtBytes = (v) =>
  !isNum(v) ? '—' : v >= 1024 ** 3 ? `${(v / 1024 ** 3).toFixed(1)} GB` : `${Math.round(v / 1024 ** 2)} MB`

// 種類ごとの、大きく出す数字と小さく出す数字
const MAIN = {
  standard: { key: 'tg_short', unit: 'tok/s' },
  decision: { key: 'items_per_sec', unitKey: 'compare.col.itemsPerSec' },
}
const SUBS = {
  standard: [
    ['ppLong', 'pp_long', (v) => (isNum(v) ? `${fmtRate(v)} tok/s` : '—')],
    ['ttft', 'ttft_ms', fmtMs],
    ['peak', 'peak_memory', fmtBytes],
  ],
  decision: [
    ['accuracy', 'accuracy', fmtPct],
    ['load', 'load_ms', fmtMs],
    ['peak', 'peak_memory', fmtBytes],
  ],
}

const kindOf = (r) => (r.kind === 'decision' ? 'decision' : 'standard')
const myValue = (r) => (kindOf(r) === 'decision' ? r.perSec : r.short?.predictedPerSec)
const isMine = (row) => row.deviceId === MY_DEVICE_ID && row.isDevice === IS_DEVICE

function Segment({ value, onChange, t }) {
  return (
    <View style={styles.segment}>
      {KINDS.map((k) => {
        const on = value === k
        return (
          <Pressable
            key={k}
            testID={`compare-kind-${k}`}
            onPress={() => !on && onChange(k)}
            style={[styles.option, on && styles.optionOn]}
          >
            <Text maxFontSizeMultiplier={1.6} style={[styles.optionText, on && styles.optionTextOn]}>{t(`compare.kinds.${k}`)}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

function Chip({ label, on, onPress, testID }) {
  return (
    <Pressable testID={testID} onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}

// 選択肢の一覧を下から出す
function PickSheet({ title, options, value, onPick, onClose, t }) {
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.sheetClose}>{t('compare.close')}</Text>
          </Pressable>
        </View>
        <FlatList
          data={options}
          keyExtractor={([id]) => id || '__all'}
          renderItem={({ item: [id, label] }) => (
            <Pressable
              style={styles.sheetRow}
              onPress={() => {
                onPick(id)
                onClose()
              }}
            >
              <Text style={[styles.sheetRowText, id === value && styles.sheetRowOn]}>{label}</Text>
              {id === value && <Ionicons name="checkmark" size={20} color={colors.accentText} />}
            </Pressable>
          )}
        />
      </View>
    </Modal>
  )
}

// あなたの端末: 手元の最新の結果を、同じ機種のみんなの中央値と並べる
function MineCard({ kind, rows, local, t }) {
  const mine = useMemo(() => {
    const latest = new Map()
    for (const r of local) {
      if (kindOf(r) !== kind || !isNum(myValue(r))) continue
      if (!latest.has(r.model.id)) latest.set(r.model.id, r) // 履歴は新しい順
    }
    return [...latest.values()]
  }, [local, kind])
  const unit = MAIN[kind].unit ?? t(MAIN[kind].unitKey)

  return (
    <View style={styles.mineCard} testID="compare-mine">
      <Text style={styles.mineTitle}>
        {t('compare.mine')} · {Device.modelName ?? MY_DEVICE_ID ?? '—'}
      </Text>
      {mine.length === 0 ? (
        <Text style={styles.mineNote}>{t('compare.mineEmpty')}</Text>
      ) : (
        mine.map((r) => {
          const row = rows.find((x) => x.modelId === r.model.id && isMine(x))
          const me = myValue(r)
          const med = row?.[MAIN[kind].key]
          const ratio = isNum(med) && med > 0 ? me / med : null
          const verdict = ratio == null ? null : ratio < 0.8 ? 'slow' : ratio > 1.1 ? 'fast' : 'near'
          return (
            <View key={r.model.id} style={styles.mineRow}>
              <Text style={styles.mineModel} numberOfLines={1}>
                {r.model.name} {r.model.quant}
              </Text>
              <Text style={styles.mineNums}>
                {t('compare.you')} <Text style={styles.mineStrong}>{fmtRate(me)}</Text>
                {'  ·  '}
                {row
                  ? `${t('compare.median')} ${fmtRate(med)} ${unit} (${t('compare.count', { count: row.count })})`
                  : unit}
              </Text>
              {!row ? (
                <Text style={styles.mineNote}>{t('compare.noOthers')}</Text>
              ) : verdict ? (
                <Text style={[styles.mineNote, verdict === 'slow' && styles.warn]}>{t(`compare.${verdict}`)}</Text>
              ) : null}
            </View>
          )
        })
      )}
    </View>
  )
}

function RankRow({ row, index, kind, t, onModel, onDevice }) {
  const main = MAIN[kind]
  const mineRow = isMine(row)
  return (
    <View style={[styles.rankCard, index > 0 && styles.divider, mineRow && styles.rankMine]} testID="compare-row">
      <View style={styles.rankTop}>
        <Text style={styles.rankNo} maxFontSizeMultiplier={1.4}>{index + 1}</Text>
        <View style={styles.flex}>
          <Pressable onPress={() => onModel(row.modelId)} hitSlop={4}>
            <Text style={styles.rankModel} numberOfLines={2}>
              {row.modelName ?? row.modelId}
              <Text style={styles.rankQuant}> {row.quant ?? ''}</Text>
            </Text>
          </Pressable>
          <Pressable onPress={() => onDevice(row.deviceId)} hitSlop={4} style={styles.deviceLine}>
            <Text style={styles.rankDevice} numberOfLines={2}>
              {row.device ?? row.deviceId}
              {row.ramBytes ? ` · ${fmtBytes(row.ramBytes)}` : ''}
            </Text>
            {!row.isDevice && !mineRow && <Text style={styles.tag}>{t('compare.simTag')}</Text>}
            {mineRow && <Text style={styles.tagMine}>{t('compare.thisDevice')}</Text>}
          </Pressable>
        </View>
        <View style={styles.rankMain}>
          <Text style={styles.rankValue} maxFontSizeMultiplier={1.4}>{fmtRate(row[main.key])}</Text>
          <Text style={styles.rankUnit} maxFontSizeMultiplier={1.4}>{main.unit ?? t(main.unitKey)}</Text>
        </View>
      </View>
      <View style={styles.subs}>
        {SUBS[kind].map(([label, key, fmt]) => (
          <Text key={label} style={styles.sub}>
            {t(`compare.col.${label}`)} {fmt(row[key])}
          </Text>
        ))}
        <Text style={styles.sub}>{t('compare.count', { count: row.count })}</Text>
      </View>
    </View>
  )
}

export default function Compare() {
  const { t } = useTranslation()
  const [kind, setKind] = useState('standard')
  const [realOnly, setRealOnly] = useState(IS_DEVICE)
  const [model, setModel] = useState('')
  const [device, setDevice] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [local, setLocal] = useState([])
  const [sheet, setSheet] = useState(null) // 'model' | 'device'

  const load = useCallback(
    async (pull = false) => {
      if (pull) setRefreshing(true)
      else setData(null)
      setError(null)
      try {
        const res = await fetch(`${LANDING_PAGE_URL}/api/rankings?kind=${kind}${realOnly ? '&real=1' : ''}`)
        const body = await res.json()
        if (!body.ok) throw new Error(body.error ?? `HTTP ${res.status}`)
        setData(body)
      } catch (e) {
        setError(String(e?.message ?? e))
      } finally {
        setRefreshing(false)
      }
    },
    [kind, realOnly],
  )

  useEffect(() => {
    load()
  }, [load])

  // 測る画面から戻ってきたら、手元の履歴を読み直す
  useFocusEffect(
    useCallback(() => {
      listResults(200)
        .then(setLocal)
        .catch(() => setLocal([]))
    }, []),
  )

  const rows = data?.rows ?? []
  const options = useMemo(() => {
    const models = new Map()
    const devices = new Map()
    for (const r of rows) {
      models.set(r.modelId, `${r.modelName ?? r.modelId}${r.quant ? ` · ${r.quant}` : ''}`)
      devices.set(r.deviceId, r.device ?? r.deviceId)
    }
    const sorted = (m) => [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]))
    return { models: sorted(models), devices: sorted(devices) }
  }, [rows])

  const shown = rows.filter((r) => (!model || r.modelId === model) && (!device || r.deviceId === device))
  const modelLabel = model ? options.models.find(([id]) => id === model)?.[1] ?? model : null
  const deviceLabel = device ? options.devices.find(([id]) => id === device)?.[1] ?? device : null

  const openWeb = () => {
    const q = new URLSearchParams()
    if (kind !== 'standard') q.set('kind', kind)
    if (model) q.set('model', model)
    if (device) q.set('device', device)
    if (realOnly) q.set('real', '1')
    const s = q.toString()
    Linking.openURL(`${LANDING_PAGE_URL}/rankings${s ? `?${s}` : ''}`)
  }

  return (
    <ScreenTemplate>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
      >
        <Text style={styles.title} maxFontSizeMultiplier={1.5}>{t('screens.compare.title')}</Text>
        <Text style={styles.lead}>{t('compare.lead')}</Text>

        <Segment
          value={kind}
          onChange={(k) => {
            setKind(k)
            setModel('')
          }}
          t={t}
        />

        {data && <MineCard kind={kind} rows={data.rows} local={local} t={t} />}

        <View style={styles.filters}>
          <Text style={styles.filterLabel}>{t('compare.device')}</Text>
          <Chip label={t('compare.all')} on={!device} onPress={() => setDevice('')} testID="compare-device-all" />
          {MY_DEVICE_ID && (
            <Chip
              label={t('compare.thisDevice')}
              on={device === MY_DEVICE_ID}
              onPress={() => setDevice(device === MY_DEVICE_ID ? '' : MY_DEVICE_ID)}
              testID="compare-device-mine"
            />
          )}
          <Chip
            label={deviceLabel && device !== MY_DEVICE_ID ? deviceLabel : `${t('compare.pick')}…`}
            on={!!device && device !== MY_DEVICE_ID}
            onPress={() => setSheet('device')}
            testID="compare-device-pick"
          />
        </View>
        <View style={styles.filters}>
          <Text style={styles.filterLabel}>{t('compare.model')}</Text>
          <Chip label={t('compare.all')} on={!model} onPress={() => setModel('')} testID="compare-model-all" />
          <Chip
            label={modelLabel ?? `${t('compare.pick')}…`}
            on={!!model}
            onPress={() => setSheet('model')}
            testID="compare-model-pick"
          />
        </View>
        <View style={styles.filters}>
          <Chip
            label={`${realOnly ? '✓ ' : ''}${t('compare.realOnly')}`}
            on={realOnly}
            onPress={() => setRealOnly((v) => !v)}
            testID="compare-real"
          />
        </View>

        {error ? (
          <View style={styles.center}>
            <Text style={styles.muted}>{t('compare.failed', { error })}</Text>
            <Pressable onPress={() => load()} style={styles.retry}>
              <Text style={styles.retryText}>{t('compare.retry')}</Text>
            </Pressable>
          </View>
        ) : !data ? (
          <ActivityIndicator style={styles.center} />
        ) : shown.length === 0 ? (
          <Text style={[styles.muted, styles.center]}>{t('compare.empty')}</Text>
        ) : (
          <View style={styles.group}>
            {shown.map((r, i) => (
            <RankRow
              key={`${r.modelId}-${r.deviceId}-${r.isDevice}`}
              row={r}
              index={i}
              kind={kind}
              t={t}
              onModel={setModel}
              onDevice={setDevice}
            />
          ))}
          </View>
        )}

        <Pressable onPress={openWeb} style={styles.webLink} testID="compare-web">
          <Text style={styles.webText}>{t('compare.web')} ↗</Text>
        </Pressable>
      </ScrollView>

      {sheet && (
        <PickSheet
          title={t(`compare.${sheet}`)}
          options={[['', t('compare.all')], ...(sheet === 'model' ? options.models : options.devices)]}
          value={sheet === 'model' ? model : device}
          onPick={sheet === 'model' ? setModel : setDevice}
          onClose={() => setSheet(null)}
          t={t}
        />
      )}
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  group: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.graySixth },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.grayFifth },
  scroll: { paddingTop: 12, paddingBottom: 40, paddingHorizontal: 16, gap: 14 },
  flex: { flex: 1 },
  title: { fontSize: fontSize.xxxLarge, fontWeight: '700', paddingHorizontal: 4 },
  lead: { fontSize: 14, color: colors.grayPrimary, paddingHorizontal: 4, lineHeight: 20 },
  segment: { flexDirection: 'row', backgroundColor: colors.grayFifth, borderRadius: 18, padding: 2 },
  option: { flex: 1, paddingVertical: 8, borderRadius: 16, alignItems: 'center' },
  optionOn: { backgroundColor: colors.segmentOn },
  optionText: { textAlign: 'center', fontSize: 14, color: colors.grayPrimary },
  optionTextOn: { color: colors.black, fontWeight: '600' },

  mineCard: { borderRadius: 22, backgroundColor: colors.lightGrayPurple, padding: 16, gap: 10 },
  mineTitle: { fontSize: 17, fontWeight: '600', color: colors.black },
  mineRow: { gap: 2 },
  mineModel: { fontSize: 14, fontWeight: '600' },
  mineNums: { fontSize: 13, color: colors.grayPrimary, fontVariant: ['tabular-nums'] },
  mineStrong: { fontSize: 15, fontWeight: '800', color: colors.accentText },
  mineNote: { fontSize: 13, color: colors.grayPrimary, lineHeight: 18 },
  warn: { color: colors.pink },

  filters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  filterLabel: { fontSize: 13, color: colors.grayPrimary, width: 52, paddingLeft: 4 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    maxWidth: 220,
    backgroundColor: colors.graySixth,
  },
  chipOn: { backgroundColor: colors.darkPurple },
  chipText: { fontSize: 15, color: colors.black },
  chipTextOn: { color: colors.white, fontWeight: '600' },

  rankCard: { paddingVertical: 12, paddingHorizontal: 14, gap: 6 },
  rankMine: { backgroundColor: colors.iosFill },
  rankTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rankNo: { fontSize: 15, fontWeight: '700', color: colors.grayPrimary, width: 24, textAlign: 'center' },
  rankModel: { fontSize: 17, fontWeight: '600' },
  rankQuant: { fontSize: 12, fontWeight: '400', color: colors.grayPrimary },
  deviceLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  rankDevice: { fontSize: 13, color: colors.grayPrimary, flexShrink: 1 },
  tag: {
    fontSize: 10,
    color: colors.grayPrimary,
    borderWidth: 1,
    borderColor: colors.grayFourth,
    borderRadius: 4,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  tagMine: {
    fontSize: 10,
    color: colors.white,
    backgroundColor: colors.purple,
    borderRadius: 4,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  rankMain: { alignItems: 'flex-end' },
  rankValue: { fontSize: 22, fontWeight: '800', color: colors.accentText, fontVariant: ['tabular-nums'] },
  rankUnit: { fontSize: 11, color: colors.grayPrimary },
  subs: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2, paddingLeft: 34 },
  sub: { fontSize: 12, color: colors.grayPrimary, fontVariant: ['tabular-nums'] },

  center: { marginTop: 24, alignItems: 'center', textAlign: 'center', gap: 10 },
  muted: { fontSize: 14, color: colors.grayPrimary, textAlign: 'center' },
  retry: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.graySixth,
  },
  retryText: { fontSize: 14, color: colors.accentText, fontWeight: '600' },
  webLink: { alignSelf: 'center', paddingVertical: 12 },
  webText: { fontSize: 17, color: colors.accentText },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    maxHeight: '60%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 30,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.grayFifth,
  },
  sheetTitle: { fontSize: 17, fontWeight: '600' },
  sheetClose: { fontSize: 17, color: colors.accentText },
  sheetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.grayFifth,
  },
  sheetRowText: { fontSize: 17, flexShrink: 1 },
  sheetRowOn: { color: colors.purple, fontWeight: '700' },
}))
