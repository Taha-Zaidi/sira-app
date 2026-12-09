// ===== Manual test #1: aapka ASLI code + asli Express 5 + asli Mongoose 9 (MongoDB ke baghair, driver stub) =====
// Chalane ka tareeqa (Backend folder se):  node manual-test/run.mjs
// Aapki asli .env ko NAHI chhoota (sirf apni dummy values use karta hai); DB mein kuch nahi likhta.
process.env.DOTENV_CONFIG_PATH = './manual-test/.no-env'; process.env.DOTENV_CONFIG_QUIET = 'true'
process.env.JWT_SECRET = 'test-jwt-secret-only-for-this-run'
process.env.SUPER_ADMIN_EMAIL = 'admin@test.local'
process.env.SUPER_ADMIN_PASSWORD = 'Adm1n-test-pass'
process.env.SUPER_ADMIN_NAME = 'Test Root'
process.env.WAZUH_WEBHOOK_SECRET = 'wh-secret-test'
process.env.CORS_ORIGIN = 'http://localhost:5173'
process.env.TRUST_PROXY = '1'

const warnings = []
process.on('warning', (w) => warnings.push(`${w.name}: ${w.message}`))
const errLog = []
const origErr = console.error
console.error = (...a) => { errLog.push(a.join(' ')); }   // [audit]/[notifier] errors capture, screen par spam nahi

const mongoose = (await import('mongoose')).default
mongoose.set('bufferCommands', false)   // DB nahi hai: DB call fauran fail ho (hang na ho)

let pass = 0, fail = 0
const ok = (c, n, extra = '') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : extra) }
const section = (t) => console.log(`\n--- ${t} ---`)

// ---------- 1) BOOT ----------
section('1) App boot (saare routes/models/controllers import)')
const { app } = await import('../src/app.js')
const jwt = (await import('jsonwebtoken')).default
const User = (await import('../src/models/users.model.js')).default
const { ROLES } = await import('../src/models/users.model.js')
ok(typeof app === 'function', 'app.js poora import hua (Express 5 route paths valid, koi import error nahi)')
const server = await new Promise((r) => { const s = app.listen(0, () => r(s)) })
const base = `http://127.0.0.1:${server.address().port}`

// DB users ke liye User.findById stub (asli middleware chalega, sirf lookup nakli)
const fakeUsers = {
  '64b000000000000000000001': { _id: '64b000000000000000000001', name: 'Lead Sara', email: 'lead@t.local', role: ROLES.SOC_LEAD, isActive: true },
  '64b000000000000000000002': { _id: '64b000000000000000000002', name: 'Analyst Ali', email: 'ali@t.local', role: ROLES.SOC_ANALYST, isActive: true },
  '64b000000000000000000003': { _id: '64b000000000000000000003', name: 'Emp Zain', email: 'zain@t.local', role: ROLES.EMPLOYEE, isActive: true },
  '64b000000000000000000004': { _id: '64b000000000000000000004', name: 'Gone', email: 'gone@t.local', role: ROLES.SOC_ANALYST, isActive: false },
}
User.findById = (id) => ({ select: async () => fakeUsers[String(id)] || null })
const tok = (payload) => jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' })
const T = {
  admin: tok({ isEnvSuperAdmin: true, role: 'SuperAdmin' }),
  lead: tok({ id: '64b000000000000000000001', role: ROLES.SOC_LEAD }),
  analyst: tok({ id: '64b000000000000000000002', role: ROLES.SOC_ANALYST }),
  emp: tok({ id: '64b000000000000000000003', role: ROLES.EMPLOYEE }),
  inactive: tok({ id: '64b000000000000000000004', role: ROLES.SOC_ANALYST }),
}
const call = async (method, path, { token, body, headers = {} } = {}) => {
  const res = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text(); let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, json, text, headers: res.headers }
}

// ---------- 2) basic ----------
section('2) 404, CORS, error format')
let r = await call('GET', '/api/nahi-hai')
ok(r.status === 404 && r.json?.success === false && /not found/i.test(r.json.message), '404: unknown route => JSON error')
r = await call('OPTIONS', '/api/tickets', { headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization,content-type' } })
ok(r.headers.get('access-control-allow-origin') === 'http://localhost:5173' && /authorization/i.test(r.headers.get('access-control-allow-headers') || ''), 'CORS preflight: frontend origin + Authorization header allowed')
r = await call('GET', '/api/tickets', { headers: { Origin: 'http://evil.example' } })
ok(r.headers.get('access-control-allow-origin') !== 'http://evil.example', 'CORS: dusre origin ko allow NAHI kiya')

section('3) Authentication (JWT)')
for (const p of ['/api/tickets', '/api/alerts', '/api/stats/overview', '/api/audit-logs', '/api/notifications', '/api/enrichment/status', '/api/auth/users'])
  { r = await call('GET', p); ok(r.status === 401, `bina token ${p} => 401 (got ${r.status})`) }
r = await call('GET', '/api/tickets', { token: 'garbage.token.value' }); ok(r.status === 401, 'kharab token => 401')
r = await call('GET', '/api/tickets', { token: jwt.sign({ isEnvSuperAdmin: true }, 'wrong-secret') }); ok(r.status === 401, 'galat secret se bana token => 401')
r = await call('GET', '/api/tickets', { token: T.inactive }); ok(r.status === 401, 'deactivated user ka token => 401')
r = await call('GET', '/api/auth/me', { token: T.admin })
ok(r.status === 200 && r.json?.data?.role === 'SuperAdmin', '/api/auth/me env SuperAdmin => 200')

section('4) Login (audit DB down hone par bhi login chalna chahiye)')
r = await call('POST', '/api/auth/login', { body: {} }); ok(r.status === 400, `login khali body => 400 (got ${r.status})`)
errLog.length = 0
r = await call('POST', '/api/auth/login', { body: { email: 'admin@test.local', password: 'wrong' } })
ok(r.status === 401 && r.json?.message === 'Invalid credentials', 'galat password => 401 "Invalid credentials" (user ko wajah nahi batayi)')
ok(errLog.some((e) => e.includes('[audit]')), 'failed-login ka audit likhne ki koshish hui (DB band tha, phir bhi request crash nahi)')
r = await call('POST', '/api/auth/login', { body: { email: 'ADMIN@test.local ', password: 'Adm1n-test-pass' } })
ok(r.status === 200 && r.json?.data?.token && r.json.data.user.role === 'SuperAdmin', 'sahi env-admin login => 200 + token (email case/space theek)')
const loginTok = r.json?.data?.token
r = await call('GET', '/api/auth/me', { token: loginTok }); ok(r.status === 200, 'login se mila token /me par chalta hai')

section('5) Role-based access (403 matrix) — asli middleware')
const expectAllowed = (status) => status !== 401 && status !== 403
const OID = '64b0000000000000000000aa'
const matrix = [
  // [method, path, {role: shouldBeAllowed}]
  ['GET', '/api/audit-logs', { admin: 1, lead: 0, analyst: 0, emp: 0 }],
  ['GET', '/api/audit-logs/summary', { admin: 1, lead: 0, analyst: 0, emp: 0 }],
  ['GET', '/api/audit-logs/export', { admin: 1, lead: 0, analyst: 0, emp: 0 }],
  ['GET', '/api/stats/overview', { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['GET', '/api/stats/threats', { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['GET', '/api/stats/report', { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['GET', '/api/enrichment/status', { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['GET', '/api/alerts', { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['GET', `/api/tickets/${OID}/alerts`, { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['POST', `/api/tickets/${OID}/enrich`, { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['PATCH', `/api/tickets/${OID}/assign`, { admin: 1, lead: 1, analyst: 0, emp: 0 }],
  ['PATCH', `/api/tickets/${OID}/status`, { admin: 1, lead: 1, analyst: 1, emp: 0 }],
  ['GET', '/api/auth/users', { admin: 1, lead: 1, analyst: 0, emp: 0 }],
  ['GET', '/api/tickets', { admin: 1, lead: 1, analyst: 1, emp: 1 }],
  ['GET', '/api/notifications', { admin: 1, lead: 1, analyst: 1, emp: 1 }],
]
for (const [method, path, rules] of matrix) {
  const out = []
  for (const role of ['admin', 'lead', 'analyst', 'emp']) {
    const x = await call(method, path, { token: T[role], body: method === 'GET' ? undefined : {} })
    const allowed = expectAllowed(x.status)
    if (allowed !== Boolean(rules[role])) out.push(`${role}: expected ${rules[role] ? 'allow' : '403'}, got ${x.status}`)
  }
  ok(out.length === 0, `${method.padEnd(5)} ${path.replace(OID, ':id').padEnd(34)} admin/lead/analyst/employee ke haq theek`, out.join(' | '))
}
r = await call('GET', '/api/enrichment/status', { token: T.analyst })
ok(r.status === 200 && r.json.data.enabled === false && r.json.data.providers.abuseipdb === false, 'enrichment status: key na hone par enabled=false')
process.env.ABUSEIPDB_API_KEY = 'x'
r = await call('GET', '/api/enrichment/status', { token: T.analyst })
ok(r.json.data.enabled === true && r.json.data.providers.abuseipdb === true && r.json.data.providers.virustotal === false, 'key set karte hi (restart ke baghair) enabled=true')
delete process.env.ABUSEIPDB_API_KEY

section('6) DB band ho to bhi server zinda + saaf JSON error')
r = await call('GET', '/api/stats/overview', { token: T.admin })
ok(r.status === 500 && r.json?.success === false && !/at .*\.js:\d+/.test(r.text), `DB error => 500 JSON, stack trace leak nahi (status ${r.status})`)
r = await call('GET', '/api/notifications', { token: T.admin }); ok(r.status === 500 && r.json?.success === false, 'notifications list bhi saaf 500')
r = await call('GET', '/api/auth/me', { token: T.admin }); ok(r.status === 200, 'is ke baad bhi server chal raha (crash nahi)')

section('7) Wazuh webhook security + body limit')
const alertBody = { id: 'x1', rule: { id: '5710', level: 10, description: 'd' }, agent: { id: '001', name: 'a' } }
r = await call('POST', '/api/webhooks/wazuh', { body: alertBody }); ok(r.status === 401, 'webhook bina secret => 401')
r = await call('POST', '/api/webhooks/wazuh', { body: alertBody, headers: { 'x-wazuh-secret': 'wrong' } }); ok(r.status === 401, 'webhook galat secret => 401')
r = await call('POST', '/api/webhooks/wazuh', { body: alertBody, headers: { 'x-wazuh-secret': 'wh-secret-test' } })
ok(r.status !== 401 && r.status !== 404, `webhook sahi secret: auth pass, aage DB tak gaya (status ${r.status} — DB band hone ki wajah se 500 theek hai)`)
const big = { ...alertBody, full_log: 'x'.repeat(20000) }
r = await call('POST', '/api/webhooks/wazuh', { body: big, headers: { 'x-wazuh-secret': 'wh-secret-test' } })
ok(r.status !== 413, `20KB ka alert (full_log ke sath) reject nahi hota (status ${r.status}; 500 = DB band hai, theek)`)

// ---------- 8) SSE ----------
section('8) Live notifications (SSE) — asli Express 5 stream')
const { sendToUser, closeClientsFor, connectedUserCount } = await import('../src/utiles/sseHub.js')
const ctrl = new AbortController()
const sse = await fetch(base + '/api/notifications/stream', { headers: { Authorization: `Bearer ${T.analyst}` }, signal: ctrl.signal })
ok(sse.status === 200 && sse.headers.get('content-type').startsWith('text/event-stream'), 'SSE: 200 + text/event-stream')
const chunks = []; const reader = sse.body.getReader(); const dec = new TextDecoder()
;(async () => { try { for (;;) { const { value, done } = await reader.read(); if (done) break; chunks.push(dec.decode(value)) } } catch {} })()
await new Promise((r) => setTimeout(r, 200))
ok(chunks.join('').includes('event: ready'), 'SSE: "ready" event mila')
ok(connectedUserCount() === 1, 'hub mein analyst registered')
sendToUser('64b000000000000000000002', 'notification', { _id: 'n1', title: 'Hello Ali' })
await new Promise((r) => setTimeout(r, 150))
ok(chunks.join('').includes('Hello Ali'), 'SSE: analyst ko push turant mili')
ok(!(await call('GET', '/api/notifications/stream', { token: 'bad' })).text.includes('event:'), 'SSE: bina sahi token stream nahi khulti')
closeClientsFor('64b000000000000000000002'); await new Promise((r) => setTimeout(r, 150))
ok(connectedUserCount() === 0, 'user deactivate (closeClientsFor): stream band')
ctrl.abort()

// ---------- 9) Mongoose 9 schema / hooks (driver stub) ----------
section('9) Mongoose 9: schema, indexes, hooks')
const Ticket = (await import('../src/models/ticket.model.js')).default
const AuditLog = (await import('../src/models/auditLog.model.js')).default
const IpIntel = (await import('../src/models/ipIntel.model.js')).default
const Notification = (await import('../src/models/notification.model.js')).default
await import('../src/models/Alert.model.js')

ok(!warnings.some((w) => /MONGOOSE/i.test(w)), 'koi [MONGOOSE] warning nahi (reserved "errors" field theek ho chuka)', warnings.join(' | '))
const idx = Ticket.schema.indexes().find(([k]) => k.groupKey)
ok(idx && idx[1].unique === true && idx[1].partialFilterExpression?.groupActive === true, 'Ticket: groupKey par PARTIAL UNIQUE index (groupActive:true)')
const ttl = AuditLog.schema.indexes().find(([, o]) => o.expireAfterSeconds)
ok(ttl && ttl[1].expireAfterSeconds === 365 * 86400, 'AuditLog: TTL 365 din (default)')

// driver stubs: insertOne/updateOne
let inserted = []
for (const M of [Ticket, AuditLog, Notification, IpIntel]) {
  M.collection.insertOne = async (doc) => { inserted.push({ model: M.modelName, doc }); return { acknowledged: true, insertedId: doc._id } }
  M.collection.updateOne = async () => ({ acknowledged: true, matchedCount: 1, modifiedCount: 1 })
}
const t = new Ticket({ ticketCode: 'SOC-1', title: 't', description: 'd', groupKey: '5710|001', status: 'Open' })
await t.save()
ok(t.groupActive === true && inserted.at(-1).doc.groupActive === true, 'pre-save hook (Mongoose 9): Open ticket => groupActive=true DB mein jata hai')
t.status = 'Resolved'; await t.save()
ok(t.groupActive === false, 'pre-save hook: Resolved => groupActive=false (naya alert naya ticket banayega)')
const plain = new Ticket({ ticketCode: 'SOC-2', title: 't', description: 'd', status: 'Open' }); await plain.save()
ok(plain.groupActive === false && plain.alertCount === 1 && Array.isArray(plain.sourceIps), 'bina groupKey wala ticket: groupActive=false, alertCount=1, sourceIps=[]')

let blocked = 0
for (const fn of [() => AuditLog.updateOne({}, { $set: { a: 1 } }).exec(), () => AuditLog.deleteMany({}).exec(), () => AuditLog.findOneAndUpdate({}, { a: 1 }).exec(), () => AuditLog.deleteOne({}).exec(), () => AuditLog.replaceOne({}, {}).exec()]) {
  try { await fn() } catch (e) { if (/immutable/i.test(e.message)) blocked++ }
}
ok(blocked === 5, `AuditLog: update/delete/replace/findOneAndUpdate sab BLOCK (${blocked}/5)`)
const old = new AuditLog({ action: 'a.b' }); old.isNew = false
let saveBlocked = false; try { await old.save() } catch (e) { saveBlocked = /immutable/i.test(e.message) }
ok(saveBlocked, 'AuditLog: maujooda entry ko save() se badalna bhi block')
const { logAudit } = await import('../src/utiles/audit.js')
inserted = []
await logAudit({ ip: '::ffff:10.1.2.3', headers: { 'user-agent': 'UA' }, user: { _id: 'env-superadmin', isEnvSuperAdmin: true, name: 'Root', email: 'r@x', role: 'SuperAdmin' } }, { action: 'user.created', target: { type: 'user', id: 'u1', label: 'a@b' }, details: { role: 'X' } })
const a = inserted.at(-1)?.doc
ok(a && a.action === 'user.created' && a.actorName === 'Root' && a.ip === '10.1.2.3' && a.actor === null && a.createdAt, 'logAudit asli model se DB tak sahi document (IP saaf, actor null)')

// notifier -> SSE end-to-end (Notification.insertMany stub)
Notification.collection.insertMany = async (docs) => ({ acknowledged: true, insertedCount: docs.length, insertedIds: Object.fromEntries(docs.map((d, i) => [i, d._id])) })
const { notifyUsers } = await import('../src/utiles/notifier.js')
const c2 = new AbortController()
const s2 = await fetch(base + '/api/notifications/stream', { headers: { Authorization: `Bearer ${T.emp}` }, signal: c2.signal })
const ch2 = []; const rd2 = s2.body.getReader(); ;(async () => { try { for (;;) { const { value, done } = await rd2.read(); if (done) break; ch2.push(dec.decode(value)) } } catch {} })()
await new Promise((r) => setTimeout(r, 150))
const n = await notifyUsers(['64b000000000000000000003'], { type: 'ticket_comment', title: 'Naya comment', message: 'Ali: hello', severity: 'High', link: '/dashboard/cases/1' })
await new Promise((r) => setTimeout(r, 150))
ok(n === 1 && ch2.join('').includes('Naya comment'), 'notifyUsers (asli notifier + Notification model) => Employee ke browser stream tak push')
c2.abort()

console.log(`\n=== ${pass} passed, ${fail} failed ===`)
server.close(); process.exit(fail ? 1 : 0)
