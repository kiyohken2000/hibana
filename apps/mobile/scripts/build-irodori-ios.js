// irodori-cpu の iOS 版（modules/irodori-cpu/ios/IrodoriBridge.xcframework）をソースから作る。
// xcframework はリポジトリに入れていない。eas build --local はリポジトリのファイルだけで組み立てるので、
// postinstall（pod install より前）でここを通して作る。Mac 以外（Android の Linux でのビルドなど）では何もしない。
// ソース（cpp/ と vendor/）が前回と同じなら作り直さない。
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFileSync } = require('child_process')

if (process.platform !== 'darwin') process.exit(0)

const root = path.join(__dirname, '..', 'modules', 'irodori-cpu')
const framework = path.join(root, 'ios', 'IrodoriBridge.xcframework')
const stamp = path.join(framework, '.source-hash')

const files = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name)
    return e.isDirectory() ? files(p) : [p]
  })
const hash = crypto.createHash('sha256')
for (const f of [...files(path.join(root, 'cpp')), ...files(path.join(root, 'vendor')), path.join(root, 'scripts', 'build-ios.sh')].sort()) {
  hash.update(path.relative(root, f))
  hash.update(fs.readFileSync(f))
}
const sourceHash = hash.digest('hex')

if (fs.existsSync(path.join(framework, 'Info.plist')) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8').trim() === sourceHash) {
  console.log('[irodori-cpu-ios] IrodoriBridge.xcframework is up to date.')
  process.exit(0)
}

console.log('[irodori-cpu-ios] building IrodoriBridge.xcframework (needs cmake and Xcode)...')
execFileSync('sh', [path.join(root, 'scripts', 'build-ios.sh')], { stdio: 'inherit' })
fs.writeFileSync(stamp, `${sourceHash}\n`)
