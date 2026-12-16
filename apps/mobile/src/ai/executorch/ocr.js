// 写真の文字を読む（PP-OCRv6、executorch）。
// 読むときだけ読み込み、終わったら解放する（約 24MB と小さいので、翻訳モデルを残したまま使える）。
// 文字表にあるのは日本語、中国語、英語などのラテン文字。ハングルやキリル文字は読めない。
import { createPaddleOcr, setTelemetryEnabled } from 'react-native-executorch'
import { Skia, AlphaType, ColorType } from '@shopify/react-native-skia'
import { filePathFor, toNativePath } from '../llama/download'
import { inReadingOrder } from './readingOrder'

setTelemetryEnabled(false)

export const OCR_MODEL_ID = 'pp-ocrv6'
// 小さい文字がつぶれないよう、VLM に渡すとき（1024）より大きく残す
export const OCR_LONG_EDGE = 2048
const CONFIDENCE = 0.5

function ocrConfigFor(model) {
  const path = (role) => {
    const file = model.files.find((f) => f.role === role)
    if (!file) throw new Error(`${model.id}: no ${role} file`)
    return toNativePath(filePathFor(model, file))
  }
  return {
    modelPath: path('model'),
    charsetPath: path('tokenizer'),
    modelOpts: { defaultConfidenceThreshold: CONFIDENCE },
  }
}

// 画像のファイルを、OCR が受け取る生のピクセルにする
async function pixelsOf(uri) {
  const data = await Skia.Data.fromURI(uri)
  const image = Skia.Image.MakeImageFromEncoded(data)
  data.dispose()
  if (!image) throw new Error('could not decode the image')
  try {
    const width = image.width()
    const height = image.height()
    const pixels = image.readPixels(0, 0, {
      width,
      height,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    })
    if (!pixels) throw new Error('could not read the pixels')
    return { data: pixels, width, height, format: 'rgba', layout: 'hwc' }
  } finally {
    image.dispose()
  }
}

// 読めた行を、読む順に改行でつないで返す。文字がなければ text は ''
export async function readText(model, uri) {
  const startedAt = Date.now()
  const input = await pixelsOf(uri)
  const ocr = await createPaddleOcr(ocrConfigFor(model))
  const loadedAt = Date.now()
  try {
    const lines = inReadingOrder(await ocr.recognizeCharacters(input))
    return {
      text: lines.map((l) => l.text.trim()).filter(Boolean).join('\n'),
      lines: lines.length,
      loadMs: loadedAt - startedAt,
      readMs: Date.now() - loadedAt,
    }
  } finally {
    ocr.dispose()
  }
}
