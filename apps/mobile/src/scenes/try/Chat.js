// 「話す」: ふつうのチャット。画面の上でモデルを選び、下に計測バーを出す。
// 画像を読めるモデル（VLM）を選ぶと、写真を添えて話せる。
import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useHeaderHeight } from '@react-navigation/elements'
import { useTranslation } from 'react-i18next'
import { useIsFocused } from '@react-navigation/native'
import { useKeepAwake } from 'expo-keep-awake'
import { Ionicons } from '@expo/vector-icons'
import { EnrichedMarkdownText } from 'react-native-enriched-markdown'
import ScreenTemplate from '../../components/ScreenTemplate'
import useClearChat from '../../components/ai/useClearChat'
import ReplyAvatar from '../../components/ai/ReplyAvatar'
import ModelPicker from '../../components/ai/ModelPicker'
import ModelGate from '../../components/ai/ModelGate'
import MetricsBar from '../../components/ai/MetricsBar'
import { TypingIndicator } from 'react-native-chat-typing-indicator'
import { colors, themed, resolveThemed } from '../../theme'
import { useGenreModel } from '../../ai/useGenreModel'
import { toNativePath, useLlamaRnLLM } from '../../ai/llama'
import { pickImages } from '../../utils/pickImage'
import { SMOKE_TEST_MODEL_ID } from '../../ai/llama/models'
import ReportButton, { ReportedNote } from '../../components/ai/ReportButton'
import CopyButton from '../../components/ai/CopyButton'
import AiNotice from '../../components/ai/AiNotice'
import { contextFor, placeNeeds, useLocationPermission } from '../../ai/place'
import { stripThinking } from '../../ai/llama/thinking'
import {
  chatGeneration,
  useAnswerSettings,
  withLength,
} from '../../ai/answerSettings'
import ThinkingBlock from '../../components/ai/ThinkingBlock'
import { followUpMessages, parseFollowUps } from '../../ai/assistant/followUps'

// ほかの画面もここから読んでいる
export { stripThinking }

// 送るときの content。画像があれば image_url の部品を先に置く
const toContent = (text, image) =>
  image
    ? [
        { type: 'image_url', image_url: { url: toNativePath(image.uri) } },
        { type: 'text', text },
      ]
    : text

export const MARKDOWN_STYLE = themed((colors) => ({
  paragraph: {
    fontSize: 16,
    lineHeight: 23,
    color: colors.black,
    marginTop: 0,
    marginBottom: 4,
  },
  list: {
    fontSize: 16,
    lineHeight: 23,
    color: colors.black,
    marginBottom: 4,
    bulletColor: colors.grayPrimary,
    markerColor: colors.grayPrimary,
  },
  h1: { fontSize: 22, fontWeight: '700', color: colors.black, marginBottom: 4 },
  h2: { fontSize: 20, fontWeight: '700', color: colors.black, marginBottom: 4 },
  h3: { fontSize: 18, fontWeight: '700', color: colors.black, marginBottom: 4 },
  code: { color: colors.accentText, backgroundColor: colors.grayFifth },
  codeBlock: {
    fontSize: 14,
    backgroundColor: colors.grayFifth,
    borderRadius: 8,
  },
  link: { color: colors.bluePrimary },
  // ここから下は、指定しないとライブラリのライトモード向けの色（濃い灰色の文字、白っぽい地）のままになる
  inlineMath: { color: colors.black },
  math: { color: colors.black, backgroundColor: colors.fill, fontSize: 16 },
  underline: { color: colors.black },
  strikethrough: { color: colors.grayPrimary },
  blockquote: { color: colors.black, borderColor: colors.grayFourth, backgroundColor: colors.fill },
  thematicBreak: { color: colors.grayFifth },
  table: {
    color: colors.black,
    headerTextColor: colors.black,
    headerBackgroundColor: colors.grayFifth,
    rowEvenBackgroundColor: colors.fill,
    rowOddBackgroundColor: colors.graySixth,
    borderColor: colors.grayFourth,
  },
}))

// report: { getReport, onReported }。AI の返事に ⚑ を出す。hidden なら中身の代わりに一行だけ出す
// place: 返事に現在地や天気を使ったときの { area, weather } か { error }
function Bubble({
  role,
  text,
  image,
  thinking,
  reasoning,
  reasoningLive,
  hidden,
  report,
  place,
}) {
  const { t } = useTranslation()
  const mine = role === 'user'
  if (hidden) {
    return (
      <View style={[styles.bubble, styles.theirs]}>
        <ReportedNote />
      </View>
    )
  }
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      {thinking && (
        // 思考の行で吹き出しが広がっても、点は左に置く
        <View testID="chat-thinking" style={styles.typingWrap}>
          <TypingIndicator
            dotColor={colors.grayPrimary}
            dotRadius={3.5}
            dotMargin={3}
            style={styles.typing}
          />
        </View>
      )}
      {!mine && (
        <ThinkingBlock
          text={reasoning}
          live={reasoningLive}
          testID="chat-reasoning"
        />
      )}
      {!!image && (
        <Image source={{ uri: image.uri }} style={styles.bubbleImage} />
      )}
      {!!text &&
        (mine ? (
          <>
            <Text style={[styles.bubbleText, styles.mineText]} selectable>
              {text}
            </Text>
            <View style={styles.actions}>
              <CopyButton
                testID="chat-copy-mine"
                text={text}
                color={colors.white}
                doneColor={colors.white}
              />
            </View>
          </>
        ) : (
          // モデルの答えは Markdown（太字、箇条書き、コード）で返ってくることが多い
          <EnrichedMarkdownText
            markdown={text}
            markdownStyle={resolveThemed(MARKDOWN_STYLE)}
          />
        ))}
      {!!place && (
        <Text style={styles.placeNote} testID="chat-place-note">
          {place.off
            ? t('place.off')
            : place.error
            ? t('place.failed')
            : t(place.weather ? 'place.usedWeather' : 'place.used', {
                area: place.area ?? t('place.unknownArea'),
              })}
        </Text>
      )}
      {!!report && (
        <View style={styles.actions}>
          {!!text && <CopyButton testID="chat-copy" text={text} />}
          <ReportButton testID="chat-report" {...report} />
        </View>
      )}
    </View>
  )
}

export default function Chat() {
  const locationOk = useLocationPermission().status === 'granted'
  useKeepAwake()
  const { t } = useTranslation()
  const headerHeight = useHeaderHeight()
  const { models, model, select, status, downloaded } = useGenreModel(
    ['text', 'vlm'],
    SMOKE_TEST_MODEL_ID,
    // 「なんでも」の会話と連動する
    { prefKey: 'chat' },
  )
  // 別の画面に移ったら解放する（タブの画面は残り続けるので、メモリを空けておく）
  const isFocused = useIsFocused()
  const llm = useLlamaRnLLM({ model, preventLoad: !downloaded || !isFocused })
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [image, setImage] = useState(null)
  const [picking, setPicking] = useState(false) // 選んだ写真を読み込んでいるあいだ
  const listRef = useRef(null)
  // 返事のあとの入力候補。決まった候補をすぐ出し、モデルが作った候補を裏で足す
  const [followUps, setFollowUps] = useState([])
  const [suggesting, setSuggesting] = useState(false)
  const [preparing, setPreparing] = useState(false)
  const working = llm.isGenerating || preparing
  const exchangeRef = useRef(0)
  // 書き終わると ⚑ の行が足されて吹き出しが少し伸びる。描き終わってからもう一度いちばん下へ
  useEffect(() => {
    if (llm.isGenerating) return undefined
    const id = setTimeout(
      () => listRef.current?.scrollToEnd({ animated: true }),
      150,
    )
    return () => clearTimeout(id)
  }, [llm.isGenerating])

  // 答え方（設定）。考えるかどうかや傾向が変わったら、次の返事から使う
  const [answer] = useAnswerSettings()
  useEffect(() => {
    llm.configure({
      generationConfig: chatGeneration({ maxNewTokens: 1024 }, answer),
    })
  }, [llm.configure, answer]) // eslint-disable-line react-hooks/exhaustive-deps

  // モデルを替えたら会話は最初から。右上のボタンでも消せる
  const clearChat = useCallback(() => {
    setMessages([])
    setImage(null)
    setFollowUps([])
    exchangeRef.current += 1
  }, [])
  useEffect(clearChat, [model?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useClearChat({ enabled: messages.length > 0 && !working, onClear: clearChat })

  const suggestNext = async (said, reply) => {
    const fixed = t('chat.next', { returnObjects: true })
    const base = Array.isArray(fixed) ? fixed : []
    setFollowUps(base)
    if (!said || !reply) return
    const id = exchangeRef.current
    setSuggesting(true)
    const text = await llm.generateAside(followUpMessages(said, reply), {
      maxNewTokens: 90,
    })
    // 待っているあいだに次を送ったなら、古い候補は出さない
    if (id !== exchangeRef.current) return
    setSuggesting(false)
    const made = parseFollowUps(text).filter((l) => !base.includes(l))
    if (made.length) setFollowUps([...made, ...base])
  }

  const canSeeImages = llm.isReady && !!llm.multimodal?.vision

  const attach = async () => {
    setPicking(true)
    try {
      const [picked] = await pickImages()
      if (picked) setImage(picked)
    } catch (e) {
      console.warn('[chat] pick image failed:', e?.message ?? e)
    } finally {
      setPicking(false)
    }
  }

  // messages は画面に出す形（text と image）。モデルに渡すときに content へ直す
  const send = async (preset) => {
    const text = (typeof preset === 'string' ? preset : input).trim()
    if ((!text && !image) || !llm.isReady || working) return
    const next = [
      ...messages,
      {
        role: 'user',
        text: text || (image ? t('chat.describeImage') : ''),
        image,
      },
    ]
    setMessages(next)
    setInput('')
    setImage(null)
    setFollowUps([])
    setSuggesting(false)
    exchangeRef.current += 1
    // 現在地や天気を調べるあいだも、すぐに考え中を出す
    setPreparing(true)
    try {
      // 天気や近くのことを聞かれたときだけ、現在地（と天気）を調べて渡す
      const here = text
        ? await contextFor(text, { lang: /[぀-ヿ]/.test(text) ? 'ja' : 'en' })
        : null
      const place = here
        ? here.error
          ? { error: here.error, off: !!here.off }
          : { area: here.here.area, weather: !!here.weather }
        : null
      // 通報して隠した返事は、続きの会話に入れない
      const msgs = next
        .filter((m) => !m.hidden)
        .map((m) => ({ role: m.role, content: toContent(m.text, m.image) }))
      // 答えの長さの指示も、現在地と同じシステムの文に入れる
      const system = withLength(here?.system, answer)
      if (system) msgs.unshift({ role: 'system', content: system })
      const reply = await llm.generate(msgs, { full: true })
      const said =
        stripThinking(reply.text) ||
        (reply.reasoning ? t('thinking.cutOff') : '')
      setMessages([
        ...next,
        {
          role: 'assistant',
          text: said,
          reasoning: reply.reasoning || undefined,
          place,
        },
      ])
      suggestNext(next[next.length - 1].text, said)
    } catch (e) {
      setMessages([
        ...next,
        { role: 'assistant', text: `⚠️ ${e?.message ?? e}` },
      ])
    } finally {
      setPreparing(false)
    }
  }

  // 生成が始まる前の llm.response は前の返事なので使わない
  const live = llm.isGenerating ? stripThinking(llm.response) : ''
  const liveReasoning = llm.isGenerating ? llm.reasoning : ''
  const shown = working
    ? [
        ...messages,
        {
          role: 'assistant',
          text: live,
          reasoning: liveReasoning,
          reasoningLive: !live,
          thinking: !live,
        },
      ]
    : messages
  const canSend = llm.isReady && !working && (!!input.trim() || !!image)

  return (
    <ScreenTemplate edges={['right', 'left']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={headerHeight}
      >
        <ModelPicker
          models={models}
          model={model}
          onSelect={select}
          status={status}
        />
        <ModelGate model={model} status={status} llm={llm} />
        {/* 数値は上に置く（下だと入力欄の近くで会話の邪魔になる） */}
        <MetricsBar loadMs={llm.loadMs} stats={llm.lastStats} />
        <AiNotice style={styles.notice} />
        <FlatList
          ref={listRef}
          style={styles.flex}
          data={shown}
          keyExtractor={(_, i) => String(i)}
          renderItem={({ item, index }) => (
            <>
              {item.role !== 'user' && <ReplyAvatar active={item.thinking} />}
              <Bubble
                role={item.role}
                text={item.text}
                image={item.image}
                thinking={item.thinking}
                reasoning={item.reasoning}
                reasoningLive={item.reasoningLive}
                hidden={item.hidden}
                place={item.place}
                report={
                  item.role === 'assistant' &&
                  !item.thinking &&
                  !working &&
                  item.text
                    ? {
                        getReport: () => ({
                          screen: 'chat',
                          kind: 'text',
                          output: item.text,
                          input: shown[index - 1]?.text,
                          model,
                        }),
                        onReported: () =>
                          setMessages((prev) =>
                            prev.map((m, i) =>
                              i === index ? { ...m, hidden: true } : m,
                            ),
                          ),
                      }
                    : null
                }
              />
            </>
          )}
          contentContainerStyle={styles.list}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: false })
          }
          // キーボードや添えた写真で見える高さが変わったときも、最後の吹き出しを見せる
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          ListEmptyComponent={
            llm.isReady ? (
              <View>
                <Text style={styles.empty}>{t('chat.empty')}</Text>
                {/* 打たずに試せるように、例をタップで送る */}
                <View style={styles.suggestions}>
                  {t('chat.suggestions', { returnObjects: true })
                    // 位置を許可するまでは、天気や近くの見本は出さない
                    .filter((q) => locationOk || !placeNeeds(q))
                    .map((q, i) => (
                      <Pressable
                        key={q}
                        testID={`chat-suggestion-${i}`}
                        style={styles.suggestion}
                        onPress={() => send(q)}
                      >
                        <Text style={styles.suggestionText}>{q}</Text>
                      </Pressable>
                    ))}
                </View>
              </View>
            ) : null
          }
          keyboardDismissMode="interactive"
        />
        {messages.length > 0 &&
          !working &&
          (followUps.length > 0 || suggesting) && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.chipRow}
              contentContainerStyle={styles.chips}
              testID="chat-followups"
            >
              {suggesting && (
                <ActivityIndicator
                  testID="chat-suggesting"
                  size="small"
                  color={colors.purple}
                  style={styles.chipSpinner}
                />
              )}
              {followUps.map((q, i) => (
                <Pressable
                  key={`${i}-${q}`}
                  testID={`chat-followup-${i}`}
                  onPress={() => send(q)}
                  onLongPress={() => setInput(q)}
                  style={({ pressed }) => [
                    styles.chip,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.chipText} numberOfLines={1}>
                    {q}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        {!!image && (
          <View style={styles.attachment}>
            <Image source={{ uri: image.uri }} style={styles.attachmentImage} />
            <Pressable
              testID="chat-remove-image"
              accessibilityRole="button"
              accessibilityLabel={t('chat.removeImage')}
              onPress={() => setImage(null)}
              hitSlop={8}
              style={styles.remove}
            >
              <Ionicons name="close" size={14} color={colors.white} />
            </Pressable>
          </View>
        )}
        <View style={styles.inputRow}>
          {canSeeImages && (
            <Pressable
              testID="chat-attach"
              accessibilityRole="button"
              accessibilityLabel={t('chat.attachImage')}
              onPress={attach}
              disabled={working || picking}
              style={[styles.attach, working && styles.disabled]}
            >
              {picking ? (
                <ActivityIndicator size="small" color={colors.purple} />
              ) : (
                <Ionicons
                  name="image-outline"
                  size={22}
                  color={colors.accentText}
                />
              )}
            </Pressable>
          )}
          <TextInput
            testID="chat-input"
            maxFontSizeMultiplier={1.6}
            style={styles.input}
            value={input}
            onChangeText={setInput}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={colors.grayPrimary}
            multiline
          />
          {llm.isGenerating ? (
            <Pressable
              testID="chat-stop"
              accessibilityRole="button"
              accessibilityLabel={t('common.stop')}
              onPress={llm.interrupt}
              style={[styles.send, styles.stop]}
            >
              <Ionicons name="stop" size={18} color={colors.white} />
            </Pressable>
          ) : (
            <Pressable
              testID="chat-send"
              accessibilityRole="button"
              accessibilityLabel={t('chat.send')}
              onPress={send}
              disabled={!canSend}
              style={[styles.send, !canSend && styles.disabled]}
            >
              <Ionicons name="arrow-up" size={22} color={colors.white} />
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </ScreenTemplate>
  )
}

const styles = themed((colors) => StyleSheet.create({
  placeNote: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.grayPrimary,
    marginTop: 4,
  },
  typing: { padding: 4 },
  typingWrap: { alignSelf: 'flex-start' },
  flex: { flex: 1 },
  list: { paddingHorizontal: 16, paddingVertical: 12, gap: 8, flexGrow: 1 },
  empty: { textAlign: 'center', color: colors.grayPrimary, marginTop: 24, lineHeight: 20 },
  suggestions: { marginTop: 20, gap: 10 },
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
  chipSpinner: { marginRight: 4 },
  pressed: { opacity: 0.6 },
  suggestion: {
    borderRadius: 22,
    backgroundColor: colors.graySixth,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  suggestionText: { fontSize: 16, color: colors.black },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 16,
    marginTop: 2,
  },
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
  bubbleImage: {
    width: 180,
    height: 180,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: colors.grayFifth,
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
  attach: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.iosFill,
  },
  notice: { marginVertical: 2 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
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
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.darkPurple,
  },
  stop: { backgroundColor: colors.pink },
  disabled: { opacity: 0.35 },
}))
