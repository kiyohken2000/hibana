// 「なんでも」: 1 つのチャットで、話す、写真を読む、絵を描く、読み上げる、声で入力する、訳す。
// - 振り分け: 入力の種類で決まるもの（写真 → 画像を読む、声 → 文字起こし）はそのまま。文だけのときは d1 が選ぶ
// - 仕事をするモデルは 1 つずつ読み込んで入れ替える（ai/assistant/engines）
// - 返事ごとに、どのモデルが何秒で答えたかを出す
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { useHeaderHeight } from '@react-navigation/elements'
import { useTranslation } from 'react-i18next'
import { useKeepAwake } from 'expo-keep-awake'
import { Ionicons } from '@expo/vector-icons'
import { EnrichedMarkdownText } from 'react-native-enriched-markdown'
import {
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioStream,
} from 'expo-audio'
import ScreenTemplate from '../../components/ScreenTemplate'
import useClearChat from '../../components/ai/useClearChat'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ImageViewer from '../../components/ai/ImageViewer'
import { TypingIndicator } from 'react-native-chat-typing-indicator'
import { colors, themed, resolveThemed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { fmtBytes } from '../../ai/catalogView'
import {
  canRunOnDevice,
  totalBytes,
  SMOKE_TEST_MODEL_ID,
} from '../../ai/llama/models'
import { toNativePath } from '../../ai/llama'
import { startDownload } from '../../ai/modelManager'
import {
  complete,
  getRouter,
  getWorker,
  preloadRouter,
  releaseAll,
  stopWorker,
} from '../../ai/assistant/engines'
import {
  IMAGE_INTENTS,
  routeImageText,
  routeText,
  textToSpeak,
} from '../../ai/assistant/router'
import {
  TEMPLATES,
  markdownOf,
  parseJson,
  receiptCheck,
  responseFormatOf,
  templateOf,
} from '../../ai/extract/templates'
import { Asset } from 'expo-asset'
import { checkImageRequest } from '../../ai/assistant/guard'
import { isAscii, writeImagePrompt } from '../../ai/assistant/imagePrompt'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'
import { contextFor, placeNeeds, useLocationPermission } from '../../ai/place'
import {
  STT_SAMPLE_RATE,
  isIrodori,
  isWhisper,
  synthesizeAll,
  ttsLangsOf,
  voicesOf,
} from '../../ai/executorch/speech'
import { playSamples, resample, stopPlayback } from '../../utils/audio'
import { writeImageFile } from '../../utils/image'
import { pickImages } from '../../utils/pickImage'
import { MARKDOWN_STYLE, stripThinking } from './Chat'
import {
  assistantIrodoriCaption,
  chatGeneration,
  getAnswerSettings,
  withLength,
} from '../../ai/answerSettings'
import ThinkingBlock from '../../components/ai/ThinkingBlock'
import { followUpMessages, parseFollowUps } from '../../ai/assistant/followUps'
import { mergePlaces, runAgent, stripToolCalls } from '../../ai/agent/runAgent'
import { findUrl, nearbyPins } from '../../ai/agent/tools'
import PlaceMap from '../../components/ai/PlaceMap'
import { asksWeatherElsewhere, needsResearch } from '../../ai/agent/skills'
import { useWebSearchSettings } from '../../ai/agent/webSearch'
import { liveTopic } from '../../ai/agent/offline'
import { isOffline } from '../../utils/network'
import { canResearch } from '../../ai/agent/models'
import { translationRequest, translationTask } from '../../ai/translate'
import { needsTranslation, splitChain } from '../../ai/assistant/chain'
import ActionCard, { whenLine } from '../../components/ai/ActionCard'
import { ACTION_TOOLS, actionSystem, buildAction, needsAction } from '../../ai/actions/actions'
import { PermissionError, addEvent, addReminder, cancelTimer, listEvents, startTimer } from '../../ai/actions/device'

// 役割ごとのジャンルと既定のモデル（シミュレーターでも動く小さいもの）
const ROLES = {
  // d1 2B は松のセット（8 GB 以上）だけに入る。落としていなければ、落としてある d1-omni 600M を使う（useGenreModel）
  router: { genres: 'decide', defaultId: 'd1-2b-q4km' },
  // prefKey: ほかの画面と同じモデルを使う（どちらで選び直しても、もう一方も変わる）。
  // 会話は「話す」「調べもの」「絵を描く」、翻訳は「訳す」と。読み上げ、文字起こし、画像を読む、絵を描くはジャンルが同じなので元から連動
  chat: { genres: ['text', 'vlm'], defaultId: SMOKE_TEST_MODEL_ID, prefKey: 'chat' },
  // 訳す役。「訳す」画面と同じく、翻訳だけのモデル（Hy-MT、PLaMo）かふつうの文章のモデル。
  // 落としていなければ「話す」のモデルが頼みの文ごと訳す
  translate: { genres: ['translate', 'text'], defaultId: 'hy-mt3-1.8b-q4km', prefKey: 'translate' },
  vision: { genres: 'vlm', defaultId: 'lfm2.5-vl-450m-q4km' },
  draw: { genres: 'image-gen', defaultId: 'sdxs-512-dreamshaper' },
  // 絵を描く前に必ず通す見張り役。絵を描くとセットで使う
  guard: { genres: 'guard', defaultId: 'shieldgemma-2b-q4k' },
  speak: { genres: 'tts', defaultId: 'supertonic' },
  listen: { genres: 'stt', defaultId: 'whisper-tiny' },
}
const ROLE_KEYS = Object.keys(ROLES)
// 役割ごとのモデル（フックの数を固定するため、画面の中で 1 つずつ呼ぶ）
const useRole = (key) =>
  useGenreModel(ROLES[key].genres, ROLES[key].defaultId, {
    prefKey: ROLES[key].prefKey,
  })
// 絵を描く役と見張り役はなくても画面は使える（梅のセットや 4GB の端末には入らない）。
// ないときは「絵を描く」を振り分けの選択肢と見本から外す
const OPTIONAL_ROLES = ['draw', 'guard']
// 無ければほかの役が代わりにやる役。「まとめて落とす」には入れず、一覧から選んで落とす
const FALLBACK_ROLES = ['translate']
const CORE_ROLES = ROLE_KEYS.filter(
  (k) => !OPTIONAL_ROLES.includes(k) && !FALLBACK_ROLES.includes(k),
)

const hasKana = (s) => /[぀-ヿ]/.test(s)
const fmtSec = (ms) =>
  ms == null
    ? ''
    : ms >= 1000
    ? `${(ms / 1000).toFixed(1)} s`
    : `${Math.round(ms)} ms`

function KeepAwake() {
  useKeepAwake()
  return null
}

const concat = (parts) => {
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0))
  let at = 0
  parts.forEach((p) => {
    out.set(p, at)
    at += p.length
  })
  return out
}

const usedNetwork = (s) =>
  s.network || ['place', 'placeWeather', 'placeNearby'].includes(s.step)

// 返事の下に出す「どのモデルが、何秒で」
function Trace({ trace, t }) {
  if (!trace?.length) return null
  return (
    <View style={styles.trace}>
      {trace.map((s, i) => (
        <Text key={i} style={styles.traceText} numberOfLines={2}>
          {/* ネットを使った仕事には地球の印を付ける */}
          {usedNetwork(s) && <Ionicons name="globe-outline" size={12} />}
          {usedNetwork(s) && ' '}
          {t(`assistant.steps.${s.step}`, s)}
          {s.loadMs != null
            ? ` · ${t('assistant.loaded', { time: fmtSec(s.loadMs) })}`
            : ''}
          {s.ms != null ? ` · ${fmtSec(s.ms)}` : ''}
        </Text>
      ))}
    </View>
  )
}

function Bubble({ msg, t, onSpeak, onReplay, onStopPlay, playing, busy, report, action }) {
  const mine = msg.role === 'user'
  if (msg.hidden) {
    return (
      <View style={[styles.bubble, styles.theirs]}>
        <ReportedNote />
      </View>
    )
  }
  return (
    <View
      style={[styles.bubble, mine ? styles.mine : styles.theirs]}
      testID={mine ? undefined : 'assistant-reply'}
    >
      {msg.pending && !msg.text && !msg.image && (
        <View style={styles.pendingRow}>
          <View testID="assistant-busy">
            <TypingIndicator
              dotColor={colors.grayPrimary}
              dotRadius={3.5}
              dotMargin={3}
              style={styles.typing}
            />
          </View>
          {!!msg.status && (
            <Text style={styles.status}>
              {msg.network && <Ionicons name="globe-outline" size={13} />}
              {msg.network && ' '}
              {msg.status}
            </Text>
          )}
        </View>
      )}
      {!!msg.image && (
        <ImageViewer
          uri={msg.image.uri}
          style={msg.drawn ? styles.drawn : styles.bubbleImage}
          savable={!!msg.drawn}
          testID={msg.drawn ? 'assistant-drawn' : undefined}
        />
      )}
      {!!msg.voice && (
        <Text style={[styles.badge, mine && styles.mineText]}>
          <Ionicons name="mic" size={12} /> {t('assistant.fromVoice')}
        </Text>
      )}
      {!!msg.spoken && (
        <Text style={styles.badge}>
          <Ionicons name="volume-high" size={12} /> {t('assistant.spoken')}
        </Text>
      )}
      {!mine && (
        <ThinkingBlock
          text={msg.reasoning}
          live={!!msg.pending && !msg.text}
          testID="assistant-reasoning"
        />
      )}
      {!!msg.text &&
        (mine ? (
          <Text style={[styles.bubbleText, styles.mineText]} selectable>
            {msg.text}
          </Text>
        ) : (
          <EnrichedMarkdownText
            markdown={msg.text}
            markdownStyle={resolveThemed(MARKDOWN_STYLE)}
            // 読み取りの結果は表を出すので GitHub 形式で描く
            flavor={msg.extracted ? 'github' : undefined}
          />
        ))}
      {!!msg.action && action && (
        <ActionCard
          action={msg.action}
          state={msg.actionState}
          error={msg.actionError}
          endsAt={msg.endsAt}
          t={t}
          lang={action.lang}
          busy={busy}
          onConfirm={() => action.confirm(msg)}
          onCancel={() => action.cancel(msg)}
          onStop={() => action.stop(msg)}
          onTimerEnd={() => action.end(msg)}
        />
      )}
      {msg.offline && (
        <Text style={styles.unsupported} testID="assistant-offline">
          <Ionicons name="cloud-offline-outline" size={13} /> {t('research.offlineAnswer')}
        </Text>
      )}
      {!!msg.unsupported?.length && (
        <Text style={styles.unsupported} testID="assistant-unsupported">
          {t('research.unsupported', { list: msg.unsupported.slice(0, 5).join(', ') })}
        </Text>
      )}
      {!!msg.wrongSums?.length && (
        <Text style={styles.unsupported} testID="assistant-wrong-sum">
          {t('research.wrongSum', {
            list: msg.wrongSums.map((x) => `${x.text} = ${x.right}`).join(', '),
          })}
        </Text>
      )}
      {!!msg.sources?.length && (
        <View style={styles.sources} testID="assistant-sources">
          {msg.sources.map((s) => (
            <Pressable key={s.url} onPress={() => Linking.openURL(s.url)}>
              <Text style={styles.sourceLink} numberOfLines={1}>
                <Ionicons name="globe-outline" size={13} /> {s.title}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!msg.places && !msg.pending && <PlaceMap places={msg.places} t={t} />}
      {!!msg.prompt && (
        <Text style={styles.prompt}>
          {t('assistant.prompt', { prompt: msg.prompt })}
        </Text>
      )}
      {!!msg.error && <Text style={styles.error}>⚠️ {msg.error}</Text>}
      {!mine && <Trace trace={msg.trace} t={t} />}
      {!mine && !msg.pending && (!!msg.text || !!msg.image) && (
        <View style={styles.replyActions}>
          {!!msg.text && <CopyButton testID="assistant-copy" text={msg.text} />}
          {!!report && <ReportButton testID="assistant-report" {...report} />}
          {playing ? (
            <Pressable
              testID="assistant-stop-voice"
              onPress={onStopPlay}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('speak.stopVoice')}
            >
              <Ionicons name="stop-circle-outline" size={20} color={colors.purple} />
            </Pressable>
          ) : msg.making ? (
            <ActivityIndicator size="small" color={colors.purple} testID="assistant-making-voice" />
          ) : !!onReplay ? (
            <Pressable
              testID="assistant-replay"
              onPress={onReplay}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('speak.replay')}
            >
              <Ionicons name="play-outline" size={18} color={colors.purple} />
            </Pressable>
          ) : !!msg.text && !msg.spoken ? (
            <Pressable
              testID="assistant-speak"
              onPress={() => onSpeak(msg.id, msg.text)}
              disabled={busy}
              hitSlop={8}
            >
              <Ionicons
                name="volume-medium-outline"
                size={18}
                color={busy ? colors.grayThird : colors.purple}
              />
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  )
}

// 使うモデルの一覧。足りないものはまとめて落とせる
function RolePanel({ roles, t, open, onToggle }) {
  const { height } = useWindowDimensions()
  const missing = ROLE_KEYS.filter(
    (k) =>
      !FALLBACK_ROLES.includes(k) &&
      !roles[k].downloaded &&
      roles[k].model &&
      (!OPTIONAL_ROLES.includes(k) || canRunOnDevice(roles[k].model).ok),
  )
  const missingBytes = missing.reduce(
    (s, k) => s + totalBytes(roles[k].model),
    0,
  )
  const active = ROLE_KEYS.filter(
    (k) => roles[k].status?.state === 'downloading',
  )
  const downloading = active.length > 0
  // 落としている途中のものをまとめた進み具合
  const doneBytes = active.reduce(
    (s, k) => s + (roles[k].status?.downloadedBytes ?? 0),
    0,
  )
  const allBytes = active.reduce(
    (s, k) =>
      s + (roles[k].status?.expectedBytes ?? totalBytes(roles[k].model)),
    0,
  )
  const progress = allBytes > 0 ? Math.min(1, doneBytes / allBytes) : 0
  return (
    <View style={styles.panel}>
      <Pressable
        testID="assistant-models-toggle"
        onPress={onToggle}
        style={styles.panelHeader}
      >
        <Text style={styles.panelTitle} maxFontSizeMultiplier={2}>
          <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={14} /> {t('assistant.models')}
        </Text>
        <Text style={styles.panelState} maxFontSizeMultiplier={1.5}>
          {downloading
            ? t('assistant.downloadingPct', { pct: Math.round(progress * 100) })
            : missing.length === 0
            ? t('assistant.allReady')
            : t('assistant.missing', { count: missing.length })}
        </Text>
      </Pressable>
      {downloading && (
        <View style={styles.progressWrap} testID="assistant-download-progress">
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progress * 100}%` }]} />
          </View>
          <Text style={styles.progressText} maxFontSizeMultiplier={1.5}>
            {t('assistant.downloading', {
              names: active.map((k) => roles[k].model.displayName).join('、'),
              done: fmtBytes(doneBytes),
              total: fmtBytes(allBytes),
            })}
          </Text>
        </View>
      )}
      {open && (
        // 小さい画面や大きい文字でも、会話と入力欄の場所を残す
        <ScrollView style={{ maxHeight: height * 0.62 }} nestedScrollEnabled>
          {ROLE_KEYS.map((k) => (
            <ModelPicker
              key={k}
              row
              style={styles.roleRow}
              testID={`assistant-model-${k}`}
              label={t(`assistant.roles.${k}`)}
              models={roles[k].models}
              model={roles[k].model}
              onSelect={roles[k].select}
              status={roles[k].status}
            />
          ))}
          {missing.length > 0 && !downloading && (
            <Text style={styles.wifiHint}>{t('common.wifiHint')}</Text>
          )}
          {missing.length > 0 && (
            <Pressable
              testID="assistant-download-all"
              disabled={downloading}
              onPress={() =>
                missing.forEach((k) => startDownload(roles[k].model))
              }
              style={[styles.downloadAll, downloading && styles.disabled]}
            >
              <Text style={styles.downloadAllText}>
                {downloading
                  ? t('assistant.downloadingPct', {
                      pct: Math.round(progress * 100),
                    })
                  : t('assistant.downloadAll', {
                      count: missing.length,
                      size: fmtBytes(missingBytes),
                    })}
              </Text>
            </Pressable>
          )}
        </ScrollView>
      )}
    </View>
  )
}

export default function Assistant() {
  const locationOk = useLocationPermission().status === 'granted'
  const { t, i18n } = useTranslation()
  const headerHeight = useHeaderHeight()
  // 役割ごとのモデル（フックの数を固定するため 1 つずつ呼ぶ）
  const roles = {
    router: useRole('router'),
    chat: useRole('chat'),
    translate: useRole('translate'),
    vision: useRole('vision'),
    draw: useRole('draw'),
    guard: useRole('guard'),
    speak: useRole('speak'),
    listen: useRole('listen'),
  }
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [image, setImage] = useState(null)
  const [picking, setPicking] = useState(false) // 選んだ写真を読み込んでいるあいだ
  const [busy, setBusy] = useState(false)
  const [recording, setRecording] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  // 次に送りそうなメッセージの候補。押すとそのまま送り、長押しで入力欄に入れる
  const [suggestions, setSuggestions] = useState([])
  const [suggesting, setSuggesting] = useState(false)
  const lastWorkRef = useRef(null)
  const lastIntentRef = useRef(null)
  const lastExchangeRef = useRef(null)
  const stoppedRef = useRef(false)
  const listRef = useRef(null)
  // 答えのあとにボタンの行や次の候補が足されると、下が隠れる。描き終わってからもう一度いちばん下へ
  useEffect(() => {
    if (busy) return undefined
    const id = setTimeout(
      () => listRef.current?.scrollToEnd({ animated: true }),
      200,
    )
    return () => clearTimeout(id)
  }, [busy, suggestions.length])
  // 読み上げた声（メッセージの id ごと）。もう一度聞くために取っておく
  const spokenAudioRef = useRef({})
  // いま鳴っている声のメッセージ。その吹き出しには止めるボタンを出す
  const [playingId, setPlayingId] = useState(null)
  const playVoice = (id) => {
    const a = spokenAudioRef.current[id]
    if (!a) return Promise.resolve()
    setPlayingId(id)
    return playSamples(a.audio, a.sampleRate, {
      onEnd: () => setPlayingId((p) => (p === id ? null : p)),
    }).catch(() => setPlayingId(null))
  }
  const messagesRef = useRef([])
  messagesRef.current = messages

  // 右上のボタンで会話を消す（前の話の続きとして読んでいたものも忘れる）
  const clearChat = useCallback(() => {
    stopPlayback()
    setMessages([])
    setImage(null)
    setSuggestions([])
    lastWorkRef.current = null
    lastIntentRef.current = null
    lastExchangeRef.current = null
    spokenAudioRef.current = {}
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useClearChat({ enabled: messages.length > 0 && !busy && !recording, onClear: clearChat })

  const allReady = CORE_ROLES.every((k) => roles[k].downloaded)
  const canDraw = OPTIONAL_ROLES.every((k) => roles[k].downloaded)
  // 会話のモデルが道具を呼んで何周も考えられるときだけ、調べものの見本を出す
  const canResearchNow = canResearch(roles.chat.model) && roles.chat.downloaded
  // 足りないモデルがあるときは、最初から一覧を開いておく
  useEffect(() => {
    if (
      CORE_ROLES.some(
        (k) =>
          roles[k].status &&
          roles[k].status.state !== 'downloaded' &&
          roles[k].status.state !== 'unknown',
      )
    )
      setPanelOpen(true)
  }, [roles.router.status?.state, roles.listen.status?.state]) // eslint-disable-line react-hooks/exhaustive-deps

  // 画面を離れたら全部外す
  useEffect(
    () => () => {
      stopPlayback()
      releaseAll()
    },
    [],
  )

  // マイク
  const partsRef = useRef([])
  const rateRef = useRef(STT_SAMPLE_RATE)
  const { stream } = useAudioStream({
    sampleRate: STT_SAMPLE_RATE,
    channels: 1,
    encoding: 'float32',
    onBuffer: (buf) => {
      rateRef.current = buf.sampleRate
      partsRef.current.push(new Float32Array(buf.data.slice(0)))
    },
  })

  const update = (id, patch) =>
    setMessages((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) }
          : m,
      ),
    )
  const addStep = (id, step) =>
    update(id, (m) => ({ trace: [...(m.trace ?? []), step] }))

  // 直前の返事（「今の答えを読み上げて／訳して」に使う）。
  // 読み上げは、読み上げただけの返事を飛ばす（同じ声をもう一度作らない）。翻訳はそれも訳す
  const lastReplyText = ({ spoken = false } = {}) =>
    [...messagesRef.current]
      .reverse()
      .find(
        (m) =>
          m.role === 'assistant' && !m.hidden && m.text && (spoken || !m.spoken),
      )?.text

  const need = (key) => {
    const r = roles[key]
    if (!r.model || !r.downloaded)
      throw new Error(
        t('assistant.needModel', { role: t(`assistant.roles.${key}`) }),
      )
    return r.model
  }

  // 仕事ごとの処理。id は返事の吹き出し
  // styled: 設定の「答え方」（長さ、考えるか、傾向）を使う。翻訳のように形が決まっている仕事では使わない
  const doChat = async (id, history, system, { styled = true } = {}) => {
    const model = need('chat')
    update(id, {
      status: t('assistant.status.loading', { name: model.displayName }),
    })
    const w = await getWorker('llm', model)
    update(id, { status: t('assistant.status.thinking'), network: false })
    const msgs = history.map((m) => ({ role: m.role, content: m.text }))
    const answer = getAnswerSettings()
    const prompt = styled ? withLength(system, answer) : system
    if (prompt) msgs.unshift({ role: 'system', content: prompt })
    const r = await complete(w.ctx, model, msgs, {
      generation: styled ? chatGeneration({}, answer) : undefined,
      onToken: (s, reasoning) =>
        update(id, { text: stripThinking(s), reasoning: reasoning || undefined }),
    })
    update(id, {
      text:
        stripThinking(r.text) ||
        (r.reasoning ? t('thinking.cutOff') : ''),
      reasoning: r.reasoning || undefined,
    })
    lastWorkRef.current = { model, ctx: w.ctx }
    update(id, { model })
    addStep(id, {
      step: 'chat',
      name: model.displayName,
      loadMs: w.loadMs,
      ms: r.ms,
    })
  }

  // 翻訳だけのモデルで訳す。頼みの文は渡さず、本文だけ（src/ai/translate.js）
  const doTranslate = async (id, { text, target }) => {
    const model = need('translate')
    update(id, {
      status: t('assistant.status.loading', { name: model.displayName }),
    })
    const w = await getWorker('llm', model)
    update(id, { status: t('assistant.status.thinking'), network: false })
    const { messages: msgs, options } = translationRequest(model, text, target)
    const r = await complete(w.ctx, model, msgs, {
      chatTemplateKwargs: options.chatTemplateKwargs,
      onToken: (s) => update(id, { text: stripThinking(s) }),
    })
    update(id, { text: stripThinking(r.text).trim(), model })
    addStep(id, {
      step: 'translate',
      name: model.displayName,
      lang: t(`translate.lang.${target.code}`),
      loadMs: w.loadMs,
      ms: r.ms,
    })
  }

  // 調べもの: 会話のモデルに Wikipedia と計算の道具を持たせて、答えが出るまで回す
  // スマホ操作。モデルには操作の種類と件名だけを選ばせ、日時はアプリが文から読む（src/ai/actions）。
  // 予定・リマインダー・タイマーは確かめカードを出し、押されてから実行する。予定を見るのは読むだけなので、そのまま出す
  const doAction = async (id, said) => {
    const model = need('chat')
    update(id, {
      status: t('assistant.status.loading', { name: model.displayName }),
    })
    const w = await getWorker('llm', model)
    update(id, { status: t('assistant.status.thinking'), network: false })
    const now = new Date()
    const r = await complete(
      w.ctx,
      model,
      [
        { role: 'system', content: actionSystem(now) },
        { role: 'user', content: said },
      ],
      { tools: ACTION_TOOLS, maxNewTokens: 160, generation: { enableThinking: false, temperature: 0 } },
    )
    const action = buildAction(r, said, now)
    addStep(id, {
      step: 'action',
      name: model.displayName,
      what: t(`action.kinds.${action?.kind ?? 'none'}`),
      ms: r.ms,
    })
    if (!action) {
      update(id, { text: t('action.notUnderstood') })
      return
    }
    if (action.kind === 'agenda') {
      try {
        const events = await listEvents(action.from, action.to)
        update(id, { text: agendaText(action, events) })
      } catch (e) {
        update(id, { text: permissionText(e) })
      }
      return
    }
    update(id, {
      text: t(`action.ask.${action.kind}`),
      action,
      actionState: 'ask',
    })
  }

  const actionLang = i18n.language?.startsWith('ja') ? 'ja' : 'en'
  const permissionText = (e) =>
    e instanceof PermissionError ? t(`action.denied.${e.what}`) : t('action.failed', { error: e?.message ?? String(e) })

  // 予定の一覧の文（Markdown）
  const agendaText = (action, events) => {
    const days = Math.round((action.to - action.from) / 86400000)
    const range =
      days <= 1
        ? whenLine({ kind: 'reminder', due: action.from }, t, actionLang).split(' ')[0]
        : `${whenLine({ kind: 'reminder', due: action.from }, t, actionLang).split(' ')[0]}〜${whenLine({ kind: 'reminder', due: new Date(action.to - 1) }, t, actionLang).split(' ')[0]}`
    if (!events.length) return t('action.agendaEmpty', { range })
    const lines = events.slice(0, 30).map((e) => {
      const [day, time] = whenLine({ kind: 'reminder', due: e.start }, t, actionLang).split(' ')
      return `- ${days > 1 ? `${day} ` : ''}${e.allDay ? t('action.allDay') : time} ${e.title}`
    })
    return `${t('action.agendaTitle', { range, count: events.length })}\n\n${lines.join('\n')}`
  }

  const timerIdsRef = useRef({})
  const actionHandlers = {
    lang: actionLang,
    confirm: async (msg) => {
      const a = msg.action
      update(msg.id, { actionState: 'working' })
      try {
        if (a.kind === 'event') await addEvent(a)
        else if (a.kind === 'reminder') await addReminder(a)
        else if (a.kind === 'timer') {
          const endsAt = Date.now() + a.seconds * 1000
          update(msg.id, { actionState: 'running', endsAt })
          timerIdsRef.current[msg.id] = await startTimer({
            seconds: a.seconds,
            title: t('action.timerDoneTitle'),
            body: t('action.timerDoneBody', { time: whenLine(a, t, actionLang) }),
          })
          return
        }
        update(msg.id, { actionState: 'done' })
      } catch (e) {
        update(msg.id, { actionState: 'failed', actionError: permissionText(e) })
      }
    },
    cancel: (msg) => update(msg.id, { actionState: 'cancelled' }),
    stop: (msg) => {
      cancelTimer(timerIdsRef.current[msg.id])
      delete timerIdsRef.current[msg.id]
      update(msg.id, { actionState: 'cancelled' })
    },
    end: (msg) => {
      delete timerIdsRef.current[msg.id]
      update(msg.id, { actionState: 'done' })
    },
  }

  // 吹き出しのいまの中身（update の直後でも最新を読む）
  const readMessage = (id) =>
    new Promise((resolve) =>
      setMessages((prev) => {
        resolve(prev.find((m) => m.id === id))
        return prev
      }),
    )

  // 本題の答えのあとの手順（訳す → 読み上げる）。同じ吹き出しの中で続ける
  const runChain = async (id, chain) => {
    const msg = await readMessage(id)
    let text = msg?.text
    if (!text || msg.error) return
    if (chain.translateTo && needsTranslation(text, chain.translateTo)) {
      const target = chain.translateTo
      // 訳す役のモデルが無ければ、話すモデルに訳させる（翻訳の頼みと同じ）
      if (roles.translate.model && roles.translate.downloaded) await doTranslate(id, { text, target })
      else
        await doChat(
          id,
          [{ role: 'user', text }],
          `You are a translator. Translate the text the user gives into ${target.name}. Output only the translation.`,
          { styled: false },
        )
      text = (await readMessage(id))?.text
    }
    if (chain.speak && text && !stoppedRef.current) {
      update(id, { making: true, status: t('assistant.status.speaking') })
      try {
        await doSpeak(id, text, { inPlace: true })
      } finally {
        update(id, { making: false })
      }
    }
  }

  const doResearch = async (id, question, context) => {
    const model = need('chat')
    update(id, {
      status: t('assistant.status.loading', { name: model.displayName }),
    })
    const w = await getWorker('llm', model)
    update(id, { status: t('assistant.status.thinking'), network: false })
    const shown = new Set()
    const res = await runAgent({
      question,
      context,
      lang: hasKana(question) ? 'ja' : 'en',
      complete: (messages, opts = {}) =>
        complete(w.ctx, model, messages, { maxNewTokens: 512, ...opts }),
      isStopped: () => stoppedRef.current,
      onUpdate: (steps) => {
        steps.forEach((s, i) => {
          if (s.kind !== 'tool') return
          if (s.running) {
            update(id, {
              network: s.network,
              status: `${t(
                `research.tools.${s.name}`,
                { defaultValue: s.name },
              )}…`,
            })
          } else if (!shown.has(i)) {
            shown.add(i)
            const arg = Object.values(s.args ?? {})
              .map(String)
              .join(', ')
            addStep(id, {
              step: 'tool',
              network: s.network,
              tool: t(`research.tools.${s.name}`, { defaultValue: s.name }),
              arg: arg.length > 40 ? `${arg.slice(0, 40)}…` : arg,
            })
            update(id, { status: t('assistant.status.thinking'), network: false })
          }
        })
      },
    })
    // 計測用（調べもの画面と同じ形）
    if (__DEV__) {
      console.log(
        '[agent-stats]',
        JSON.stringify({ screen: 'assistant', model: model.id, question, offline: res.offline, live: res.live, ...res.stats, answer: res.answer, unsupported: res.unsupported }),
      )
    }
    if (res.stopped) {
      update(id, { text: t('research.stopped') })
      return
    }
    if (res.live) {
      update(id, { text: t(`research.offlineLive.${res.live}`) })
      return
    }
    const answer = stripToolCalls(res.answer ?? '') || t('research.noAnswer')
    // 近くの名所のリンクを先に入れていれば、残して足す
    update(id, (m) => ({
      text: answer,
      offline: !!res.offline,
      unsupported: res.unsupported,
      // 地図（天気を調べた地点、近くの名所）。先に現在地の名所を入れていれば、まとめる
      places: res.places ? mergePlaces(m.places, res.places) : m.places,
      wrongSums: res.wrongSums,
      sources: [
        ...(m.sources ?? []),
        ...res.sources.filter(
          (x) => !(m.sources ?? []).some((y) => y.url === x.url),
        ),
      ],
      model,
    }))
    // 答えはここで初めて画面に入るので、候補づくりには文を直接渡す（messagesRef はまだ古い）
    lastWorkRef.current = { model, ctx: w.ctx, reply: answer }
    addStep(id, {
      step: 'research',
      name: model.displayName,
      calls: res.stats.calls,
      loadMs: w.loadMs,
      ms: res.stats.ms,
    })
  }

  const doVision = async (id, text, img) => {
    const model = need('vision')
    update(id, {
      status: t('assistant.status.loading', { name: model.displayName }),
    })
    const w = await getWorker('llm', model)
    update(id, { status: t('assistant.status.looking') })
    const content = [
      { type: 'image_url', image_url: { url: toNativePath(img.uri) } },
      { type: 'text', text: text || t('chat.describeImage') },
    ]
    const r = await complete(w.ctx, model, [{ role: 'user', content }], {
      onToken: (s) => update(id, { text: stripThinking(s) }),
    })
    update(id, { text: stripThinking(r.text) })
    lastWorkRef.current = { model, ctx: w.ctx }
    update(id, { model })
    addStep(id, {
      step: 'vision',
      name: model.displayName,
      loadMs: w.loadMs,
      ms: r.ms,
    })
  }

  // 読み取り: 「読み取り」画面と同じ型で、写真から決まった形の JSON を作り、表にして見せる
  const doExtract = async (id, img, kind) => {
    const model = need('vision')
    update(id, {
      status: t('assistant.status.loading', { name: model.displayName }),
    })
    const w = await getWorker('llm', model)
    update(id, { status: t('assistant.status.extracting') })
    const content = [
      { type: 'image_url', image_url: { url: toNativePath(img.uri) } },
      { type: 'text', text: t(`extract.prompts.${kind}`) },
    ]
    const r = await complete(w.ctx, model, [{ role: 'user', content }], {
      maxNewTokens: 768,
      responseFormat: responseFormatOf(templateOf(kind)),
    })
    const raw = stripThinking(r.text).trim()
    const data = parseJson(raw)
    if (!data) throw new Error(t('extract.badJson'))
    const labels = t('extract.fields', { returnObjects: true })
    const lines = [markdownOf(kind, data, labels)]
    if (kind === 'receipt') {
      const check = receiptCheck(data)
      lines.push(
        '',
        check.ok
          ? `✅ ${t('assistant.extractCheckOk')}`
          : `⚠️ ${t('assistant.extractCheckNg', {
              sum: check.sum.toLocaleString('ja-JP'),
            })}`,
      )
    }
    // JSON は吹き出しでは読みにくいので出さない（「読み取り」画面で見られる）
    update(id, { text: lines.join('\n'), extracted: kind, model })
    addStep(id, {
      step: 'extract',
      name: model.displayName,
      kind: t(`extract.kinds.${kind}`),
      loadMs: w.loadMs,
      ms: r.ms,
    })
  }

  const doDraw = async (id, text) => {
    let prompt = text
    // 画像生成は英語の説明が一番よく効く。英語でなければ、先に文章のモデルに英語の説明を書かせる
    if (!isAscii(text)) {
      const chatModel = need('chat')
      update(id, { status: t('assistant.status.prompting') })
      const w = await getWorker('llm', chatModel)
      const r = await writeImagePrompt(w.ctx, chatModel, text)
      prompt = r.prompt
      addStep(id, {
        step: 'prompt',
        name: chatModel.displayName,
        loadMs: w.loadMs,
        ms: r.ms,
      })
    }
    // 見張り役: 元の頼みと英語の説明の両方を確かめる。だめなら描かない
    const guardModel = need('guard')
    update(id, {
      status: t('assistant.status.loading', { name: guardModel.displayName }),
      prompt,
    })
    const g = await getWorker('llm', guardModel)
    update(id, { status: t('assistant.status.guarding') })
    const verdict = await checkImageRequest(
      g.ctx,
      prompt === text ? text : `${text}\n${prompt}`,
    )
    addStep(id, {
      step: verdict.unsafe ? 'guardBlocked' : 'guardOk',
      name: guardModel.displayName,
      pct: Math.round(verdict.pYes * 100),
      loadMs: g.loadMs,
      ms: verdict.ms,
    })
    if (verdict.unsafe) {
      update(id, { text: t('assistant.blocked') })
      return
    }
    const model = need('draw')
    update(id, {
      status: t('assistant.status.loading', { name: model.displayName }),
      prompt,
    })
    const w = await getWorker('draw', model)
    update(id, { status: t('assistant.status.drawing') })
    const t0 = Date.now()
    const buffer = await w.engine.generate(
      prompt,
      Math.floor(Math.random() * 1e6),
    )
    const uri = await writeImageFile(buffer)
    update(id, { image: { uri }, drawn: true, model })
    addStep(id, {
      step: 'draw',
      name: model.displayName,
      loadMs: w.loadMs,
      ms: Date.now() - t0,
    })
  }

  // inPlace: 今ある返事に声を足す（文は書き換えず、吹き出しも増やさない）
  const doSpeak = async (id, text, { inPlace = false } = {}) => {
    const model = need('speak')
    if (!inPlace)
      update(id, {
        status: t('assistant.status.loading', { name: model.displayName }),
      })
    const w = await getWorker('tts', model)
    if (!inPlace) update(id, { status: t('assistant.status.speaking') })
    const langs = ttsLangsOf(model)
    const lang =
      hasKana(text) && langs.includes('ja')
        ? 'ja'
        : langs.includes('en')
        ? 'en'
        : langs[0]
    const r = await synthesizeAll(w.engine, model, text, {
      // irodori は声の一覧がなく、設定の「なんでもで読み上げる声」の説明を渡す
      voice: isIrodori(model) ? assistantIrodoriCaption() : voicesOf(model)[0],
      lang,
    })
    spokenAudioRef.current[id] = { audio: r.audio, sampleRate: r.sampleRate }
    if (!inPlace) update(id, { text, spoken: true, model })
    addStep(id, {
      step: 'speak',
      name: model.displayName,
      loadMs: w.loadMs,
      ms: r.ms,
      seconds: r.seconds.toFixed(1),
    })
    if (stoppedRef.current) return
    await playVoice(id)
  }

  // 天気や近くのことを聞かれたときだけ、現在地（と天気）を調べる。取れなくても会話は続ける
  const hereFor = async (id, said) => {
    const c = await contextFor(said, {
      lang: hasKana(said) ? 'ja' : 'en',
      nearby: true,
    })
    if (!c) return null
    if (c.error) {
      addStep(id, { step: c.off ? 'placeOff' : 'placeFailed' })
      return c
    }
    const area = c.here.area ?? t('place.unknownArea')
    addStep(id, { step: c.weather ? 'placeWeather' : 'place', area })
    if (c.nearby) addStep(id, { step: 'placeNearby', count: c.nearby.length })
    // 名所はリンクとして返事の下に出す（調べものの出典と同じ形）
    if (c.nearby?.length)
      update(id, {
        sources: c.nearby
          .slice(0, 5)
          .map((p) => ({ title: p.title, url: p.url })),
        places: nearbyPins(c.here, c.nearby),
      })
    return c
  }

  // 1 つのメッセージを処理する
  const handle = async ({ text, img, audio }) => {
    setBusy(true)
    stoppedRef.current = false
    const userId = `u${Date.now()}`
    const replyId = `a${Date.now()}`
    setMessages((prev) => [
      ...prev,
      {
        id: userId,
        role: 'user',
        text: audio ? '…' : text,
        image: img,
        voice: !!audio,
      },
      { id: replyId, role: 'assistant', pending: true, trace: [] },
    ])
    try {
      let said = text
      // 声 → 文字
      if (audio) {
        const model = need('listen')
        update(replyId, {
          status: t('assistant.status.loading', { name: model.displayName }),
        })
        const w = await getWorker('stt', model)
        update(replyId, { status: t('assistant.status.listening') })
        const t0 = Date.now()
        said = (
          await w.engine.transcribe(
            audio,
            isWhisper(model) ? { language: t('assistant.sttLang') } : undefined,
          )
        ).trim()
        update(userId, { text: said || '…' })
        addStep(replyId, {
          step: 'listen',
          name: model.displayName,
          loadMs: w.loadMs,
          ms: Date.now() - t0,
        })
        if (!said) throw new Error(t('assistant.heardNothing'))
      }

      // 機能をつなぐ: 「〜を英語で教えて」「〜をまとめて読み上げて」は、本題だけを振り分けて答え、
      // そのあと訳す・読み上げる（src/ai/assistant/chain.js）
      const chain = splitChain(said, { hasImage: !!img, hasUrl: !!findUrl(said) })
      const ask = chain?.core ?? said
      if (chain) {
        addStep(replyId, {
          step: 'chain',
          plan: [
            chain.translateTo && t('assistant.chainTranslate', { lang: t(`translate.lang.${chain.translateTo.code}`) }),
            chain.speak && t('assistant.chainSpeak'),
          ]
            .filter(Boolean)
            .join(' → '),
        })
      }

      // 通信がないと分からない質問は、モデルに推測させずにそう答える
      const live = !img && liveTopic(ask)
      if (live && (await isOffline())) {
        update(replyId, { text: t(`research.offlineLive.${live}`) })
        lastIntentRef.current = null
        return
      }

      // 振り分け
      let intent = 'vision'
      if (img && !ask?.trim()) {
        addStep(replyId, { step: 'routeImage' })
      } else if (img) {
        // 写真と文: ふつうに読むか、レシートや名刺などとして読み取るか
        const routerModel = need('router')
        update(replyId, { status: t('assistant.status.routing') })
        const r = await getRouter(routerModel)
        const route = await routeImageText(r.ctx, ask)
        intent = route.intent
        addStep(replyId, {
          step: 'route',
          name: routerModel.displayName,
          intent: t(`assistant.intents.${intent}`),
          pct: Math.round(route.confidence * 100),
          loadMs: r.loadMs,
          ms: route.ms,
        })
      } else if (needsAction(ask) && canResearch(roles.chat.model) && roles.chat.downloaded) {
        // 予定、リマインダー、タイマーの言い方なら、振り分けずにスマホ操作へ
        intent = 'action'
      } else if (
        (findUrl(ask) || needsResearch(ask)) &&
        canResearch(roles.chat.model) &&
        roles.chat.downloaded
      ) {
        // URL が書いてあれば、振り分けずにそのページを読みに行く。
        // 為替・言葉の意味・本・論文のように道具が要る質問も、振り分けずに調べものへ（skills.js）
        intent = 'research'
      } else {
        const routerModel = need('router')
        update(replyId, { status: t('assistant.status.routing') })
        const r = await getRouter(routerModel)
        const route = await routeText(r.ctx, ask, {
          research: canResearch(roles.chat.model) && roles.chat.downloaded,
          action: canResearch(roles.chat.model) && roles.chat.downloaded,
          draw: canDraw,
        })
        intent = route.intent
        addStep(replyId, {
          step: 'route',
          name: routerModel.displayName,
          intent: t(`assistant.intents.${intent}`),
          pct: Math.round(route.confidence * 100),
          loadMs: r.loadMs,
          ms: route.ms,
        })
      }

      const history = [
        ...messagesRef.current.filter(
          (m) => !m.pending && !m.hidden && m.text && !m.spoken,
        ),
        { role: 'user', text: ask },
      ]
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-8)
      if (intent === 'vision') await doVision(replyId, ask, img)
      else if (img && IMAGE_INTENTS[intent])
        await doExtract(replyId, img, intent)
      else if (intent === 'draw') await doDraw(replyId, ask)
      else if (intent === 'action') await doAction(replyId, ask)
      else if (intent === 'research')
        // 地名を挙げた天気なら、現在地は要らない（天気の道具がその場所を調べる）
        await doResearch(replyId, ask, asksWeatherElsewhere(ask) ? undefined : (await hereFor(replyId, ask))?.system)
      else if (intent === 'speak') {
        await doSpeak(replyId, textToSpeak(ask, lastReplyText()))
      } else if (intent === 'translate') {
        const task = translationTask(ask, lastReplyText({ spoken: true }))
        // 訳す役のモデルを落としてあればそれで、無ければ「話す」のモデルに頼みの文ごと渡して訳させる
        if (roles.translate.model && roles.translate.downloaded)
          await doTranslate(replyId, task)
        else
          await doChat(
            replyId,
            [{ role: 'user', text: ask }],
            `You are a translator. Translate the text the user gives into ${task.target.name}. If the user names a target language, use that one. Output only the translation.`,
            { styled: false },
          )
      } else
        await doChat(replyId, history, (await hereFor(replyId, ask))?.system)
      if (chain && ['chat', 'vision', 'research'].includes(intent) && !stoppedRef.current) {
        await runChain(replyId, chain)
      }
      lastIntentRef.current = intent
      lastExchangeRef.current = { said, replyId }
    } catch (e) {
      lastIntentRef.current = null
      update(replyId, { error: e?.message ?? String(e) })
    } finally {
      update(replyId, { pending: false, status: null })
      setBusy(false)
    }
    // 候補を書き終えてから、外してあった振り分け役を読み込み直す（生成と重ねない）
    makeSuggestions().finally(preloadRouter)
  }

  // 候補を作る。文章のモデルが載っていれば、続きのメッセージを 3 つ書かせる。ほかの機能を試す候補も混ぜる
  const makeSuggestions = async () => {
    const intent = lastIntentRef.current
    const fixed = t(`assistant.next.${intent ?? 'chat'}`, {
      returnObjects: true,
      defaultValue: [],
    })
    const pick = Array.isArray(fixed) ? fixed : []
    setSuggestions(pick)
    const work = lastWorkRef.current
    const ex = lastExchangeRef.current
    lastWorkRef.current = null
    if (!work || !ex || !['chat', 'vision', 'research'].includes(intent)) return
    const reply =
      work.reply ?? messagesRef.current.find((m) => m.id === ex.replyId)?.text
    if (!reply) return
    setSuggesting(true)
    setBusy(true)
    try {
      const r = await complete(
        work.ctx,
        work.model,
        followUpMessages(ex.said, reply),
        { maxNewTokens: 90 },
      )
      const lines = parseFollowUps(r.text)
      setSuggestions([...lines, ...pick])
    } catch (e) {
      console.warn('[assistant] suggestions:', e?.message ?? e)
    } finally {
      setSuggesting(false)
      setBusy(false)
    }
  }

  const send = (preset) => {
    const text = (preset ?? input).trim()
    if (busy || (!text && !image)) return
    const img = image
    setSuggestions([])
    // 開いたままだと、小さい画面では会話が隠れる
    setPanelOpen(false)
    setInput('')
    setImage(null)
    handle({ text, img })
  }

  // 見本の写真つきの例（読み取り）。写真は「読み取り」画面の見本を使う
  const sendSample = async (ex) => {
    if (busy) return
    const tp = TEMPLATES.find((x) => x.key === ex.sample)
    if (!tp) return
    const asset = Asset.fromModule(tp.sample)
    await asset.downloadAsync()
    setSuggestions([])
    handle({ text: ex.text, img: { uri: asset.localUri ?? asset.uri } })
  }

  // 返事の 🔊: 振り分けずに、その返事の中で声を作って読み上げる（吹き出しは増やさない）
  const speakReply = async (id, text) => {
    if (busy) return
    setBusy(true)
    stoppedRef.current = false
    update(id, { making: true })
    try {
      await doSpeak(id, text, { inPlace: true })
    } catch (e) {
      if (!stoppedRef.current) update(id, { error: e?.message ?? String(e) })
    } finally {
      update(id, { making: false })
      setBusy(false)
      preloadRouter()
    }
  }

  const toggleMic = async () => {
    if (recording) {
      stream.stop()
      setRecording(false)
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      })
      const audio = resample(
        concat(partsRef.current),
        rateRef.current,
        STT_SAMPLE_RATE,
      )
      partsRef.current = []
      if (audio.length < STT_SAMPLE_RATE * 0.3) return
      handle({ audio })
      return
    }
    const perm = await requestRecordingPermissionsAsync()
    if (!perm.granted) return
    stopPlayback()
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
    partsRef.current = []
    await stream.start()
    setRecording(true)
  }

  const attach = async () => {
    setPicking(true)
    try {
      const picked = await pickImages()
      if (picked[0]) setImage(picked[0])
    } catch (e) {
      console.warn('[assistant] pick image failed:', e?.message ?? e)
    } finally {
      setPicking(false)
    }
  }

  const stop = () => {
    stoppedRef.current = true
    stopWorker()
    stopPlayback()
  }

  // 位置を許可するまでは、天気や近くの見本は出さない
  const webReady = useWebSearchSettings().ready
  const examples = t('assistant.examples', { returnObjects: true }).filter(
    (ex) =>
      (locationOk || !placeNeeds(ex.text)) &&
      (canDraw || !ex.draw) &&
      (canResearchNow || !ex.research) &&
      (webReady || !ex.web),
  )

  return (
    <ScreenTemplate edges={['right', 'left']}>
      {(busy || recording) && <KeepAwake />}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={headerHeight}
      >
        <RolePanel
          roles={roles}
          t={t}
          open={panelOpen}
          onToggle={() => setPanelOpen((v) => !v)}
        />
        <AiNotice style={styles.notice} />
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: true })
          }
          // キーボードや添えた写真で見える高さが変わったときも、最後の吹き出しを見せる
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item, index }) => (
            <>
              {item.role !== 'user' && <ReplyAvatar active={item.pending} />}
              <Bubble
                msg={item}
                t={t}
                onSpeak={speakReply}
                onReplay={
                  spokenAudioRef.current[item.id]
                    ? () => playVoice(item.id)
                    : null
                }
                playing={playingId === item.id}
                onStopPlay={stopPlayback}
                action={actionHandlers}
                busy={busy}
                report={
                  item.role === 'assistant' && !item.pending
                    ? {
                        // 絵は描くのに使った説明を、声は読んだ文を送る（ファイルは送らない）
                        getReport: () => ({
                          screen: 'assistant',
                          kind: item.drawn
                            ? 'image'
                            : item.spoken
                            ? 'audio'
                            : 'text',
                          output: item.drawn ? item.prompt : item.text,
                          input:
                            messages[index - 1]?.role === 'user'
                              ? messages[index - 1].text
                              : undefined,
                          model: item.model,
                        }),
                        onReported: () => {
                          stopPlayback()
                          update(item.id, { hidden: true })
                        },
                      }
                    : null
                }
              />
            </>
          )}
          ListEmptyComponent={
            <View>
              <Text style={styles.empty}>{t('assistant.empty')}</Text>
              <View style={styles.examples}>
                {examples.map((ex, i) => (
                  <Pressable
                    key={i}
                    testID={`assistant-example-${i}`}
                    disabled={!allReady}
                    onPress={() => (ex.sample ? sendSample(ex) : send(ex.text))}
                    style={({ pressed }) => [
                      styles.example,
                      !allReady && styles.disabled,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.exampleTag}>{ex.tag}</Text>
                    <Text style={styles.exampleText}>{ex.text}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          }
        />
        {(suggesting || suggestions.length > 0) && messages.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.chipRow}
            contentContainerStyle={styles.chips}
            testID="assistant-suggestions"
          >
            {suggestions.map((sug, i) => (
              <Pressable
                key={`${i}-${sug}`}
                testID={`assistant-suggestion-${i}`}
                disabled={busy}
                onPress={() => send(sug)}
                onLongPress={() => setInput(sug)}
                style={({ pressed }) => [
                  styles.chip,
                  busy && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.chipText} numberOfLines={1}>
                  {sug}
                </Text>
              </Pressable>
            ))}
            {suggesting && (
              <ActivityIndicator
                size="small"
                color={colors.purple}
                style={styles.chipSpinner}
              />
            )}
          </ScrollView>
        )}
        {!!image && (
          <View style={styles.attachment}>
            <Image source={{ uri: image.uri }} style={styles.attachmentImage} />
            <Pressable
              onPress={() => setImage(null)}
              style={styles.remove}
              hitSlop={8}
            >
              <Ionicons name="close" size={14} color={colors.white} />
            </Pressable>
          </View>
        )}
        <View style={styles.inputRow}>
          <Pressable
            testID="assistant-attach"
            onPress={attach}
            disabled={busy || picking}
            style={styles.round}
          >
            {picking ? (
              <ActivityIndicator size="small" color={colors.purple} />
            ) : (
              <Ionicons
                name="image-outline"
                size={20}
                color={colors.accentText}
              />
            )}
          </Pressable>
          <Pressable
            testID="assistant-mic"
            onPress={toggleMic}
            disabled={busy}
            style={[styles.round, recording && styles.recording]}
          >
            <Ionicons
              name={recording ? 'stop' : 'mic-outline'}
              size={20}
              color={recording ? colors.white : colors.darkPurple}
            />
          </Pressable>
          <TextInput
            testID="assistant-input"
            maxFontSizeMultiplier={1.6}
            value={input}
            onChangeText={setInput}
            placeholder={
              recording ? t('assistant.recording') : t('assistant.placeholder')
            }
            placeholderTextColor={colors.grayPrimary}
            multiline
            style={styles.input}
          />
          {busy ? (
            <Pressable
              testID="assistant-stop"
              onPress={stop}
              style={[styles.round, styles.send]}
            >
              <Ionicons name="stop" size={18} color={colors.white} />
            </Pressable>
          ) : (
            <Pressable
              testID="assistant-send"
              onPress={() => send()}
              disabled={!input.trim() && !image}
              style={[
                styles.round,
                styles.send,
                !input.trim() && !image && styles.disabled,
              ]}
            >
              <Ionicons name="arrow-up" size={20} color={colors.white} />
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  roleRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.grayFifth },
  typing: { padding: 4 },
  flex: { flex: 1 },
  panel: {
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: colors.graySixth,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  panelTitle: { fontSize: 17, color: colors.black },
  panelState: { flexShrink: 1, textAlign: 'right', fontSize: 15, color: colors.grayPrimary },
  downloadAll: {
    margin: 16,
    marginTop: 10,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 25,
    backgroundColor: colors.darkPurple,
  },
  // 上の会話の一覧に押されて縮まないようにする（縮むと文字の上下が切れる）
  chipRow: { flexGrow: 0, flexShrink: 0 },
  chips: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignItems: 'center',
  },
  chip: {
    maxWidth: 280,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: colors.graySixth,
    paddingHorizontal: 14,
  },
  chipText: { fontSize: 14, color: colors.black },
  chipSpinner: { marginLeft: 4 },
  progressWrap: { paddingHorizontal: 16, paddingBottom: 8, gap: 4 },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.grayFifth,
    overflow: 'hidden',
  },
  fill: { height: 4, backgroundColor: colors.purple },
  progressText: { fontSize: 11, color: colors.grayPrimary },
  wifiHint: { fontSize: 13, color: colors.grayPrimary, marginTop: 8, paddingHorizontal: 16 },
  downloadAllText: { color: colors.white, fontWeight: '600', fontSize: 17 },
  list: { paddingHorizontal: 16, paddingVertical: 12, gap: 8, flexGrow: 1 },
  empty: {
    textAlign: 'center',
    color: colors.grayPrimary,
    marginTop: 24,
    lineHeight: 20,
  },
  examples: { marginTop: 16, gap: 8 },
  example: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  exampleTag: { fontSize: 13, color: colors.grayPrimary, marginBottom: 2 },
  exampleText: { fontSize: 16, color: colors.black },
  bubble: {
    maxWidth: '85%',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: 6, backgroundColor: colors.darkPurple },
  theirs: { alignSelf: 'flex-start', borderBottomLeftRadius: 6, backgroundColor: colors.graySixth },
  bubbleText: { fontSize: 16, color: colors.black, lineHeight: 23 },
  mineText: { color: colors.white },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { fontSize: 13, color: colors.grayPrimary },
  badge: { fontSize: 11, color: colors.grayPrimary },
  bubbleImage: {
    width: 180,
    height: 180,
    borderRadius: 10,
    backgroundColor: colors.grayFifth,
  },
  drawn: {
    width: 260,
    height: 260,
    borderRadius: 10,
    backgroundColor: colors.grayFifth,
  },
  prompt: { fontSize: 11, color: colors.grayPrimary, fontStyle: 'italic' },
  error: { fontSize: 13, color: colors.redSecondary },
  unsupported: { marginTop: 6, fontSize: 12, color: colors.pink },
  sources: { marginTop: 6, gap: 2 },
  sourceLink: { fontSize: 12, color: colors.purple },
  trace: {
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.grayFourth,
    paddingTop: 4,
  },
  traceText: { fontSize: 11, color: colors.grayPrimary, lineHeight: 16 },
  replyActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
    marginTop: 2,
  },
  attachment: { paddingHorizontal: 16, paddingTop: 8, flexDirection: 'row' },
  attachmentImage: { width: 64, height: 64, borderRadius: 8 },
  remove: {
    position: 'absolute',
    left: 64,
    top: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.grayPrimary,
  },
  notice: { marginVertical: 2 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.iosFill,
  },
  recording: { backgroundColor: colors.pink },
  send: { backgroundColor: colors.darkPurple },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.grayFourth,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingTop: 9,
    paddingBottom: 9,
    fontSize: 16,
  },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.6 },
}))
