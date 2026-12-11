// ONNX Runtime の iOS 版（xcframework）を NuGet の公式パッケージから取り出して vendor/onnxruntime-c に置く。
// download.onnxruntime.ai が使えないための回り道。版と sha256 を固定し、合わなければ止める。
// すでに置いてあれば何もしない。
const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')

const VERSION = '1.24.3'
const NUPKG_SHA256 = 'e4ab3b236c1b803e1e7167fe9a75caa1b82a2fd4ae82abbd130937c07517bcdb'
const XCFRAMEWORK_ZIP_SHA256 = 'c0be787ef509d06261f0e5232a381de577f38a5ea60d7d9810ed014c99e90142'
const URL = `https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/${VERSION}/microsoft.ml.onnxruntime.${VERSION}.nupkg`

const dest = path.join(__dirname, '..', 'vendor', 'onnxruntime-c')
const framework = path.join(dest, 'onnxruntime.xcframework')

if (process.platform !== 'darwin') process.exit(0)
if (fs.existsSync(path.join(framework, 'Info.plist'))) {
  console.log(`[onnxruntime-ios] ${VERSION} is already in place.`)
  process.exit(0)
}

const sha256 = (file) =>
  crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ort-ios-'))
try {
  const nupkg = path.join(tmp, 'ort.nupkg')
  console.log(`[onnxruntime-ios] downloading Microsoft.ML.OnnxRuntime ${VERSION} from NuGet (125 MB)...`)
  execFileSync('curl', ['-fsSL', '-o', nupkg, URL], { stdio: 'inherit' })
  if (sha256(nupkg) !== NUPKG_SHA256) throw new Error('nupkg sha256 mismatch')
  execFileSync('unzip', ['-q', '-o', nupkg, 'runtimes/ios/native/onnxruntime.xcframework.zip', '-d', tmp])
  const zip = path.join(tmp, 'runtimes/ios/native/onnxruntime.xcframework.zip')
  if (sha256(zip) !== XCFRAMEWORK_ZIP_SHA256) throw new Error('xcframework zip sha256 mismatch')
  fs.rmSync(framework, { recursive: true, force: true })
  execFileSync('unzip', ['-q', '-o', zip, '-d', dest])
  // ヘッダーは pod の source_files として見せる（onnxruntime-react-native が "onnxruntime_cxx_api.h" で読むため）
  const headers = path.join(dest, 'Headers')
  fs.rmSync(headers, { recursive: true, force: true })
  fs.cpSync(path.join(framework, 'ios-arm64', 'onnxruntime.framework', 'Headers'), headers, { recursive: true })
  console.log(`[onnxruntime-ios] ${VERSION} ready in vendor/onnxruntime-c.`)
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
