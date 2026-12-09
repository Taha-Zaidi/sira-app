// Backend ke har relative import ko check karta hai: file maujood hai? naam wala export maujood hai?
// Chalane ka tareeqa (Backend folder se):   node check-imports.js
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "src");

const walk = (d) =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []
  );

const exportsOf = (file) => {
  const s = fs.readFileSync(file, "utf8");
  const names = new Set();
  let m;
  const r1 = /export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([\w$]+)/g;
  while ((m = r1.exec(s))) names.add(m[1]);
  const r2 = /export\s*\{([^}]+)\}/g;
  while ((m = r2.exec(s))) m[1].split(",").forEach((x) => names.add(x.trim().split(/\s+as\s+/).pop()));
  if (/export\s+default/.test(s)) names.add("default");
  return names;
};

let problems = 0;
let checked = 0;
const rel = (p) => path.relative(root, p).replaceAll("\\", "/");

for (const file of walk(root)) {
  const src = fs.readFileSync(file, "utf8");
  // import <clause> from "./x"   (clause mein quotes/semicolon nahi, taake agle import mein na ghuse)
  const re = /import\s+([^'";]*?)\s*from\s*["'](\.{1,2}\/[^"']+)["']|import\s*["'](\.{1,2}\/[^"']+)["']/g;
  let m;
  while ((m = re.exec(src))) {
    const spec = m[2] || m[3];
    const clause = (m[1] || "").trim();
    checked += 1;
    const target = path.resolve(path.dirname(file), spec);

    if (!fs.existsSync(target)) {
      problems += 1;
      console.log(`❌ FILE MISSING : ${rel(target)}\n     (is file ko import karti hai: ${rel(file)})`);
      continue;
    }
    if (!clause) continue;

    const available = exportsOf(target);
    const named = (clause.match(/\{([^}]*)\}/)?.[1] || "")
      .split(",").map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    for (const n of named) {
      if (!available.has(n)) {
        problems += 1;
        console.log(`❌ EXPORT MISSING: "${n}" ${rel(target)} mein nahi hai\n     (import: ${rel(file)}) -> shayad purani file hai, naya version copy karein`);
      }
    }
    const def = clause.replace(/\{[^}]*\}/, "").replace(/,/g, "").trim();
    if (def && !def.startsWith("*") && !available.has("default")) {
      problems += 1;
      console.log(`❌ DEFAULT EXPORT MISSING: ${rel(target)}\n     (import: ${rel(file)})`);
    }
  }
}

console.log(problems ? `\n${problems} masla/masail mile (${checked} imports check hue).` : `✅ Sab theek: ${checked} imports check hue, koi file/export missing nahi.`);
process.exit(problems ? 1 : 0);
