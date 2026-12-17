#!/usr/bin/env node
// catalog.sources.json から catalog.json を作る（apps/landing/public/models.json にも同じものを書く）。
// 各リポジトリの今のリビジョン（コミットハッシュ）と、各ファイルのサイズと sha256（LFS の oid）を
// Hugging Face の公開 API から引いて固定する。URL はリビジョン付きにする。
//
//   node scripts/build-model-catalog.mjs          # 全部を引き直す
//   node scripts/build-model-catalog.mjs --keep   # catalog.json にあるモデルはリビジョンを変えない
//
// 引き直してリビジョンが変わったモデルは、標準出力に出す（差し替えに気づくため）。
//
// catalog.sources.json の 1 件:
//   engine:   'llama.rn'（既定）| 'executorch' | 'onnxruntime' | 'irodori-cpu'
//   revision: 省略すると main の今のコミット。タグ（executorch の 'v1.0.0' など）を書くと、そのタグのコミットに固定する
//   files[].path: '/' で終わるとフォルダの中身を全部入れる。exclude に書いた接頭辞のものは除く
//   licenseOverride: モデルカードにライセンスがない、または 'other' で中身が別に書いてあるとき
//   name: llama.rn はファイル名だけ。ほかのエンジンはフォルダ構成を保つためリポジトリの中のパスにする
//   files[].as: 端末に保存するときの名前（llama.rn）。GSQ-RCO の Qwen4 のように、別名の n-gram 表を
//     分割 GGUF の 2 つ目（…-00002-of-00002.gguf）として置かないと読めないもの
//   files[].repo / files[].revision: 別のリポジトリのファイルを 1 つ混ぜるとき（Whisper に要る VAD など）。
//     revision はタグで書き、そのコミットに固定する。name はそのリポジトリの中のパスの前に repo の名前を付ける

import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const DIR = join(here, '..', 'src', 'ai', 'llama')
const SOURCES = join(DIR, 'catalog.sources.json')
const OUT = join(DIR, 'catalog.json')
// 同じものを Cloudflare Pages（apps/landing）からも配る。アプリは同梱の catalog.json を予備にする。
const PUBLIC_OUT = join(here, '..', '..', 'landing', 'public', 'models.json')
const HF = 'https://huggingface.co'
const keep = process.argv.includes('--keep')

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'hibana-catalog-builder' } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

// 今のリビジョンと、モデルカードのライセンス（other のときは license_name）
async function repoInfo(repo) {
  const info = await getJson(`${HF}/api/models/${repo}`)
  const card = info.cardData ?? {}
  const license = card.license === 'other' ? card.license_name ?? 'other' : card.license ?? null
  return { sha: info.sha, license, gated: !!info.gated }
}

// タグやブランチ名をコミットハッシュにする
async function resolveRevision(repo, rev) {
  const info = await getJson(`${HF}/api/models/${repo}/revision/${encodeURIComponent(rev)}`)
  return info.sha
}

async function filesAt(repo, revision) {
  const tree = await getJson(`${HF}/api/models/${repo}/tree/${revision}?recursive=true`)
  return new Map(tree.map((f) => [f.path, f]))
}

const sources = JSON.parse(await readFile(SOURCES, 'utf8'))
const previous = existsSync(OUT) ? JSON.parse(await readFile(OUT, 'utf8')) : { models: [] }
const prevById = new Map(previous.models.map((m) => [m.id, m]))

const models = []
for (const src of sources.models) {
  const prev = prevById.get(src.id)
  const engine = src.engine ?? 'llama.rn'
  const info = await repoInfo(src.repo)
  const latest = src.revision ? await resolveRevision(src.repo, src.revision) : info.sha
  const revision = keep && prev?.repo === src.repo && prev?.revisionTag === src.revision ? prev.revision : latest
  const tree = await filesAt(src.repo, revision)
  const excluded = (path) => (src.exclude ?? []).some((x) => path.startsWith(x))
  const toFile = (role, path, as) => {
    const entry = tree.get(path)
    if (!entry || entry.type !== 'file') throw new Error(`${src.id}: ${path} not found in ${src.repo}@${revision}`)
    return {
      role,
      name: as ?? (engine === 'llama.rn' ? path.split('/').pop() : path),
      url: `${HF}/${src.repo}/resolve/${revision}/${path}`,
      bytes: entry.size,
      sha256: entry.lfs?.oid ?? null,
    }
  }
  const files = []
  for (const f of src.files) {
    if (!f.repo) continue
    const rev = await resolveRevision(f.repo, f.revision ?? 'main')
    const other = await filesAt(f.repo, rev)
    const entry = other.get(f.path)
    if (!entry || entry.type !== 'file') throw new Error(`${src.id}: ${f.path} not found in ${f.repo}@${rev}`)
    files.push({
      role: f.role,
      name: `${f.repo.split('/').pop()}/${f.path}`,
      url: `${HF}/${f.repo}/resolve/${rev}/${f.path}`,
      bytes: entry.size,
      sha256: entry.lfs?.oid ?? null,
    })
  }
  files.unshift(...src.files.filter((f) => !f.repo).flatMap((f) => {
    if (!f.path.endsWith('/')) return [toFile(f.role, f.path, f.as)]
    const paths = [...tree.values()]
      .filter((e) => e.type === 'file' && e.path.startsWith(f.path) && !excluded(e.path))
      .map((e) => e.path)
      .sort()
    if (paths.length === 0) throw new Error(`${src.id}: nothing under ${f.path}`)
    return paths.map((path) => toFile(f.role, path))
  }))
  if (prev && prev.revision !== revision) {
    console.log(`changed: ${src.id} ${prev.revision} -> ${revision}`)
  }
  const { files: _files, exclude: _exclude, revision: revisionTag, licenseOverride, ...meta } = src
  if (info.gated) console.log(`warning: ${src.id} is gated (needs a login to download)`)
  const license = licenseOverride ?? info.license
  if (!license || license === 'other') console.log(`warning: ${src.id} has no clear license (${license})`)
  models.push({ ...meta, engine, license, revision, ...(revisionTag ? { revisionTag } : {}), files })
  console.log(`ok: ${src.id} [${engine}] (${(files.reduce((s, f) => s + f.bytes, 0) / 1e9).toFixed(2)} GB, ${files.length} files, ${license})`)
}

// おすすめセット。カタログにない id があれば止める
const ids = new Set(models.map((m) => m.id))
const presets = sources.presets ?? []
for (const p of presets) {
  const missing = p.ids.filter((id) => !ids.has(id))
  if (missing.length) throw new Error(`preset ${p.key}: unknown ids ${missing.join(', ')}`)
}
const json = `${JSON.stringify({ version: 2, generatedAt: new Date().toISOString(), presets, models }, null, 2)}\n`
await writeFile(OUT, json)
await writeFile(PUBLIC_OUT, json)
console.log(`wrote ${OUT}`)
console.log(`wrote ${PUBLIC_OUT}`)
