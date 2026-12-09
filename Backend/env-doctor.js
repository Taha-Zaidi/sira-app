// .env ki sehat check karta hai — values KABHI print nahi karta (sirf "set hai / length / format").
// Chalane ka tareeqa (Backend folder se):   node env-doctor.js
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const file = path.resolve(process.argv[2] || ".env");
if (!fs.existsSync(file)) {
  console.log(`❌ ${file} nahi mili. Backend folder se chalayein, ya path dein: node env-doctor.js path/to/.env`);
  process.exit(1);
}
const env = dotenv.parse(fs.readFileSync(file));
let bad = 0, warn = 0;
const ok = (m) => console.log(`✅ ${m}`);
const no = (m) => { bad++; console.log(`❌ ${m}`); };
const wn = (m) => { warn++; console.log(`⚠️  ${m}`); };
const get = (k) => (env[k] ?? "").trim();
const len = (k) => `${get(k).length} chars`;

console.log(`File: ${file}  (values print NAHI hote)\n`);

// ---- zaroori ----
const port = get("PORT");
if (!port) wn("PORT set nahi -> backend 5000 par chalega (frontend VITE_API_URL ka port bhi wahi hona chahiye)");
else if (!/^\d+$/.test(port) || +port < 1 || +port > 65535) no(`PORT=${port} sahi number nahi`);
else ok(`PORT = ${port}   (frontend ki sira/.env mein VITE_API_URL=http://localhost:${port} hona chahiye)`);

const mongo = get("MONGODB_URL");
if (!mongo) no("MONGODB_URL set nahi (backend start hi nahi hoga)");
else if (!/^mongodb(\+srv)?:\/\//.test(mongo)) no("MONGODB_URL 'mongodb://' ya 'mongodb+srv://' se shuru nahi hota");
else {
  ok(`MONGODB_URL set (${mongo.startsWith("mongodb+srv") ? "Atlas/SRV" : "standard"} format)`);
  if (mongo.endsWith("/")) no("MONGODB_URL aakhir mein '/' hai: code khud '/soc' jodta hai, '//soc' ban jayega. '/' hata dein");
  if (/\/[A-Za-z0-9_-]+(\?|$)/.test(mongo.replace(/^mongodb(\+srv)?:\/\/[^/]+/, "")) && !mongo.endsWith("/"))
    wn("MONGODB_URL mein database ka naam/options pehle se hain: code '/soc' aur jodta hai. Sirf host tak rakhein (…mongodb.net)");
  if (/<password>|<db_password>|<username>/i.test(mongo)) no("MONGODB_URL mein '<password>' placeholder abhi baqi hai");
}

const jwtS = get("JWT_SECRET");
if (!jwtS) no("JWT_SECRET set nahi (login kaam nahi karega)");
else if (jwtS.length < 24) wn(`JWT_SECRET chhota hai (${len("JWT_SECRET")}); kam az kam 32 random characters rakhein`);
else ok(`JWT_SECRET set (${len("JWT_SECRET")})`);

const ae = get("SUPER_ADMIN_EMAIL"), ap = get("SUPER_ADMIN_PASSWORD");
if (!ae || !ap) no("SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD set nahi (SuperAdmin login nahi hoga)");
else {
  ok(`SuperAdmin email set, password set (${len("SUPER_ADMIN_PASSWORD")})`);
  if (ap.length < 10) wn("SuperAdmin password chhota hai (10+ characters rakhein)");
  if (ae !== ae.toLowerCase()) wn("SUPER_ADMIN_EMAIL mein capital letters hain (login lowercase se compare hota hai, theek hai; phir bhi lowercase rakhna behtar)");
}

const wh = get("WAZUH_WEBHOOK_SECRET");
if (!wh) no("WAZUH_WEBHOOK_SECRET set nahi (webhook hamesha 401 dega, test script bhi nahi chalegi)");
else if (/change-this|secret-key|^secret$|^test$|^123/i.test(wh)) no("WAZUH_WEBHOOK_SECRET default/kamzor lagta hai: koi lamba random secret rakhein");
else if (wh.length < 16) wn(`WAZUH_WEBHOOK_SECRET chhota hai (${len("WAZUH_WEBHOOK_SECRET")})`);
else ok(`WAZUH_WEBHOOK_SECRET set (${len("WAZUH_WEBHOOK_SECRET")})`);

// ---- CORS ----
const cors = get("CORS_ORIGIN");
if (!cors) wn("CORS_ORIGIN set nahi -> har website API ko call kar sakti hai. Frontend ka origin likhein, jaise http://localhost:5173");
else if (cors === "*") wn("CORS_ORIGIN=* : sab origins allowed. Production mein sirf frontend ka origin rakhein");
else if (cors.endsWith("/")) no(`CORS_ORIGIN '${cors}' ke aakhir mein '/' hai: browser origin kabhi '/' ke sath nahi hota, isliye frontend BLOCK ho jayega`);
else if (!/^https?:\/\/[^/]+$/.test(cors)) wn(`CORS_ORIGIN '${cors}' ka format origin jaisa nahi (http://host:port, bina path ke)`);
else ok(`CORS_ORIGIN = ${cors}   (frontend isi address se khulna chahiye; localhost aur 127.0.0.1 alag origins hain!)`);

// ---- optional ----
for (const k of ["AUTO_TICKET_LEVEL", "NOTIFY_MIN_LEVEL"]) {
  if (get(k) && !/^\d+$/.test(get(k))) no(`${k} number hona chahiye`);
  else if (get(k)) ok(`${k} = ${get(k)}`);
}
const ab = get("ABUSEIPDB_API_KEY"), vt = get("VIRUSTOTAL_API_KEY");
console.log(ab || vt ? `✅ Threat intel: ${[ab && "AbuseIPDB", vt && "VirusTotal"].filter(Boolean).join(" + ")} key set` : "ℹ️  Threat intel keys set nahi (IP reputation band rahegi; optional)");
if (get("TRUST_PROXY")) ok(`TRUST_PROXY = ${get("TRUST_PROXY")}`);
if (get("AUDIT_RETENTION_DAYS")) ok(`AUDIT_RETENTION_DAYS = ${get("AUDIT_RETENTION_DAYS")}`);

console.log(`\n${bad ? `❌ ${bad} masla` : "✅ Koi bara masla nahi"}${warn ? `, ⚠️  ${warn} ehtiyat` : ""}.`);
process.exit(bad ? 1 : 0);
