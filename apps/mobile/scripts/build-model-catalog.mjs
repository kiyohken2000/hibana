#!/usr/bin/env node
// catalog.sources.json から catalog.json を作る（apps/landing/public/models.json にも同じものを書く）。
// 各リポジトリの今のリビジョン（コミットハッシュ）と、各ファイルのサイズと sha256（LFS の oid）を
// Hugging Face の公開 API から引いて固定する。URL はリビジョン付きにする。
//
//   node scripts/build-model-catalog.mjs          # 全部を引き直す
//   node scripts/build-model-catalog.mjs --keep   # catalog.json にあるモデルはリビジョンを変えない
//
// 引き直してリビジョンが変わったモデルは、標準出力に出す（差し替えに気づくため）。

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
  const info = await repoInfo(src.repo)
  const revision = keep && prev?.repo === src.repo ? prev.revision : info.sha
  const tree = await filesAt(src.repo, revision)
  const files = src.files.map((f) => {
    const entry = tree.get(f.path)
    if (!entry) throw new Error(`${src.id}: ${f.path} not found in ${src.repo}@${revision}`)
    return {
      role: f.role,
      name: f.path.split('/').pop(),
      url: `${HF}/${src.repo}/resolve/${revision}/${f.path}`,
      bytes: entry.size,
      sha256: entry.lfs?.oid ?? null,
    }
  })
  if (prev && prev.revision !== revision) {
    console.log(`changed: ${src.id} ${prev.revision} -> ${revision}`)
  }
  const { files: _files, ...meta } = src
  if (info.gated) console.log(`warning: ${src.id} is gated (needs a login to download)`)
  models.push({ ...meta, license: info.license, revision, files })
  console.log(`ok: ${src.id} (${(files.reduce((s, f) => s + f.bytes, 0) / 1e9).toFixed(2)} GB, ${info.license})`)
}

const json = `${JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), models }, null, 2)}\n`
await writeFile(OUT, json)
await writeFile(PUBLIC_OUT, json)
console.log(`wrote ${OUT}`)
console.log(`wrote ${PUBLIC_OUT}`)
