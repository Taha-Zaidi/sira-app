// Server-Sent Events ka in-memory hub: kaun sa user kin connections (res) par live hai.
// NOTE: yeh sirf ek Node process ke andar kaam karta hai. Agar backend ko kai instances par
// chalayein to yahan Redis pub/sub (ya similar) lagana hoga.

const clients = new Map(); // recipientKey -> Set<res>
const HEARTBEAT_MS = 25000;
let heartbeat = null;

const safeWrite = (res, chunk) => {
  try {
    res.write(chunk);
    return true;
  } catch {
    return false;
  }
};

function ensureHeartbeat() {
  if (heartbeat) return;
  // Comment line proxies/browsers ko connection zinda dikhati hai
  heartbeat = setInterval(() => {
    for (const set of clients.values()) {
      for (const res of set) safeWrite(res, ": ping\n\n");
    }
  }, HEARTBEAT_MS);
  heartbeat.unref?.();
}

export function addClient(key, res) {
  if (!clients.has(key)) clients.set(key, new Set());
  clients.get(key).add(res);
  ensureHeartbeat();
}

export function removeClient(key, res) {
  const set = clients.get(key);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clients.delete(key);
}

export function sendToUser(key, event, data) {
  const set = clients.get(key);
  if (!set) return 0;
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  let delivered = 0;
  for (const res of set) {
    if (safeWrite(res, frame)) delivered += 1;
  }
  return delivered;
}

// User deactivate ho jaye to uski live connections band kar do
export function closeClientsFor(key) {
  const set = clients.get(key);
  if (!set) return 0;
  const n = set.size;
  for (const res of [...set]) {
    try {
      res.end();
    } catch {
      /* already closed */
    }
  }
  clients.delete(key);
  return n;
}

export const connectedUserCount = () => clients.size;