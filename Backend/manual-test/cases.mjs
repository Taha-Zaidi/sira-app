// ===== Automatic test: Case management (stage / category / filters / bulk / export / dashboard) =====
// Chalane ka tareeqa (Backend folder se):  node manual-test/cases.mjs
// MongoDB ki zaroorat nahi: DB calls stub hain.
process.env.DOTENV_CONFIG_PATH = './manual-test/.no-env'; process.env.DOTENV_CONFIG_QUIET = 'true'
Object.assign(process.env, {
  JWT_SECRET: 'test-jwt', SUPER_ADMIN_EMAIL: 'admin@test.local', SUPER_ADMIN_PASSWORD: 'Adm1n-test-pass',
  SUPER_ADMIN_NAME: 'Test Root', WAZUH_WEBHOOK_SECRET: 'wh-secret-test', CORS_ORIGIN: 'http://localhost:5173',
  VIRUSTOTAL_API_KEY: '', ABUSEIPDB_API_KEY: '',
})
console.error = () => {}
let pass = 0, fail = 0
const ok = (c, n, extra = '') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : extra) }
const section = (t) => console.log(`\n--- ${t} ---`)

const mongoose = (await import('mongoose')).default
mongoose.set('bufferCommands', false)
const { categoryFromAlert } = await import('../src/utiles/ticketCategory.js')
const { app } = await import('../src/app.js')
const jwt = (await import('jsonwebtoken')).default
const User = (await import('../src/models/users.model.js')).default
const { ROLES } = await import('../src/models/users.model.js')
const Ticket = (await import('../src/models/ticket.model.js')).default
const Alert = (await import('../src/models/Alert.model.js')).default
const Notification = (await import('../src/models/notification.model.js')).default
const AuditLog = (await import('../src/models/auditLog.model.js')).default

section('1) Category auto-detect')
ok(categoryFromAlert({ rawAlert: { rule: { groups: ['sshd', 'authentication_failures'] } } }) === 'Brute Force', 'sshd failures => Brute Force')
ok(categoryFromAlert({ ruleDescription: 'Port scan detected' }) === 'Intrusion', 'scan => Intrusion (sca se takraav nahi)')
ok(categoryFromAlert({ ruleDescription: 'ClamAV: Virus detected' }) === 'Malware', 'virus => Malware')
ok(categoryFromAlert({ source: 'threat_intel' }) === 'Threat Intel', 'TI => Threat Intel')
ok(categoryFromAlert({}) === 'Other', 'khali => Other')

const A = '64b000000000000000000002', A2 = '64b000000000000000000004', E = '64b000000000000000000003', L = '64b000000000000000000005'
const fakeUsers = {
  [A]: { _id: A, name: 'Analyst Ali', email: 'a@t.local', role: ROLES.SOC_ANALYST, isActive: true },
  [A2]: { _id: A2, name: 'Analyst Sara', email: 's@t.local', role: ROLES.SOC_ANALYST, isActive: true },
  [L]: { _id: L, name: 'Lead Laila', email: 'l@t.local', role: ROLES.SOC_LEAD, isActive: true },
  [E]: { _id: E, name: 'Emp Zain', email: 'z@t.local', role: ROLES.EMPLOYEE, isActive: true },
}
User.findById = (id) => { const u = fakeUsers[String(id)] || null; const p = Promise.resolve(u); p.select = async () => u; return p }
User.findByIdAndUpdate = (id, upd) => { const u = { ...fakeUsers[String(id)], ...upd }; return { select: async () => u } }
Notification.insertMany = async (docs) => docs.map((x, i) => ({ _id: `n${i}`, ...x }))
const audits = []; AuditLog.create = async (d) => { audits.push(d); return d }

// ---- Ticket stubs ----
const created = []
Ticket.create = async (doc) => { const t = { _id: `t${created.length + 1}`, ...doc }; created.push(t); return t }
let lastFind = null, lastSort = null
const chain = (rows) => { const c = { select: () => c, populate: () => c, sort: (s) => { lastSort = s; return c }, skip: () => c, limit: () => c, lean: async () => rows, then: (r, j) => Promise.resolve(rows).then(r, j) }; return c }
const store = new Map()
const mkTicket = (id, extra = {}) => {
  const t = { _id: id, ticketCode: `SOC-${id}`, title: 'Brute force on web01', description: 'x', severity: 'High', status: 'Open', assignedTo: null, activity: [], saved: 0, ...extra }
  t.save = async () => { t.saved += 1; return t }
  store.set(id, t); return t
}
Ticket.findById = async (id) => store.get(String(id)) || null
Ticket.find = (filter) => {
  lastFind = filter
  if (filter?._id?.$in) return Promise.resolve(filter._id.$in.map((i) => store.get(i)).filter(Boolean))
  return chain([{ ticketCode: '=cmd', title: 'Evil, "quoted"', status: 'Open', severity: 'Low', createdAt: new Date(0), updatedAt: new Date(0), assignedTo: { name: 'Ali' } }])
}
Ticket.countDocuments = async () => 1

const server = await new Promise((r) => { const s = app.listen(0, () => r(s)) })
const base = `http://127.0.0.1:${server.address().port}`
const tok = (p) => jwt.sign(p, process.env.JWT_SECRET, { expiresIn: '1h' })
const T = {
  admin: tok({ isEnvSuperAdmin: true, role: 'SuperAdmin' }),
  analyst: tok({ id: A, role: ROLES.SOC_ANALYST }),
  lead: tok({ id: L, role: ROLES.SOC_LEAD }),
  emp: tok({ id: E, role: ROLES.EMPLOYEE }),
}
const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text(); let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, json, text, type: res.headers.get('content-type') || '' }
}
const and = () => lastFind?.$and || []
const has = (pred) => and().some(pred)

section('2) Meta + list filters')
let r = await call('GET', '/api/tickets/meta', { token: T.emp })
ok(r.status === 200 && r.json.data.categories.includes('Phishing') && r.json.data.stages.length === 2, 'meta: lists milti hain')
r = await call('GET', '/api/tickets?stage=incident&category=Other&status=active&q=web(01&sort=severity&order=asc', { token: T.analyst })
ok(r.status === 200, 'list 200', JSON.stringify(r.json))
ok(has((c) => c.stage === 'incident'), 'stage=incident filter')
ok(has((c) => JSON.stringify(c.category) === '{"$in":["Other",null]}'), 'category=Other mein purane (null) bhi')
ok(has((c) => JSON.stringify(c.status) === '{"$in":["Open","In Progress"]}'), 'status=active => Open + In Progress')
ok(has((c) => c.$or?.[0]?.title?.$regex === 'web\\(01'), 'search regex escape hota hai')
ok(JSON.stringify(lastSort) === '{"severity":1,"createdAt":-1}', 'sort whitelist + order')
await call('GET', '/api/tickets?stage=investigation', { token: T.analyst })
ok(has((c) => JSON.stringify(c.stage) === '{"$ne":"incident"}'), 'investigation mein purane (stage nahi) bhi')
await call('GET', '/api/tickets?sort=$where', { token: T.analyst })
ok(JSON.stringify(lastSort) === '{"createdAt":-1}', 'ghalat sort field => default')
r = await call('GET', '/api/tickets?q=abc', { token: T.emp })
ok(has((c) => c.$or?.some((x) => x.createdBy)) && has((c) => c.$or?.some((x) => x.title)), 'Employee: search + sirf apne tickets (dono shartein)')
ok((await call('GET', '/api/tickets?stage=bogus', { token: T.analyst })).status === 400, 'ghalat stage => 400')
ok((await call('GET', '/api/tickets?from=notadate', { token: T.analyst })).status === 400, 'ghalat date => 400')
await call('GET', '/api/tickets?assignedTo=me', { token: T.admin })
ok(has((c) => c._id === null), 'env SuperAdmin assignedTo=me => khali nateeja')
await call('GET', '/api/tickets?from=2026-01-01&to=2026-01-31', { token: T.analyst })
ok(has((c) => c.createdAt?.$lte?.toISOString?.() === '2026-01-31T23:59:59.999Z' || new Date(c.createdAt?.$lte).toISOString() === '2026-01-31T23:59:59.999Z'), 'to=date poora din shamil')

section('3) Create (stage/category/assign)')
r = await call('POST', '/api/tickets', { token: T.analyst, body: { title: 'Phish mail', description: 'd', assignedTo: A2 } })
ok(r.status === 403, 'Analyst banate waqt assign nahi kar sakta')
r = await call('POST', '/api/tickets', { token: T.lead, body: { title: 'Phish mail', description: 'd', category: 'Phishing', stage: 'incident', priority: 'High', severity: 'Critical', assignedTo: A2, analysisSummary: 'ok' } })
let t = created.at(-1)
ok(r.status === 201 && t.stage === 'incident' && t.category === 'Phishing' && t.priority === 'High', 'Lead: incident + category + priority', JSON.stringify(r.json))
ok(t.status === 'In Progress' && String(t.assignedTo) === A2 && t.activity.length === 3, 'assign ke sath => In Progress + timeline')
r = await call('POST', '/api/tickets', { token: T.emp, body: { title: 'Help', description: 'd', stage: 'incident', severity: 'Critical', analysisSummary: 'x' } })
t = created.at(-1)
ok(r.status === 201 && t.stage === 'investigation' && t.severity === 'High' && t.analysisSummary === undefined, 'Employee: hamesha investigation, Critical => High, analysis ignore')
ok((await call('POST', '/api/tickets', { token: T.lead, body: { title: 'x', description: 'd', category: 'Nope' } })).status === 400, 'ghalat category => 400')

section('4) Details / stage update')
mkTicket('64b0000000000000000000a1', { assignedTo: A2 })
r = await call('PATCH', '/api/tickets/64b0000000000000000000a1', { token: T.analyst, body: { category: 'Malware' } })
ok(r.status === 403, 'doosre analyst ka ticket => 403')
const tk = mkTicket('64b0000000000000000000a2')
r = await call('PATCH', '/api/tickets/64b0000000000000000000a2', { token: T.analyst, body: { category: 'Malware', remediation: '  Block IP  ', title: 'Brute force on web01' } })
ok(r.status === 200 && tk.category === 'Malware' && tk.remediation === 'Block IP' && tk.saved === 1, 'category + remediation save (trim)')
ok(tk.activity.at(-1)?.type === 'updated' && tk.activity.at(-1).note === 'Updated: remediation, category', 'timeline: sirf badle hue fields', tk.activity.at(-1)?.note)
ok(audits.at(-1)?.action === 'ticket.updated', 'audit: ticket.updated')
r = await call('PATCH', '/api/tickets/64b0000000000000000000a2', { token: T.analyst, body: { title: '' } })
ok(r.status === 400, 'khali title => 400')
r = await call('PATCH', '/api/tickets/64b0000000000000000000a2', { token: T.emp, body: { category: 'Malware' } })
ok(r.status === 403, 'Employee details nahi badal sakta')
r = await call('PATCH', '/api/tickets/64b0000000000000000000a2/stage', { token: T.analyst, body: { stage: 'incident' } })
ok(r.status === 200 && tk.stage === 'incident' && tk.activity.at(-1).type === 'stage' && tk.activity.at(-1).from === 'investigation', 'escalate => incident + timeline')
ok(audits.at(-1)?.action === 'ticket.stage_changed', 'audit: stage_changed')
ok((await call('PATCH', '/api/tickets/64b0000000000000000000a2/stage', { token: T.analyst, body: { stage: 'x' } })).status === 400, 'ghalat stage => 400')

section('5) Bulk + export')
const b1 = mkTicket('64b0000000000000000000b1'), b2 = mkTicket('64b0000000000000000000b2', { status: 'Closed' })
ok((await call('PATCH', '/api/tickets/bulk/status', { token: T.analyst, body: { ids: [b1._id], status: 'Closed' } })).status === 403, 'Analyst bulk nahi kar sakta')
r = await call('PATCH', '/api/tickets/bulk/status', { token: T.lead, body: { ids: [b1._id, b2._id, 'bad-id'], status: 'Closed' } })
ok(r.status === 200 && r.json.data.updated === 1 && b1.status === 'Closed' && b1.saved === 1 && b2.saved === 0, 'sirf badalne wale save, ghalat id ignore', JSON.stringify(r.json))
ok((await call('PATCH', '/api/tickets/bulk/status', { token: T.lead, body: { ids: [], status: 'Closed' } })).status === 400, 'khali ids => 400')
r = await call('GET', '/api/tickets/export?stage=incident', { token: T.analyst })
ok(r.status === 200 && r.type.includes('text/csv') && r.text.includes(`"'=cmd"`) && r.text.includes('"Evil, ""quoted"""'), 'CSV: injection se bachav + quoting')
ok((await call('GET', '/api/tickets/export', { token: T.emp })).status === 403, 'Employee export nahi kar sakta')

section('6) Dashboard + monthly')
let alertPipe = null, ticketPipe = null
Alert.aggregate = async (p) => {
  alertPipe = p
  if (p[0].$match?.timestamp?.$gte && !p.some((s) => s.$facet)) return [{ _id: '2026-12', total: 4, critical: 1, high: 1, medium: 1, low: 1 }]
  return [{ counts: [{ _id: { closed: false, sev: 'High' }, count: 3 }, { _id: { closed: true, sev: 'Low' }, count: 2 }], breakdown: [{ _id: 'web01', count: 5 }] }]
}
Ticket.aggregate = async (p) => {
  ticketPipe = p
  return [{
    counts: [
      { _id: { stage: 'incident', closed: false, sev: 'Critical' }, count: 1 },
      { _id: { stage: 'investigation', closed: true, sev: 'Medium' }, count: 4 },
    ],
    categories: [{ _id: { stage: 'incident', category: 'Malware' }, count: 1 }],
  }]
}
r = await call('GET', '/api/stats/dashboard?from=2026-11-01&to=2026-12-01&scope=mine', { token: T.analyst })
const dsh = r.json?.data
ok(r.status === 200 && dsh.scope === 'mine', 'dashboard 200, scope mine', JSON.stringify(r.json))
ok(dsh.alerts.open.total === 3 && dsh.alerts.open.bySeverity.High === 3 && dsh.alerts.closed.total === 2, 'alerts open/closed by severity')
ok(dsh.incidents.open.bySeverity.Critical === 1 && dsh.investigations.closed.total === 4, 'incident / investigation alag')
ok(dsh.incidents.breakdown[0]?.name === 'Malware' && dsh.alerts.breakdown[0]?.name === 'web01', 'breakdown')
ok(JSON.stringify(ticketPipe[0].$match).includes(A) && alertPipe.some((s) => s.$match?.['tk.assignedTo']), 'mine => sirf mere tickets/alerts')
r = await call('GET', '/api/stats/dashboard?scope=mine', { token: T.admin })
ok(r.json.data.scope === 'all' && !JSON.stringify(ticketPipe[0].$match).includes('assignedTo'), 'env SuperAdmin => all')
ok((await call('GET', '/api/stats/dashboard?from=2026-12-01&to=2026-01-01', { token: T.analyst })).status === 400, 'from > to => 400')
ok((await call('GET', '/api/stats/dashboard', { token: T.emp })).status === 403, 'Employee dashboard stats nahi')
r = await call('GET', '/api/stats/monthly?type=alert&months=6', { token: T.analyst })
const series = r.json?.data?.series || []
ok(r.status === 200 && series.length === 6 && series.every((x) => /^\d{4}-\d{2}$/.test(x.month)), '6 mahine, khali mahine bhi', JSON.stringify(r.json))
ok(series.at(-1).total === 4 && series.at(-1).critical === 1 && series[0].total === 0, 'is mahine ka data merge, purane khali')
Ticket.aggregate = async (p) => { ticketPipe = p; return [] }
await call('GET', '/api/stats/monthly?type=incident', { token: T.analyst })
ok(ticketPipe[0].$match.stage === 'incident', 'incident trend sirf incidents')

section('7) Alerts filters + profile')
let alertFilter = null
Alert.find = (f) => { alertFilter = f; return chain([]) }
Alert.countDocuments = async () => 0
r = await call('GET', '/api/alerts?severity=High&q=ssh&from=2026-01-01', { token: T.analyst })
ok(r.status === 200 && alertFilter.ruleLevel.$gte === 9 && alertFilter.ruleLevel.$lt === 12 && alertFilter.$or.length === 3 && alertFilter.timestamp.$gte, 'severity => level range, search, date')
ok((await call('GET', '/api/alerts?severity=Huge', { token: T.analyst })).status === 400, 'ghalat severity => 400')
r = await call('PATCH', '/api/auth/me', { token: T.analyst, body: { name: '  Ali Raza ' } })
ok(r.status === 200 && r.json.data.name === 'Ali Raza', 'profile naam update (trim)')
ok((await call('PATCH', '/api/auth/me', { token: T.admin, body: { name: 'X Y' } })).status === 400, 'env SuperAdmin => 400')
ok((await call('PATCH', '/api/auth/me', { token: T.analyst, body: { name: 'A' } })).status === 400, 'chhota naam => 400')

section('8) Health route')
r = await call('GET', '/')
ok(r.status === 200 && r.text === 'Hello World', 'GET / ab 404 nahi')

server.close()
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
process.exit(fail ? 1 : 0)
