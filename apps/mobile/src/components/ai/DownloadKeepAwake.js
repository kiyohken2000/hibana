// モデルをダウンロードしているあいだは画面を消さない（消えると止まったり遅くなったりする）。
// どの画面にいても効くように、アプリのいちばん外側に 1 つだけ置く。
import React from 'react'
import { useKeepAwake } from 'expo-keep-awake'
import { useAnyDownloading } from '../../ai/modelManager'

function Awake() {
  useKeepAwake('model-download')
  return null
}

export default function DownloadKeepAwake() {
  return useAnyDownloading() ? <Awake /> : null
}
