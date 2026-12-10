// 生の画素（RGBA、上から下）を BMP にして一時ファイルに書く。<Image> でそのまま出せる。
// PNG と違って圧縮しないので、JS だけで速く作れる（512×512 で約 1 MB）。
import * as FileSystem from 'expo-file-system/legacy'

function toBase64(bytes) {
  let s = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step)
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + step))
  return btoa(s)
}

// buffer: { data: Uint8Array, width, height, format: 'rgba' | 'rgb' }
export function encodeBmp({ data, width, height, format }) {
  const channels = format === 'rgb' || format === 'bgr' ? 3 : 4
  const bgrFirst = format === 'bgr' || format === 'bgra'
  const rowSize = Math.ceil((width * 3) / 4) * 4
  const size = 54 + rowSize * height
  const out = new Uint8Array(size)
  const v = new DataView(out.buffer)
  out[0] = 0x42
  out[1] = 0x4d
  v.setUint32(2, size, true)
  v.setUint32(10, 54, true)
  v.setUint32(14, 40, true)
  v.setInt32(18, width, true)
  v.setInt32(22, -height, true) // 負の高さ = 上から下に並べる
  v.setUint16(26, 1, true)
  v.setUint16(28, 24, true)
  v.setUint32(34, rowSize * height, true)
  for (let y = 0; y < height; y += 1) {
    let o = 54 + y * rowSize
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * channels
      const r = data[bgrFirst ? i + 2 : i]
      const g = data[i + 1]
      const b = data[bgrFirst ? i : i + 2]
      out[o] = b
      out[o + 1] = g
      out[o + 2] = r
      o += 3
    }
  }
  return out
}

export async function writeImageFile(buffer) {
  const uri = `${FileSystem.cacheDirectory}hibana-draw-${Date.now()}.bmp`
  await FileSystem.writeAsStringAsync(uri, toBase64(encodeBmp(buffer)), {
    encoding: FileSystem.EncodingType.Base64,
  })
  return uri
}
