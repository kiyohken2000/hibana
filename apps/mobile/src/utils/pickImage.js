// 写真を選ぶか撮って、モデルに渡しやすい大きさ（長辺 1024px の JPEG）にする。
import * as ImagePicker from 'expo-image-picker'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'

const LONG_EDGE = 1024

async function shrink(asset) {
  const long = Math.max(asset.width ?? 0, asset.height ?? 0)
  let ctx = ImageManipulator.manipulate(asset.uri)
  if (long > LONG_EDGE) {
    ctx = ctx.resize(asset.width >= asset.height ? { width: LONG_EDGE } : { height: LONG_EDGE })
  }
  const ref = await ctx.renderAsync()
  const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 })
  return { uri: saved.uri, width: saved.width, height: saved.height }
}

// source: 'library' | 'camera'。multiple は写真を選ぶときだけ効く。取り消したら []。
export async function pickImages({ source = 'library', multiple = false, limit = 20 } = {}) {
  let result
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) return []
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
  } else {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      allowsMultipleSelection: multiple,
      selectionLimit: multiple ? limit : 1,
    })
  }
  if (result.canceled) return []
  const out = []
  for (const asset of result.assets) out.push(await shrink(asset))
  return out
}
