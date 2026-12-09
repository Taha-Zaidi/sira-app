// Wazuh ke baghair test alerts webhook par bhejta hai (Node 18+).
//
//   node -r dotenv/config send-test-alerts.js                 -> 8 mixed sample alerts
//   node -r dotenv/config send-test-alerts.js burst [N]       -> ek hi rule+agent ke N alerts (grouping test), default 50
//   node -r dotenv/config send-test-alerts.js enrich <ip>     -> 1 alert jiska source IP <ip> ho (threat-intel test)
//
// NOTE: 203.0.113.x / 198.51.100.x / 192.168.x jaise IPs "reserved/private" hain, un par reputation
// check nahi hota. Threat-intel test ke liye "enrich" mode mein koi ASAL public IP dein.

import fs from "node:fs";

const port = process.env.PORT || 5000;
const url = process.env.TEST_WEBHOOK_URL || `http://localhost:${port}/api/webhooks/wazuh`;
const secret = process.env.WAZUH_WEBHOOK_SECRET;

if (!secret) {
  console.error("WAZUH_WEBHOOK_SECRET .env mein nahi mila.");
  process.exit(1);
}

const mode = process.argv[2] || "samples";
console.log(`Target: ${url}`);
const stamp = Date.now();


// ---------- WSL support ----------
// WSL (Windows ke andar Linux) ka "localhost" Windows ka localhost nahi hota. Agar backend Windows par chal raha
// ho (PowerShell/CMD) aur yeh script WSL mein, to 127.0.0.1 par kuch nahi milta. Isliye Windows host ke IPs bhi dekhte hain.
const safeRead = (f) => {
  try {
    return fs.readFileSync(f, "utf8");
  } catch {
    return "";
  }
};
const isWSL = Boolean(process.env.WSL_DISTRO_NAME) || /microsoft/i.test(safeRead("/proc/version"));

// /proc/net/route ka default gateway (little-endian hex) -> "192.168.32.1"
export function parseDefaultGateway(text) {
  for (const line of String(text).split("\n").slice(1)) {
    const cols = line.trim().split(/\s+/);
    if (cols[1] === "00000000" && /^[0-9A-Fa-f]{8}$/.test(cols[2] || "")) {
      const h = cols[2];
      return [h.slice(6, 8), h.slice(4, 6), h.slice(2, 4), h.slice(0, 2)].map((x) => parseInt(x, 16)).join(".");
    }
  }
  return null;
}

export function parseNameservers(text) {
  return [...String(text).matchAll(/^nameserver\s+(\d{1,3}(?:\.\d{1,3}){3})/gm)].map((m) => m[1]);
}

function windowsHostIps() {
  if (!isWSL) return [];
  const gw = parseDefaultGateway(safeRead(process.env.SIRA_PROC_ROUTE || "/proc/net/route"));
  const ns = parseNameservers(safeRead(process.env.SIRA_RESOLV_CONF || "/etc/resolv.conf"));
  return [...new Set([gw, ...ns].filter((ip) => ip && ip !== "127.0.0.1" && !ip.startsWith("127.0.0.")))];
}

const HINTS = {
  ECONNREFUSED:
    "Is port par koi backend nahi sun raha. Backend wale terminal mein yeh DO lines aani chahiye:\n" +
    "       Successfully Connected! Hosted on: ...\n" +
    "       http://localhost:<port>\n" +
    "     * Dono lines hain, lekin port alag hai  -> .env mein PORT wahi rakhein jo wahan likha hai (ya upar auto-detect dekhein)\n" +
    "     * Lines NAHI aayin (terminal khali/atka hua) -> backend abhi MongoDB se connect nahi ho paya.\n" +
    "       30 second tak intezar karein (phir 'mongo db error' aayega). Check karein: .env ka MONGODB_URL, internet,\n" +
    "       aur MongoDB Atlas > Network Access mein aapka IP whitelisted hai ya nahi.\n" +
    "     * Terminal mein koi laal error / process band -> woh error mujhe bhej dein.",
  ENOTFOUND: "URL ka host nahi mila. TEST_WEBHOOK_URL ya PORT check karein.",
  ETIMEDOUT: "Backend jawab nahi de raha (timeout). Firewall ya galat IP/port ho sakta hai.",
};

async function post(targetUrl, body) {
  return fetch(targetUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-wazuh-secret": secret },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
}

// Is backend ka pehchan: GET /api/alerts bina token ke 401 + {success:false} deta hai
async function detectBackend() {
  const ports = [...new Set([Number(port), 3000, 5000, 5001, 4000, 8000, 8080])];
  const hosts = ["127.0.0.1", ...windowsHostIps()];
  const combos = hosts.flatMap((h) => ports.map((p) => ({ host: h, port: p })));
  const hits = await Promise.all(
    combos.map(async ({ host, port: p }) => {
      try {
        const res = await fetch(`http://${host}:${p}/api/alerts`, { signal: AbortSignal.timeout(1200) });
        const json = await res.json().catch(() => null);
        return res.status === 401 && json && json.success === false ? { host, port: p } : null;
      } catch {
        return null;
      }
    })
  );
  return hits.find(Boolean) || null;
}

let activeUrl = url;
let probed = false;

async function send(body) {
  let res;
  try {
    try {
      res = await post(activeUrl, body);
    } catch (err) {
      // Node 18+ par "localhost" kabhi IPv6 (::1) par jata hai jabke backend IPv4 par sun raha hota hai
      const code = err.cause?.code || err.code;
      if (code === "ECONNREFUSED" && activeUrl.includes("//localhost")) {
        activeUrl = activeUrl.replace("//localhost", "//127.0.0.1");
        res = await post(activeUrl, body);
      } else {
        throw err;
      }
    }
  } catch (err) {
    const code = err.cause?.code || err.code || err.name || "UNKNOWN";

    // Port galat ho sakta hai: aam ports par is backend ko dhoondo
    if (code === "ECONNREFUSED" && !probed && !process.env.TEST_WEBHOOK_URL) {
      probed = true;
      const found = await detectBackend();
      if (found) {
        const old = new URL(activeUrl);
        activeUrl = `http://${found.host}:${found.port}/api/webhooks/wazuh`;
        if (found.host !== "127.0.0.1") {
          console.log(`\nℹ️  WSL pehchana gaya: backend Windows par ${found.host}:${found.port} par mil gaya.`);
          console.log("   (WSL ka localhost Windows ka localhost nahi hota, isliye script ne Windows ka IP use kiya.)");
          console.log("   Behtar: script ko Windows terminal (PowerShell/CMD) se chalayein, ya neeche wala WSL note dekhein.\n");
        } else {
          console.log(`\nℹ️  Backend port ${found.port} par mil gaya (script ${old.port} par dhoond rahi thi).`);
          console.log(`   Isay hamesha ke liye theek karne ke liye Backend/.env mein  PORT=${found.port}  rakhein.\n`);
        }
        return send(body);
      }
    }

    console.error("\n❌ Backend se connect nahi ho paya");
    console.error(`   URL    : ${activeUrl}`);
    console.error(`   Wajah  : ${code}${err.cause?.message ? ` (${err.cause.message})` : ""}`);
    console.error(`   Hal    : ${HINTS[code] || err.message}`);
    if (isWSL) {
      console.error("\n   ⚠️  Aap WSL (Linux) terminal mein hain. Agar backend Windows ke terminal (PowerShell/CMD/VS Code) mein chal raha hai,");
      console.error("      to WSL usay 'localhost' par nahi dekh sakta. Teen hal:");
      console.error("      1) (aasaan) Yeh script Windows ke PowerShell/CMD se chalayein:  cd Backend ; node -r dotenv/config send-test-alerts.js burst 50");
      console.error("      2) Backend ko bhi isi WSL terminal mein chalayein (npm run dev), ya");
      console.error("      3) Windows 11: C:\\Users\\<naam>\\.wslconfig mein  [wsl2] networkingMode=mirrored  likhein, phir PowerShell mein  wsl --shutdown");
      const hostIps = windowsHostIps();
      if (hostIps.length) console.error(`      (Windows host ke IPs jo try hue: ${hostIps.join(", ")} -- Windows Firewall inbound rok sakta hai)`);
    }
    if (!process.env.PORT) {
      console.error("   Note   : PORT .env se nahi mila, isliye default 5000 try hua. Script ko is tarah chalayein:");
      console.error("            node -r dotenv/config send-test-alerts.js");
    }
    process.exit(1);
  }

  const json = await res.json().catch(() => ({}));

  if (res.status === 401) {
    console.error("\n❌ HTTP 401: webhook secret match nahi hua.");
    console.error("   Backend/.env ka WAZUH_WEBHOOK_SECRET wahi hona chahiye jo backend ko diya gaya hai (backend restart karein).");
    process.exit(1);
  }
  if (res.status === 404) {
    console.error(`\n❌ HTTP 404: ${activeUrl} par webhook route nahi mila. Port/URL galat ho sakta hai, ya backend purana version hai.`);
    process.exit(1);
  }
  if (res.status >= 500) {
    console.error(`\n❌ HTTP ${res.status}: backend ne error diya: ${json.message || "(koi message nahi)"}`);
    console.error("   Backend wale terminal mein poora error dekhein.");
    process.exit(1);
  }
  return { status: res.status, ...json };
}

const makeAlert = ({ id, level, ruleId, description, agentId, agent, srcip, mitre, ageMs = 0 }) => ({
  id,
  timestamp: new Date(Date.now() - ageMs).toISOString(),
  rule: { id: ruleId, level, description, ...(mitre ? { mitre } : {}) },
  agent: { id: agentId, name: agent },
  data: { srcip },
  location: "/var/log/auth.log",
  full_log: `Test log line for ${description}`,
});

if (mode === "burst") {
  const n = Math.max(2, Number(process.argv[3]) || 50);
  const ips = ["203.0.113.10", "203.0.113.11", "203.0.113.12"];
  let created = 0;
  let grouped = 0;
  let last = null;

  for (let i = 0; i < n; i++) {
    // beech mein ek level-13 alert: ticket ki severity automatically Critical honi chahiye
    const level = i === Math.floor(n / 2) ? 13 : 10;
    const r = await send(
      makeAlert({
        id: `burst-${stamp}-${i}`, level, ruleId: "5712", agentId: "900", agent: "burst-test-01",
        description: "sshd: brute force trying to get access to the system", srcip: ips[i % ips.length],
      })
    );
    if (r.data?.ticketCreated) created += 1;
    if (r.data?.grouped) grouped += 1;
    last = r.data;
  }
  console.log(`\n${n} alerts bheje -> ${created} naya ticket, ${grouped} pehle wale ticket mein group hue.`);
  console.log(`Ticket: ${last?.ticketCode}  | alertCount: ${last?.alertCount}`);
  process.exit(0);
}

if (mode === "enrich") {
  const ip = process.argv[3];
  if (!ip) {
    console.error("Usage: node -r dotenv/config send-test-alerts.js enrich <public-ip>");
    process.exit(1);
  }
  const r = await send(
    makeAlert({
      id: `enrich-${stamp}`, level: 10, ruleId: "5763", agentId: "901", agent: "enrich-test-host",
      description: "sshd: Brute force attack - multiple authentication failures", srcip: ip,
    })
  );
  console.log(`HTTP ${r.status} | ${r.message} | ticket: ${r.data?.ticketCode}`);
  console.log("Ticket kholein: Threat Intelligence card mein kuch second (ya VirusTotal ke wajah se ~15s) baad result aa jayega.");
  process.exit(0);
}

// ---- default: mixed samples ----
const samples = [
  { level: 3, ruleId: "5501", description: "PAM: Login session opened.", agent: "web-server-01", srcip: "10.0.0.15" },
  { level: 5, ruleId: "5402", description: "Successful sudo to ROOT executed.", agent: "web-server-01", srcip: "10.0.0.15",
    mitre: { id: ["T1548"], tactic: ["Privilege Escalation", "Defense Evasion"], technique: ["Abuse Elevation Control Mechanism"] } },
  { level: 7, ruleId: "5710", description: "sshd: Attempt to login using a non-existent user", agent: "web-server-01", srcip: "203.0.113.42",
    mitre: { id: ["T1110"], tactic: ["Credential Access"], technique: ["Brute Force"] } },
  { level: 7, ruleId: "5710", description: "sshd: Attempt to login using a non-existent user", agent: "db-server-02", srcip: "203.0.113.42",
    mitre: { id: ["T1110"], tactic: ["Credential Access"], technique: ["Brute Force"] } },
  { level: 10, ruleId: "5763", description: "sshd: Brute force attack - multiple authentication failures", agent: "db-server-02", srcip: "198.51.100.7",
    mitre: { id: ["T1110"], tactic: ["Credential Access"], technique: ["Brute Force"] } },
  { level: 10, ruleId: "31151", description: "Web server: multiple SQL injection attempts", agent: "web-server-01", srcip: "198.51.100.7",
    mitre: { id: ["T1190"], tactic: ["Initial Access"], technique: ["Exploit Public-Facing Application"] } },
  { level: 12, ruleId: "87105", description: "Malware detected on endpoint (VirusTotal match)", agent: "LAPTOP-22", srcip: "192.168.1.60",
    mitre: { id: ["T1204"], tactic: ["Execution"], technique: ["User Execution"] } },
  { level: 13, ruleId: "100002", description: "Possible ransomware activity: mass file modification detected", agent: "FILESERVER-01", srcip: "192.168.1.44",
    mitre: { id: ["T1486"], tactic: ["Impact"], technique: ["Data Encrypted for Impact"] } },
];

for (const [i, s] of samples.entries()) {
  const r = await send(
    makeAlert({
      id: `test-${stamp}-${i}`, level: s.level, ruleId: s.ruleId, description: s.description,
      agentId: String(100 + i), agent: s.agent, srcip: s.srcip, mitre: s.mitre,
      ageMs: (i % 5) * 24 * 60 * 60 * 1000 + i * 60000, // pichhle ~5 din mein faila hua
    })
  );
  console.log(
    `level ${String(s.level).padStart(2)} -> HTTP ${r.status} | ${r.message} | ticketCreated=${r.data?.ticketCreated} grouped=${r.data?.grouped ?? false}`
  );
}