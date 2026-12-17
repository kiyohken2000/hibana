// 「絵を描く」: SDXS（executorch）で、この端末の中だけで絵を描く。
// 見本は押すだけで描く（説明は Hibana が書いた英語なので、描く役のモデルだけで足りる）。
// 好きな頼みは下に畳んである。そちらは英語の説明を書く役と見張り役を必ず通してから描く。
import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { useKeepAwake } from 'expo-keep-awake'
import ScreenTemplate from '../../components/ScreenTemplate'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import ImageViewer from '../../components/ai/ImageViewer'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import { colors, themed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { SMOKE_TEST_MODEL_ID } from '../../ai/llama/models'
import { getWorker, releaseAll } from '../../ai/assistant/engines'
import { checkImageRequest } from '../../ai/assistant/guard'
import { isAscii, writeImagePrompt } from '../../ai/assistant/imagePrompt'
import { writeImageFile } from '../../utils/image'

// 見本（Hibana のために書いたもの）。label は画面の言葉、prompt は描く役に渡す英語
export const DRAW_EXAMPLES = [
  {
    key: 'lighthouse',
    prompt:
      'A lighthouse on a rocky seaside cliff at sunset, warm light, detailed painting',
  },
  {
    key: 'cabin',
    prompt:
      'A cozy wooden cabin in snowy mountains at night, glowing windows, starry sky',
  },
  {
    key: 'whale',
    prompt:
      'A giant whale swimming through a starry galaxy, dreamy, vivid colors',
  },
  {
    key: 'alley',
    prompt:
      'A narrow Japanese alley on a rainy night, neon reflections on wet stones, cinematic',
  },
  {
    key: 'cat',
    prompt:
      'A cat sleeping on a sunny windowsill with plants, soft light, watercolor',
  },
  {
    key: 'city',
    prompt:
      'A futuristic city with floating gardens and waterfalls, bright daylight, concept art',
  },
]

let nextId = 1

export default function Draw() {
  const { t } = useTranslation()
  useKeepAwake()
  const draw = useGenreModel('image-gen', 'sdxs-512-dreamshaper')
  const guard = useGenreModel('guard', 'shieldgemma-2b-q4k')
  // 英語の説明を書くのは会話のモデル（「話す」「なんでも」と連動）
  const writer = useGenreModel('text', SMOKE_TEST_MODEL_ID, { prefKey: 'chat' })
  const [items, setItems] = useState([]) // 新しいものが先頭
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [text, setText] = useState('')
  const mounted = useRef(true)

  // 画面を離れたらモデルを外す
  useEffect(
    () => () => {
      mounted.current = false
      releaseAll()
    },
    [],
  )

  const update = (id, patch) =>
    mounted.current &&
    setItems((list) =>
      list.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    )

  // 描く。request があるときは自由入力（英語の説明を書く → 見張り役 → 描く）
  const run = async ({ prompt, request }) => {
    if (busy) return
    const id = nextId++
    setBusy(true)
    setError(null)
    setItems((list) => [
      { id, request, prompt, status: null, steps: [] },
      ...list,
    ])
    const steps = []
    try {
      if (request != null) {
        if (!isAscii(request)) {
          update(id, { status: t('assistant.status.prompting') })
          const w = await getWorker('llm', writer.model)
          const r = await writeImagePrompt(w.ctx, writer.model, request)
          prompt = r.prompt
          steps.push({
            name: writer.model.displayName,
            loadMs: w.loadMs,
            ms: r.ms,
          })
          update(id, { prompt, steps: [...steps] })
        }
        update(id, { status: t('assistant.status.guarding') })
        const g = await getWorker('llm', guard.model)
        const verdict = await checkImageRequest(
          g.ctx,
          prompt === request ? request : `${request}\n${prompt}`,
        )
        steps.push({
          name: guard.model.displayName,
          loadMs: g.loadMs,
          ms: verdict.ms,
        })
        if (verdict.unsafe) {
          update(id, { status: null, blocked: true, steps: [...steps] })
          return
        }
      }
      update(id, {
        status: t('assistant.status.loading', { name: draw.model.displayName }),
        steps: [...steps],
      })
      const w = await getWorker('draw', draw.model)
      update(id, { status: t('assistant.status.drawing') })
      const t0 = Date.now()
      const buffer = await w.engine.generate(
        prompt,
        Math.floor(Math.random() * 1e6),
      )
      const uri = await writeImageFile(buffer)
      steps.push({
        name: draw.model.displayName,
        loadMs: w.loadMs,
        ms: Date.now() - t0,
      })
      update(id, { status: null, uri, model: draw.model, steps: [...steps] })
    } catch (e) {
      update(id, { status: null, failed: true })
      if (mounted.current) setError(e?.message ?? String(e))
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  const drawReady = draw.downloaded
  const customReady =
    drawReady && guard.downloaded && (isAscii(text) || writer.downloaded)
  const canRun = drawReady && !busy

  return (
    <ScreenTemplate edges={['right', 'left']}>
      <ModelPicker
        testID="draw-model"
        models={draw.models}
        model={draw.model}
        onSelect={draw.select}
        status={draw.status}
      />
      <ModelGate model={draw.model} status={draw.status} />
      <KeyboardAwareScrollView
        bottomOffset={16}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.lead}>{t('draw.lead')}</Text>

        {items.slice(0, 1).map((it, i) => (
          <View key={it.id}>
            <ReplyAvatar
              active={!it.uri && !it.blocked && !it.failed && !it.hidden}
              failed={!!it.blocked || !!it.failed}
            />
            <View style={styles.result} testID={`draw-result-${i}`}>
              {it.hidden ? (
                <ReportedNote />
              ) : it.uri ? (
                <ImageViewer
                  uri={it.uri}
                  style={styles.image}
                  savable
                  testID={i === 0 ? 'draw-image' : undefined}
                />
              ) : it.blocked ? (
                <Text style={styles.error}>{t('assistant.blocked')}</Text>
              ) : it.failed ? (
                <Text style={styles.error}>{t('draw.failed')}</Text>
              ) : (
                <View style={[styles.image, styles.placeholder]}>
                  <ActivityIndicator testID="draw-busy" color={colors.purple} />
                  {!!it.status && <Text style={styles.meta}>{it.status}</Text>}
                </View>
              )}
              {!!it.request && <Text style={styles.request}>{it.request}</Text>}
              {!!it.prompt && !it.hidden && (
                <Text style={styles.prompt}>
                  {t('assistant.prompt', { prompt: it.prompt })}
                </Text>
              )}
              {it.steps.map((s, k) => (
                <Text key={k} style={styles.meta}>
                  {t('draw.step', {
                    name: s.name,
                    load:
                      s.loadMs != null
                        ? t('draw.load', { s: (s.loadMs / 1000).toFixed(1) })
                        : '',
                    s: (s.ms / 1000).toFixed(1),
                  })}
                </Text>
              ))}
              {!!it.uri && !it.hidden && (
                <View style={styles.actions}>
                  <ReportButton
                    testID="draw-report"
                    getReport={() => ({
                      screen: 'draw',
                      kind: 'image',
                      output: it.prompt,
                      input: it.request ?? undefined,
                      model: it.model,
                    })}
                    onReported={() => update(it.id, { hidden: true })}
                  />
                </View>
              )}
            </View>
          </View>
        ))}
        {items.slice(1).some((it) => it.uri && !it.hidden) && (
          <>
            <Text style={styles.meta}>{t('draw.earlier')}</Text>
            <ScrollView horizontal contentContainerStyle={styles.thumbs}>
              {items
                .slice(1)
                .map(
                  (it) =>
                    !!it.uri &&
                    !it.hidden && (
                      <ImageViewer
                        key={it.id}
                        uri={it.uri}
                        style={styles.thumb}
                        savable
                      />
                    ),
                )}
            </ScrollView>
          </>
        )}
        {!!error && <Text style={styles.error}>⚠️ {error}</Text>}

        <Text style={styles.sectionTitle}>{t('draw.examples')}</Text>
        <View style={styles.grid}>
          {DRAW_EXAMPLES.map((ex) => (
            <Pressable
              key={ex.key}
              testID={`draw-example-${ex.key}`}
              disabled={!canRun}
              onPress={() => run({ prompt: ex.prompt })}
              style={({ pressed }) => [
                styles.card,
                !canRun && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.cardText}>{t(`draw.example.${ex.key}`)}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          testID="draw-custom-toggle"
          onPress={() => setCustomOpen((v) => !v)}
          style={styles.customToggle}
        >
          <Text style={styles.link}>
            <Ionicons name={customOpen ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('draw.custom')}
          </Text>
        </Pressable>
        {customOpen && (
          <View style={styles.box}>
            <Text style={styles.meta}>{t('draw.customNote')}</Text>
            <ModelPicker
              row
              style={styles.inBox}
              testID="draw-guard-model"
              label={t('assistant.roles.guard')}
              models={guard.models}
              model={guard.model}
              onSelect={guard.select}
              status={guard.status}
            />
            <ModelGate flush model={guard.model} status={guard.status} />
            {!isAscii(text) && (
              <>
                <ModelPicker
                  row
              style={styles.inBox}
              testID="draw-writer-model"
                  label={t('draw.writer')}
                  models={writer.models}
                  model={writer.model}
                  onSelect={writer.select}
                  status={writer.status}
                />
                <ModelGate flush model={writer.model} status={writer.status} />
              </>
            )}
            <TextInput
              testID="draw-input"
              value={text}
              onChangeText={setText}
              placeholder={t('draw.placeholder')}
              multiline
              style={styles.input}
            />
            <Pressable
              testID="draw-run"
              disabled={!customReady || busy || !text.trim()}
              onPress={() => run({ request: text.trim(), prompt: text.trim() })}
              style={[
                styles.button,
                (!customReady || busy || !text.trim()) && styles.disabled,
              ]}
            >
              <Text style={styles.buttonText}>{t('draw.run')}</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAwareScrollView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  // 白いまとまりの中の行は、まとまりの余白に合わせる
  inBox: { paddingHorizontal: 0 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  lead: { fontSize: 14, color: colors.grayPrimary, lineHeight: 20 },
  sectionTitle: { fontSize: 22, fontWeight: '700', color: colors.black, marginTop: 10 },
  result: {
    borderRadius: 22,
    backgroundColor: colors.lightGrayPurple,
    padding: 16,
    gap: 6,
  },
  image: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 14,
    backgroundColor: colors.grayFifth,
  },
  thumbs: { gap: 8 },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 8,
    backgroundColor: colors.grayFifth,
  },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: 8 },
  request: { fontSize: 14, color: colors.black },
  prompt: { fontSize: 11, color: colors.grayPrimary, fontStyle: 'italic' },
  meta: { fontSize: 12, color: colors.grayPrimary },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
  error: { color: colors.redSecondary, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    width: '48.8%',
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.graySixth,
  },
  cardText: { fontSize: 15, color: colors.black, lineHeight: 21 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.6 },
  customToggle: { paddingVertical: 8 },
  link: { fontSize: 17, color: colors.accentText },
  box: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    padding: 16,
    gap: 10,
  },
  input: { minHeight: 70, fontSize: 16, textAlignVertical: 'top' },
  button: {
    minHeight: 50,
    borderRadius: 25,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  buttonText: { color: colors.white, fontWeight: '600', fontSize: 17 },
}))
