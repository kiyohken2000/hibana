// 写真を選ぶか撮って、モデルに渡しやすい大きさ（長辺 1024px の JPEG）にする。
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'

const LONG_EDGE = 1024

async function shrink(asset, longEdge) {
  const long = Math.max(asset.width ?? 0, asset.height ?? 0)
  let ctx = ImageManipulator.manipulate(asset.uri)
  if (long > longEdge) {
    ctx = ctx.resize(asset.width >= asset.height ? { width: longEdge } : { height: longEdge })
  }
  const ref = await ctx.renderAsync()
  const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 })
  return { uri: saved.uri, width: saved.width, height: saved.height }
}

// すでにある画像を、長辺 longEdge までの JPEG にする
export async function shrinkImage(uri, longEdge) {
  const source = await ImageManipulator.manipulate(uri).renderAsync()
  return shrink({ uri, width: source.width, height: source.height }, longEdge)
}

// 写真の EXIF から撮った場所を読む。iOS は {GPS} の中、Android は GPSLatitude などが平らに入る
export function exifLocation(exif) {
  if (!exif) return null
  const gps = exif['{GPS}']
  const lat = gps?.Latitude ?? exif.GPSLatitude
  const lon = gps?.Longitude ?? exif.GPSLongitude
  const latRef = gps?.LatitudeRef ?? exif.GPSLatitudeRef
  const lonRef = gps?.LongitudeRef ?? exif.GPSLongitudeRef
  const latitude = Number(lat)
  const longitude = Number(lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (latitude === 0 && longitude === 0) return null
  return {
    latitude: latRef === 'S' ? -Math.abs(latitude) : latitude,
    longitude: lonRef === 'W' ? -Math.abs(longitude) : longitude,
  }
}

// source: 'library' | 'camera'。multiple は写真を選ぶときだけ効く。取り消したら []。
// longEdge は縮めたあとの長辺（文字を読むときは大きめにする）。
// withLocation なら EXIF を読み、撮った場所が分かれば location に入れる（縮めた画像には EXIF が残らないため）
export async function pickImages({
  source = 'library',
  multiple = false,
  limit = 20,
  withLocation = false,
  longEdge = LONG_EDGE,
} = {}) {
  let result
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) return []
    result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 1,
      exif: withLocation,
    })
  } else {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsMultipleSelection: multiple,
      selectionLimit: multiple ? limit : 1,
      exif: withLocation,
    })
  }
  if (result.canceled) return []
  const out = []
  for (const asset of result.assets) {
    const small = await shrink(asset, longEdge)
    out.push(withLocation ? { ...small, location: exifLocation(asset.exif) } : small)
  }
  return out
}
