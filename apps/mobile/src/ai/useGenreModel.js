// 画面ごとの「このジャンルで使うモデル」。最後に選んだものを覚えておき、落としてあれば読み込む。
import { useMemo } from 'react'
import { modelsOfGenre } from './catalogView'
import { useModelStatus } from './modelManager'
import { useSelectedModelId } from './preferences'

// genres: 1 つか複数のジャンル（翻訳なら翻訳専用と、ふつうのテキスト生成の両方を選べる）
// only: 選べるモデルをこの id だけに絞る。選んだモデルは prefKey ごとに覚える（既定はジャンルの組み合わせ）
export function useGenreModel(genres, defaultId, { only, prefKey } = {}) {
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
  const [selectedId, select] = useSelectedModelId(
    prefKey ?? list.join('+'),
    defaultId ?? models[0]?.id,
  )
  const model = models.find((m) => m.id === selectedId) ?? null
  const status = useModelStatus(model)
  return {
    models,
    model,
    select,
    status,
    downloaded: status?.state === 'downloaded',
  }
}
