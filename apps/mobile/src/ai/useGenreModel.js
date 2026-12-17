// 画面ごとの「このジャンルで使うモデル」。最後に選んだものを覚えておき、落としてあれば読み込む。
import { useMemo } from 'react'
import { modelsOfGenre } from './catalogView'
import { canRunOnDevice } from './llama/models'
import { useModelStatus, useModelStatuses } from './modelManager'
import { useSelectedModelId } from './preferences'

// genres: 1 つか複数のジャンル（翻訳なら翻訳専用と、ふつうのテキスト生成の両方を選べる）
// only: 選べるモデルをこの id だけに絞る。選んだモデルは prefKey ごとに覚える（既定はジャンルの組み合わせ）。
//   同じ prefKey の画面どうしは連動する（ある画面で選び直すと、ほかの画面も同じモデルになる）
// alsoKeys: 選んだとき、ほかの prefKey にも同じモデルを書く
// preferDownloaded（既定 true）: まだ自分で選んでいなくて既定のモデルが落としてないときは、
//   落としてあるモデルを使う（この端末で動くものを先に）。おすすめセットを入れただけで各画面が動くように。
//   覚えはしないので、既定のモデルを落とせばそちらに戻る
const NO_MODELS = []
export function useGenreModel(
  genres,
  defaultId,
  { only, prefKey, alsoKeys, preferDownloaded = true } = {},
) {
  const list = Array.isArray(genres) ? genres : [genres]
  const key = list.join('+') + (only ? `|${only.join(',')}` : '')
  // 複数のジャンルに入るモデルは 1 回だけ出し、この画面で最初に当てはまったジャンルの欄に置く
  const models = useMemo(
    // eslint-disable-line react-hooks/exhaustive-deps
    () => {
      const byId = new Map()
      for (const genre of list)
        for (const m of modelsOfGenre(genre))
          if (!byId.has(m.id) && (!only || only.includes(m.id)))
            byId.set(m.id, { ...m, pickerGenre: genre })
      return [...byId.values()]
    },
    [key],
  )
  const fallbackId = defaultId ?? models[0]?.id
  const [savedId, select, savedChosen] = useSelectedModelId(
    prefKey ?? list.join('+'),
    fallbackId,
    { alsoKeys },
  )
  // ほかの画面と覚え方を分け合っているので、この画面では選べないモデルのこともある。そのときは選んでいない扱い
  const usable = savedId != null && models.some((m) => m.id === savedId)
  const selectedId = usable ? savedId : fallbackId
  const chosen = savedChosen && usable
  const statuses = useModelStatuses(preferDownloaded ? models : NO_MODELS)
  let id = selectedId
  const current = statuses[selectedId]?.state
  if (
    preferDownloaded &&
    !chosen &&
    current &&
    current !== 'unknown' &&
    current !== 'downloaded' &&
    current !== 'downloading'
  ) {
    const ready = models.filter((m) => statuses[m.id]?.state === 'downloaded')
    const pick = ready.find((m) => canRunOnDevice(m).ok) ?? ready[0]
    if (pick) id = pick.id
  }
  const model = models.find((m) => m.id === id) ?? null
  const status = useModelStatus(model)
  return {
    models,
    model,
    select,
    status,
    downloaded: status?.state === 'downloaded',
  }
}
