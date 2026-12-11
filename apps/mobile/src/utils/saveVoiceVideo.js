// 作った声を、アプリのアイコンを映した mp4 にして写真に保存する（写真のアプリは音だけのファイルを置けない）。
// 返り値: 'saved' | 'denied'。作れなかったときは投げる
import * as FileSystem from 'expo-file-system/legacy'
import { Asset } from 'expo-asset'
import {
  requestPermissionsAsync,
  saveToLibraryAsync,
} from 'expo-media-library/legacy'
import { makeStillVideo } from '../../modules/still-video'
import { encodeWav, toBase64 } from './audio'

// eslint-disable-next-line global-require
const ICON = require('../../assets/images/icon/hibana-icon-ios-1024.png')

export async function saveVoiceVideo(samples, sampleRate) {
  const permission = await requestPermissionsAsync(true)
  if (!permission.granted) return 'denied'

  const icon = Asset.fromModule(ICON)
  await icon.downloadAsync()
  const stamp = Date.now()
  const wav = `${FileSystem.cacheDirectory}hibana-voice-${stamp}.wav`
  const mp4 = `${FileSystem.cacheDirectory}hibana-voice-${stamp}.mp4`
  await FileSystem.writeAsStringAsync(
    wav,
    toBase64(encodeWav(samples, sampleRate)),
    { encoding: FileSystem.EncodingType.Base64 },
  )
  try {
    await makeStillVideo({
      imageUri: icon.localUri ?? icon.uri,
      audioUri: wav,
      outUri: mp4,
      size: 720,
    })
    await saveToLibraryAsync(mp4)
    return 'saved'
  } finally {
    FileSystem.deleteAsync(wav, { idempotent: true }).catch(() => {})
    FileSystem.deleteAsync(mp4, { idempotent: true }).catch(() => {})
  }
}
