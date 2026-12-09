// SIRA branded documents (PDF + Word) from one shared description.
//
// A document looks like:
// {
//   title: "Case report",
//   subtitle?: "Last 7 days",
//   generated: "08 Dec 2026, 12:17 (Asia/Karachi)",
//   preparedBy: "Raheel Siddiqui, SOCLead",
//   filters?: ["Status: Active", ...]          -> "Applied filters" line (page 1)
//   tiles?: [{ label, value, color }]         -> counter tiles (page 1)
//   notice?: "Only the first 1000 ..."        -> orange note (page 1)
//   blocks: [
//     { type: "table", heading?, columns: [{ key, label, width, kind?, lines? }], rows, empty? },
//     { type: "details", heading?, items: [{ label, value, kind? }] },
//     { type: "code", heading?, text },
//     { type: "text", heading?, text },          -> normal prose (client reports)
//   ]
// }
// Column / item kinds: "text" (default), "mono", "severity", "bar" ({ value: 0..1, color }).
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";

export const BRAND = {
  name: "SIRA",
  unit: "Security Operations Center",
  confidential: "Confidential. For internal use by the SIRA security team only.",
  colors: {
    brand: "3b8ef0",
    ink: "1c1f26",
    muted: "6b7280",
    line: "d9dde3",
    headFill: "eef3fb",
    zebra: "f7f8fa",
    codeFill: "f3f4f6",
    track: "e7eaee",
    warn: "f76b15",
  },
};

export const SEVERITIES = ["Critical", "High", "Medium", "Low"];
export const SEVERITY_COLOR = { Critical: "e5484d", High: "f76b15", Medium: "d9a21b", Low: "2fb37a" };
export const STATUS_COLOR = { Open: "3b8ef0", "In Progress": "d9a21b", Resolved: "2fb37a", Closed: "8b93a1" };

/** Wazuh rule level -> severity name (same thresholds as the backend everywhere). */
export const levelToSeverity = (level) => {
  const n = Number(level) || 0;
  if (n >= 12) return "Critical";
  if (n >= 9) return "High";
  if (n >= 6) return "Medium";
  return "Low";
};

/** Date formatters in the viewer's timezone (falls back to UTC on a bad tz). */
export function dateFormatter(tz) {
  let timeZone = "UTC";
  try {
    if (tz) {
      new Intl.DateTimeFormat("en-GB", { timeZone: tz });
      timeZone = tz;
    }
  } catch {
    /* keep UTC */
  }
  const date = new Intl.DateTimeFormat("en-GB", { timeZone, day: "2-digit", month: "short", year: "numeric" });
  const dateTime = new Intl.DateTimeFormat("en-GB", {
    timeZone, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
  const safe = (f) => (d) => (d ? f.format(new Date(d)) : "");
  return { date: safe(date), dateTime: safe(dateTime), timeZone, now: () => `${dateTime.format(new Date())} (${timeZone})` };
}

export const preparedByOf = (user) =>
  user?.name ? `${user.name}${user.role ? `, ${user.role}` : ""}` : BRAND.name;

const PAGE_W = 842;
const PAGE_H = 595; // A4 landscape
const MARGIN = 36;
const CONTENT_W = PAGE_W - MARGIN * 2; // 770

const scaleColumns = (columns) => {
  const sum = columns.reduce((s, c) => s + c.width, 0);
  return columns.map((c) => ({ ...c, width: (c.width * CONTENT_W) / sum }));
};

const barText = (bar) => `${Math.round((bar?.value || 0) * 100)}%`;


/* ================================================================== */
/* PDF                                                                 */
/* ================================================================== */

const hex = (h) => rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);

// Standard PDF fonts only cover WinAnsi; anything else (Urdu, emoji) becomes "?"
// so one odd character can never break a whole export.
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
const pdfSafe = (s) =>
  String(s ?? "").replace(/./gu, (c) => (c.charCodeAt(0) <= 0xff || WIN_ANSI_EXTRA.has(c) ? c : "?"));
const oneLine = (s) => pdfSafe(s).replace(/[\r\n\t]+/g, " ");

// Letterhead ki right side ki lines ko itni jagah milti hai (logo ke baad).
const trim = (font, size, str, maxWidth) => {
  let s = oneLine(str);
  if (font.widthOfTextAtSize(s, size) <= maxWidth) return s;
  while (s.length > 1 && font.widthOfTextAtSize(`${s}…`, size) > maxWidth) s = s.slice(0, -1);
  return `${s}…`;
};


function wrap(text, font, size, width, maxLines = Infinity) {
  const words = oneLine(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = word;
    while (font.widthOfTextAtSize(line, size) > width && line.length > 1) {
      let cut = line.length - 1; // hard-break long tokens (hashes, URLs)
      while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  if (line) lines.push(line);
  if (!lines.length) return [""];
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last && font.widthOfTextAtSize(`${last}…`, size) > width) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

async function renderPdf(doc) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${BRAND.name} ${doc.title}`);
  pdf.setAuthor(doc.preparedBy || BRAND.name);
  pdf.setCreator("SIRA SOC Console");

  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    mono: await pdf.embedFont(StandardFonts.Courier),
  };
  const C = Object.fromEntries(Object.entries(BRAND.colors).map(([k, v]) => [k, hex(v)]));
  const right = PAGE_W - MARGIN;
  const bottom = MARGIN + 26;
  const pages = [];
  let page;
  let y;

  const text = (str, x, ty, { f = fonts.regular, size = 9, color = C.ink, align = "left" } = {}) => {
    const s = oneLine(str);
    const dx = align === "right" ? x - f.widthOfTextAtSize(s, size) : x;
    page.drawText(s, { x: dx, y: ty, size, font: f, color });
  };

  const bolt = (x, top, s) => {
    const path = "M 13 2 L 4 14 L 11 14 L 10 22 L 20 9 L 13 9 Z";
    page.drawSvgPath(path, { x, y: top, scale: s / 24, color: rgb(1, 1, 1) });
  };

  const letterhead = (first) => {
    const top = PAGE_H - MARGIN;
    const mark = first ? 30 : 18;
    page.drawRectangle({ x: MARGIN, y: top - mark, width: mark, height: mark, color: C.brand });
    bolt(MARGIN + mark * 0.12, top - mark * 0.12, mark * 0.76);
    const tx = MARGIN + mark + 10;
    if (!first) {
      text(`${BRAND.name}  ${doc.title}`, tx, top - 13, { f: fonts.bold, size: 11 });
      text(doc.generated, right, top - 13, { size: 8, color: C.muted, align: "right" });
      page.drawRectangle({ x: MARGIN, y: top - mark - 8, width: CONTENT_W, height: 1, color: C.line });
      return top - mark - 8;
    }
    let x = tx; // letter-spaced wordmark
    for (const ch of BRAND.name) {
      text(ch, x, top - 17, { f: fonts.bold, size: 20 });
      x += fonts.bold.widthOfTextAtSize(ch, 20) + 3;
    }
    text(BRAND.unit, tx, top - 30, { size: 9, color: C.muted });
    // Letterhead ki right column "Security Operations Center" ke baad shuru hoti hai
    const leftEnd = tx + fonts.regular.widthOfTextAtSize(BRAND.unit, 9) + 14;
    const metaWidth = right - leftEnd;
    text(trim(fonts.bold, 15, doc.title, metaWidth), right, top - 14, { f: fonts.bold, size: 15, align: "right" });

    // Lamba subtitle (client, engagement, reference) right column mein nahi samata:
    // usay rule ke neeche poori chaurai par ek line mein likh dete hain.
    // Chhota ho to title ke *neeche* pehli meta line banta hai (title ke upar nahi chadhta).
    const subtitle = doc.subtitle ? oneLine(doc.subtitle) : "";
    const stacked = subtitle && fonts.regular.widthOfTextAtSize(subtitle, 8.5) > metaWidth;
    const rest = [
      subtitle && !stacked && subtitle,
      `Generated ${doc.generated}`,
      doc.preparedBy && `Prepared by ${doc.preparedBy}`,
    ].filter(Boolean);
    rest.forEach((m, i) => text(trim(fonts.regular, 8.5, m, metaWidth), right, top - 27 - i * 11, { size: 8.5, color: C.muted, align: "right" }));

    let lineY = Math.min(top - 50, top - 27 - (rest.length - 1) * 11 - 10);
    page.drawRectangle({ x: MARGIN, y: lineY, width: CONTENT_W, height: 2, color: C.brand });
    if (stacked) {
      let shown = subtitle;
      while (shown.length > 1 && fonts.regular.widthOfTextAtSize(shown, 8.5) > CONTENT_W) shown = shown.slice(0, -1);
      text(shown === subtitle ? shown : `${shown}…`, MARGIN, lineY - 12, { size: 8.5, color: C.muted });
      lineY -= 16;
    }
    return lineY;
  };

  const addPage = (first = false) => {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = letterhead(first) - 8;
  };
  // Returns true when a new page had to be started.
  const ensure = (h) => {
    if (y - h >= bottom) return false;
    addPage(false);
    return true;
  };

  /* ---- page 1 summary ---- */
  addPage(true);
  if (doc.filters) {
    y -= 14;
    text("Applied filters", MARGIN, y, { f: fonts.bold });
    const lines = wrap(doc.filters.length ? doc.filters.join(", ") : "None", fonts.regular, 9, CONTENT_W - 90, 2);
    lines.forEach((l, i) => text(l, MARGIN + 90, y - i * 12, { color: C.muted }));
    y -= 12 * (lines.length - 1) + 4;
  }
  if (doc.tiles?.length) {
    y -= 12;
    const gap = 10;
    const tw = (CONTENT_W - gap * (doc.tiles.length - 1)) / doc.tiles.length;
    doc.tiles.forEach((t, i) => {
      const x = MARGIN + i * (tw + gap);
      page.drawRectangle({ x, y: y - 42, width: tw, height: 42, borderColor: C.line, borderWidth: 0.8 });
      page.drawRectangle({ x, y: y - 42, width: 3, height: 42, color: hex(t.color || BRAND.colors.brand) });
      text(t.label, x + 12, y - 14, { size: 8, color: C.muted });
      text(String(t.value ?? ""), x + 12, y - 33, { f: fonts.bold, size: 15 });
      if (t.hint) text(t.hint, x + tw - 8, y - 33, { size: 7.5, color: C.muted, align: "right" });
    });
    y -= 42;
  }
  if (doc.notice) {
    y -= 16;
    text(doc.notice, MARGIN, y, { size: 8.5, color: C.warn });
  }
  y -= 6;

  /* ---- blocks ---- */
  const heading = (label) => {
    ensure(64);
    y -= 20;
    text(label, MARGIN, y, { f: fonts.bold, size: 11 });
    y -= 15; // heading aur uske neeche wale text ke darmiyan saans lene ki jagah
  };

  const cellLines = (col, value, w) => {
    if (col.kind === "mono") return wrap(value, fonts.mono, 7.5, w, col.lines || 1);
    if (col.kind === "severity" || col.kind === "bar") return [""];
    return wrap(value, col.bold ? fonts.bold : fonts.regular, 8.5, w, col.lines || 1);
  };

  const drawCell = (col, value, lines, x, w, base) => {
    if (col.kind === "severity" && SEVERITY_COLOR[value]) {
      const c = hex(SEVERITY_COLOR[value]);
      page.drawCircle({ x: x + 3, y: base + 2.8, size: 2.8, color: c });
      text(value, x + 10, base, { f: fonts.bold, size: 8, color: c });
    } else if (col.kind === "bar") {
      const label = barText(value);
      const bw = w - 32;
      page.drawRectangle({ x, y: base, width: bw, height: 5, color: C.track });
      page.drawRectangle({ x, y: base, width: Math.max(0, bw * Math.min(1, value?.value || 0)), height: 5, color: hex(value?.color || BRAND.colors.brand) });
      text(label, x + w, base, { size: 8, color: C.muted, align: "right" });
    } else {
      const f = col.kind === "mono" ? fonts.mono : col.bold ? fonts.bold : fonts.regular;
      const size = col.kind === "mono" ? 7.5 : 8.5;
      lines.forEach((l, i) => text(l, col.align === "right" ? x + w : x, base - i * 10.5, { f, size, align: col.align }));
    }
  };

  const table = (block) => {
    const cols = scaleColumns(block.columns);
    const header = () => {
      page.drawRectangle({ x: MARGIN, y: y - 20, width: CONTENT_W, height: 20, color: C.headFill });
      let x = MARGIN;
      cols.forEach((c) => {
        text(c.label, c.align === "right" ? x + c.width - 6 : x + 6, y - 13.5, { f: fonts.bold, size: 8, align: c.align });
        x += c.width;
      });
      y -= 20;
    };
    ensure(46);
    header();
    if (!block.rows.length) {
      y -= 20;
      text(block.empty || "Nothing to show.", MARGIN + 6, y, { size: 9, color: C.muted });
      y -= 6;
      return;
    }
    block.rows.forEach((row, index) => {
      const prepared = cols.map((c) => cellLines(c, row[c.key], c.width - 12));
      const rowH = Math.max(22, 10 + Math.max(...prepared.map((l) => l.length)) * 10.5);
      if (ensure(rowH)) header();
      if (index % 2) page.drawRectangle({ x: MARGIN, y: y - rowH, width: CONTENT_W, height: rowH, color: C.zebra });
      let x = MARGIN;
      cols.forEach((c, i) => {
        drawCell(c, row[c.key], prepared[i], x + 6, c.width - 12, y - 14);
        x += c.width;
      });
      page.drawLine({ start: { x: MARGIN, y: y - rowH }, end: { x: right, y: y - rowH }, thickness: 0.5, color: C.line });
      y -= rowH;
    });
  };

  const details = (block) => {
    const labelW = 160;
    const valueW = CONTENT_W - labelW - 12;
    // block.keep: poora table ek hi page par (client report mein har case apni jagah)
    ensure(30);
    page.drawLine({ start: { x: MARGIN, y }, end: { x: right, y }, thickness: 0.5, color: C.line });
    block.items.forEach((item) => {
      const col = { kind: item.kind, lines: 8 };
      const lines = cellLines(col, item.value, valueW);
      const h = Math.max(22, 10 + lines.length * 10.5);
      ensure(h);
      page.drawRectangle({ x: MARGIN, y: y - h, width: labelW, height: h, color: C.zebra });
      text(item.label, MARGIN + 8, y - 14, { f: fonts.bold, size: 8.5, color: C.muted });
      drawCell(col, item.value, lines, MARGIN + labelW + 12, valueW, y - 14);
      page.drawLine({ start: { x: MARGIN, y: y - h }, end: { x: right, y: y - h }, thickness: 0.5, color: C.line });
      y -= h;
    });
  };

  // Normal reading text: paragraphs alag, lines wrap hoti hain.
  const prose = (block) => {
    const size = 9.5;
    const lh = 13;
    const paragraphs = String(block.text || "")
      .replace(/\r\n/g, "\n")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (!paragraphs.length) return;
    paragraphs.forEach((para, pi) => {
      if (pi) y -= 7;
      // "1." ya "-" se shuru hone wali lines apni indent ke sath
      const lines = wrap(para.replace(/\n/g, " "), fonts.regular, size, CONTENT_W, Infinity);
      lines.forEach((line) => {
        ensure(lh);
        text(line, MARGIN, y, { size, color: C.ink });
        y -= lh;
      });
    });
    y -= 4;
  };

  const code = (block) => {
    const size = 7.5;
    const lh = 9.5;
    const width = CONTENT_W - 20;
    const perLine = Math.floor(width / (size * 0.6)); // Courier is 0.6em wide
    const lines = [];
    for (const raw of pdfSafe(block.text || "").replace(/\t/g, "  ").split(/\r?\n/)) {
      if (!raw) lines.push("");
      for (let i = 0; i < raw.length; i += perLine) lines.push(raw.slice(i, i + perLine));
    }
    const MAX = 600;
    if (lines.length > MAX) lines.splice(MAX, lines.length - MAX, `... ${lines.length - MAX} more lines cut`);
    let i = 0;
    while (i < lines.length) {
      ensure(lh * 3 + 12);
      const fit = Math.max(1, Math.floor((y - bottom - 12) / lh));
      const chunk = lines.slice(i, i + fit);
      const h = chunk.length * lh + 12;
      page.drawRectangle({ x: MARGIN, y: y - h, width: CONTENT_W, height: h, color: C.codeFill });
      chunk.forEach((l, k) => text(l, MARGIN + 10, y - 12 - k * lh + 2, { f: fonts.mono, size }));
      y -= h;
      i += chunk.length;
    }
  };

  // Ek block ki poori height (heading + content) — "keep" wale blocks isse
  // page break se pehle naap kar ek hi page par rakhe jaate hain.
  const blockHeight = (block) => {
    const labelW = 160;
    const valueW = CONTENT_W - labelW - 12;
    let h = block.heading ? 35 : 10;
    if (block.type === "table") {
      const cols = scaleColumns(block.columns);
      h += 20;
      block.rows.forEach((row) => {
        const lines = Math.max(...cols.map((c) => cellLines(c, row[c.key], c.width - 12).length));
        h += Math.max(22, 10 + lines * 10.5);
      });
      if (!block.rows.length) h += 26;
    } else if (block.type === "details") {
      block.items.forEach((item) => {
        const lines = cellLines({ kind: item.kind, lines: 8 }, item.value, valueW);
        h += Math.max(22, 10 + lines.length * 10.5);
      });
    } else if (block.type === "text") {
      h += String(block.text || "").split(/\n{2,}/).filter(Boolean).length * 20;
      h = Math.max(h, 48);
    }
    return h + 6;
  };

  for (const block of doc.blocks || []) {
    if (block.keep) {
      const full = PAGE_H - 2 * MARGIN - 70;
      const h = blockHeight(block) + 14; // thora sa margin: andaza kabhi kam na nikle
      if (h <= full && y - h < bottom) addPage(false);
    }
    if (block.heading) heading(block.heading);
    else y -= 10;
    if (block.type === "table") table(block);
    else if (block.type === "details") details(block);
    else if (block.type === "code") code(block);
    else if (block.type === "text") prose(block);
  }

  pages.forEach((p, i) => {
    page = p;
    p.drawLine({ start: { x: MARGIN, y: MARGIN + 12 }, end: { x: right, y: MARGIN + 12 }, thickness: 0.5, color: C.line });
    text(BRAND.confidential, MARGIN, MARGIN, { size: 7.5, color: C.muted });
    text(`Page ${i + 1} of ${pages.length}`, right, MARGIN, { size: 7.5, color: C.muted, align: "right" });
  });

  return Buffer.from(await pdf.save());
}

/* ================================================================== */
/* Word (.docx)                                                        */
/* ================================================================== */

const FONT = "Calibri";
const MONO = "Consolas";
const TWIP = 20; // 1pt
const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE };
const LINE = { style: BorderStyle.SINGLE, size: 4, color: BRAND.colors.line };

const run = (t, o = {}) =>
  new TextRun({
    text: String(t ?? ""),
    font: o.mono ? MONO : FONT,
    size: o.size ?? 18,
    bold: o.bold,
    color: o.color ?? BRAND.colors.ink,
    characterSpacing: o.spacing,
  });

const cellRuns = (kind, value, bold) => {
  if (kind === "severity" && SEVERITY_COLOR[value]) return [run(`● ${value}`, { bold: true, size: 16, color: SEVERITY_COLOR[value] })];
  if (kind === "bar") return [run("■ ", { size: 16, color: value?.color || BRAND.colors.brand }), run(barText(value), { size: 17 })];
  if (kind === "mono") return [run(value, { mono: true, size: 15 })];
  return [run(value, { size: 17, bold })];
};

const tableCell = (children, width, { fill, borders = { top: LINE, bottom: LINE, left: NONE, right: NONE }, align } = {}) =>
  new TableCell({
    width: { size: Math.round(width * TWIP), type: WidthType.DXA },
    borders,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 60, bottom: 60, left: 90, right: 90 },
    shading: fill ? { type: ShadingType.CLEAR, color: "auto", fill } : undefined,
    children: [new Paragraph({ alignment: align === "right" ? AlignmentType.RIGHT : undefined, children })],
  });

function docxLetterhead(doc) {
  const { colors } = BRAND;
  const meta = [doc.subtitle, `Generated ${doc.generated}`, doc.preparedBy && `Prepared by ${doc.preparedBy}`].filter(Boolean);
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...NO_BORDERS, insideHorizontal: NONE, insideVertical: NONE, bottom: { style: BorderStyle.SINGLE, size: 16, color: colors.brand } },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: NO_BORDERS,
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({ children: [run("⚡ ", { size: 34, color: colors.brand, bold: true }), run(BRAND.name, { size: 36, bold: true, spacing: 60 })] }),
              new Paragraph({ spacing: { after: 120 }, children: [run(BRAND.unit, { size: 17, color: colors.muted })] }),
            ],
          }),
          new TableCell({
            borders: NO_BORDERS,
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(doc.title, { size: 28, bold: true })] }),
              ...meta.map(
                (m, i) =>
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: i === meta.length - 1 ? { after: 120 } : undefined,
                    children: [run(m, { size: 16, color: colors.muted })],
                  })
              ),
            ],
          }),
        ],
      }),
    ],
  });
}

function docxTiles(tiles) {
  const { colors } = BRAND;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...NO_BORDERS, insideHorizontal: NONE, insideVertical: NONE },
    rows: [
      new TableRow({
        children: tiles.map(
          (t) =>
            new TableCell({
              borders: { left: { style: BorderStyle.SINGLE, size: 24, color: t.color || colors.brand }, top: LINE, bottom: LINE, right: LINE },
              margins: { top: 80, bottom: 80, left: 160, right: 120 },
              children: [
                new Paragraph({ children: [run(t.label, { size: 16, color: colors.muted })] }),
                new Paragraph({ children: [run(t.value, { size: 30, bold: true }), ...(t.hint ? [run(`  ${t.hint}`, { size: 15, color: colors.muted })] : [])] }),
              ],
            })
        ),
      }),
    ],
  });
}

function docxBlock(block) {
  const { colors } = BRAND;
  const out = [];
  out.push(
    new Paragraph({
      spacing: { before: 280, after: 100 },
      keepNext: true,
      children: block.heading ? [run(block.heading, { size: 22, bold: true })] : [],
    })
  );

  if (block.type === "table") {
    const cols = scaleColumns(block.columns);
    if (!block.rows.length) {
      out.push(new Paragraph({ children: [run(block.empty || "Nothing to show.", { color: colors.muted })] }));
      return out;
    }
    const head = new TableRow({
      tableHeader: true,
      children: cols.map((c) => tableCell([run(c.label, { bold: true, size: 16 })], c.width, { fill: colors.headFill, align: c.align })),
    });
    const rows = block.rows.map(
      (r, i) =>
        new TableRow({
          cantSplit: true,
          children: cols.map((c) => tableCell(cellRuns(c.kind, r[c.key], c.bold), c.width, { fill: i % 2 ? colors.zebra : undefined, align: c.align })),
        })
    );
    out.push(new Table({ width: { size: CONTENT_W * TWIP, type: WidthType.DXA }, columnWidths: cols.map((c) => Math.round(c.width * TWIP)), rows: [head, ...rows] }));
  } else if (block.type === "details") {
    const labelW = 160;
    out.push(
      new Table({
        width: { size: CONTENT_W * TWIP, type: WidthType.DXA },
        columnWidths: [labelW * TWIP, (CONTENT_W - labelW) * TWIP],
        rows: block.items.map(
          (it) =>
            new TableRow({
              cantSplit: true,
              children: [
                tableCell([run(it.label, { bold: true, size: 16, color: colors.muted })], labelW, { fill: colors.zebra }),
                tableCell(cellRuns(it.kind, it.value), CONTENT_W - labelW),
              ],
            })
        ),
      })
    );
  } else if (block.type === "text") {
    const paragraphs = String(block.text || "")
      .replace(/\r\n/g, "\n")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (!paragraphs.length) {
      out.push(new Paragraph({ children: [run(block.empty || "Nothing to write yet.", { color: colors.muted })] }));
      return out;
    }
    // PDF ki tarah: ek newline = space, khali line = naya paragraph
    paragraphs.forEach((para) => {
      out.push(
        new Paragraph({
          spacing: { after: 140, line: 264 },
          children: [run(para.replace(/\n/g, " "), { size: 18 })],
        })
      );
    });
  } else if (block.type === "code") {
    const lines = String(block.text || "").split(/\r?\n/).slice(0, 600);
    out.push(
      new Paragraph({
        shading: { type: ShadingType.CLEAR, color: "auto", fill: colors.codeFill },
        border: { top: LINE, bottom: LINE, left: LINE, right: LINE },
        children: lines.map((l, i) => new TextRun({ text: l, font: MONO, size: 15, color: colors.ink, break: i ? 1 : 0 })),
      })
    );
  }
  return out;
}

async function renderDocx(doc) {
  const { colors } = BRAND;
  const intro = [];
  if (doc.filters) {
    intro.push(
      new Paragraph({
        spacing: { before: 120, after: 160 },
        children: [run("Applied filters  ", { bold: true }), run(doc.filters.length ? doc.filters.join(", ") : "None", { color: colors.muted })],
      })
    );
  }
  if (doc.tiles?.length) intro.push(docxTiles(doc.tiles));
  if (doc.notice) intro.push(new Paragraph({ spacing: { before: 120 }, children: [run(doc.notice, { color: colors.warn })] }));

  const file = new Document({
    creator: doc.preparedBy || BRAND.name,
    title: `${BRAND.name} ${doc.title}`,
    description: "Exported from SIRA SOC Console",
    styles: { default: { document: { run: { font: FONT, size: 18 } } } },
    sections: [
      {
        properties: {
          page: {
            // docx swaps width/height itself for landscape, so pass portrait numbers.
            size: { orientation: PageOrientation.LANDSCAPE, width: PAGE_H * TWIP, height: PAGE_W * TWIP },
            margin: { top: MARGIN * TWIP, bottom: MARGIN * TWIP, left: MARGIN * TWIP, right: MARGIN * TWIP, header: 24 * TWIP, footer: 20 * TWIP },
          },
        },
        headers: { default: new Header({ children: [docxLetterhead(doc)] }) },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                border: { top: { ...LINE, space: 4 } },
                tabStops: [{ type: "right", position: CONTENT_W * TWIP }],
                children: [
                  run(BRAND.confidential, { size: 15, color: colors.muted }),
                  new TextRun({ children: ["\tPage ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], font: FONT, size: 15, color: colors.muted }),
                ],
              }),
            ],
          }),
        },
        children: [...intro, ...(doc.blocks || []).flatMap(docxBlock)],
      },
    ],
  });
  return Packer.toBuffer(file);
}

/* ================================================================== */
/* HTTP helper                                                         */
/* ================================================================== */

export const EXPORT_FORMATS = ["csv", "pdf", "docx"];
const TYPES = {
  csv: "text/csv; charset=utf-8",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** Validates ?format=, defaulting to csv. Pass allowed formats to narrow it. */
export function exportFormatOf(query, allowed = EXPORT_FORMATS) {
  const format = String(query?.format || allowed[0]).toLowerCase();
  return allowed.includes(format) ? format : null;
}

/** Sends a CSV string or renders the document as PDF/Word. */
export async function sendExport(res, { format, baseName, doc, csv }) {
  const stamp = new Date().toISOString().slice(0, 10);
  let body;
  if (format === "csv") body = typeof csv === "function" ? csv() : csv;
  else body = format === "pdf" ? await renderPdf(doc) : await renderDocx(doc);
  res.setHeader("Content-Type", TYPES[format]);
  res.setHeader("Content-Disposition", `attachment; filename="${baseName}-${stamp}.${format}"`);
  return res.status(200).send(body);
}
