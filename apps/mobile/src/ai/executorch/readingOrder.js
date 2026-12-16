// OCR で読めた行を、人が読む順に並べる。
// ライブラリの並べ方は傾いた写真で行が入れ替わるので、文字の傾きを打ち消した座標で並べ直す。
// lines: [{ text, quad: [左上, 右上, 右下, 左下] }]
const COLUMN_GAP = 0.06 // 全体の幅のこの割合より広い縦の空きがあれば、段の境目とみなす

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

export function inReadingOrder(lines) {
  if (lines.length < 2) return lines
  // 横長の行だけで傾きを測る（1 文字だけの枠は向きが当てにならない）
  const tilts = lines
    .map(({ quad: [tl, tr, , bl] }) => ({
      angle: Math.atan2(tr.y - tl.y, tr.x - tl.x),
      wide:
        Math.hypot(tr.x - tl.x, tr.y - tl.y) >
        2 * Math.hypot(bl.x - tl.x, bl.y - tl.y),
    }))
    .filter((x) => x.wide)
  const angle = tilts.length ? median(tilts.map((x) => x.angle)) : 0
  const cos = Math.cos(-angle)
  const sin = Math.sin(-angle)

  const boxes = lines.map((line) => {
    const [tl, tr, br, bl] = line.quad.map((p) => ({
      x: p.x * cos - p.y * sin,
      y: p.x * sin + p.y * cos,
    }))
    return {
      line,
      left: Math.min(tl.x, bl.x),
      right: Math.max(tr.x, br.x),
      mid: (tl.y + tr.y + br.y + bl.y) / 4,
      height: (bl.y - tl.y + br.y - tr.y) / 2,
    }
  })

  // 左から見ていき、どの行もかからない広い空きで段を分ける
  const byLeft = [...boxes].sort((a, b) => a.left - b.left)
  const right = Math.max(...boxes.map((b) => b.right))
  const gap = (right - byLeft[0].left) * COLUMN_GAP
  const columns = []
  let edge = -Infinity
  byLeft.forEach((b) => {
    if (!columns.length || b.left - edge >= gap) columns.push([])
    columns[columns.length - 1].push(b)
    edge = Math.max(edge, b.right)
  })

  return columns.flatMap((column) => {
    const rows = []
    column
      .sort((a, b) => a.mid - b.mid)
      .forEach((b) => {
        const row = rows[rows.length - 1]
        const same =
          row && b.mid - row[0].mid < 0.5 * Math.min(b.height, row[0].height)
        if (same) row.push(b)
        else rows.push([b])
      })
    return rows.flatMap((row) =>
      row.sort((a, b) => a.left - b.left).map((b) => b.line),
    )
  })
}
