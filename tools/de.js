#!/usr/bin/env node
/**
 * Kiểm tra và nạp file đề MathMate.
 *
 *   node tools/de.js kiem-tra <thư mục hoặc file>
 *   node tools/de.js nap      <thư mục hoặc file> [--may] [--url https://...]
 *
 * Đăng nhập khi nạp: hỏi email và mật khẩu, hoặc đặt sẵn biến MM_EMAIL và MM_PASSWORD.
 * Xem cách soạn trong de-thi/HUONG-DAN.md.
 */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { parseDe } = require('../public/assets/js/de-parser.js');
// Máy chủ chặn công cụ tự động không rõ tên (src/guard.js), nên công cụ nạp tự giới thiệu mình
const UA = 'MathMateTool/1.0 (cong cu nap noi dung cua quan tri vien)';
const { parseLyThuyet } = require('../public/assets/js/ly-thuyet.js');
const isTheory = (text) => { const m = text.replace(/\r/g, '').match(/^\s*---\n([\s\S]*?)\n---/); return !!m && /^\s*loai\s*:\s*ly-thuyet\s*(\/\/.*)?$/im.test(m[1]); };

const LIVE = 'https://mathmate-ai.ngocemtthn2003.workers.dev';
const LOCAL = 'http://127.0.0.1:8787';
const ROOT = path.resolve(__dirname, '..');
const C = process.stdout.isTTY ? { r: '\x1b[31m', g: '\x1b[32m', y: '\x1b[33m', d: '\x1b[2m', b: '\x1b[1m', x: '\x1b[0m' } : { r: '', g: '', y: '', d: '', b: '', x: '' };

function listFiles(target) {
  const abs = path.resolve(target);
  if (!fs.existsSync(abs)) { console.error(`${C.r}Không tìm thấy: ${target}${C.x}`); process.exit(1); }
  if (fs.statSync(abs).isFile()) return [abs];
  const out = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d).sort()) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { if (!/^(hinh|tai-lieu|tai-lieu-tham-khao)$/i.test(f)) walk(p); }
      else if (/\.(md|txt)$/i.test(f) && !/^(HUONG-DAN|MAU-DE)\.md$/i.test(f)) out.push(p);
    }
  })(abs);
  return out;
}

// Đọc và kiểm tra; trả về danh sách file hợp lệ để nạp
function check(files) {
  let ok = [], bad = 0, empty = 0, total = 0, theory = 0;
  const cnt = { mcq: 0, tf: 0, short: 0 };
  for (const f of files) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    const text = fs.readFileSync(f, 'utf8');
    if (isTheory(text)) {
      const t = parseLyThuyet(text);
      if (t.errors.length) {
        bad++;
        console.log(`${C.r}✗ ${rel}${C.x}  (lý thuyết)`);
        t.errors.forEach((e) => console.log(`   ${C.r}dòng ${e.line}:${C.x} ${e.msg}`));
      } else {
        const boxes = t.blocks.filter((b) => b.t === 'box');
        console.log(`${C.g}✓ ${rel}${C.x}  lý thuyết: ${t.toc.length} mục, ${boxes.filter((b) => b.kind === 'vi-du').length} ví dụ, ${boxes.filter((b) => b.kind !== 'vi-du').length} hộp kiến thức${C.d}  → ${t.meta.tieu_de}${C.x}`);
        ok.push({ file: f, rel, theory: t, text });
        theory++;
      }
      t.warnings.forEach((w) => console.log(`   ${C.y}dòng ${w.line}: ${w.msg}${C.x}`));
      continue;
    }
    const r = parseDe(text);
    const noQ = !r.questions.length;
    const errs = r.errors.filter((e) => !(noQ && /chưa có câu hỏi nào/.test(e.msg)));
    if (noQ && !errs.length) { empty++; console.log(`${C.d}○ ${rel}  (chưa soạn câu nào)${C.x}`); continue; }
    if (errs.length) {
      bad++;
      console.log(`${C.r}✗ ${rel}${C.x}`);
      errs.forEach((e) => console.log(`   ${C.r}dòng ${e.line}:${C.x} ${e.msg}`));
    } else {
      const c = { mcq: 0, tf: 0, short: 0 };
      r.questions.forEach((q) => { c[q.type]++; cnt[q.type]++; });
      total += r.questions.length;
      console.log(`${C.g}✓ ${rel}${C.x}  ${r.questions.length} câu (${c.mcq} trắc nghiệm, ${c.tf} đúng/sai, ${c.short} trả lời ngắn)` +
        (r.meta.ten_de ? `${C.d}  → đề: ${r.meta.ten_de}${C.x}` : ''));
      ok.push({ file: f, rel, parsed: r });
    }
    r.warnings.forEach((w) => console.log(`   ${C.y}dòng ${w.line}: ${w.msg}${C.x}`));
  }
  console.log(`\n${C.b}Tổng: ${total} câu hợp lệ${C.x} (${cnt.mcq} TN, ${cnt.tf} ĐS, ${cnt.short} TLN) · ${theory} bài lý thuyết · ${ok.length} file đạt · ${bad} file có lỗi · ${empty} file chưa soạn`);
  return { ok, bad };
}

function ask(q, hidden) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    if (hidden) rl._writeToOutput = function (s) { if (s.includes(q)) process.stdout.write(s); else process.stdout.write('*'); };
    rl.question(q, (a) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(a.trim()); });
  });
}

async function upload(list, base) {
  const email = process.env.MM_EMAIL || await ask('Email (admin gõ: admin): ');
  const password = process.env.MM_PASSWORD || await ask('Mật khẩu: ', true);
  const login = await fetch(base + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify({ email, password, remember: false }),
  });
  const ld = await login.json().catch(() => ({}));
  if (!login.ok) { console.error(`${C.r}Đăng nhập thất bại: ${ld.error || login.status}${C.x}`); process.exit(1); }
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  console.log(`${C.d}Đã đăng nhập: ${ld.user && ld.user.name} · ${base}${C.x}\n`);
  let fail = 0;
  try {
    for (const it of list) {
      if (it.theory) {
        const m = it.theory.meta;
        const body = m && it.text.slice(it.text.indexOf('---', it.text.indexOf('---') + 3) + 3).replace(/^\s*\n/, '');
        const r = await fetch(base + '/api/bank/lesson/import', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Cookie: cookie },
          body: JSON.stringify({ src: it.rel.replace(/^(de-thi|noi-dung-bai-hoc)\//, ''), lesson: m.lesson, title: m.tieu_de, summary: m.mo_ta || '', minutes: m.thoi_luong, publish: m.xuat_ban, body }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { fail++; console.log(`${C.r}✗ ${it.rel}: ${d.error || 'Lỗi ' + r.status}${C.x}`); continue; }
        console.log(`${C.g}✓ ${it.rel}${C.x}  lý thuyết ${d.created ? 'mới' : d.changed ? 'đã cập nhật' : 'không đổi'}${C.d}  → ${d.status === 'published' ? 'đã xuất bản' : d.status === 'review' ? 'chờ admin duyệt' : 'bản nháp'}${C.x}`);
        continue;
      }
      const m = it.parsed.meta;
      const body = {
        src: it.rel.replace(/^(de-thi|noi-dung-bai-hoc)\//, ''),
        lesson: m.lesson,
        exam: m.ten_de ? { title: m.ten_de, kind: m.loai, minutes: m.thoi_gian, publish: m.xuat_ban } : null,
        questions: it.parsed.questions.map((q) => ({ so: q.so, type: q.type, level: q.level, content: q.content, solution: q.solution, data: q.data })),
      };
      const r = await fetch(base + '/api/bank/import', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Cookie: cookie }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        fail++;
        console.log(`${C.r}✗ ${it.rel}: ${d.error || 'Lỗi ' + r.status}${C.x}`);
        (d.items || []).forEach((e) => console.log(`   ${C.r}Câu ${e.so}: ${e.error}${C.x}`));
        continue;
      }
      console.log(`${C.g}✓ ${it.rel}${C.x}  thêm ${d.added}, cập nhật ${d.updated}, không đổi ${d.same}` +
        (d.removed ? `, ${C.y}bỏ khỏi đề ${d.removed} câu đã xóa trong file${C.x}` : '') +
        (d.exam ? `${C.d}  → đề #${d.exam.id} (${d.exam.status === 'published' ? 'đã xuất bản' : d.exam.status === 'review' ? 'chờ admin duyệt' : 'bản nháp'})${C.x}` : ''));
    }
  } finally {
    await fetch(base + '/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Cookie: cookie }, body: '{}' }).catch(() => {});
  }
  console.log(fail ? `\n${C.r}${fail} file nạp lỗi.${C.x}` : `\n${C.g}Nạp xong.${C.x} Xem và xuất bản đề trong trang quản trị.`);
  if (fail) process.exitCode = 1;
}

(async () => {
  const [cmd, target, ...rest] = process.argv.slice(2);
  if (!['kiem-tra', 'nap'].includes(cmd) || !target) {
    console.log('Cách dùng:\n  node tools/de.js kiem-tra <thư mục hoặc file>\n  node tools/de.js nap <thư mục hoặc file> [--may]');
    process.exit(cmd ? 1 : 0);
  }
  const files = listFiles(target);
  if (!files.length) { console.log('Không có file .md nào trong thư mục.'); return; }
  const { ok, bad } = check(files);
  if (cmd === 'kiem-tra') { if (bad) process.exitCode = 1; return; }
  if (bad) { console.log(`\n${C.r}Hãy sửa hết lỗi rồi nạp lại.${C.x}`); process.exitCode = 1; return; }
  if (!ok.length) return;
  const ui = rest.indexOf('--url');
  const base = ui >= 0 ? rest[ui + 1] : rest.includes('--may') ? LOCAL : LIVE;
  console.log('');
  await upload(ok, base.replace(/\/$/, ''));
})().catch((e) => { console.error(`${C.r}Lỗi: ${e.message}${C.x}`); process.exit(1); });
