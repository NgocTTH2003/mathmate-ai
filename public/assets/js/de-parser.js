/**
 * Bộ đọc file đề theo mẫu MathMate (xem de-thi/HUONG-DAN.md).
 * Dùng được cả trong Node (lệnh kiểm tra / nạp đề) lẫn trên trình duyệt.
 *
 *   parseDe(text) -> { meta, questions: [...], errors: [{line, msg}], warnings: [...] }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MMDeParser = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var TYPE_TAGS = { 'TN': 'mcq', 'TRẮC NGHIỆM': 'mcq', 'ĐS': 'tf', 'DS': 'tf', 'ĐÚNG SAI': 'tf', 'TLN': 'short', 'TRẢ LỜI NGẮN': 'short' };
  var LEVEL_TAGS = { 'NB': 'nb', 'TH': 'th', 'VD': 'vd', 'VDC': 'vdc' };
  var META_KEYS = { 'lop': 'lop', 'lớp': 'lop', 'chuong': 'chuong', 'chương': 'chuong', 'bai': 'bai', 'bài': 'bai',
    'ten_de': 'ten_de', 'tên_đề': 'ten_de', 'loai': 'loai', 'loại': 'loai', 'thoi_gian': 'thoi_gian', 'thời_gian': 'thoi_gian',
    'xuat_ban': 'xuat_ban', 'xuất_bản': 'xuat_ban' };

  var RE_Q = /^#{1,3}\s*Câu\s*(\d+)\s*[.:]?\s*(.*)$/i;
  var RE_OPT = /^(\*)?\s*([ABCD])\s*[.)]\s?(.*)$/;
  var RE_TF = /^([abcd])\s*\)\s?(.*)$/;
  var RE_TF_MARK = /\s*\[\s*(Đ|Đúng|D|Dung|S|Sai)\s*\]\s*$/i;
  var RE_ANS = /^Đáp\s*án\s*:\s*(.*)$/i;
  var RE_SOL = /^>?\s*Lời\s*giải\s*[.:]?\s?(.*)$/i;
  var RE_NUM = /^-?[0-9]+([.,][0-9]+)?(\/[0-9]+)?$/;

  function norm(s) { return String(s || '').normalize('NFC'); }
  function trimEnd(arr) { while (arr.length && !arr[arr.length - 1].trim()) arr.pop(); while (arr.length && !arr[0].trim()) arr.shift(); return arr; }

  function parseDe(text) {
    var lines = norm(text).replace(/\r\n?/g, '\n').split('\n');
    var meta = {}, questions = [], errors = [], warnings = [];
    var i = 0;

    // Phần đầu file giữa hai dòng ---
    while (i < lines.length && !lines[i].trim()) i++;
    if (lines[i] && lines[i].trim() === '---') {
      i++;
      for (; i < lines.length && lines[i].trim() !== '---'; i++) {
        var l = lines[i].replace(/\/\/.*$/, '').trim();
        if (!l) continue;
        var m = l.match(/^([^:]+):\s*(.*)$/);
        if (!m) { errors.push({ line: i + 1, msg: 'Dòng phần đầu phải có dạng "tên: giá trị"' }); continue; }
        var key = META_KEYS[m[1].trim().toLowerCase().replace(/\s+/g, '_')];
        if (!key) { warnings.push({ line: i + 1, msg: 'Không hiểu mục "' + m[1].trim() + '", bỏ qua' }); continue; }
        meta[key] = m[2].trim();
      }
      if (i >= lines.length) errors.push({ line: 1, msg: 'Thiếu dòng --- đóng phần đầu file' });
      i++;
    } else {
      errors.push({ line: 1, msg: 'File phải bắt đầu bằng phần đầu giữa hai dòng --- (lop, chuong, bai)' });
    }

    // Kiểm tra phần đầu
    if (!/^(9|10|11|12)$/.test(meta.lop || '')) errors.push({ line: 1, msg: 'Phần đầu: "lop" phải là 9, 10, 11 hoặc 12' });
    if (!/^\d{1,2}$/.test(meta.chuong || '')) errors.push({ line: 1, msg: 'Phần đầu: "chuong" phải là số chương, ví dụ 6' });
    var bai = String(meta.bai || '').toLowerCase();
    if (String(meta.chuong) === '0') {
      if (!/^(gk[12]|ck[12]|thu\d{1,2})$/.test(bai)) errors.push({ line: 1, msg: 'Phần đầu: với "chuong: 0", "bai" phải là gk1, ck1, gk2, ck2 (đề học kì) hoặc thu1, thu2... (đề thi thử)' });
    } else if (!/^(\d{1,3}|bt|15p)$/.test(bai)) errors.push({ line: 1, msg: 'Phần đầu: "bai" phải là số bài (ví dụ 18), bt (ôn tập chương) hoặc 15p (đề 15 phút)' });
    var lesson = (meta.lop || '') + '.' + (meta.chuong || '') + '.' + String(meta.bai || '').toLowerCase();
    meta.lesson = lesson;
    meta.loai = /kiểm|kiem|đề|de-kiem/i.test(meta.loai || '') ? 'exam' : 'exercise';
    meta.thoi_gian = Math.max(0, Math.min(180, parseInt(meta.thoi_gian, 10) || 0));
    meta.xuat_ban = /^(co|có|yes|true|1)$/i.test(meta.xuat_ban || '');

    // Tách từng câu
    var cur = null;
    function flush() { if (cur) { finish(cur); questions.push(cur); } cur = null; }
    for (; i < lines.length; i++) {
      var raw = lines[i];
      if (/^\s*\/\//.test(raw)) continue;              // dòng ghi chú
      var qm = raw.match(RE_Q);
      if (qm) {
        flush();
        cur = { so: +qm[1], line: i + 1, tags: qm[2], body: [], opts: [], items: [], answer: null, sol: null, mode: 'body' };
        continue;
      }
      if (!cur) {
        if (raw.trim()) warnings.push({ line: i + 1, msg: 'Dòng nằm ngoài câu hỏi nào (chưa có "# Câu ..."), bỏ qua' });
        continue;
      }
      var t = raw.trim();
      var sm = t.match(RE_SOL);
      if (sm && cur.mode !== 'sol') { cur.mode = 'sol'; cur.sol = [sm[1]]; continue; }
      if (cur.mode === 'sol') { cur.sol.push(raw.replace(/^>\s?/, '')); continue; }
      var am = t.match(RE_ANS);
      if (am) { cur.answer = { v: am[1].trim(), line: i + 1 }; cur.mode = 'after'; continue; }
      var om = t.match(RE_OPT);
      if (om && (cur.opts.length > 0 || om[2] === 'A')) {
        cur.opts.push({ k: om[2], right: !!om[1], t: [om[3]], line: i + 1 }); cur.mode = 'opt'; continue;
      }
      var tm = t.match(RE_TF);
      if (tm && (cur.items.length > 0 || tm[1] === 'a')) {
        cur.items.push({ k: tm[1], t: [tm[2]], line: i + 1 }); cur.mode = 'tf'; continue;
      }
      if (cur.mode === 'opt') { cur.opts[cur.opts.length - 1].t.push(raw); continue; }
      if (cur.mode === 'tf') { cur.items[cur.items.length - 1].t.push(raw); continue; }
      if (cur.mode === 'after') { if (t) warnings.push({ line: i + 1, msg: 'Câu ' + cur.so + ': dòng sau "Đáp án" bị bỏ qua (lời giải phải bắt đầu bằng "Lời giải:")' }); continue; }
      cur.body.push(raw);
    }
    flush();

    function finish(q) {
      var tags = (q.tags.match(/\[([^\]]+)\]/g) || []).map(function (x) { return x.slice(1, -1).trim().toUpperCase(); });
      var type = null, level = null;
      tags.forEach(function (tg) { if (TYPE_TAGS[tg]) type = TYPE_TAGS[tg]; else if (LEVEL_TAGS[tg]) level = LEVEL_TAGS[tg]; else warnings.push({ line: q.line, msg: 'Câu ' + q.so + ': không hiểu nhãn [' + tg + ']' }); });
      if (!type) type = q.opts.length ? 'mcq' : q.items.length ? 'tf' : q.answer ? 'short' : null;
      var err = function (msg, line) { errors.push({ line: line || q.line, msg: 'Câu ' + q.so + ': ' + msg }); };
      q.type = type; q.level = level || 'th';
      q.content = trimEnd(q.body).join('\n').trim();
      q.solution = q.sol ? trimEnd(q.sol).join('\n').trim() : '';
      if (!type) err('không xác định được dạng câu. Thêm nhãn [TN], [ĐS] hoặc [TLN] sau "Câu ' + q.so + '"');
      if (!q.content) err('chưa có nội dung câu hỏi');
      if (type === 'mcq') {
        var keys = q.opts.map(function (o) { return o.k; }).join('');
        if (keys !== 'ABCD') err('cần đủ 4 phương án A, B, C, D theo đúng thứ tự (đang có: ' + (keys || 'không có') + ')');
        var right = q.opts.filter(function (o) { return o.right; });
        if (right.length !== 1) err(right.length ? 'chỉ được đánh dấu * cho 1 phương án đúng' : 'chưa đánh dấu phương án đúng (thêm * trước chữ cái, ví dụ *C.)');
        q.data = { options: q.opts.map(function (o) { return trimEnd(o.t).join('\n').trim(); }), answer: 'ABCD'.indexOf(right[0] ? right[0].k : 'A') };
        q.data.options.forEach(function (o, j) { if (!o) err('phương án ' + 'ABCD'[j] + ' đang trống'); });
      } else if (type === 'tf') {
        var ks = q.items.map(function (o) { return o.k; }).join('');
        if (ks !== 'abcd') err('cần đủ 4 ý a), b), c), d) theo đúng thứ tự (đang có: ' + (ks || 'không có') + ')');
        q.data = { items: q.items.map(function (it) {
          var txt = trimEnd(it.t).join('\n').trim(), mk = txt.match(RE_TF_MARK), a = null;
          if (mk) { a = /^(Đ|Đúng|D|Dung)$/i.test(mk[1]); txt = txt.replace(RE_TF_MARK, '').trim(); }
          else err('ý ' + it.k + ') thiếu [Đ] hoặc [S] ở cuối', it.line);
          if (!txt) err('ý ' + it.k + ') đang trống', it.line);
          return { t: txt, a: a === true };
        }) };
      } else if (type === 'short') {
        if (!q.answer || !q.answer.v) err('thiếu dòng "Đáp án: ..."');
        else if (q.answer.v.split(';').some(function (a) { return !RE_NUM.test(a.trim().replace(/\s/g, '')); })) err('đáp án trả lời ngắn phải là số (ví dụ 3; 0,5; -2; 1/4). Nhiều đáp án cách nhau bởi dấu ;', q.answer.line);
        q.data = { answer: q.answer ? q.answer.v : '' };
      }
      if (type !== 'mcq' && q.opts.length) err('có phương án A, B, C, D nhưng nhãn không phải [TN]');
      if (type !== 'tf' && q.items.length) err('có ý a), b), c), d) nhưng nhãn không phải [ĐS]');
      if (/!\[[^\]]*\]\([^)]+\)/.test(q.content + q.solution + JSON.stringify(q.data))) warnings.push({ line: q.line, msg: 'Câu ' + q.so + ': có hình vẽ. Hình sẽ được tải lên khi kho ảnh R2 sẵn sàng' });
      delete q.body; delete q.opts; delete q.items; delete q.sol; delete q.mode; delete q.tags; delete q.answer;
    }

    // Số câu trùng
    var seen = {};
    questions.forEach(function (q) { if (seen[q.so]) errors.push({ line: q.line, msg: 'Câu ' + q.so + ' bị trùng số với câu ở dòng ' + seen[q.so] }); else seen[q.so] = q.line; });
    if (!questions.length) errors.push({ line: 1, msg: 'File chưa có câu hỏi nào (mỗi câu bắt đầu bằng "# Câu 1 [TN] [NB]")' });
    return { meta: meta, questions: questions, errors: errors, warnings: warnings };
  }

  return { parseDe: parseDe };
});
