// llama.rn の GGUF のダウンロード、確認、削除。
// FeedOwn（kiyohken2000/feedown、MIT）の apps/mobile/src/ai/llama/download.js を、
// 1 モデル = 複数ファイル（分割 GGUF と mmproj）に広げたもの。
//
// - 置き場所: <documentDirectory>/llama-models/<model.id>/<file.name>
//   分割 GGUF は同じフォルダに置く（llama.cpp が 00001 から残りを探すため）。
// - 1 ファイルずつ <name>.partial に落とし、終わったら名前を変える。
// - 続きから落とす:
//   iOS は、一時停止したときの resumeData を <name>.resume.json に残す。1 回使ったら消す
//   （古いデータで再開してからもう一度止めると、20 MB 大きい壊れたファイルになった。シミュレーターで確認）。
//   Android は、手元の .partial の大きさから続ける。覚えておいた位置は使わない
//   （ファイルのほうが先に進んでいると、途中が二重になって壊れる）。失敗したあとも続きから落とせる。
// - 確認: 落とし終えたらサイズ（manifest の bytes）を見る。GGUF のマジックバイトは検証画面で見る。
//
// TODO:
// - sha256 の全体照合。expo-file-system と expo-crypto には逐次ハッシュがなく、20GB を JS で読むのは無理。
//   ネイティブで計算する手段を用意してから足す（manifest には値を固定済み）。
// - iCloud バックアップからの除外（isExcludedFromBackup）。expo-file-system に API がない。

import { Platform } from 'react-native'
import * as FileSystem from 'expo-file-system/legacy'
import { filesOfRole, totalBytes } from './models'
import { ensureAgreement } from '../license'

const MODELS_DIR = `${FileSystem.documentDirectory}llama-models/`

export function modelDirFor(model) {
  return `${MODELS_DIR}${encodeURIComponent(model.id)}/`
}

export function filePathFor(model, file) {
  return `${modelDirFor(model)}${file.name}`
}

// llama.rn の initLlama に渡すパス（分割 GGUF なら 00001）
export function modelPathFor(model) {
  return filePathFor(model, filesOfRole(model, 'model')[0])
}

// initMultimodal に渡すパス。mmproj を持たないモデルは null。
export function mmprojPathFor(model) {
  const mmproj = filesOfRole(model, 'mmproj')[0]
  return mmproj ? filePathFor(model, mmproj) : null
}

async function ensureDir(dir) {
  const info = await FileSystem.getInfoAsync(dir)
  if (!info.exists)
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true })
}

async function fileSize(path) {
  const info = await FileSystem.getInfoAsync(path)
  return info.exists ? info.size ?? 0 : null
}

// ファイルごとの状態と、モデル全体の状態
export async function getModelStatus(model) {
  const files = await Promise.all(
    model.files.map(async (file) => {
      const path = filePathFor(model, file)
      const bytes = await fileSize(path)
      const partialBytes = await fileSize(`${path}.partial`)
      return {
        name: file.name,
        role: file.role,
        downloaded: bytes != null,
        bytes: bytes ?? 0,
        partialBytes: partialBytes ?? 0,
      }
    }),
  )
  const downloadedBytes = files.reduce(
    (s, f) => s + f.bytes + f.partialBytes,
    0,
  )
  return {
    downloaded: files.every((f) => f.downloaded),
    bytes: files.reduce((s, f) => s + f.bytes, 0),
    downloadedBytes,
    expectedBytes: totalBytes(model),
    files,
  }
}

// 先頭 4 バイトが "GGUF" か。分割 GGUF の各ファイルと mmproj も GGUF なので同じく見る。
async function readMagic(path) {
  const head = await FileSystem.readAsStringAsync(path, {
    encoding: FileSystem.EncodingType.Base64,
    position: 0,
    length: 4,
  })
  return atob(head).slice(0, 4)
}

export async function verifyModelIntegrity(model) {
  const results = []
  for (const file of model.files) {
    const path = filePathFor(model, file)
    const bytes = await fileSize(path)
    if (bytes == null) {
      results.push({
        name: file.name,
        ok: false,
        reason: 'File does not exist',
      })
      continue
    }
    let magic = ''
    try {
      magic = await readMagic(path)
    } catch (e) {
      results.push({
        name: file.name,
        ok: false,
        bytes,
        reason: `Read failed: ${e?.message ?? e}`,
      })
      continue
    }
    // マジックバイトを見るのは GGUF だけ（.pte や .onnx はサイズだけ確かめる）
    const magicOk = !file.name.endsWith('.gguf') || magic === 'GGUF'
    const sizeOk = file.bytes == null || bytes === file.bytes
    let reason = 'OK'
    if (!magicOk) reason = `Bad magic: "${magic}"`
    else if (!sizeOk)
      reason = `Size mismatch: ${bytes} (expected ${file.bytes})`
    results.push({
      name: file.name,
      ok: magicOk && sizeOk,
      bytes,
      expectedBytes: file.bytes,
      magic,
      reason,
    })
  }
  return { ok: results.every((r) => r.ok), files: results }
}

const resumePathFor = (path) => `${path}.resume.json`

// 続きから始めるためのデータ。なければ undefined（最初から落とす）
async function takeResumeData(path, tmpPath) {
  if (Platform.OS === 'android') {
    // expo-file-system の Android では、resumeData は「何バイト目から」の文字列
    const have = await fileSize(tmpPath)
    return have > 0 ? String(have) : undefined
  }
  let resumeData
  try {
    const raw = await FileSystem.readAsStringAsync(resumePathFor(path))
    resumeData = JSON.parse(raw)?.resumeData ?? undefined
  } catch {
    // 一時停止していなければ、ファイルがない
  }
  await FileSystem.deleteAsync(resumePathFor(path), { idempotent: true })
  return resumeData
}

// progressCb: ({ totalBytesWritten, totalBytesExpectedToWrite, percent, fileIndex, fileCount, fileName }) => void
// onStart(handle): handle.cancel() で中断する（途中までのデータは次回に続きから使う）
export async function downloadModel(model, progressCb, { onStart } = {}) {
  // 受け取る前にライセンスへの同意が要るモデル（PLaMo など）。断られたら止めたのと同じ扱い
  if (!(await ensureAgreement(model))) return { ok: false, cancelled: true }
  const dir = modelDirFor(model)
  await ensureDir(dir)
  const expectedTotal = totalBytes(model)
  const startedAt = Date.now()

  let cancelled = false
  let current = null
  const handle = {
    cancel: async () => {
      cancelled = true
      if (!current) return
      try {
        const saved = await current.resumable.pauseAsync()
        if (saved?.resumeData) {
          await FileSystem.writeAsStringAsync(
            resumePathFor(current.path),
            JSON.stringify({ resumeData: saved.resumeData }),
          )
        }
      } catch (e) {
        console.warn('[download] pause failed:', e?.message ?? e)
      }
    },
  }
  onStart?.(handle)

  // 先に終わっているファイルの分
  let doneBytes = 0
  for (let i = 0; i < model.files.length; i += 1) {
    if (cancelled) return { ok: false, cancelled: true }
    const file = model.files[i]
    const path = filePathFor(model, file)
    const have = await fileSize(path)
    if (have != null) {
      doneBytes += have
      continue
    }

    // executorch と ONNX のモデルはフォルダ構成を保つ（name が voices/F1.bin のようになる）
    await ensureDir(path.slice(0, path.lastIndexOf('/') + 1))
    const tmpPath = `${path}.partial`
    // 落とし終えて名前を変える前に止まっていたら、そのまま使う。大きすぎるものは壊れているので捨てる
    const partial = await fileSize(tmpPath)
    if (partial != null && file.bytes != null && partial >= file.bytes) {
      if (partial === file.bytes) {
        await FileSystem.moveAsync({ from: tmpPath, to: path })
        await FileSystem.deleteAsync(resumePathFor(path), { idempotent: true })
        doneBytes += partial
        continue
      }
      await FileSystem.deleteAsync(tmpPath, { idempotent: true })
    }
    const resumeData = await takeResumeData(path, tmpPath)
    // 準備のあいだに止められていたら始めない（iOS の resumeData は、さっき消したので戻す）
    if (cancelled) {
      if (resumeData && Platform.OS !== 'android') {
        await FileSystem.writeAsStringAsync(
          resumePathFor(path),
          JSON.stringify({ resumeData }),
        )
      }
      return { ok: false, cancelled: true }
    }
    const resumable = FileSystem.createDownloadResumable(
      file.url,
      tmpPath,
      {},
      (p) => {
        if (!progressCb) return
        const written = doneBytes + p.totalBytesWritten
        progressCb({
          totalBytesWritten: written,
          totalBytesExpectedToWrite: expectedTotal,
          percent: expectedTotal > 0 ? written / expectedTotal : 0,
          fileIndex: i,
          fileCount: model.files.length,
          fileName: file.name,
        })
      },
      resumeData,
    )
    current = { resumable, path }
    const result = resumeData
      ? await resumable.resumeAsync()
      : await resumable.downloadAsync()
    current = null
    if (cancelled || !result) return { ok: false, cancelled: true }
    if (result.status && (result.status < 200 || result.status >= 300)) {
      await FileSystem.deleteAsync(tmpPath, { idempotent: true })
      throw new Error(`HTTP ${result.status} for ${file.name}`)
    }
    const size = await fileSize(tmpPath)
    if (file.bytes != null && size !== file.bytes) {
      await FileSystem.deleteAsync(tmpPath, { idempotent: true })
      throw new Error(`Size mismatch for ${file.name}: ${size} / ${file.bytes}`)
    }
    await FileSystem.moveAsync({ from: tmpPath, to: path })
    await FileSystem.deleteAsync(resumePathFor(path), { idempotent: true })
    doneBytes += size ?? 0
  }

  return {
    ok: true,
    path: modelPathFor(model),
    mmprojPath: mmprojPathFor(model),
    bytes: doneBytes,
    elapsedMs: Date.now() - startedAt,
  }
}

// 途中までのファイルも含めて、モデルのフォルダごと消す
export async function deleteModel(model) {
  const dir = modelDirFor(model)
  const info = await FileSystem.getInfoAsync(dir)
  if (!info.exists) return { deleted: false }
  await FileSystem.deleteAsync(dir, { idempotent: true })
  return { deleted: true }
}

// llama.cpp は file:// の URI ではなく生のパスを受け取る
export function toNativePath(uri) {
  if (!uri) return uri
  if (uri.startsWith('file://'))
    return decodeURIComponent(uri.replace(/^file:\/\//, ''))
  return uri
}
