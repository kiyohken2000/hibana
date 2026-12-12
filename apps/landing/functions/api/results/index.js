// POST /api/results: 標準ベンチか決定モデルのベンチの結果を 1 件登録する。返すのは { ok, id }。
// 本文: { ownerToken, result }。result はアプリの bench/standard.js か bench/decision.js が作ったもの。
// ありえない値（負の数、桁外れの速さ）ははじく。正しいアプリからかは、まだ確かめていない（attested = 0）。
import { json, sha256Hex } from './_shared'

const MAX_BODY = 64 * 1024
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const int = (v) => (num(v) == null ? null : Math.round(v))
const str = (v, max = 200) => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : null)
const within = (v, lo, hi) => v == null || (v >= lo && v <= hi)

// 物理的にありえない値（スマホの LLM で 1 秒に 1,000 トークンなど）を見つける
function invalid(r) {
  const s = r.short ?? {}
  const l = r.long ?? {}
  const checks = [
    within(num(r.loadMs), 0, 30 * 60 * 1000),
    within(num(r.peakMemoryBytes), 0, 64 * 1024 ** 3),
    within(num(s.ttftMs), 0, 10 * 60 * 1000),
    within(num(s.predictedPerSec), 0, 1000),
    within(num(l.promptPerSec), 0, 100000),
    within(num(l.predictedPerSec), 0, 1000),
    within(num(r.sustained?.avgTokPerSec), 0, 1000),
    within(num(r.sustained?.retention), 0, 5),
    within(num(r.perSec), 0, 10000),
    within(num(r.yesno?.accuracy), 0, 1),
    within(num(r.choice?.accuracy), 0, 1),
  ]
  return checks.some((ok) => !ok)
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ ok: false, error: 'D1 binding "DB" is missing' }, 500)
  const raw = await request.text()
  if (raw.length > MAX_BODY) return json({ ok: false, error: 'too large' }, 413)
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ ok: false, error: 'invalid json' }, 400)
  }
  const token = str(body.ownerToken, 200)
  const r = body.result ?? {}
  const kind = r.kind === 'decision' ? 'decision' : 'standard'
  if (!token || token.length < 32) return json({ ok: false, error: 'missing owner token' }, 400)
  if (!int(r.benchVersion) || !str(r.model?.id) || !r.env) return json({ ok: false, error: 'not a bench result' }, 400)
  if (kind === 'standard' && num(r.short?.predictedPerSec) == null) return json({ ok: false, error: 'missing tok/s' }, 400)
  if (kind === 'decision' && num(r.perSec) == null) return json({ ok: false, error: 'missing items/s' }, 400)
  if (invalid(r)) return json({ ok: false, error: 'values out of range' }, 422)

  // 中身の文（プロンプトや出力）は入っていないはずだが、念のため数値と環境の欄だけを残す
  const kept = {
    kind,
    benchVersion: r.benchVersion,
    fixtureVersion: r.fixtureVersion,
    startedAt: r.startedAt,
    model: r.model,
    env: r.env,
    gpu: r.gpu,
    backend: r.backend,
    reasonNoGPU: r.reasonNoGPU,
    loadMs: r.loadMs,
    short: r.short,
    long: r.long,
    sustained: r.sustained,
    yesno: r.yesno,
    choice: r.choice,
    perSec: r.perSec,
    peakMemoryBytes: r.peakMemoryBytes,
  }
  const accuracy =
    kind === 'decision' && r.yesno && r.choice
      ? (num(r.yesno.accuracy) * r.yesno.items + num(r.choice.accuracy) * r.choice.items) / (r.yesno.items + r.choice.items)
      : null
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16)
  try {
    await env.DB.prepare(
      `INSERT INTO hibana_bench_results (id, owner_hash, kind, bench_version, fixture_version, started_at, model_id, model_name,
        model_quant, model_sha256, model_revision, device, device_id, os, ram_bytes, is_device, runtime, runtime_version,
        app_version, gpu, thermal_start, charging_start, load_ms, ttft_ms, tg_short, pp_long, tg_long, sustained_avg, retention,
        items_per_sec, accuracy, peak_memory, json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        await sha256Hex(token),
        kind,
        int(r.benchVersion),
        int(r.fixtureVersion),
        int(r.startedAt),
        str(r.model.id),
        str(r.model.name),
        str(r.model.quant, 50),
        str(r.model.sha256, 100),
        str(r.model.revision, 100),
        str(r.env.device),
        str(r.env.deviceId, 100),
        str(r.env.os, 100),
        int(r.env.ramBytes),
        r.env.isDevice === false ? 0 : 1,
        str(r.env.runtime, 50),
        str(r.env.runtimeVersion, 100),
        str(r.env.appVersion, 50),
        // gpu の欄: 0 = CPU、1 = GPU、2 = NPU（Android の Hexagon。backend は新しいアプリだけが送る）
        r.backend === 'npu' ? 2 : r.gpu ? 1 : 0,
        str(r.env.thermalAtStart, 50),
        r.env.chargingAtStart == null ? null : r.env.chargingAtStart ? 1 : 0,
        int(r.loadMs),
        int(r.short?.ttftMs),
        num(r.short?.predictedPerSec),
        num(r.long?.promptPerSec),
        num(r.long?.predictedPerSec),
        num(r.sustained?.avgTokPerSec),
        num(r.sustained?.retention),
        num(r.perSec),
        accuracy,
        int(r.peakMemoryBytes),
        JSON.stringify(kept),
      )
      .run()
    return json({ ok: true, id })
  } catch (e) {
    return json({ ok: false, error: String(e?.message ?? e) }, 500)
  }
}
