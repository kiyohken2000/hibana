// 計測の履歴（expo-sqlite）。結果は JSON のまま 1 行に入れ、一覧に要る列だけ別に持つ。
import * as SQLite from 'expo-sqlite'

let dbPromise = null

function db() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const d = await SQLite.openDatabaseAsync('hibana.db')
      await d.execAsync(`
        CREATE TABLE IF NOT EXISTS bench_results (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          started_at INTEGER NOT NULL,
          bench_version INTEGER NOT NULL,
          model_id TEXT NOT NULL,
          device TEXT,
          tg_short REAL,
          json TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS bench_results_started ON bench_results (started_at DESC);
      `)
      return d
    })()
  }
  return dbPromise
}

export async function saveResult(r) {
  const d = await db()
  const res = await d.runAsync(
    'INSERT INTO bench_results (started_at, bench_version, model_id, device, tg_short, json) VALUES (?, ?, ?, ?, ?, ?)',
    r.startedAt,
    r.benchVersion,
    r.model.id,
    r.env.device,
    r.short?.predictedPerSec ?? null,
    JSON.stringify(r),
  )
  return res.lastInsertRowId
}

export async function listResults(limit = 50) {
  const d = await db()
  const rows = await d.getAllAsync(
    'SELECT id, json FROM bench_results ORDER BY started_at DESC LIMIT ?',
    limit,
  )
  return rows.map((row) => ({ id: row.id, ...JSON.parse(row.json) }))
}

export async function deleteResult(id) {
  const d = await db()
  await d.runAsync('DELETE FROM bench_results WHERE id = ?', id)
}

export async function clearResults() {
  const d = await db()
  await d.runAsync('DELETE FROM bench_results')
}

// 登録したときの { id, at }（取り消したら null）を、手元の結果に書き足す
export async function setSubmitted(localId, submitted) {
  const d = await db()
  const row = await d.getFirstAsync(
    'SELECT json FROM bench_results WHERE id = ?',
    localId,
  )
  if (!row) return
  const r = JSON.parse(row.json)
  if (submitted) r.submitted = submitted
  else delete r.submitted
  await d.runAsync(
    'UPDATE bench_results SET json = ? WHERE id = ?',
    JSON.stringify(r),
    localId,
  )
}

// ツール呼び出しテスト（bench/toolcall.js）の結果。速さの履歴とは別の表に入れる
let toolTableReady = null
async function toolDb() {
  const d = await db()
  if (!toolTableReady) {
    toolTableReady = d.execAsync(`
      CREATE TABLE IF NOT EXISTS toolbench_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        started_at INTEGER NOT NULL,
        bench_version INTEGER NOT NULL,
        model_id TEXT NOT NULL,
        json TEXT NOT NULL
      );
    `)
  }
  await toolTableReady
  return d
}

export async function saveToolResult(r) {
  const d = await toolDb()
  const res = await d.runAsync(
    'INSERT INTO toolbench_results (started_at, bench_version, model_id, json) VALUES (?, ?, ?, ?)',
    r.startedAt,
    r.benchVersion,
    r.model.id,
    JSON.stringify(r),
  )
  return res.lastInsertRowId
}

// モデルごとに、いまの版の最新の結果だけ（比べる表に使う）
export async function latestToolResults(benchVersion) {
  const d = await toolDb()
  const rows = await d.getAllAsync(
    'SELECT id, json FROM toolbench_results WHERE bench_version = ? ORDER BY started_at DESC',
    benchVersion,
  )
  const seen = new Set()
  const out = []
  for (const row of rows) {
    const r = { id: row.id, ...JSON.parse(row.json) }
    const key = `${r.model.id}|${r.lang}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(r)
  }
  return out
}

export async function clearToolResults() {
  const d = await toolDb()
  await d.runAsync('DELETE FROM toolbench_results')
}
