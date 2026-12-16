// 「読み取り」: 写真から決まった形のデータ（JSON）を作る。レシート、名刺、メモ、表。
// 出力の形は JSON Schema の文法で縛るので、小さい VLM でも JSON として読める。見本の写真は同梱（すべて架空）。
import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useIsFocused } from '@react-navigation/native'
import { useKeepAwake } from 'expo-keep-awake'
import { Asset } from 'expo-asset'
import * as FileSystem from 'expo-file-system/legacy'
import * as Sharing from 'expo-sharing'
import ScreenTemplate from '../../components/ScreenTemplate'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'
import { colors, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { toNativePath, useLlamaRnLLM } from '../../ai/llama'
import { pickImages } from '../../utils/pickImage'
import {
  TEMPLATES,
  csvOf,
  parseJson,
  receiptCheck,
  responseFormatOf,
  templateOf,
} from '../../ai/extract/templates'
import { stripThinking } from './Chat'

const yen = (n) => (Number.isFinite(n) ? `¥${n.toLocaleString('ja-JP')}` : '—')

function Field({ label, value }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue} selectable>
        {value || '—'}
      </Text>
    </View>
  )
}

// 型ごとの見せ方。中身がおかしくても落ちないように、配列や文字は確かめてから使う
function Result({ kind, data }) {
  const { t } = useTranslation()
  const f = (k) => t(`extract.fields.${k}`)
  const arr = (v) => (Array.isArray(v) ? v : [])
  if (kind === 'receipt') {
    const check = receiptCheck(data)
    return (
      <View>
        <Field label={f('store')} value={data.store} />
        <Field label={f('date')} value={data.date} />
        <View style={styles.table}>
          {arr(data.items).map((it, i) => (
            <View key={i} style={styles.tr}>
              <Text style={[styles.td, styles.grow]}>
                {String(it?.name ?? '')}
              </Text>
              <Text style={styles.td}>{yen(it?.price)}</Text>
            </View>
          ))}
          <View style={[styles.tr, styles.trTotal]}>
            <Text style={[styles.td, styles.grow, styles.bold]}>
              {f('total')}
            </Text>
            <Text style={[styles.td, styles.bold]}>{yen(data.total)}</Text>
          </View>
        </View>
        <Text
          testID="extract-check"
          style={[styles.check, check.ok ? styles.checkOk : styles.checkNg]}
        >
          {check.ok
            ? t('extract.checkOk')
            : t('extract.checkNg', { sum: yen(check.sum) })}
        </Text>
      </View>
    )
  }
  if (kind === 'card') {
    return (
      <View>
        {['name', 'company', 'title', 'phone', 'email', 'address'].map((k) => (
          <Field key={k} label={f(k)} value={String(data[k] ?? '')} />
        ))}
      </View>
    )
  }
  if (kind === 'list') {
    return (
      <View>
        {!!data.title && <Text style={styles.resultTitle}>{data.title}</Text>}
        {arr(data.items).map((it, i) => (
          <Text key={i} style={styles.listItem}>
            <Ionicons name="square-outline" size={16} color={colors.grayPrimary} /> {String(it?.name ?? '')}
            {it?.quantity ? `（${it.quantity}）` : ''}
          </Text>
        ))}
      </View>
    )
  }
  // table
  const cols = arr(data.columns)
  return (
    <View>
      {!!data.title && <Text style={styles.resultTitle}>{data.title}</Text>}
      <ScrollView horizontal>
        <View style={styles.table}>
          <View style={[styles.tr, styles.trHead]}>
            {cols.map((c, i) => (
              <Text key={i} style={[styles.td, styles.cell, styles.bold]}>
                {String(c)}
              </Text>
            ))}
          </View>
          {arr(data.rows).map((r, i) => (
            <View key={i} style={styles.tr}>
              {arr(r).map((c, j) => (
                <Text key={j} style={[styles.td, styles.cell]}>
                  {String(c)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  )
}

export default function Extract() {
  useKeepAwake()
  const { t } = useTranslation()
  const { models, model, select, status, downloaded } = useGenreModel(
    'vlm',
    'lfm2.5-vl-450m-q4km',
  )
  const isFocused = useIsFocused()
  const llm = useLlamaRnLLM({ model, preventLoad: !downloaded || !isFocused })
  const [kind, setKind] = useState('receipt')
  const [image, setImage] = useState(null) // { uri, display }
  const [picking, setPicking] = useState(false) // 選んだ写真を読み込んでいるあいだ
  const [raw, setRaw] = useState('')
  const [data, setData] = useState(null)
  const [showJson, setShowJson] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState(null)
  const [shareNote, setShareNote] = useState(null)
  const scrollRef = useRef(null)

  useEffect(() => {
    // 読み取りは決まった答えがよいので、ばらつきを抑える
    llm.configure({
      generationConfig: {
        enableThinking: false,
        maxNewTokens: 768,
        temperature: 0.1,
      },
    })
  }, [llm.configure]) // eslint-disable-line react-hooks/exhaustive-deps

  const visionOk = llm.multimodal?.vision !== false
  const ready = llm.isReady && visionOk && !llm.isGenerating

  const clear = () => {
    setRaw('')
    setData(null)
    setError(null)
    setHidden(false)
    setShowJson(false)
    setShareNote(null)
  }

  const read = async (img = image, k = kind) => {
    if (!img || !llm.isReady || !visionOk || llm.isGenerating) return
    clear()
    const template = templateOf(k)
    try {
      const reply = await llm.generate(
        [
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: toNativePath(img.uri) } },
              { type: 'text', text: t(`extract.prompts.${k}`) },
            ],
          },
        ],
        { responseFormat: responseFormatOf(template) },
      )
      const text = stripThinking(reply).trim()
      setRaw(text)
      const parsed = parseJson(text)
      if (parsed) setData(parsed)
      else setError(t('extract.badJson'))
    } catch (e) {
      setError(`⚠️ ${e?.message ?? e}`)
    }
  }

  // 見本: 型を合わせて、そのまま読み取る
  const trySample = async (template) => {
    const asset = Asset.fromModule(template.sample)
    await asset.downloadAsync()
    const img = { uri: asset.localUri ?? asset.uri, display: template.sample }
    setKind(template.key)
    setImage(img)
    read(img, template.key)
  }

  const choose = async (source) => {
    setPicking(true)
    try {
      const [picked] = await pickImages({ source })
      if (picked) {
        setImage({ uri: picked.uri, display: { uri: picked.uri } })
        clear()
      }
    } catch (e) {
      setError(`⚠️ ${e?.message ?? e}`)
    } finally {
      setPicking(false)
    }
  }

  const csv = csvOf(kind, data, {
    item: t('extract.fields.item'),
    price: t('extract.fields.price'),
    total: t('extract.fields.total'),
    quantity: t('extract.fields.quantity'),
  })

  const shareCsv = async () => {
    try {
      const path = `${
        FileSystem.cacheDirectory
      }hibana-${kind}-${Date.now()}.csv`
      // Excel で文字化けしないように BOM を付ける
      await FileSystem.writeAsStringAsync(path, `﻿${csv}`)
      await Sharing.shareAsync(path, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
      })
    } catch (e) {
      setShareNote(`⚠️ ${e?.message ?? e}`)
    }
  }

  const streaming = llm.isGenerating ? stripThinking(llm.response) : ''

  return (
    <ScreenTemplate edges={['right', 'left']}>
      <ModelPicker
        models={models}
        model={model}
        onSelect={select}
        status={status}
      />
      <ModelGate model={model} status={status} llm={llm} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        onContentSizeChange={() =>
          (streaming || data) &&
          scrollRef.current?.scrollToEnd({ animated: true })
        }
      >
        <Text style={styles.lead}>{t('extract.lead')}</Text>
        {llm.isReady && !visionOk && (
          <Text style={styles.warn}>{t('vision.noVision')}</Text>
        )}

        <Text style={styles.section}>{t('extract.samples')}</Text>
        <View style={styles.samples}>
          {TEMPLATES.map((tp) => (
            <Pressable
              key={tp.key}
              testID={`extract-sample-${tp.key}`}
              disabled={!ready}
              onPress={() => trySample(tp)}
              style={({ pressed }) => [
                styles.sample,
                !ready && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Image
                source={tp.sample}
                style={styles.thumb}
                resizeMode="cover"
              />
              <Text style={styles.sampleText}>
                <Ionicons name={tp.icon} size={14} /> {t(`extract.kinds.${tp.key}`)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.section}>{t('extract.own')}</Text>
        <View style={styles.kinds}>
          {TEMPLATES.map((tp) => (
            <Pressable
              key={tp.key}
              testID={`extract-kind-${tp.key}`}
              onPress={() => {
                setKind(tp.key)
                clear()
              }}
              style={[styles.chip, kind === tp.key && styles.chipOn]}
            >
              <Text
                style={[styles.chipText, kind === tp.key && styles.chipTextOn]}
              >
                <Ionicons name={tp.icon} size={14} /> {t(`extract.kinds.${tp.key}`)}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.row}>
          <Pressable
            testID="extract-library"
            onPress={() => choose('library')}
            style={styles.secondary}
          >
            <Ionicons name="images" size={24} color={colors.accentText} />
            <Text style={styles.secondaryText}>{t('vision.library')}</Text>
          </Pressable>
          <Pressable
            testID="extract-camera"
            onPress={() => choose('camera')}
            style={styles.secondary}
          >
            <Ionicons name="camera" size={24} color={colors.accentText} />
            <Text style={styles.secondaryText}>{t('vision.camera')}</Text>
          </Pressable>
        </View>

        {picking && (
          <View style={styles.picking} testID="extract-picking">
            <ActivityIndicator color={colors.purple} />
          </View>
        )}
        {image && !picking && (
          <Image
            source={image.display}
            style={styles.image}
            resizeMode="contain"
          />
        )}
        {image &&
          (llm.isGenerating ? (
            <Pressable
              onPress={llm.interrupt}
              style={[styles.primary, styles.stop]}
            >
              <Text style={styles.primaryText}>{t('common.stop')}</Text>
            </Pressable>
          ) : (
            <Pressable
              testID="extract-run"
              onPress={() => read()}
              disabled={!ready}
              style={[styles.primary, !ready && styles.disabled]}
            >
              <Text style={styles.primaryText}>
                {t('extract.run', { kind: t(`extract.kinds.${kind}`) })}
              </Text>
            </Pressable>
          ))}

        {(llm.isGenerating || !!data || !!error) && (
          <ReplyAvatar
            active={llm.isGenerating}
            failed={!!error && !llm.isGenerating}
          />
        )}
        {llm.isGenerating && (
          <View style={styles.box} testID="extract-reading">
            <View style={styles.thinkingRow}>
              <ActivityIndicator color={colors.purple} />
              <Text style={styles.thinkingText}>
                {streaming ? t('extract.writing') : t('vision.thinking')}
              </Text>
            </View>
            {!!streaming && <Text style={styles.json}>{streaming}</Text>}
          </View>
        )}

        {!!error && !llm.isGenerating && (
          <View style={styles.box}>
            <Text style={styles.warn}>{error}</Text>
            {!!raw && <Text style={styles.json}>{raw}</Text>}
          </View>
        )}

        {!!data && !llm.isGenerating && (
          <View style={styles.box} testID="extract-result">
            {hidden ? (
              <ReportedNote />
            ) : (
              <>
                <Result kind={kind} data={data} />
                <Pressable
                  onPress={() => setShowJson((v) => !v)}
                  testID="extract-json-toggle"
                >
                  <Text style={styles.link}>
                    {showJson ? t('extract.hideJson') : t('extract.showJson')}
                  </Text>
                </Pressable>
                {showJson && (
                  <Text style={styles.json} selectable testID="extract-json">
                    {JSON.stringify(data, null, 2)}
                  </Text>
                )}
                <View style={styles.actions}>
                  {!!csv && (
                    <Pressable onPress={shareCsv} testID="extract-csv">
                      <Text style={styles.link}>{t('extract.shareCsv')}</Text>
                    </Pressable>
                  )}
                  <CopyButton
                    testID="extract-copy"
                    text={JSON.stringify(data, null, 2)}
                  />
                  <ReportButton
                    testID="extract-report"
                    getReport={() => ({
                      screen: 'extract',
                      kind: 'text',
                      output: raw,
                      input: t(`extract.kinds.${kind}`),
                      model,
                    })}
                    onReported={() => setHidden(true)}
                  />
                </View>
                {!!shareNote && <Text style={styles.warn}>{shareNote}</Text>}
              </>
            )}
          </View>
        )}
        {!!data && !llm.isGenerating && <AiNotice />}
      </ScrollView>
      <MetricsBar loadMs={llm.loadMs} stats={llm.lastStats} />
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  picking: {
    height: 120,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  lead: { fontSize: 13, color: colors.grayPrimary, lineHeight: 19 },
  section: { fontSize: 22, fontWeight: '700', color: colors.black, marginTop: 10 },
  samples: { flexDirection: 'row', gap: 8 },
  sample: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: colors.graySixth,
    overflow: 'hidden',
  },
  thumb: { width: '100%', height: 70 },
  sampleText: {
    fontSize: 12,
    color: colors.accentText,
    textAlign: 'center',
    paddingVertical: 8,
  },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.graySixth,
  },
  chipOn: { backgroundColor: colors.darkPurple },
  chipText: { fontSize: 15, color: colors.black },
  chipTextOn: { color: colors.white },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  secondary: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
  },
  secondaryText: { fontSize: 13, color: colors.accentText },
  image: {
    width: '100%',
    height: 220,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
  },
  primary: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  primaryText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  stop: { backgroundColor: colors.pink },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  warn: { color: colors.redSecondary, fontSize: 13 },
  box: {
    borderRadius: 22,
    backgroundColor: colors.lightGrayPurple,
    padding: 16,
    gap: 8,
  },
  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thinkingText: { fontSize: 14, color: colors.grayPrimary },
  json: { fontFamily: 'Menlo', fontSize: 12, color: colors.black },
  field: { flexDirection: 'row', paddingVertical: 4, gap: 10 },
  fieldLabel: { width: 72, fontSize: 13, color: colors.grayPrimary },
  fieldValue: { flex: 1, fontSize: 15, color: colors.black },
  resultTitle: { fontSize: 17, fontWeight: '600', marginBottom: 6 },
  listItem: { fontSize: 15, lineHeight: 26, color: colors.black },
  table: {
    marginTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.grayThird,
  },
  tr: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.grayThird,
  },
  trHead: { backgroundColor: colors.fill },
  trTotal: { borderBottomWidth: 0 },
  td: {
    fontSize: 14,
    paddingVertical: 6,
    paddingHorizontal: 4,
    color: colors.black,
  },
  cell: { minWidth: 90 },
  grow: { flex: 1 },
  bold: { fontWeight: '700' },
  check: { fontSize: 13, marginTop: 8 },
  checkOk: { color: colors.success },
  checkNg: { color: colors.redSecondary },
  link: { fontSize: 15, color: colors.accentText },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
  },
}))
