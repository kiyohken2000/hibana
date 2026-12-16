// 写真の文字を読むモデルを選べるようにする（「訳す」の写真）。
// - PP-OCRv6（executorch）: 小さいので、翻訳モデルを載せたまま読む
// - VLM（llama.rn）: 翻訳モデルと同時に載せるとメモリが足りない端末があるので、
//   呼ぶ側が翻訳モデルを外しているあいだに読み込んで読み、終わったら解放する
// - 読み取りと翻訳に同じモデルを選んだとき（Gemma 4 など）は、載せてある翻訳モデルで読む（job.shared）
import { useEffect, useRef } from 'react'
import { modelsOfGenre } from './catalogView'
import { toNativePath, useLlamaRnLLM } from './llama'
import { OCR_MODEL_ID, readText } from './executorch/ocr'
import { shrinkImage } from '../utils/pickImage'

export const DEFAULT_READER_ID = OCR_MODEL_ID
// 独自の書式（DocTags）で書き出すものと、写真 1 枚を読むには遅すぎるものは選ばせない
const EXCLUDED = ['granite-docling-258m-q8', 'qwen4-35b-a3b-qat-q4_0']
export const readerIds = () =>
  [...modelsOfGenre('ocr'), ...modelsOfGenre('vlm')]
    .map((m) => m.id)
    .filter((id) => !EXCLUDED.includes(id))

export const isVlmReader = (model) => model?.engine === 'llama.rn'

// 画像が大きいほどトークンが増えて遅くなり、文脈にも入りきらなくなる
const VLM_LONG_EDGE = 1280
const VLM_CONFIG = {
  enableThinking: false,
  maxNewTokens: 1024,
  temperature: 0,
}
// 「文字がなければ NO_TEXT と答えて」とは頼まない。小さい VLM は、文字があってもそう答えてしまう
const promptFor = (model) =>
  model.id.startsWith('paddleocr-vl')
    ? 'OCR:' // このモデルの決まった頼み方
    : 'Transcribe all the text in this image exactly as written, line by line, from top to bottom. Keep the original language. Do not translate, explain or add anything.'

// VLM の返事を、読めた文字だけにする
export function cleanTranscript(reply) {
  const lines = reply
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/^\s*```\w*\s*$/gm, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  // 同じ行をくり返し始めたら、そこから先は捨てる（小さい VLM が止まらなくなったとき）
  const loop = lines.findIndex(
    (l, i) => i >= 2 && l === lines[i - 1] && l === lines[i - 2],
  )
  return loop > 0 ? lines.slice(0, loop - 1) : lines
}

async function readWithVlm(engine, model, uri) {
  const image = await shrinkImage(uri, VLM_LONG_EDGE)
  engine.configure({ generationConfig: VLM_CONFIG })
  const startedAt = Date.now()
  const res = await engine.generate(
    [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: toNativePath(image.uri) } },
          { type: 'text', text: promptFor(model) },
        ],
      },
    ],
    { full: true },
  )
  if (res.interrupted) return null
  const lines = cleanTranscript(res.text)
  return {
    text: lines.join('\n'),
    lines: lines.length,
    readMs: Date.now() - startedAt,
  }
}

// job: { uri, model, shared }。変わるたびに 1 回読む。null にすると止めて解放する。
// onDone({ text, lines, readMs }) か onError(error) を、その job がまだ有効なときだけ呼ぶ。
export function usePhotoReader({ job, llm, isFocused, onDone, onError }) {
  const vlm = isVlmReader(job?.model)
  const own = useLlamaRnLLM({
    model: vlm && !job.shared ? job.model : null,
    preventLoad: !vlm || job.shared || !isFocused,
  })
  const engine = job?.shared ? llm : own
  const jobRef = useRef(null)
  const startedRef = useRef(null)
  const doneRef = useRef(null)
  jobRef.current = job
  doneRef.current = { onDone, onError }

  // 読んでいる途中でやめたら、使い回している翻訳モデルの生成も止める（自前のものは解放で止まる）
  useEffect(() => {
    if (!job?.shared) return undefined
    return () => {
      if (startedRef.current === job) llm.interrupt()
    }
  }, [job]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!job || startedRef.current === job) return
    if (vlm) {
      if (engine.error) {
        onError(engine.error)
        return
      }
      if (!engine.isReady || engine.isGenerating) return
      if (engine.multimodal?.vision === false) {
        onError(new Error('NO_VISION'))
        return
      }
    }
    startedRef.current = job
    const reading = vlm
      ? readWithVlm(engine, job.model, job.uri)
      : readText(job.model, job.uri)
    reading
      .then((result) => {
        if (startedRef.current === job) startedRef.current = null
        // 途中で別の画面に移って止まったときは null。戻って読み込み終えたら、はじめから読む
        if (result && jobRef.current === job) doneRef.current.onDone(result)
      })
      .catch((e) => {
        if (startedRef.current === job) startedRef.current = null
        if (jobRef.current === job) doneRef.current.onError(e)
      })
  }, [job, engine.isReady, engine.isGenerating, engine.error]) // eslint-disable-line react-hooks/exhaustive-deps

  return { loading: vlm && !engine.isReady }
}
