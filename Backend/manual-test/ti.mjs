// ===== Automatic test: Wazuh vs Threat-Intel alag, aur web se VirusTotal ticket =====
// Chalane ka tareeqa (Backend folder se):  node manual-test/ti.mjs
// MongoDB aur internet ki zaroorat nahi: DB calls stub hain, VirusTotal ka jawab nakli (fetch stub).
process.env.DOTENV_CONFIG_PATH = './manual-test/.no-env'; process.env.DOTENV_CONFIG_QUIET = 'true'
Object.assign(process.env, {
  JWT_SECRET: 'test-jwt', SUPER_ADMIN_EMAIL: 'admin@test.local', SUPER_ADMIN_PASSWORD: 'Adm1n-test-pass',
  SUPER_ADMIN_NAME: 'Test Root', WAZUH_WEBHOOK_SECRET: 'wh-secret-test', CORS_ORIGIN: 'http://localhost:5173',
  VIRUSTOTAL_API_KEY: 'vt-test-key', VIRUSTOTAL_MIN_INTERVAL_MS: '0', ABUSEIPDB_API_KEY: '',
})
const origErr = console.error; console.error = () => {}
let pass = 0, fail = 0
const ok = (c, n, extra = '') => { c ? pass++ : fail++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : extra) }
const section = (t) => console.log(`\n--- ${t} ---`)

const mongoose = (await import('mongoose')).default
mongoose.set('bufferCommands', false)
const { classifyAlert } = await import('../src/utiles/alertClassifier.js')
const { detectIndicator, virusTotalGuiUrl } = await import('../src/utiles/enrichment/indicator.js')

// ---------- 1) classifier ----------
section('1) Alert classifier: Wazuh vs TI')
ok(classifyAlert({ rule: { id: '5710', groups: ['syslog', 'sshd'] } }).source === 'wazuh', 'sshd alert => wazuh')
ok(classifyAlert({ rule: { id: '87105', groups: ['virustotal'] }, data: { virustotal: { malicious: 1 } } }).provider === 'virustotal', 'VirusTotal group => threat_intel/virustotal')
ok(classifyAlert({ rule: { id: '1', groups: [] }, data: { integration: 'virustotal' } }).source === 'threat_intel', 'data.integration=virustotal => threat_intel')
ok(classifyAlert({ rule: { id: '87103' } }).source === 'threat_intel', 'rule id 87100-87199 => threat_intel')
ok(classifyAlert({ rule: { id: '9', groups: ['AbuseIPDB'] } }).provider === 'abuseipdb', 'AbuseIPDB group (case-insensitive) => threat_intel')
ok(classifyAlert({}).source === 'wazuh', 'khali alert crash nahi karta => wazuh')

// ---------- 2) indicator detection ----------
section('2) Indicator detection')
const d = (v) => detectIndicator(v)
ok(d('8.8.8.8')?.type === 'ip', 'IPv4')
ok(d('::ffff:8.8.4.4')?.value === '8.8.4.4', 'IPv4-mapped IPv6 normalize')
ok(d('Example.COM')?.value === 'example.com' && d('example.com').type === 'domain', 'domain lowercase')
ok(d('44d88612fea8a8f36de82e1278abb02f')?.type === 'hash', 'MD5 hash')
ok(d('3395856ce81f2b7382dee72602f798b642f14140')?.type === 'hash', 'SHA1 hash')
ok(d('a'.repeat(64))?.type === 'hash', 'SHA256 hash')
ok(d('hxxp://evil[.]com/x')?.value === 'http://evil.com/x', 'defanged URL theek hota hai')
ok(d('https://evil.com/a?b=1')?.type === 'url', 'URL')
ok(d('not a thing') === null && d('') === null && d(null) === null && d('999.1.1.1') === null, 'ghalat input => null')
ok(virusTotalGuiUrl({ type: 'domain', value: 'a.com' }).endsWith('/domain/a.com'), 'VT GUI link')

// ---------- 3) app + stubs ----------
const { app } = await import('../src/app.js')
const jwt = (await import('jsonwebtoken')).default
const User = (await import('../src/models/users.model.js')).default
const { ROLES } = await import('../src/models/users.model.js')
const Ticket = (await import('../src/models/ticket.model.js')).default
const Alert = (await import('../src/models/Alert.model.js')).default
const IpIntel = (await import('../src/models/ipIntel.model.js')).default
const IndicatorIntel = (await import('../src/models/indicatorIntel.model.js')).default
const Notification = (await import('../src/models/notification.model.js')).default
const AuditLog = (await import('../src/models/auditLog.model.js')).default

const fakeUsers = {
  '64b000000000000000000002': { _id: '64b000000000000000000002', name: 'Analyst Ali', email: 'a@t.local', role: ROLES.SOC_ANALYST, isActive: true },
  '64b000000000000000000003': { _id: '64b000000000000000000003', name: 'Emp Zain', email: 'z@t.local', role: ROLES.EMPLOYEE, isActive: true },
}
User.findById = (id) => { const u = fakeUsers[String(id)] || null; const p = Promise.resolve(u); p.select = async () => u; return p }
User.find = () => ({ select: async () => [] })
Notification.insertMany = async (docs) => docs.map((x, i) => ({ _id: `n${i}`, ...x }))
AuditLog.create = async () => ({})

const tickets = []; const alerts = []; const ipCache = new Map(); const indCache = new Map()
Ticket.create = async (doc) => { const t = { _id: `t${tickets.length + 1}`, ...doc }; tickets.push(t); return t }
Ticket.findOne = (q) => {
  const hit = tickets.find((t) => (!q.source || t.source === q.source) && (!q['intel.indicator'] || t.intel?.indicator === q['intel.indicator']) && (!q.status || q.status.$in.includes(t.status)))
  const p = Promise.resolve(hit || null); p.select = async () => hit || null; return p
}
Ticket.findOneAndUpdate = async () => null
Ticket.updateOne = async () => ({ modifiedCount: 0 })
Ticket.countDocuments = async () => tickets.filter((t) => t.source === 'threat_intel').length
Alert.findOne = async () => null
Alert.create = async (doc) => { const a = { _id: `a${alerts.length + 1}`, ...doc }; alerts.push(a); return a }
Alert.updateOne = async () => ({})
IpIntel.findOne = (q) => ({ lean: async () => ipCache.get(q.ip) || null })
IpIntel.updateOne = async (q, u) => { ipCache.set(q.ip, u.$set) }
IndicatorIntel.findOne = (q) => ({ lean: async () => indCache.get(`${q.type}|${q.value}`) || null })
IndicatorIntel.updateOne = async (q, u) => { indCache.set(`${q.type}|${q.value}`, u.$set) }

// VirusTotal ka nakli jawab: URL dekh kar
let vtCalls = []
const realFetch = globalThis.fetch
const vtStats = (m, s = 0) => ({ data: { attributes: { last_analysis_stats: { malicious: m, suspicious: s, harmless: 60, undetected: 10 }, reputation: -5, country: 'RU', as_owner: 'EvilNet', asn: 1234, last_analysis_date: 1700000000 } } })
globalThis.fetch = async (url, opts) => {
  const u = String(url)
  if (!u.includes('virustotal.com')) return realFetch(url, opts)
  vtCalls.push({ u, key: opts?.headers?.['x-apikey'] })
  if (u.includes('/domains/evil.com')) return new Response(JSON.stringify(vtStats(12)), { status: 200 })
  if (u.includes('/domains/clean.com')) return new Response(JSON.stringify(vtStats(0)), { status: 200 })
  if (u.includes('/ip_addresses/1.2.3.4')) return new Response(JSON.stringify(vtStats(5)), { status: 200 })
  if (u.includes('/files/')) return new Response(JSON.stringify({ data: { attributes: { ...vtStats(40).data.attributes, meaningful_name: 'bad.exe', type_description: 'Win32 EXE', size: 1234 } } }), { status: 200 })
  if (u.includes('/urls/')) return new Response(JSON.stringify(vtStats(1, 2)), { status: 200 })
  if (u.includes('/domains/unseen.com')) return new Response('{}', { status: 404 })
  if (u.includes('/domains/limited.com')) return new Response('{}', { status: 429 })
  return new Response('{}', { status: 500 })
}

const server = await new Promise((r) => { const s = app.listen(0, () => r(s)) })
const base = `http://127.0.0.1:${server.address().port}`
const tok = (p) => jwt.sign(p, process.env.JWT_SECRET, { expiresIn: '1h' })
const T = { admin: tok({ isEnvSuperAdmin: true, role: 'SuperAdmin' }), analyst: tok({ id: '64b000000000000000000002', role: ROLES.SOC_ANALYST }), emp: tok({ id: '64b000000000000000000003', role: ROLES.EMPLOYEE }) }
const call = async (method, path, { token, body, headers = {} } = {}) => {
  const res = await realFetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text(); let json = null; try { json = JSON.parse(text) } catch {}
  return { status: res.status, json }
}
const wh = { 'x-wazuh-secret': 'wh-secret-test' }

// ---------- 3) access ----------
section('3) TI endpoints ka access')
ok((await call('POST', '/api/threat-intel/lookup', { body: { indicator: 'evil.com' } })).status === 401, 'bina login => 401')
ok((await call('POST', '/api/threat-intel/lookup', { token: T.emp, body: { indicator: 'evil.com' } })).status === 403, 'Employee => 403')
ok((await call('GET', '/api/threat-intel/status', { token: T.analyst })).status === 200, 'Analyst status dekh sakta hai')
ok((await call('GET', '/api/tickets?source=threat_intel', { token: T.emp })).status === 403, 'Employee TI tickets list nahi dekh sakta')
ok((await call('GET', '/api/alerts?source=bogus', { token: T.admin })).status === 400, 'ghalat source filter => 400')

// ---------- 4) lookup ----------
section('4) Web se lookup (VirusTotal)')
let r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'nonsense value' } })
ok(r.status === 400, 'ghalat indicator => 400', JSON.stringify(r.json))
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: '192.168.1.5' } })
ok(r.status === 400 && /private/i.test(r.json?.message || ''), 'private IP => 400 (third-party ko nahi jata)')
ok(vtCalls.length === 0, 'private IP par VirusTotal call hui hi nahi')
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'evil.com' } })
ok(r.status === 200 && r.json.data.verdict === 'malicious' && r.json.data.type === 'domain', 'domain: 12 engines malicious => malicious', JSON.stringify(r.json))
ok(vtCalls.at(-1).u.endsWith('/domains/evil.com') && vtCalls.at(-1).key === 'vt-test-key', 'sahi VT endpoint + API key')
const callsBefore = vtCalls.length
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'evil.com' } })
ok(r.json.data.cached === true && vtCalls.length === callsBefore, 'dobara lookup cache se (VT quota nahi jala)')
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'clean.com' } })
ok(r.json.data.verdict === 'clean', 'clean domain => clean')
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'a'.repeat(64) } })
ok(r.json.data.type === 'hash' && r.json.data.virustotal.fileName === 'bad.exe' && r.json.data.verdict === 'malicious', 'file hash: naam + verdict')
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'https://evil.com/x' } })
ok(r.json.data.type === 'url' && /\/urls\/[A-Za-z0-9_-]+$/.test(vtCalls.at(-1).u), 'URL: VT id base64url (padding ke baghair)')
ok(r.json.data.verdict === 'suspicious', '1 malicious + 2 suspicious => suspicious')
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: '1.2.3.4' } })
ok(r.json.data.type === 'ip' && r.json.data.verdict === 'malicious' && r.json.data.virustotal.malicious === 5, 'public IP VT se (5 engines >= 3 => malicious)')
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'unseen.com' } })
ok(r.status === 200 && r.json.data.verdict === 'unknown', 'VT ne kabhi dekha hi nahi (404) => unknown, error nahi')
r = await call('POST', '/api/threat-intel/lookup', { token: T.admin, body: { indicator: 'limited.com' } })
ok(r.status === 429, 'VT rate limit => 429 saaf jawab', JSON.stringify(r.json))

// ---------- 5) ticket ----------
section('5) Web se TI ticket banana')
r = await call('POST', '/api/threat-intel/tickets', { token: T.analyst, body: { indicator: 'evil.com', note: 'Seen in proxy logs' } })
const t1 = tickets.find((t) => t.intel?.indicator === 'evil.com')
ok(r.status === 201 && t1, 'ticket ban gaya', JSON.stringify(r.json))
ok(t1?.source === 'threat_intel' && t1?.intel.provider === 'virustotal' && t1?.intel.indicatorType === 'domain', 'source=threat_intel, provider=virustotal')
ok(t1?.severity === 'High', 'malicious => High severity')
ok(/Analyst note: Seen in proxy logs/.test(t1?.description) && /virustotal\.com\/gui\/domain\/evil\.com/.test(t1?.description), 'description mein note + VT link')
ok(t1?.activity.some((a) => a.type === 'enrichment') && t1.status === 'Open', 'timeline mein intel entry, status Open')
r = await call('POST', '/api/threat-intel/tickets', { token: T.analyst, body: { indicator: 'evil.com' } })
ok(r.status === 409, 'isi indicator par doosra khula ticket => 409')
r = await call('POST', '/api/threat-intel/tickets', { token: T.analyst, body: { indicator: 'clean.com', severity: 'Critical', assignedTo: '64b000000000000000000002' } })
const t2 = tickets.find((t) => t.intel?.indicator === 'clean.com')
ok(r.status === 201 && t2.severity === 'Critical' && t2.status === 'In Progress' && String(t2.assignedTo) === '64b000000000000000000002', 'severity override + assign => In Progress')
r = await call('POST', '/api/threat-intel/tickets', { token: T.analyst, body: { indicator: 'a.com', severity: 'Bogus' } })
ok(r.status === 400, 'ghalat severity => 400')
r = await call('POST', '/api/threat-intel/tickets', { token: T.analyst, body: { indicator: '1.2.3.4' } })
const t3 = tickets.find((t) => t.intel?.indicator === '1.2.3.4')
ok(r.status === 201 && t3.sourceIps[0] === '1.2.3.4', 'IP ticket: sourceIps bhi set')

// ---------- 6) webhook split ----------
section('6) Webhook: Wazuh alert alag, TI alert alag')
const post = (b) => call('POST', '/api/webhooks/wazuh', { headers: wh, body: b })
const before = tickets.length
r = await post({ id: 'w1', agent: { id: '001', name: 'srv1' }, rule: { id: '5710', level: 10, description: 'sshd attack', groups: ['sshd'] }, data: { srcip: '1.2.3.4' } })
ok(r.status === 201 && alerts.at(-1).source === 'wazuh' && tickets.at(-1).source === 'wazuh', 'Wazuh alert => alert.source=wazuh, ticket.source=wazuh', JSON.stringify(r.json))
r = await post({ id: 'w2', agent: { id: '001', name: 'srv1' }, rule: { id: '87105', level: 12, description: 'VirusTotal: Alert - /tmp/x - 30 engines detected this file', groups: ['virustotal'] }, data: { integration: 'virustotal', virustotal: { malicious: 30, source: { file: '/tmp/x' } } } })
ok(r.status === 201 && alerts.at(-1).source === 'threat_intel' && alerts.at(-1).intelProvider === 'virustotal', 'VirusTotal alert => alert.source=threat_intel')
ok(tickets.at(-1).source === 'threat_intel' && tickets.at(-1).intel.provider === 'virustotal', 'uska auto-ticket bhi threat_intel')
ok(r.json.data.source === 'threat_intel' && tickets.length === before + 2, 'response mein source, ticket bana')

// ---------- 7) filters ----------
section('7) List filters')
const seen = []
const origFind = Alert.find
Alert.find = (f) => { seen.push(f); const c = { select: () => c, populate: () => c, sort: () => c, skip: () => c, limit: async () => [] }; return c }
Alert.countDocuments = async () => 0
await call('GET', '/api/alerts?source=wazuh', { token: T.admin })
await call('GET', '/api/alerts?source=threat_intel', { token: T.admin })
ok(JSON.stringify(seen[0].source) === '{"$ne":"threat_intel"}', 'source=wazuh => TI ke ilawa sab (purane alerts bhi)')
ok(seen[1].source === 'threat_intel', 'source=threat_intel => sirf TI')
Alert.find = origFind

server.close()
console.error = origErr
console.log(`\n=== ${pass} passed, ${fail} failed ===`)
process.exit(fail ? 1 : 0)
