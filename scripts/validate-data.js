#!/usr/bin/env node
/* Kiểm tra tính hợp lệ của dữ liệu chương: node scripts/validate-data.js [chapterNumber] */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dataDir = path.join(__dirname, '..', 'data');
const only = process.argv[2] ? Number(process.argv[2]) : null;
const files = fs.readdirSync(dataDir)
  .filter((f) => /^chapter\d+\.js$/.test(f))
  .filter((f) => !only || f === `chapter${only}.js`)
  .sort();

const sandbox = { window: {} };
vm.createContext(sandbox);
let errors = 0;
const err = (msg) => { errors++; console.error('  ✗ ' + msg); };
const BLOCK_TYPES = ['paragraph', 'list', 'quote', 'timeline', 'table', 'terms', 'highlight'];
const BANNED = /(tất cả|cả a|cả b|cả ba|cả hai|đáp án trên|phương án trên|^a và|^b và|^c và)/i;
const allIds = new Set();

for (const f of files) {
  const before = (sandbox.window.HCM_DATA && sandbox.window.HCM_DATA.chapters.length) || 0;
  try {
    vm.runInContext(fs.readFileSync(path.join(dataDir, f), 'utf8'), sandbox, { filename: f });
  } catch (e) {
    console.error(`${f}: LỖI CÚ PHÁP – ${e.message}`);
    errors++;
    continue;
  }
  const chs = sandbox.window.HCM_DATA.chapters;
  if (chs.length !== before + 1) { err(`${f}: phải push đúng 1 chương`); continue; }
  const ch = chs[chs.length - 1];
  console.log(`${f}: Chương ${ch.id} – ${ch.shortTitle}`);
  for (const k of ['id', 'title', 'shortTitle', 'summary']) if (!ch[k]) err(`thiếu ${k}`);
  if (!Array.isArray(ch.keyPoints) || ch.keyPoints.length < 3) err('keyPoints cần ≥ 3 ý');
  if (!Array.isArray(ch.sections) || ch.sections.length < 2) err('sections cần ≥ 2 mục');
  let blockCount = 0;
  (ch.sections || []).forEach((s, i) => {
    if (!s.id || !s.heading) err(`section ${i} thiếu id/heading`);
    (s.blocks || []).forEach((b, j) => {
      blockCount++;
      const where = `section ${s.id} block ${j}`;
      if (!BLOCK_TYPES.includes(b.type)) return err(`${where}: type không hợp lệ "${b.type}"`);
      if (['paragraph', 'quote', 'highlight'].includes(b.type) && !b.text) err(`${where}: thiếu text`);
      if (b.type === 'list' && !(b.items && b.items.length && b.items.every((x) => typeof x === 'string'))) err(`${where}: list items phải là mảng chuỗi`);
      if (b.type === 'timeline' && !(b.items && b.items.every((x) => x.time && x.event))) err(`${where}: timeline cần {time, event}`);
      if (b.type === 'terms' && !(b.items && b.items.every((x) => x.term && x.definition))) err(`${where}: terms cần {term, definition}`);
      if (b.type === 'table') {
        if (!Array.isArray(b.headers) || !Array.isArray(b.rows)) err(`${where}: table cần headers/rows`);
        else b.rows.forEach((r, ri) => { if (r.length !== b.headers.length) err(`${where}: hàng ${ri} có ${r.length} cột, headers có ${b.headers.length}`); });
      }
      const txt = JSON.stringify(b);
      if (/<[a-z/][^>]*>/i.test(txt)) err(`${where}: không dùng HTML`);
    });
  });
  const qs = ch.questions || [];
  if (qs.length < 15) err(`cần ≥ 15 câu hỏi (hiện ${qs.length})`);
  const dist = [0, 0, 0, 0];
  qs.forEach((q, i) => {
    const where = `câu ${q.id || i}`;
    if (!q.id) err(`${where}: thiếu id`);
    if (allIds.has(q.id)) err(`${where}: trùng id`);
    allIds.add(q.id);
    if (!q.question) err(`${where}: thiếu question`);
    if (!Array.isArray(q.options) || q.options.length !== 4) err(`${where}: cần đúng 4 options`);
    else {
      if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== 4) err(`${where}: options trùng nhau`);
      q.options.forEach((o) => {
        if (!o || typeof o !== 'string') err(`${where}: option rỗng`);
        else if (/^[A-D][\.\):]\s/.test(o)) err(`${where}: option không được có tiền tố "A."`);
        else if (BANNED.test(o.trim())) err(`${where}: option "${o}" phụ thuộc vị trí (sẽ sai khi trộn)`);
      });
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) err(`${where}: answer phải là 0..3`);
    else dist[q.answer]++;
    if (!q.explanation) err(`${where}: thiếu explanation`);
    if (!q.source) err(`${where}: thiếu source`);
  });
  console.log(`  ${ch.sections.length} mục, ${blockCount} khối nội dung, ${qs.length} câu hỏi, phân bố đáp án A/B/C/D = ${dist.join('/')}`);
}

const total = (sandbox.window.HCM_DATA && sandbox.window.HCM_DATA.chapters) || [];
console.log(`\nTổng: ${total.length} chương, ${allIds.size} câu hỏi. ${errors ? errors + ' lỗi' : 'Không có lỗi ✓'}`);
process.exit(errors ? 1 : 0);
