// The final brief as a designed, multi-page A4 PDF. No library: the file is
// written by hand with the 14 standard PDF fonts (Helvetica family), so it
// opens in every viewer and stays small. Text is measured with the real
// Helvetica widths, so wrapping and right-alignment are exact.

const W = 595.28,
  H = 841.89,
  M = 50,
  CW = W - 2 * M,
  BOTTOM = 70;

// Helvetica and Helvetica-Bold advance widths for characters 32 to 126.
// prettier-ignore
const REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
// prettier-ignore
const BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
// Typographic characters outside ASCII: WinAnsi code, regular width, bold width.
const EXTRA = {
  "‘": [0x91, 222, 278],
  "’": [0x92, 222, 278],
  "“": [0x93, 333, 500],
  "”": [0x94, 333, 500],
  "•": [0x95, 350, 350],
  "–": [0x96, 556, 556],
  "—": [0x97, 1000, 1000],
  "…": [0x85, 1000, 1000],
  "€": [0x80, 556, 556],
};
const EXTRA_W = new Map(Object.values(EXTRA).map(([c, r, b]) => [c, [r, b]]));

const C = {
  ink: "161616",
  body: "2b2a27",
  muted: "5f5d57",
  faint: "8d8a80",
  rule: "e2dfd6",
  lime: "d4f06e",
  paper: "f6f5f0",
  paperLine: "dedad0",
  green: "3d6b10",
  greenBg: "eef6d8",
  greenLine: "c3df85",
  amber: "9a4a10",
  amberBg: "fdf0e2",
  amberLine: "efc69d",
  quote: "cfcbbf",
};
const TONE = {
  done: { bg: C.greenBg, line: C.greenLine, fg: C.green },
  open: { bg: C.amberBg, line: C.amberLine, fg: C.amber },
  plain: { bg: C.paper, line: C.paperLine, fg: C.muted },
};

function clean(t) {
  return String(t ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[→⟶⇒]/g, "->")
    .replace(/←/g, "<-")
    .replace(/[✓✔✅]/g, "")
    .replace(/₹/g, "Rs ")
    .replace(/[   ]/g, " ")
    .replace(/−/g, "-");
}
// Text to WinAnsi codes. Anything the standard fonts cannot draw falls back to
// its plain-letter form ("é" stays, "ş" becomes "s"), or to "?".
function codes(t) {
  const out = [];
  for (const ch of clean(t)) {
    const c = ch.codePointAt(0);
    if (c >= 32 && c < 127) out.push(c);
    else if (EXTRA[ch]) out.push(EXTRA[ch][0]);
    else if (c >= 0xa1 && c <= 0xff) out.push(c);
    else if (c === 10) out.push(32);
    else {
      const base = ch.normalize("NFKD").replace(/[^\x20-\x7e]/g, "");
      if (base) for (const b of base) out.push(b.charCodeAt(0));
      else out.push(63);
    }
  }
  return out;
}
const charW = (c, bold) =>
  c >= 32 && c < 127 ? (bold ? BOLD : REG)[c - 32] : (EXTRA_W.get(c)?.[bold ? 1 : 0] ?? 556);
export function textWidth(t, font, size, spacing = 0) {
  const cs = codes(t);
  let w = 0;
  for (const c of cs) w += charW(c, font === "B");
  return (w * size) / 1000 + spacing * cs.length;
}
const pdfString = (cs) => {
  let s = "(";
  for (const c of cs)
    if (c === 40 || c === 41 || c === 92) s += "\\" + String.fromCharCode(c);
    else if (c < 32 || c > 126) s += "\\" + c.toString(8).padStart(3, "0");
    else s += String.fromCharCode(c);
  return s + ")";
};

// Word wrap. The first line can be narrower (it follows a bold label); a word
// longer than a whole line, such as a URL, is broken by characters.
export function wrap(text, font, size, max, firstMax = max) {
  const lines = [];
  for (const para of clean(text).split("\n")) {
    const words = para.split(/ +/).filter(Boolean);
    let line = "";
    const room = () => (lines.length ? max : firstMax);
    for (let w of words) {
      const next = line ? line + " " + w : w;
      if (textWidth(next, font, size) <= room()) {
        line = next;
        continue;
      }
      if (line) {
        lines.push(line);
        line = "";
      }
      while (textWidth(w, font, size) > room()) {
        const chars = [...w];
        let i = 1;
        while (i < chars.length && textWidth(chars.slice(0, i + 1).join(""), font, size) <= room()) i++;
        lines.push(chars.slice(0, i).join(""));
        w = chars.slice(i).join("");
      }
      line = w;
    }
    lines.push(line);
  }
  return lines;
}

const n = (v) => String(Math.round(v * 100) / 100);
const rgb = (hex) =>
  [0, 2, 4].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(" ");

// Builds the PDF. `data` is plain values from the workspace; see app.mjs.
export function briefPdf(data) {
  const pages = [];
  let ops = null,
    y = 0;
  const op = (s) => ops.push(s);
  const text = (x, yy, t, { font = "R", size = 10, color = C.body, spacing = 0 } = {}) =>
    op(
      `BT /${{ R: "F1", B: "F2", I: "F3" }[font]} ${n(size)} Tf ${n(spacing)} Tc ${rgb(color)} rg ${n(x)} ${n(yy)} Td ${pdfString(codes(t))} Tj ET`,
    );
  const rect = (x, yy, w, h, fill) => op(`${rgb(fill)} rg ${n(x)} ${n(yy)} ${n(w)} ${n(h)} re f`);
  const line = (x1, y1, x2, y2, color, width = 0.7) =>
    op(`${rgb(color)} RG ${n(width)} w ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
  const rrect = (x, yy, w, h, r, fill, stroke) => {
    const k = 0.5523 * r,
      p = [
        `${n(x + r)} ${n(yy)} m ${n(x + w - r)} ${n(yy)} l`,
        `${n(x + w - r + k)} ${n(yy)} ${n(x + w)} ${n(yy + r - k)} ${n(x + w)} ${n(yy + r)} c`,
        `${n(x + w)} ${n(yy + h - r)} l`,
        `${n(x + w)} ${n(yy + h - r + k)} ${n(x + w - r + k)} ${n(yy + h)} ${n(x + w - r)} ${n(yy + h)} c`,
        `${n(x + r)} ${n(yy + h)} l`,
        `${n(x + r - k)} ${n(yy + h)} ${n(x)} ${n(yy + h - r + k)} ${n(x)} ${n(yy + h - r)} c`,
        `${n(x)} ${n(yy + r)} l`,
        `${n(x)} ${n(yy + r - k)} ${n(x + r - k)} ${n(yy)} ${n(x + r)} ${n(yy)} c h`,
      ].join(" ");
    op(
      `${fill ? rgb(fill) + " rg " : ""}${stroke ? rgb(stroke) + " RG 0.8 w " : ""}${p} ${fill && stroke ? "B" : fill ? "f" : "S"}`,
    );
  };
  const circle = (cx, cy, r, fill) => rrect(cx - r, cy - r, 2 * r, 2 * r, r, fill);

  const newPage = () => {
    ops = [];
    pages.push(ops);
    rect(0, H - 6, W, 6, C.lime);
    if (pages.length === 1) {
      y = H - 46;
      return;
    }
    text(M, H - 34, "BRIEFREADY", { font: "B", size: 7.5, spacing: 1.4, color: C.ink });
    const t = data.title || "Project brief";
    text(W - M - textWidth(t, "R", 8), H - 34, t, { size: 8, color: C.faint });
    line(M, H - 44, W - M, H - 44, C.rule);
    y = H - 66;
  };
  // Start a new page when the next block would run into the footer.
  const need = (h) => {
    if (y - h >= BOTTOM) return false;
    newPage();
    return true;
  };
  const lines = (ls, x, { font = "R", size = 10.5, lead = 15, color = C.body, bar } = {}) => {
    for (const l of ls) {
      need(lead);
      if (bar) rect(x - 12, y - lead + 2, 2.5, lead, bar);
      text(x, y - size, l, { font, size, color });
      y -= lead;
    }
  };
  // "Label: value" with a bold label and the value wrapping under it.
  const labelled = (x, label, value, max, { size = 9.5, lead = 13.5, color = C.muted, valueColor = C.body } = {}) => {
    const lw = textWidth(label + " ", "B", size),
      ls = wrap(value, "R", size, max, max - lw);
    ls.forEach((l, i) => {
      need(lead);
      if (!i) text(x, y - size, label, { font: "B", size, color });
      text(i ? x : x + lw, y - size, l, { size, color: valueColor });
      y -= lead;
    });
  };
  const section = (title, note) => {
    need(70);
    y -= 14;
    rect(M, y - 3, 22, 3, C.lime);
    text(M, y - 21, title, { font: "B", size: 14, color: C.ink });
    if (note) text(W - M - textWidth(note, "R", 9), y - 20, note, { size: 9, color: C.faint });
    y -= 34;
  };

  newPage();
  // Masthead
  text(M, y - 9, "BRIEFREADY", { font: "B", size: 9, spacing: 1.8, color: C.ink });
  if (data.date) text(W - M - textWidth(data.date, "R", 9), y - 9, data.date, { size: 9, color: C.muted });
  y -= 46;
  text(M, y - 26, data.title || "Project brief", { font: "B", size: 28, color: C.ink });
  y -= 44;
  const tone = data.ready ? TONE.done : TONE.open,
    pill = data.ready
      ? data.reviewed
        ? "READY TO QUOTE  •  SIGNED OFF"
        : "READY TO QUOTE"
      : data.open.length + (data.open.length === 1 ? " QUESTION" : " QUESTIONS") + " STILL OPEN";
  const pw = textWidth(pill, "B", 8, 1.2) + 22;
  rrect(M, y - 22, pw, 22, 11, tone.bg, tone.line);
  text(M + 11, y - 14.2, pill, { font: "B", size: 8, spacing: 1.2, color: tone.fg });
  y -= 34;
  if (data.status) lines(wrap(data.status, "R", 10.5, CW), M, { color: C.muted });
  y -= 10;

  // Stat tiles
  const stats = data.stats || [],
    gap = 10,
    bw = (CW - gap * (stats.length - 1)) / Math.max(stats.length, 1),
    bh = 66;
  need(bh + 10);
  stats.forEach((s, i) => {
    const x = M + i * (bw + gap),
      t = TONE[s.tone] || TONE.plain;
    rrect(x, y - bh, bw, bh, 9, t.bg, t.line);
    const v = String(s.value);
    text(x + 13, y - 33, v, { font: "B", size: 24, color: C.ink });
    if (s.of !== undefined)
      text(x + 13 + textWidth(v, "B", 24) + 4, y - 33, "of " + s.of, { size: 9.5, color: C.muted });
    text(x + 13, y - 53, s.label, { size: 9, color: C.muted });
  });
  y -= bh + 8;

  // The client's own words
  if (String(data.request || "").trim()) {
    section("The client's request");
    lines(wrap(data.request.trim(), "I", 10.5, CW - 14), M + 14, { font: "I", lead: 15.5, bar: C.lime });
  }

  // The brief: headings, bullets and paragraphs from the editable draft
  section("Scope");
  const draft = clean(data.draft)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (draft.length && draft[0].toLowerCase() === (data.title || "Project brief").toLowerCase()) draft.shift();
  let dot = C.ink;
  draft.forEach((l, i) => {
    const bullet = /^[-*•]\s+/.test(l);
    if (bullet) {
      const body = l.replace(/^[-*•]\s+/, ""),
        m = body.match(/^([^:]{1,40}):\s+(.+)$/);
      need(15);
      circle(M + 4, y - 7.2, 2.4, dot);
      if (m) labelled(M + 16, m[1] + ":", m[2], CW - 16, { size: 10.5, lead: 15, color: C.ink, valueColor: C.body });
      else lines(wrap(body, "R", 10.5, CW - 16), M + 16);
      y -= 3;
      return;
    }
    const heading = l.length <= 60 && !/[.!?]$/.test(l) && /^[-*•]\s+/.test(draft[i + 1] || "");
    if (heading) {
      dot = /to be confirmed|unclear|missing|open|tbc/i.test(l) ? C.amber : /confirm|agreed|in scope/i.test(l) ? C.green : C.ink;
      need(40);
      y -= 6;
      text(M, y - 10, l.toUpperCase(), { font: "B", size: 8.5, spacing: 1.1, color: dot === C.ink ? C.muted : dot });
      y -= 20;
    } else {
      lines(wrap(l, "R", 10.5, CW), M);
      y -= 4;
    }
  });
  if (!draft.length) lines(["No brief written yet."], M, { color: C.faint });

  // Checklist
  const items = data.items || [],
    doneCount = items.filter((i) => i.done).length;
  section("Checklist", items.length ? doneCount + " of " + items.length + " done" : "");
  if (!items.length) lines(["No items agreed yet."], M, { color: C.faint });
  items.forEach((it, i) => {
    const titleLines = wrap(it.text, "B", 10.5, CW - 90),
      metaLines = (label, value) => wrap(value, "R", 9.5, CW - 110, CW - 110 - textWidth(label + " ", "B", 9.5)).length,
      h =
        titleLines.length * 15 +
        (metaLines("Owner:", it.owner || "Not assigned yet") + metaLines("How to check:", it.check || "Not added yet")) * 13.5 +
        18;
    if (!need(h) && i) line(M, y + 8, W - M, y + 8, C.rule);
    // Checkbox, ticked when done
    if (it.done) {
      rrect(M, y - 13, 12, 12, 2.5, C.green);
      op(`1 1 1 RG 1.6 w 1 J 1 j ${n(M + 3)} ${n(y - 7.2)} m ${n(M + 5.2)} ${n(y - 9.6)} l ${n(M + 9.2)} ${n(y - 4.4)} l S 0 J 0 j`);
    } else rrect(M + 0.4, y - 12.6, 11.2, 11.2, 2.5, null, C.faint);
    const status = it.done ? "DONE" : it.owner && it.check ? "TO DO" : "NEEDS DETAILS",
      sc = it.done ? C.green : it.owner && it.check ? C.faint : C.amber;
    text(W - M - textWidth(status, "B", 7.5, 1), y - 10, status, { font: "B", size: 7.5, spacing: 1, color: sc });
    const x = M + 22;
    lines(titleLines, x, { font: "B", color: C.ink });
    y -= 1;
    labelled(x, "Owner:", it.owner || "Not assigned yet", CW - 110, { valueColor: it.owner ? C.body : C.amber });
    labelled(x, "How to check:", it.check || "Not added yet", CW - 110, { valueColor: it.check ? C.body : C.amber });
    y -= 16;
  });

  // Client answers, each with the words they came from
  const answers = data.answers || [];
  section("Client answers", answers.length ? String(answers.length) : "");
  if (!answers.length)
    lines([data.open.length ? "No client answers yet." : "None needed: the request already answered every question."], M, { color: C.faint });
  answers.forEach((a) => {
    need(15 * 3 + 12);
    lines(wrap(a.question, "B", 10.5, CW), M, { font: "B", color: C.ink });
    lines(wrap(a.answer, "R", 10.5, CW), M);
    if (a.quote) {
      y -= 2;
      lines(wrap("Client said: “" + a.quote + "”", "I", 9.5, CW - 14), M + 14, {
        font: "I",
        size: 9.5,
        lead: 13.5,
        color: C.muted,
        bar: C.greenLine,
      });
    }
    y -= 12;
  });

  // Questions still open, numbered
  if (data.open.length) {
    section("Still open", "Ask the client before quoting");
    data.open.forEach((q, i) => {
      const ls = wrap(q, "R", 10.5, CW - 28);
      need(ls.length * 15 + 8);
      circle(M + 8, y - 7, 8, C.amberBg);
      const num = String(i + 1);
      text(M + 8 - textWidth(num, "B", 8.5) / 2, y - 10, num, { font: "B", size: 8.5, color: C.amber });
      lines(ls, M + 26);
      y -= 7;
    });
  }

  // Footer on every page, now that the page count is known
  pages.forEach((p, i) => {
    ops = p;
    line(M, 50, W - M, 50, C.rule);
    text(M, 34, "Made with BriefReady", { font: "B", size: 8, color: C.muted });
    text(M + textWidth("Made with BriefReady", "B", 8) + 4, 34, "·  Private: built in your browser", { size: 8, color: C.faint });
    const pg = "Page " + (i + 1) + " of " + pages.length;
    text(W - M - textWidth(pg, "R", 8), 34, pg, { size: 8, color: C.faint });
  });

  return assemble(pages, data);
}

function assemble(pages, data) {
  const objs = [null];
  const add = (s) => objs.push(s) - 1;
  const catalog = add(""),
    pagesId = add(""),
    font = (name) => add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`),
    f1 = font("Helvetica"),
    f2 = font("Helvetica-Bold"),
    f3 = font("Helvetica-Oblique");
  const d = new Date(),
    p2 = (v) => String(v).padStart(2, "0"),
    stamp = `D:${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
  const info = add(
    `<< /Title ${pdfString(codes(data.title || "Project brief"))} /Creator (BriefReady) /Producer (BriefReady) /CreationDate (${stamp}) >>`,
  );
  const kids = pages.map((p) => {
    const body = p.join("\n"),
      content = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    return add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${n(W)} ${n(H)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R /F3 ${f3} 0 R >> >> /Contents ${content} 0 R >>`,
    );
  });
  objs[catalog] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  out += `trailer\n<< /Size ${objs.length} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Every character is below 256, so one character is one byte.
  return Uint8Array.from(out, (c) => c.charCodeAt(0));
}
