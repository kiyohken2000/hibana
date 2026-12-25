// アプリに入るオープンソースのライセンス一覧（src/licenses.json）を作る。設定 → オープンソースのライセンスで見せる。
// - package.json の dependencies から node_modules をたどった、アプリに入るパッケージ全部
// - npm のパッケージの中に取り込まれているもの（expo-irodori-cpu/vendor の irodori-cpu など）
// 依存を足したり上げたりしたら、もう一度実行する:
//   node scripts/build-licenses.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'licenses.json')

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))
const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.|-|$)/i

function licenseText(dir) {
  if (!existsSync(dir)) return null
  const names = readdirSync(dir).filter((n) => LICENSE_FILE.test(n)).sort()
  if (!names.length) return null
  return names.map((n) => readFileSync(join(dir, n), 'utf8').trim()).join('\n\n')
}

// 依存のパッケージの場所（入れ子の node_modules から上へ探す。Node と同じ順）
function resolvePkg(name, fromDir) {
  let dir = fromDir
  for (;;) {
    const candidate = join(dir, 'node_modules', name, 'package.json')
    if (existsSync(candidate)) return dirname(candidate)
    const parent = dirname(dir)
    if (parent === dir || dir === dirname(root)) return null
    dir = parent
  }
}

const seen = new Map() // dir -> entry
function visit(name, fromDir) {
  const dir = resolvePkg(name, fromDir)
  if (!dir || seen.has(dir)) return
  const pkg = readJson(join(dir, 'package.json'))
  const license =
    typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? pkg.licenses?.map((l) => l.type ?? l).join(' OR ') ?? null
  seen.set(dir, { name: pkg.name ?? name, version: pkg.version ?? '', license, text: licenseText(dir), homepage: pkg.homepage ?? null })
  for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })) visit(dep, dir)
}

const app = readJson(join(root, 'package.json'))
for (const dep of Object.keys(app.dependencies)) visit(dep, root)

const entries = [...seen.values()]
// npm のパッケージの中や modules/ に取り込まれている、ネイティブのライブラリ。一覧の先頭に出す
const irodori = join(root, 'node_modules', 'expo-irodori-cpu', 'vendor', 'irodori-cpu')
const nm = (...p) => join(root, 'node_modules', ...p)
const bundled = [
  {
    name: 'irodori-cpu',
    version: (readFileSync(join(irodori, 'SOURCE.txt'), 'utf8').match(/[0-9a-f]{40}/) ?? [''])[0].slice(0, 7),
    license: 'Apache-2.0',
    text: licenseText(irodori),
    homepage: 'https://github.com/nyosegawa/irodori-cpu',
  },
  { name: 'llama.cpp', version: '', license: 'MIT', text: licenseText(nm('llama.rn', 'vendor', 'llama.cpp')), homepage: 'https://github.com/ggml-org/llama.cpp' },
  { name: 'codec.cpp', version: '', license: 'MIT', text: licenseText(nm('llama.rn', 'vendor', 'codec.cpp')), homepage: null },
  {
    // 中で使っている辞書やライブラリのライセンス（licenses/）も続けて載せる
    name: 'phonemis',
    version: '',
    license: 'MIT',
    text: [
      licenseText(nm('react-native-executorch', 'third-party', 'common', 'phonemis')),
      ...readdirSync(nm('react-native-executorch', 'third-party', 'common', 'phonemis', 'licenses'))
        .sort()
        .map((n) => `--- ${n} ---\n${readFileSync(nm('react-native-executorch', 'third-party', 'common', 'phonemis', 'licenses', n), 'utf8').trim()}`),
    ].join('\n\n'),
    homepage: null,
  },
  {
    // vendor/onnxruntime-c（scripts/fetch-onnxruntime-ios.js が NuGet から取る）と Android の onnxruntime。本文のファイルが入っていないので書いておく
    name: 'ONNX Runtime',
    version: '',
    license: 'MIT',
    text: `MIT License\n\nCopyright (c) Microsoft Corporation\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.`,
    homepage: 'https://github.com/microsoft/onnxruntime',
  },
].map((e) => {
  if (!e.text) throw new Error(`no license text for ${e.name}`)
  return { ...e, bundled: true }
})
entries.push(...bundled)

// 同じ名前と版は 1 つに。本文は同じものを 1 回だけ持つ
const unique = new Map(entries.map((e) => [`${e.name}@${e.version}`, e]))
const texts = []
const textIndex = new Map()
const packages = [...unique.values()]
  .sort((a, b) => (b.bundled ? 1 : 0) - (a.bundled ? 1 : 0) || a.name.localeCompare(b.name))
  .map(({ text, ...e }) => {
    if (!text) return { ...e, text: null }
    const key = createHash('sha256').update(text).digest('hex')
    if (!textIndex.has(key)) {
      textIndex.set(key, texts.length)
      texts.push(text)
    }
    return { ...e, text: textIndex.get(key) }
  })

writeFileSync(OUT, `${JSON.stringify({ packages, texts })}\n`)
const missing = packages.filter((p) => p.text == null)
console.log(`wrote ${OUT}: ${packages.length} packages, ${texts.length} texts, ${(readFileSync(OUT).length / 1024).toFixed(0)} KB`)
if (missing.length) console.log(`no license file (${missing.length}): ${missing.map((p) => `${p.name} (${p.license})`).join(', ')}`)
const licenses = {}
packages.forEach((p) => { licenses[p.license] = (licenses[p.license] ?? 0) + 1 })
console.log(licenses)
