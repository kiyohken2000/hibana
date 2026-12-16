// 「読み取り」の型。写真から決まった形の JSON を作る。schema は llama.rn の response_format に渡し、
// 文法で縛る（小さいモデルでも壊れた JSON を出さない）。prompt は中身の意味を伝える。
// 見本の画像は scripts/samples/build.sh で作る。内容はすべて架空。

/* eslint-disable global-require */
export const TEMPLATES = [
  {
    key: 'receipt',
    icon: 'receipt-outline',
    sample: require('../../../assets/samples/receipt.jpg'),
    schema: {
      type: 'object',
      properties: {
        store: { type: 'string' },
        date: { type: 'string' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, price: { type: 'integer' } },
            required: ['name', 'price'],
          },
        },
        total: { type: 'integer' },
      },
      required: ['store', 'date', 'items', 'total'],
    },
  },
  {
    key: 'card',
    icon: 'card-outline',
    sample: require('../../../assets/samples/card.jpg'),
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        company: { type: 'string' },
        title: { type: 'string' },
        phone: { type: 'string' },
        email: { type: 'string' },
        address: { type: 'string' },
      },
      required: ['name', 'company', 'title', 'phone', 'email', 'address'],
    },
  },
  {
    key: 'list',
    icon: 'list-outline',
    sample: require('../../../assets/samples/memo.jpg'),
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, quantity: { type: 'string' } },
            required: ['name', 'quantity'],
          },
        },
      },
      required: ['title', 'items'],
    },
  },
  {
    key: 'table',
    icon: 'grid-outline',
    sample: require('../../../assets/samples/table.jpg'),
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        columns: { type: 'array', items: { type: 'string' } },
        rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
      },
      required: ['title', 'columns', 'rows'],
    },
  },
]
/* eslint-enable global-require */

export const templateOf = (key) => TEMPLATES.find((tp) => tp.key === key) ?? TEMPLATES[0]

export const responseFormatOf = (template) => ({
  type: 'json_schema',
  json_schema: { strict: true, schema: template.schema },
})

// 文法で縛っていても、途中で止めたときなどは閉じていないことがある。読めなければ null
export function parseJson(text) {
  const s = (text ?? '').trim()
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(s.slice(start, end + 1))
  } catch {
    return null
  }
}

// レシートの品目の合計が「合計」と合うか。合えばモデルが正しく読めた見込みが高い
export function receiptCheck(data) {
  const items = Array.isArray(data?.items) ? data.items : []
  const sum = items.reduce((a, it) => a + (Number.isFinite(it?.price) ? it.price : 0), 0)
  return { sum, ok: items.length > 0 && sum === data?.total }
}

const csvCell = (v) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\n')

// 表にできる型だけ CSV にする。できなければ null
export function csvOf(key, data, labels) {
  if (!data) return null
  if (key === 'receipt') {
    const items = Array.isArray(data.items) ? data.items : []
    return toCsv([
      [labels.item, labels.price],
      ...items.map((it) => [it.name, it.price]),
      [labels.total, data.total],
    ])
  }
  if (key === 'table') {
    const rows = Array.isArray(data.rows) ? data.rows : []
    return toCsv([data.columns ?? [], ...rows])
  }
  if (key === 'list') {
    const items = Array.isArray(data.items) ? data.items : []
    return toCsv([[labels.item, labels.quantity], ...items.map((it) => [it.name, it.quantity])])
  }
  return null
}

const mdCell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')
const mdTable = (head, rows) =>
  [head, head.map(() => '---'), ...rows].map((r) => `| ${r.map(mdCell).join(' | ')} |`).join('\n')
const yenOf = (n) => (Number.isFinite(n) ? `¥${n.toLocaleString('ja-JP')}` : '—')

// チャットの吹き出しに出す形（Markdown）。labels は extract.fields の訳
export function markdownOf(key, data, labels) {
  if (!data) return ''
  const arr = (v) => (Array.isArray(v) ? v : [])
  if (key === 'receipt') {
    return [
      `**${labels.store}**: ${data.store || '—'}　**${labels.date}**: ${data.date || '—'}`,
      '',
      mdTable(
        [labels.item, labels.price],
        [...arr(data.items).map((it) => [it?.name, yenOf(it?.price)]), [`**${labels.total}**`, `**${yenOf(data.total)}**`]],
      ),
    ].join('\n')
  }
  if (key === 'card') {
    return ['name', 'company', 'title', 'phone', 'email', 'address']
      .map((k) => `- **${labels[k]}**: ${data[k] || '—'}`)
      .join('\n')
  }
  if (key === 'list') {
    return [
      data.title ? `**${data.title}**` : null,
      ...arr(data.items).map((it) => `- ${it?.name ?? ''}${it?.quantity ? `（${it.quantity}）` : ''}`),
    ]
      .filter((l) => l !== null)
      .join('\n')
  }
  if (key === 'table') {
    const cols = arr(data.columns)
    return [data.title ? `**${data.title}**` : null, '', mdTable(cols, arr(data.rows))]
      .filter((l) => l !== null)
      .join('\n')
  }
  return ''
}
