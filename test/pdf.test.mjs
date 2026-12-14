import test from "node:test";
import assert from "node:assert/strict";
import { briefPdf, wrap, textWidth } from "../dist/src/pdf.js";

const base = {
  title: "Project brief",
  date: "14 December 2026",
  ready: false,
  reviewed: false,
  status: "2 questions still open. Send them to the client before quoting.",
  stats: [
    { label: "Details confirmed", value: 6, of: 13, tone: "open" },
    { label: "Client answers", value: 1, tone: "done" },
    { label: "Questions answered", value: 1, of: 3, tone: "open" },
    { label: "Checklist done", value: 1, of: 2, tone: "plain" },
  ],
  request: "Build a website with Home and Contact pages. Aim for next Friday.",
  draft: "Project brief\n\nConfirmed details\n- Project type: Website\n\nTo be confirmed\n- Delivery or launch date",
  items: [
    { text: "Home page", done: true, owner: "Aditya", check: "Client approves the homepage" },
    { text: "Contact form", done: false, owner: "", check: "" },
  ],
  answers: [{ question: "Where should form submissions go?", answer: "Send form enquiries to hello@studio.com.", quote: "Send form enquiries to hello@studio.com." }],
  open: ["What date should we aim for, and is it firm?", "What will count as sign-off, and who approves it?"],
};
const text = (bytes) => String.fromCharCode(...bytes);

test("the PDF is well formed: header, objects at their xref offsets, trailer", () => {
  const pdf = text(briefPdf(base));
  assert.ok(pdf.startsWith("%PDF-1.4\n"));
  assert.ok(pdf.endsWith("%%EOF\n"));
  const start = Number(pdf.match(/startxref\n(\d+)\n/)[1]);
  assert.ok(pdf.slice(start).startsWith("xref\n"));
  const rows = pdf.slice(start).split("\n").slice(3).filter((l) => /^\d{10} 00000 n $/.test(l));
  rows.forEach((row, i) => assert.ok(pdf.slice(Number(row.slice(0, 10))).startsWith(`${i + 1} 0 obj`), "object " + (i + 1)));
  for (const m of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) {
    const from = m.index + m[0].length;
    assert.equal(pdf.slice(from + Number(m[1]), from + Number(m[1]) + 10), "\nendstream");
  }
});

test("the PDF carries the brief: request, scope, checklist, answers and open questions", () => {
  const pdf = text(briefPdf(base));
  for (const s of ["(Project brief)", "(Home page)", "(Contact form)", "(Client approves the homepage)", "(Where should form submissions go?)", "(What date should we aim for, and is it firm?)", "(2 QUESTIONS STILL OPEN)", "(Page 1 of "])
    assert.ok(pdf.includes(s), s);
  assert.ok(pdf.includes("(Build a website with Home and Contact pages. Aim for next Friday.)"));
  assert.ok(pdf.includes("(Not added yet)"), "a missing done-check is named, not left blank");
});

test("a fully confirmed brief says it is ready to quote", () => {
  const pdf = text(briefPdf({ ...base, ready: true, reviewed: true, open: [], answers: [] }));
  assert.ok(pdf.includes("(READY TO QUOTE  \\225  SIGNED OFF)"));
  assert.ok(pdf.includes("(None needed: the request already answered every question.)"));
  assert.ok(!pdf.includes("(Still open)"));
});

test("special characters are encoded or replaced, and brackets are escaped", () => {
  const pdf = text(briefPdf({ ...base, request: "Café “quotes” – a (b) c\\d → ₹500 客户", items: [] }));
  assert.ok(pdf.includes("(Caf\\351 \\223quotes\\224 \\226 a \\(b\\) c\\\\d -> Rs 500 ??)"));
  for (const c of pdf) assert.ok(c.charCodeAt(0) < 256);
});

test("long content flows onto more pages, each with its footer", () => {
  const items = Array.from({ length: 40 }, (_, i) => ({ text: "Item " + (i + 1), done: false, owner: "Owner", check: "https://example.com/" + "a".repeat(150) }));
  const pdf = text(briefPdf({ ...base, items, request: base.request.repeat(30) }));
  const count = Number(pdf.match(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/)[1]);
  assert.ok(count > 3, "pages: " + count);
  for (let i = 1; i <= count; i++) assert.ok(pdf.includes(`(Page ${i} of ${count})`), "footer " + i);
});

test("wrapping never exceeds the width and breaks words longer than a line", () => {
  const lines = wrap("Send everything to https://example.com/" + "x".repeat(200) + " please, thanks", "R", 10, 200);
  assert.ok(lines.length > 3);
  for (const l of lines) assert.ok(textWidth(l, "R", 10) <= 200, l);
  assert.equal(lines.join("").replace(/\s/g, ""), ("Send everything to https://example.com/" + "x".repeat(200) + " please, thanks").replace(/\s/g, ""));
  for (let c = 32; c < 127; c++) assert.ok(Number.isFinite(textWidth(String.fromCharCode(c), "B", 10)));
});
