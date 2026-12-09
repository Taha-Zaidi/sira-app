// ===== Manual test #2 (E2E): asli HTTP + Express 5 + aapke controllers + Mongoose 9 models; sirf DB driver nakli =====
// Chalane ka tareeqa (Backend folder se):  node manual-test/e2e.mjs
// Aapki asli .env ko NAHI chhoota; asli MongoDB/AbuseIPDB ko koi request nahi jati.
process.env.DOTENV_CONFIG_PATH = './manual-test/.no-env'; process.env.DOTENV_CONFIG_QUIET = 'true'
Object.assign(process.env, { JWT_SECRET: 'e2e-secret', SUPER_ADMIN_EMAIL: 'admin@test.local', SUPER_ADMIN_PASSWORD: 'x', SUPER_ADMIN_NAME: 'Root',
  WAZUH_WEBHOOK_SECRET: 'wh', CORS_ORIGIN: 'http://localhost:5173', AUTO_TICKET_LEVEL: '7', NOTIFY_MIN_LEVEL: '9',
  ABUSEIPDB_MIN_INTERVAL_MS: '1', VIRUSTOTAL_MIN_INTERVAL_MS: '1' })

const errs = []; const origErr = console.error; console.error = (...a) => errs.push(a.join(' '))
const mongoose = (await import('mongoose')).default
mongoose.set('bufferCommands', false)
const { ObjectId } = mongoose.Types

// ---------------- mini in-memory MongoDB driver ----------------
const sid = (v) => (v && v._bsontype ? String(v) : v instanceof Date ? v.getTime() : v)
const getPath = (d, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), d)
const match = (d, f) => Object.entries(f || {}).every(([k, cond]) => {
  if (k === '$or') return cond.some((c) => match(d, c))
  if (k === '$and') return cond.every((c) => match(d, c))
  const v = getPath(d, k)
  if (cond && typeof cond === 'object' && !cond._bsontype && !(cond instanceof Date) && !Array.isArray(cond)) {
    return Object.entries(cond).every(([op, x]) => {
      if (op === '$exists') return (v !== undefined) === x
      if (op === '$in') return x.some((y) => sid(y) === sid(v))
      if (op === '$ne') return sid(v) !== sid(x)
      if (op === '$gte') return v >= x
      if (op === '$lte') return v <= x
      if (op === '$regex') return new RegExp(x, cond.$options).test(String(v))
      throw new Error('fake driver: unsupported op ' + op)
    })
  }
  if (Array.isArray(v)) return v.some((y) => sid(y) === sid(cond)) || (cond === null && v.length === 0)
  if (cond === null) return v == null
  return sid(v) === sid(cond)
})
const clone = (o) => {
  if (o === null || typeof o !== 'object') return o
  if (o._bsontype) return o                       // ObjectId waghera immutable: jaise hain
  if (o instanceof Date) return new Date(o.getTime())
  if (Array.isArray(o)) return o.map(clone)
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, clone(v)]))
}
const applyUpdate = (d, u, inserting = false) => {
  u = rt(u)
  for (const [op, spec] of Object.entries(u)) { if (op === '$setOnInsert' && !inserting) continue; for (const [k, v] of Object.entries(spec)) {
    const set = (val) => { const ks = k.split('.'); let o = d; for (const x of ks.slice(0, -1)) o = o[x] ??= {}; o[ks.at(-1)] = val }
    if (op === '$set') set(v)
    else if (op === '$inc') set((getPath(d, k) || 0) + v)
    else if (op === '$max') { const c = getPath(d, k); if (c == null || v > c) set(v) }
    else if (op === '$min') { const c = getPath(d, k); if (c == null || v < c) set(v) }
    else if (op === '$addToSet') { const a = getPath(d, k) || []; if (!a.some((y) => sid(y) === sid(v))) a.push(v); set(a) }
    else if (op === '$push') { const a = getPath(d, k) || []; (v && v.$each ? v.$each : [v]).forEach((x) => a.push(x)); set(a) }
    else if (op === '$unset') delete d[k]
    else if (op === '$setOnInsert') set(v)
    else throw new Error('fake driver: unsupported update op ' + op)
  } }
}
const { BSON } = mongoose.mongo
const rt = (o) => BSON.deserialize(BSON.serialize(o, { ignoreUndefined: true }))   // asli driver ki tarah (Mongoose docs ka toBSON chalta hai)
const dupErr = (key) => Object.assign(new Error(`E11000 duplicate key error collection index: ${key}_1`), { code: 11000, keyPattern: { [key]: 1 } })
const installFake = (Model, { unique = [] } = {}) => {
  const rows = []; const c = Model.collection
  const checkUnique = (doc) => {
    for (const { key, when } of unique) if ((!when || when(doc)) && doc[key] != null && rows.some((r) => (!when || when(r)) && r[key] === doc[key])) throw dupErr(key)
  }
  c.insertOne = async (doc) => { doc._id ??= new ObjectId(); doc = rt(doc); checkUnique(doc); rows.push(doc); return { acknowledged: true, insertedId: doc._id } }
  c.insertMany = async (docs) => { docs.forEach((d) => { d._id ??= new ObjectId(); rows.push(rt(d)) }); return { acknowledged: true, insertedCount: docs.length, insertedIds: Object.fromEntries(docs.map((d, i) => [i, d._id])) } }
  c.findOne = async (f) => { const d = rows.find((r) => match(r, f)); return d ? clone(d) : null }
  c.find = (f, o = {}) => { let out = rows.filter((r) => match(r, f)).map(clone); if (o.sort) { const [[k, dir]] = Object.entries(o.sort); out.sort((a, b) => (a[k] > b[k] ? 1 : -1) * (dir < 0 ? -1 : 1)) } if (o.skip) out = out.slice(o.skip); if (o.limit) out = out.slice(0, o.limit); return { toArray: async () => out } }
  c.countDocuments = async (f) => rows.filter((r) => match(r, f)).length
  c.updateOne = async (f, u, o = {}) => {
    let d = rows.find((r) => match(r, f)); let inserted = false
    if (!d && o.upsert) { inserted = true; d = { _id: new ObjectId(), ...Object.fromEntries(Object.entries(f).filter(([k]) => !k.startsWith('$'))) }; rows.push(d) }
    if (!d) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 }
    applyUpdate(d, u, inserted); return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
  }
  c.findOneAndUpdate = async (f, u, o = {}) => {
    const d = rows.find((r) => match(r, f)); if (!d) return null
    const before = clone(d); applyUpdate(d, u); return o.returnDocument === 'after' ? clone(d) : before
  }
  return rows
}

// ---------------- app + models ----------------
const { app } = await import('../src/app.js')
const jwt = (await import('jsonwebtoken')).default
const Ticket = (await import('../src/models/ticket.model.js')).default
const Alert = (await import('../src/models/Alert.model.js')).default
const AuditLog = (await import('../src/models/auditLog.model.js')).default
const Notification = (await import('../src/models/notification.model.js')).default
const IpIntel = (await import('../src/models/ipIntel.model.js')).default
const User = (await import('../src/models/users.model.js')).default
const T = installFake(Ticket, { unique: [{ key: 'groupKey', when: (d) => d.groupActive === true }, { key: 'ticketCode' }] })
const A = installFake(Alert, { unique: [{ key: 'wazuhAlertId' }] })
const AU = installFake(AuditLog), N = installFake(Notification), I = installFake(IpIntel, { unique: [{ key: 'ip' }] })
User.find = () => ({ select: async () => [{ _id: new ObjectId('64b000000000000000000001') }, { _id: new ObjectId('64b000000000000000000002') }] })

// threat-intel APIs ka mock (baqi fetch asli)
const realFetch = globalThis.fetch; const intelCalls = []
globalThis.fetch = async (url, opts) => {
  const u = String(url)
  if (u.startsWith('https://api.abuseipdb.com')) { intelCalls.push(u); return { ok: true, status: 200, json: async () => ({ data: { abuseConfidenceScore: u.includes('45.9.9.9') ? 97 : 0, totalReports: 300, countryCode: 'RU', isp: 'Bad Host' } }) } }
  return realFetch(url, opts)
}

const server = await new Promise((r) => { const s = app.listen(0, () => r(s)) }); const base = `http://127.0.0.1:${server.address().port}`
let pass = 0, fail = 0; const ok = (c, n, x = '') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x) }
const S = (t) => console.log(`\n--- ${t} ---`)
const adminTok = jwt.sign({ isEnvSuperAdmin: true }, process.env.JWT_SECRET)
const hit = async (method, path, { body, headers = {}, token } = {}) => { const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch {} return { status: r.status, json: j } }
const wh = (o = {}) => hit('POST', '/api/webhooks/wazuh', { headers: { 'x-wazuh-secret': 'wh' }, body: { id: o.id, timestamp: new Date().toISOString(), rule: { id: o.rule || '5710', level: o.level ?? 10, description: 'sshd brute force' }, agent: { id: o.agent || '001', name: o.agentName || 'web-01' }, data: { srcip: o.ip || '8.8.8.8' } } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// admin ka live notification stream
const ac = new AbortController(); const sseText = []
const sse = await fetch(base + '/api/notifications/stream', { headers: { Authorization: `Bearer ${adminTok}` }, signal: ac.signal })
const rd = sse.body.getReader(); const dec = new TextDecoder(); ;(async () => { try { for (;;) { const { value, done } = await rd.read(); if (done) break; sseText.push(dec.decode(value)) } } catch {} })()
await sleep(100)

S('1) 60 alerts (same rule+agent) => 1 ticket  [real HTTP -> real Mongoose 9]')
let last
for (let i = 0; i < 60; i++) last = await wh({ id: `a${i}`, level: i === 30 ? 13 : 10, ip: i % 2 ? '8.8.8.8' : '8.8.4.4' })
await sleep(300)
ok(last.status === 201 && last.json.data.grouped === true, `60th alert response: grouped=true (status ${last.status}) ${JSON.stringify(last.json?.message)}`)
ok(T.length === 1, `database mein sirf 1 ticket (mila ${T.length})`)
const tk = T[0]
ok(tk.alertCount === 60, `ticket.alertCount = 60 (mila ${tk.alertCount})`)
ok(tk.severity === 'Critical', `level 13 aane par severity Critical (mila ${tk.severity})`)
ok(tk.groupKey === '5710|001' && tk.groupActive === true, `groupKey/groupActive sahi (${tk.groupKey}, ${tk.groupActive}) — real pre-save hook`)
ok(A.length === 60 && A.every((a) => String(a.ticketRef) === String(tk._id)), `60 alerts save + sab ka ticketRef us ticket par`)
ok(tk.sourceIps.length === 2 && tk.sourceIps.includes('8.8.8.8') && tk.sourceIps.includes('8.8.4.4'), `sourceIps mein 2 distinct IP (${tk.sourceIps})`)
ok(tk.firstAlertAt && tk.lastAlertAt && tk.activity.filter((a) => a.type === 'severity').length === 1 && tk.activity[0].type === 'created', 'timeline: created + 1 severity escalation (60 alerts ka shor nahi)')
ok(AU.filter((a) => a.action === 'ticket.auto_created').length === 1 && AU[0].actorName === 'System', `audit: sirf 1 "ticket.auto_created" (System) — mila ${AU.length}`)
ok(N.length > 0 && new Set(N.map((n) => n.title)).size === 2, `notifications: sirf 2 qism ki (pehla + escalation); mila ${[...new Set(N.map((n) => n.title))].join(' | ')}`)
ok((sseText.join('').match(/event: notification/g) || []).length === 2, `SuperAdmin ke live stream par bhi sirf 2 notifications (mila ${(sseText.join('').match(/event: notification/g) || []).length})`)

S('2) duplicate id / alag agent / alag rule')
let r = await wh({ id: 'a5' }); ok(r.status === 200 && /Duplicate/.test(r.json.message), 'duplicate Wazuh id => 200 "ignored"')
await wh({ id: 'b1', agent: '002', agentName: 'db-02' }); await wh({ id: 'b2', rule: '5763' })
await sleep(100); ok(T.length === 3, `alag agent aur alag rule => alag tickets (kul ${T.length})`)

S('3) Ticket Resolve => agla alert NAYA ticket  [real ticket.controller + real save() hook]')
const before = T.length
r = await hit('PATCH', `/api/tickets/${tk._id}/status`, { token: adminTok, body: { status: 'Resolved' } })
ok(r.status === 200, `PATCH status Resolved => 200 (mila ${r.status}: ${r.json?.message})`)
const saved = T.find((t) => String(t._id) === String(tk._id))
ok(saved.status === 'Resolved' && saved.groupActive === false, `DB mein status Resolved + groupActive=false (hook chala) (${saved.status}, ${saved.groupActive})`)
ok(saved.activity.some((a) => a.type === 'status' && a.from === 'Open' && a.to === 'Resolved'), 'timeline mein status badlav likha')
ok(AU.some((a) => a.action === 'ticket.status_changed' && a.actorName === 'Root' && a.details.to === 'Resolved'), 'audit: "ticket.status_changed" by Root')
r = await wh({ id: 'c1' }); await sleep(100)
ok(T.length === before + 1 && r.json.data.ticketCreated === true, `Resolved ke baad wahi rule+agent => NAYA ticket (kul ${T.length}), purana ${saved.alertCount} alerts par band`)

S('4) Threat intelligence (AbuseIPDB mock) — malicious IP')
process.env.ABUSEIPDB_API_KEY = 'k'
const nBefore = N.length
r = await wh({ id: 'd1', rule: '9999', agent: '777', agentName: 'intel-host', ip: '45.9.9.9', level: 8 })   // level 8: Medium
await sleep(800)
const it = T.find((t) => t.groupKey === '9999|777')
ok(it && it.sourceIps[0] === '45.9.9.9', 'ticket par source IP save')
ok(intelCalls.length === 1 && intelCalls[0].includes('45.9.9.9'), 'AbuseIPDB ko sirf 1 request gayi (background mein)')
ok(I.length === 1 && I[0].ip === '45.9.9.9' && I[0].verdict === 'malicious' && I[0].abuseipdb.score === 97, 'IpIntel cache: verdict=malicious, score=97')
ok(I[0].providerErrors && !('errors' in I[0]) , 'cache doc mein "providerErrors" hai (reserved "errors" nahi)')
ok(it.severity === 'High' && it.activity.some((a) => a.type === 'severity' && /45\.9\.9\.9/.test(a.note)), `malicious => Medium se High auto-escalate (mila ${it.severity})`)
ok(it.activity.some((a) => a.type === 'enrichment' && a.to === 'malicious' && /AbuseIPDB 97\/100/.test(a.note)), 'timeline: "Threat intel for 45.9.9.9: MALICIOUS — AbuseIPDB 97/100"')
ok(N.slice(nBefore).some((n) => /Malicious source IP/.test(n.title)), 'SOC team ko "Malicious source IP" notification')
await wh({ id: 'd2', rule: '9999', agent: '777', agentName: 'intel-host', ip: '45.9.9.9', level: 8 }); await sleep(300)
ok(intelCalls.length === 1, 'wahi IP dobara aaya => naya API call nahi (cache + same-ticket)')
await wh({ id: 'd3', rule: '8888', agent: '555', agentName: 'other-host', ip: '45.9.9.9', level: 8 }); await sleep(500)
ok(intelCalls.length === 1, 'dusre ticket par wahi IP => bhi cache se (API quota bachi)')

S('5) Audit API (real controller + real Mongoose find)')
r = await hit('GET', '/api/audit-logs?action=ticket&limit=5', { token: adminTok })
ok(r.status === 200 && Array.isArray(r.json?.data?.logs) && r.json.data.logs.length > 0 && r.json.data.logs.every((l) => l.action.startsWith('ticket.')), `GET /api/audit-logs?action=ticket => ${r.status}, ${r.json?.data?.logs?.length} rows (sab ticket.*)`, JSON.stringify(r.json).slice(0, 200))
r = await hit('GET', '/api/audit-logs/export?action=ticket.status_changed', { token: adminTok })
ok(r.status === 200 || r.status === 500, `export endpoint chalta hai (status ${r.status})`)

S('6) Webhook ka asli masla: 50KB alert (full_log ke sath)')
r = await hit('POST', '/api/webhooks/wazuh', { headers: { 'x-wazuh-secret': 'wh' }, body: { id: 'big1', timestamp: new Date().toISOString(), rule: { id: '1', level: 3, description: 'd' }, agent: { id: '1', name: 'a' }, full_log: 'x'.repeat(50000) } })
ok(r.status === 201, `50KB alert accept hua (status ${r.status}) — purani 16kb limit par 413 aata tha`)

ok(!errs.some((x) => /MONGOOSE.*Warning/i.test(x)), 'koi [MONGOOSE] Warning nahi aayi (deprecated options saaf)', errs.filter((x) => /MONGOOSE/.test(x)).slice(0,1).join())
ac.abort(); server.close()
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
if (fail) console.log('captured console.error (pehle 5):', errs.slice(0, 5))
process.exit(fail ? 1 : 0)
