/**
 * Ngân hàng câu hỏi, đề / bài tập và chấm bài trên máy chủ.
 * - Người soạn: admin và giáo viên đã được duyệt. Giáo viên chỉ sửa câu và đề của mình.
 * - Đề chỉ hiện cho học sinh khi admin xuất bản (giáo viên bấm "Gửi duyệt").
 * - Đáp án và lời giải không bao giờ gửi cho học sinh trước khi nộp bài.
 *
 * Dạng câu (theo đề thi tốt nghiệp THPT từ 2025):
 *   mcq   trắc nghiệm 4 lựa chọn     data {options:[4 chuỗi], answer:0..3}           0,25 điểm
 *   tf    đúng/sai 4 ý               data {items:[{t, a:true|false} x4]}             1 ý 0,1; 2 ý 0,25; 3 ý 0,5; 4 ý 1
 *   short trả lời ngắn               data {answer:"0,5"}  (nhiều đáp án: cách nhau bởi ;)  0,5 điểm
 */
import { json } from './auth.js';
import { hasAccess, isAdminUser } from './billing.js';

const TYPES = new Set(['mcq', 'tf', 'short']);
const LEVELS = new Set(['nb', 'th', 'vd', 'vdc']);
const KINDS = new Set(['exercise', 'exam']);
// Mã bài: số bài, bt (ôn tập chương), 15p (đề 15 phút); chương 0: gk1, ck1, gk2, ck2 (đề học kì), thu1.. (đề thi thử)
const LESSON_RE = /^(9|10|11|12)\.(\d{1,2}\.(\d{1,3}|bt|15p)|0\.(gk[12]|ck[12]|thu\d{1,2}))$/;
const POINTS = { mcq: 0.25, tf: 1, short: 0.5 };
const TF_POINTS = [0, 0.1, 0.25, 0.5, 1];

const str = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, n);
const err = (msg, status = 400) => json({ error: msg }, status);
const canAuthor = (u) => !!u && (isAdminUser(u) || (u.role === 'teacher' && !!u.approved));

// Kiểm tra và chuẩn hóa nội dung một câu hỏi; trả về {q} hoặc {error}
function cleanQuestion(b) {
  const type = String(b.type || '');
  if (!TYPES.has(type)) return { error: 'Chọn dạng câu hỏi' };
  const lesson = String(b.lesson || '');
  if (!LESSON_RE.test(lesson)) return { error: 'Chọn bài học cho câu hỏi' };
  const [grade, chapter] = lesson.split('.');
  const level = LEVELS.has(b.level) ? b.level : 'th';
  const content = str(b.content, 6000);
  if (content.length < 3) return { error: 'Nhập nội dung câu hỏi' };
  const solution = str(b.solution, 10000);
  const d = b.data || {};
  let data;
  if (type === 'mcq') {
    const options = Array.isArray(d.options) ? d.options.slice(0, 4).map((o) => str(o, 1500)) : [];
    if (options.length !== 4 || options.some((o) => !o)) return { error: 'Nhập đủ 4 phương án A, B, C, D' };
    const answer = parseInt(d.answer, 10);
    if (!(answer >= 0 && answer <= 3)) return { error: 'Chọn phương án đúng' };
    data = { options, answer };
  } else if (type === 'tf') {
    const items = Array.isArray(d.items) ? d.items.slice(0, 4).map((it) => ({ t: str(it && it.t, 1500), a: !!(it && it.a === true) })) : [];
    if (items.length !== 4 || items.some((it) => !it.t)) return { error: 'Nhập đủ 4 ý a, b, c, d' };
    if (!Array.isArray(d.items) || d.items.slice(0, 4).some((it) => !it || typeof it.a !== 'boolean')) return { error: 'Chọn Đúng hoặc Sai cho cả 4 ý' };
    data = { items };
  } else {
    const answer = str(d.answer, 60);
    if (!answer) return { error: 'Nhập đáp án của câu trả lời ngắn' };
    if (answer.split(';').some((a) => !/^-?[0-9]+([.,][0-9]+)?(\/[0-9]+)?$/.test(a.trim().replace(/\s/g, '')))) {
      return { error: 'Đáp án trả lời ngắn phải là số, ví dụ 3 hoặc 0,5 hoặc -2. Nhiều đáp án đúng thì cách nhau bởi dấu ;' };
    }
    data = { answer };
  }
  return { q: { type, level, grade, chapter, lesson, content, solution, data } };
}

// Số từ chuỗi học sinh nhập: "0,5" "1/2" "-3"
function num(v) {
  const s = String(v == null ? '' : v).trim().replace(/\s/g, '').replace(',', '.');
  const f = s.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
  if (f) return parseFloat(f[1]) / parseFloat(f[2]);
  return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}

// Chấm một câu: trả về {points, max, correct, detail}
function grade(q, ans) {
  const max = POINTS[q.type];
  if (q.type === 'mcq') {
    const a = ans === '' || ans == null ? -1 : parseInt(ans, 10);
    const ok = a === q.data.answer;
    return { points: ok ? max : 0, max, ok, answered: a >= 0 };
  }
  if (q.type === 'tf') {
    const arr = Array.isArray(ans) ? ans : [];
    const rows = q.data.items.map((it, j) => typeof arr[j] === 'boolean' && arr[j] === it.a);
    const n = rows.filter(Boolean).length;
    return { points: TF_POINTS[n], max, ok: n === 4, rows, right: n, answered: arr.some((x) => typeof x === 'boolean') };
  }
  const v = num(ans);
  const ok = !Number.isNaN(v) && q.data.answer.split(';').some((a) => Math.abs(num(a) - v) < 1e-9);
  return { points: ok ? max : 0, max, ok, answered: String(ans == null ? '' : ans).trim() !== '' };
}

// Bản câu hỏi gửi cho học sinh: bỏ đáp án và lời giải
function publicQuestion(q) {
  const data = q.type === 'mcq' ? { options: q.data.options } : q.type === 'tf' ? { items: q.data.items.map((it) => ({ t: it.t })) } : {};
  return { id: q.id, type: q.type, content: q.content, data };
}

const rowToQ = (r) => ({ ...r, data: JSON.parse(r.data || '{}') });

async function examQuestions(env, examId) {
  const { results } = await env.DB.prepare(
    `SELECT q.* FROM exam_items i JOIN questions q ON q.id = i.question_id WHERE i.exam_id = ? ORDER BY i.sort, i.question_id`
  ).bind(examId).all();
  return results.map(rowToQ);
}

// Thứ tự trong đề theo dạng: Phần I trắc nghiệm, Phần II đúng sai, Phần III trả lời ngắn
const ORDER = { mcq: 0, tf: 1, short: 2 };

// ══════════ Người soạn: /api/bank/* ══════════
export async function handleBank(env, path, user, body) {
  if (!user) return err('Bạn cần đăng nhập', 401);
  if (!canAuthor(user)) return err(user.role === 'teacher' ? 'Tài khoản giáo viên cần được admin duyệt trước khi soạn đề' : 'Chỉ admin và giáo viên đã duyệt mới soạn đề được', 403);
  const admin = isAdminUser(user);
  const own = async (table, id) => {
    const r = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first();
    if (!r) return { e: err('Không tìm thấy', 404) };
    if (!admin && r.owner_id !== user.id) return { e: err('Bạn chỉ sửa được nội dung do mình soạn', 403) };
    return { r };
  };

  if (path === '/api/bank/questions') {
    const where = [];
    const args = [];
    if (LESSON_RE.test(String(body.lesson || ''))) { where.push('q.lesson = ?'); args.push(body.lesson); }
    else if (/^\d{1,2}\.\d{1,2}$/.test(String(body.chapter || ''))) {
      const [g, c] = body.chapter.split('.');
      where.push('q.grade = ? AND q.chapter = ?'); args.push(g, c);
    }
    if (TYPES.has(body.type)) { where.push('q.type = ?'); args.push(body.type); }
    if (LEVELS.has(body.level)) { where.push('q.level = ?'); args.push(body.level); }
    if (body.mine || !admin) {
      // Giáo viên thấy câu của mình và câu của admin (để ghép đề), nhưng chỉ sửa được câu của mình
      if (body.mine) { where.push('q.owner_id = ?'); args.push(user.id); }
      else { where.push(`(q.owner_id = ? OR u.role = 'admin')`); args.push(user.id); }
    }
    const s = String(body.q || '').trim().toLowerCase().slice(0, 80);
    if (s) { where.push('lower(q.content) LIKE ?'); args.push('%' + s + '%'); }
    const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const { results } = await env.DB.prepare(
      `SELECT q.*, u.name AS owner_name, datetime(q.updated_at, '+7 hours') AS updated_vn,
              (SELECT COUNT(*) FROM exam_items i WHERE i.question_id = q.id) AS used
       FROM questions q LEFT JOIN users u ON u.id = q.owner_id ${W}
       ORDER BY q.lesson, q.id DESC LIMIT 500`
    ).bind(...args).all();
    return json({ questions: results.map((r) => ({ ...rowToQ(r), mine: r.owner_id === user.id, editable: admin || r.owner_id === user.id })) });
  }

  if (path === '/api/bank/counts') {
    const { results } = await env.DB.prepare(
      `SELECT lesson, COUNT(*) AS n FROM questions q LEFT JOIN users u ON u.id = q.owner_id
       ${admin ? '' : `WHERE q.owner_id = ? OR u.role = 'admin'`} GROUP BY lesson`
    ).bind(...(admin ? [] : [user.id])).all();
    const ex = await env.DB.prepare(
      `SELECT lesson, COUNT(*) AS n FROM exams ${admin ? '' : 'WHERE owner_id = ?'} GROUP BY lesson`
    ).bind(...(admin ? [] : [user.id])).all();
    return json({ questions: results, exams: ex.results });
  }

  if (path === '/api/bank/question/save') {
    const c = cleanQuestion(body);
    if (c.error) return err(c.error);
    const q = c.q;
    const id = parseInt(body.id, 10);
    if (id) {
      const o = await own('questions', id);
      if (o.e) return o.e;
      await env.DB.prepare(
        `UPDATE questions SET type = ?, level = ?, grade = ?, chapter = ?, lesson = ?, content = ?, solution = ?, data = ?, updated_at = datetime('now') WHERE id = ?`
      ).bind(q.type, q.level, q.grade, q.chapter, q.lesson, q.content, q.solution, JSON.stringify(q.data), id).run();
      return json({ ok: true, id });
    }
    const cnt = await env.DB.prepare(`SELECT COUNT(*) AS n FROM questions WHERE owner_id = ? AND created_at > datetime('now', '-1 hour')`).bind(user.id).first();
    if (!admin && cnt.n >= 300) return err('Bạn đã thêm quá nhiều câu trong một giờ, thử lại sau nhé', 429);
    const r = await env.DB.prepare(
      `INSERT INTO questions (owner_id, type, level, grade, chapter, lesson, content, solution, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(user.id, q.type, q.level, q.grade, q.chapter, q.lesson, q.content, q.solution, JSON.stringify(q.data)).run();
    return json({ ok: true, id: r.meta.last_row_id }, 201);
  }

  if (path === '/api/bank/question/delete') {
    const id = parseInt(body.id, 10);
    const o = await own('questions', id);
    if (o.e) return o.e;
    const used = await env.DB.prepare(
      `SELECT e.title FROM exam_items i JOIN exams e ON e.id = i.exam_id WHERE i.question_id = ? LIMIT 1`
    ).bind(id).first();
    if (used) return err(`Câu này đang nằm trong đề "${used.title}". Hãy bỏ câu khỏi đề trước khi xóa.`, 409);
    await env.DB.prepare('DELETE FROM questions WHERE id = ?').bind(id).run();
    return json({ ok: true });
  }

  if (path === '/api/bank/exams') {
    const args = [];
    let W = '';
    if (!admin) { W = 'WHERE e.owner_id = ?'; args.push(user.id); }
    const { results } = await env.DB.prepare(
      `SELECT e.id, e.title, e.kind, e.grade, e.chapter, e.lesson, e.minutes, e.status, e.owner_id, u.name AS owner_name,
              datetime(e.updated_at, '+7 hours') AS updated_vn,
              (SELECT COUNT(*) FROM exam_items i WHERE i.exam_id = e.id) AS count,
              (SELECT COUNT(*) FROM attempts a WHERE a.exam_id = e.id) AS attempts
       FROM exams e LEFT JOIN users u ON u.id = e.owner_id ${W} ORDER BY e.grade, e.chapter, e.id DESC LIMIT 300`
    ).bind(...args).all();
    return json({ exams: results.map((e) => ({ ...e, editable: admin || e.owner_id === user.id })) });
  }

  if (path === '/api/bank/exam/get') {
    const o = await own('exams', parseInt(body.id, 10));
    if (o.e) return o.e;
    return json({ exam: o.r, questions: await examQuestions(env, o.r.id) });
  }

  if (path === '/api/bank/exam/save') {
    const title = str(body.title, 160);
    if (title.length < 3) return err('Đặt tên cho đề');
    const kind = KINDS.has(body.kind) ? body.kind : 'exercise';
    const lesson = String(body.lesson || '');
    const chapterOnly = /^(9|10|11|12)\.\d{1,2}$/.test(lesson);
    if (!LESSON_RE.test(lesson) && !chapterOnly) return err('Chọn bài hoặc chương cho đề');
    const [g, c] = lesson.split('.');
    const minutes = Math.min(180, Math.max(0, parseInt(body.minutes, 10) || 0));
    const ids = [...new Set((Array.isArray(body.question_ids) ? body.question_ids : []).map((x) => parseInt(x, 10)).filter((x) => x > 0))].slice(0, 100);
    if (!ids.length) return err('Chọn ít nhất một câu hỏi cho đề');
    // Chỉ được dùng câu mình thấy được (của mình hoặc của admin)
    const ph = ids.map(() => '?').join(',');
    const { results: qs } = await env.DB.prepare(
      `SELECT q.id, q.type, q.owner_id, u.role FROM questions q LEFT JOIN users u ON u.id = q.owner_id WHERE q.id IN (${ph})`
    ).bind(...ids).all();
    if (qs.length !== ids.length) return err('Có câu hỏi không còn tồn tại, hãy tải lại trang');
    if (!admin && qs.some((q) => q.owner_id !== user.id && q.role !== 'admin')) return err('Có câu hỏi bạn không được dùng', 403);
    const typeOf = Object.fromEntries(qs.map((q) => [q.id, q.type]));
    const ordered = ids.map((id, i) => ({ id, i })).sort((a, b) => ORDER[typeOf[a.id]] - ORDER[typeOf[b.id]] || a.i - b.i).map((x) => x.id);

    let id = parseInt(body.id, 10);
    const stmts = [];
    if (id) {
      const o = await own('exams', id);
      if (o.e) return o.e;
      // Giáo viên sửa đề đã xuất bản thì đề quay về trạng thái chờ duyệt
      const status = !admin && o.r.status === 'published' ? 'review' : o.r.status;
      stmts.push(env.DB.prepare(
        `UPDATE exams SET title = ?, kind = ?, grade = ?, chapter = ?, lesson = ?, minutes = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
      ).bind(title, kind, g, c, lesson, minutes, status, id));
      stmts.push(env.DB.prepare('DELETE FROM exam_items WHERE exam_id = ?').bind(id));
    } else {
      const r = await env.DB.prepare(
        `INSERT INTO exams (owner_id, title, kind, grade, chapter, lesson, minutes, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'draft')`
      ).bind(user.id, title, kind, g, c, lesson, minutes).run();
      id = r.meta.last_row_id;
    }
    ordered.forEach((qid, i) => stmts.push(env.DB.prepare('INSERT INTO exam_items (exam_id, question_id, sort) VALUES (?, ?, ?)').bind(id, qid, i)));
    await env.DB.batch(stmts);
    return json({ ok: true, id });
  }

  if (path === '/api/bank/exam/status') {
    const o = await own('exams', parseInt(body.id, 10));
    if (o.e) return o.e;
    const want = String(body.status || '');
    const allowed = admin ? ['draft', 'review', 'published'] : ['draft', 'review'];
    if (!allowed.includes(want)) return err(admin ? 'Trạng thái không hợp lệ' : 'Chỉ admin mới xuất bản được đề', 403);
    await env.DB.prepare(`UPDATE exams SET status = ?, updated_at = datetime('now') WHERE id = ?`).bind(want, o.r.id).run();
    return json({ ok: true });
  }

  // Nạp cả một file đề (lệnh: node tools/de.js nap ...). Câu được nhận diện bằng "<file>#<số câu>".
  if (path === '/api/bank/import') {
    const src = String(body.src || '').trim();
    if (!/^[^\\<>:"|?*#\x00-\x1f]{3,200}$/.test(src)) return err('Tên file không hợp lệ');
    const lesson = String(body.lesson || '');
    if (!LESSON_RE.test(lesson)) return err('Phần đầu file: lop, chuong, bai chưa đúng');
    const list = Array.isArray(body.questions) ? body.questions.slice(0, 200) : [];
    if (!list.length) return err('File chưa có câu hỏi nào');
    const bad = [];
    const clean = list.map((q) => {
      const c = cleanQuestion({ ...q, lesson });
      if (c.error) bad.push({ so: q.so, error: c.error });
      return { so: parseInt(q.so, 10), key: src + '#' + parseInt(q.so, 10), q: c.q };
    });
    if (bad.length) return json({ error: 'Có câu chưa hợp lệ', items: bad }, 400);
    if (new Set(clean.map((x) => x.so)).size !== clean.length) return err('Có số câu bị trùng');

    const { results: existing } = await env.DB.prepare(
      `SELECT * FROM questions WHERE src >= ? AND src < ?`
    ).bind(src + '#', src + '#\uffff').all();
    const byKey = Object.fromEntries(existing.map((r) => [r.src, r]));
    if (!admin && existing.some((r) => r.owner_id !== user.id)) return err('File này đã được người khác nạp, bạn không sửa được', 403);

    let added = 0, updated = 0, same = 0;
    const ids = [];
    for (const x of clean) {
      const q = x.q, old = byKey[x.key], dataS = JSON.stringify(q.data);
      if (old) {
        ids.push({ id: old.id, type: q.type, so: x.so });
        if (old.type === q.type && old.level === q.level && old.lesson === q.lesson && old.content === q.content && old.solution === q.solution && old.data === dataS) { same++; continue; }
        await env.DB.prepare(
          `UPDATE questions SET type = ?, level = ?, grade = ?, chapter = ?, lesson = ?, content = ?, solution = ?, data = ?, updated_at = datetime('now') WHERE id = ?`
        ).bind(q.type, q.level, q.grade, q.chapter, q.lesson, q.content, q.solution, dataS, old.id).run();
        updated++;
      } else {
        const r = await env.DB.prepare(
          `INSERT INTO questions (owner_id, type, level, grade, chapter, lesson, content, solution, data, src) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(user.id, q.type, q.level, q.grade, q.chapter, q.lesson, q.content, q.solution, dataS, x.key).run();
        ids.push({ id: r.meta.last_row_id, type: q.type, so: x.so });
        added++;
      }
    }

    // Câu đã xóa khỏi file: bỏ khỏi đề của file; xóa hẳn nếu không nằm trong đề nào khác
    const keep = new Set(clean.map((x) => x.key));
    const gone = existing.filter((r) => !keep.has(r.src));
    let exam = await env.DB.prepare('SELECT * FROM exams WHERE src = ?').bind(src).first();
    const stmts = [];
    for (const r of gone) {
      if (exam) stmts.push(env.DB.prepare('DELETE FROM exam_items WHERE exam_id = ? AND question_id = ?').bind(exam.id, r.id));
      stmts.push(env.DB.prepare(
        `DELETE FROM questions WHERE id = ? AND NOT EXISTS (SELECT 1 FROM exam_items WHERE question_id = ? AND exam_id != ?)`
      ).bind(r.id, r.id, exam ? exam.id : 0));
    }

    let examOut = null;
    if (body.exam && typeof body.exam === 'object') {
      const e = body.exam;
      const title = str(e.title, 160) || 'Đề ' + src;
      const kind = KINDS.has(e.kind) ? e.kind : 'exercise';
      const minutes = Math.min(180, Math.max(0, parseInt(e.minutes, 10) || 0));
      const [g, c] = lesson.split('.');
      if (exam && !admin && exam.owner_id !== user.id) return err('Đề của file này thuộc người khác', 403);
      let status;
      if (admin) status = e.publish ? 'published' : (exam ? exam.status : 'draft');
      else status = e.publish || (exam && exam.status !== 'draft') ? 'review' : 'draft';
      if (exam) {
        stmts.push(env.DB.prepare(
          `UPDATE exams SET title = ?, kind = ?, grade = ?, chapter = ?, lesson = ?, minutes = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
        ).bind(title, kind, g, c, lesson, minutes, status, exam.id));
      } else {
        const r = await env.DB.prepare(
          `INSERT INTO exams (owner_id, title, kind, grade, chapter, lesson, minutes, status, src) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(user.id, title, kind, g, c, lesson, minutes, status, src).run();
        exam = { id: r.meta.last_row_id };
      }
      stmts.push(env.DB.prepare('DELETE FROM exam_items WHERE exam_id = ?').bind(exam.id));
      ids.sort((a, b) => ORDER[a.type] - ORDER[b.type] || a.so - b.so)
        .forEach((x, i) => stmts.push(env.DB.prepare('INSERT INTO exam_items (exam_id, question_id, sort) VALUES (?, ?, ?)').bind(exam.id, x.id, i)));
      examOut = { id: exam.id, status };
    }
    if (stmts.length) await env.DB.batch(stmts);
    return json({ ok: true, added, updated, same, removed: gone.length, exam: examOut });
  }

  // ── Bài giảng lý thuyết ──
  if (path === '/api/bank/lesson/import') {
    const lesson = String(body.lesson || '');
    if (!/^(9|10|11|12)\.\d{1,2}\.\d{1,3}$/.test(lesson)) return err('Phần đầu file: lop, chuong, bai chưa đúng');
    const title = str(body.title, 160), text = String(body.body || '').replace(/\r\n?/g, '\n');
    if (title.length < 2) return err('Thiếu tiêu đề bài');
    if (text.trim().length < 10 || text.length > 50000) return err('Nội dung lý thuyết trống hoặc quá dài (tối đa 50.000 ký tự)');
    const old = await env.DB.prepare('SELECT * FROM lessons WHERE lesson = ?').bind(lesson).first();
    if (old && !admin && old.owner_id !== user.id) return err('Bài giảng này do người khác soạn', 403);
    let status;
    if (admin) status = body.publish ? 'published' : (old ? old.status : 'draft');
    else status = body.publish || (old && old.status !== 'draft') ? 'review' : 'draft';
    const [g, c] = lesson.split('.');
    const same = old && old.title === title && old.body === text && old.summary === str(body.summary, 400) && old.status === status;
    if (!same) {
      await env.DB.prepare(
        `INSERT INTO lessons (lesson, owner_id, grade, chapter, title, summary, minutes, body, status, src) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(lesson) DO UPDATE SET title = excluded.title, summary = excluded.summary, minutes = excluded.minutes, body = excluded.body,
           status = excluded.status, src = excluded.src, updated_at = datetime('now')`
      ).bind(lesson, old ? old.owner_id : user.id, g, c, title, str(body.summary, 400), Math.min(240, Math.max(0, parseInt(body.minutes, 10) || 0)), text, status, str(body.src, 200)).run();
    }
    return json({ ok: true, lesson, status, changed: !same, created: !old });
  }
  if (path === '/api/bank/lessons') {
    const { results } = await env.DB.prepare(
      `SELECT l.lesson, l.title, l.grade, l.chapter, l.status, l.owner_id, u.name AS owner_name, datetime(l.updated_at, '+7 hours') AS updated_vn, length(l.body) AS size
       FROM lessons l LEFT JOIN users u ON u.id = l.owner_id ${admin ? '' : 'WHERE l.owner_id = ?'} ORDER BY l.grade, CAST(l.chapter AS INTEGER), l.lesson`
    ).bind(...(admin ? [] : [user.id])).all();
    return json({ lessons: results });
  }
  if (path === '/api/bank/lesson/status') {
    const l = await env.DB.prepare('SELECT * FROM lessons WHERE lesson = ?').bind(String(body.lesson || '')).first();
    if (!l) return err('Không tìm thấy bài giảng', 404);
    if (!admin && l.owner_id !== user.id) return err('Bạn chỉ sửa được bài giảng do mình soạn', 403);
    const want = String(body.status || '');
    if (!(admin ? ['draft', 'review', 'published'] : ['draft', 'review']).includes(want)) return err('Chỉ admin mới xuất bản được bài giảng', 403);
    await env.DB.prepare(`UPDATE lessons SET status = ?, updated_at = datetime('now') WHERE lesson = ?`).bind(want, l.lesson).run();
    return json({ ok: true });
  }
  if (path === '/api/bank/lesson/delete') {
    const l = await env.DB.prepare('SELECT * FROM lessons WHERE lesson = ?').bind(String(body.lesson || '')).first();
    if (!l) return err('Không tìm thấy bài giảng', 404);
    if (!admin && l.owner_id !== user.id) return err('Bạn chỉ xóa được bài giảng do mình soạn', 403);
    await env.DB.prepare('DELETE FROM lessons WHERE lesson = ?').bind(l.lesson).run();
    return json({ ok: true });
  }

  if (path === '/api/bank/exam/delete') {
    const o = await own('exams', parseInt(body.id, 10));
    if (o.e) return o.e;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM exam_items WHERE exam_id = ?').bind(o.r.id),
      env.DB.prepare('DELETE FROM attempts WHERE exam_id = ?').bind(o.r.id),
      env.DB.prepare('DELETE FROM exams WHERE id = ?').bind(o.r.id),
    ]);
    return json({ ok: true });
  }
  return null;
}

// ══════════ Học sinh: /api/exams/* ══════════
export async function handleExams(env, path, user, body) {
  // Nội dung bài giảng và câu hỏi chỉ dành cho người đã đăng nhập (miễn phí), để chống tải trộm hàng loạt
  if (!user && /^\/api\/exams\/(lesson|get|submit)$/.test(path)) {
    return json({ error: 'Bạn đăng nhập (miễn phí) để xem nội dung này nhé.', login: true }, 401);
  }
  // Bài giảng đã xuất bản: danh sách (không kèm nội dung) và nội dung một bài
  if (path === '/api/exams/lessons') {
    const g = /^(9|10|11|12)$/.test(String(body.grade || '')) ? String(body.grade) : null;
    const { results } = await env.DB.prepare(
      `SELECT lesson, title, summary, minutes, grade, chapter FROM lessons WHERE status = 'published' ${g ? 'AND grade = ?' : ''}
       ORDER BY grade, CAST(chapter AS INTEGER), CAST(substr(lesson, length(grade) + length(chapter) + 3) AS INTEGER)`
    ).bind(...(g ? [g] : [])).all();
    return json({ lessons: results });
  }
  if (path === '/api/exams/lesson') {
    const l = await env.DB.prepare('SELECT * FROM lessons WHERE lesson = ?').bind(String(body.lesson || '')).first();
    const pv = l && l.status !== 'published' && canAuthor(user) && (isAdminUser(user) || l.owner_id === user.id);
    if (!l || (l.status !== 'published' && !pv)) return err('Bài giảng này chưa có', 404);
    if (!pv && !(await hasAccess(env, user, 'toan-' + l.grade))) {
      return json({ error: 'Bài giảng thuộc khóa học có phí. Mua khóa học để học tiếp nhé.', buy: 'toan-' + l.grade }, 402);
    }
    const ex = await env.DB.prepare(
      `SELECT id, title, kind, minutes, (SELECT COUNT(*) FROM exam_items i WHERE i.exam_id = e.id) AS count
       FROM exams e WHERE lesson = ? AND status = 'published' ORDER BY kind DESC, id`
    ).bind(l.lesson).all();
    const nb = await env.DB.prepare(
      `SELECT lesson, title FROM lessons WHERE status = 'published' AND grade = ? AND chapter = ?`
    ).bind(l.grade, l.chapter).all();
    return json({ lesson: { lesson: l.lesson, title: l.title, summary: l.summary, minutes: l.minutes, grade: l.grade, chapter: l.chapter, body: l.body, status: l.status, preview: !!pv },
      exams: ex.results, siblings: nb.results });
  }

  if (path === '/api/exams/list') {
    const g = /^(9|10|11|12)$/.test(String(body.grade || '')) ? String(body.grade) : null;
    const { results } = await env.DB.prepare(
      `SELECT e.id, e.title, e.kind, e.grade, e.chapter, e.lesson, e.minutes,
              (SELECT COUNT(*) FROM exam_items i WHERE i.exam_id = e.id) AS count
       FROM exams e WHERE e.status = 'published' ${g ? 'AND e.grade = ?' : ''}
       ORDER BY e.grade, CAST(e.chapter AS INTEGER), e.lesson, e.id`
    ).bind(...(g ? [g] : [])).all();
    let best = {};
    if (user) {
      const b = await env.DB.prepare(
        `SELECT exam_id, MAX(ten) AS ten, COUNT(*) AS n FROM attempts WHERE user_id = ? GROUP BY exam_id`
      ).bind(user.id).all();
      best = Object.fromEntries(b.results.map((x) => [x.exam_id, { ten: x.ten, n: x.n }]));
    }
    return json({ exams: results.map((e) => ({ ...e, best: best[e.id] || null })) });
  }

  const id = parseInt(body.id, 10);
  const exam = await env.DB.prepare('SELECT * FROM exams WHERE id = ?').bind(id).first();
  // Người soạn xem thử được đề chưa xuất bản của mình
  const preview = exam && exam.status !== 'published' && canAuthor(user) && (isAdminUser(user) || exam.owner_id === user.id);
  if (!exam || (exam.status !== 'published' && !preview)) return err('Không tìm thấy đề này', 404);
  if (!preview && !(await hasAccess(env, user, 'toan-' + exam.grade))) {
    return json({ error: 'Đề này thuộc khóa học có phí. Mua khóa học để làm bài nhé.', buy: 'toan-' + exam.grade }, 402);
  }
  const qs = await examQuestions(env, exam.id);
  const info = { id: exam.id, title: exam.title, kind: exam.kind, grade: exam.grade, chapter: exam.chapter, lesson: exam.lesson, minutes: exam.minutes, status: exam.status, preview: !!preview };

  if (path === '/api/exams/get') return json({ exam: info, questions: qs.map(publicQuestion) });

  if (path === '/api/exams/submit') {
    const answers = body.answers && typeof body.answers === 'object' ? body.answers : {};
    let score = 0, max = 0, right = 0;
    const parts = { mcq: 0, tf: 0, short: 0 };
    const results = qs.map((q) => {
      const g = grade(q, answers[q.id]);
      score += g.points; max += g.max; parts[q.type] += g.points; if (g.ok) right++;
      return { id: q.id, ...g, data: q.data, solution: q.solution };
    });
    score = Math.round(score * 100) / 100;
    const ten = max ? Math.round((score / max) * 1000) / 100 : 0;
    const secs = Math.min(86400, Math.max(0, parseInt(body.seconds, 10) || 0));
    if (user && !preview) {
      await env.DB.prepare(
        `INSERT INTO attempts (exam_id, user_id, score, max, ten, right_count, total, seconds, answers) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(exam.id, user.id, score, max, ten, right, qs.length, secs, JSON.stringify(answers).slice(0, 20000)).run();
    }
    return json({ score, max, ten, right, total: qs.length, parts, results, saved: !!(user && !preview) });
  }
  return null;
}
