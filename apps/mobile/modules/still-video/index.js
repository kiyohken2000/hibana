// 静止画 1 枚と WAV から mp4 を作る（iOS は AVFoundation、Android は MediaCodec と MediaMuxer）。
// 写真のアプリは音だけのファイルを保存できないので、声を保存するときに動画にする。
import { requireOptionalNativeModule } from 'expo-modules-core'

const Native = requireOptionalNativeModule('StillVideo')

export const isAvailable = !!Native

// imageUri, audioUri, outUri: file:// の URI。size: 動画の一辺（偶数）。outUri を返す
export async function makeStillVideo({ imageUri, audioUri, outUri, size = 720 }) {
  if (!Native) throw new Error('StillVideo is not available')
  return Native.make(imageUri, audioUri, outUri, size)
}
