/**
 * Đọc và hiển thị file lý thuyết theo mẫu MathMate (xem de-thi/HUONG-DAN.md, mục Lý thuyết).
 *   parseLyThuyet(text) -> { meta, blocks, toc, errors, warnings }
 *   renderLyThuyet(blocks) -> HTML (đã chống chèn mã; công thức $...$ để KaTeX vẽ sau)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MMLyThuyet = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var BOXES = {
    'dinh-nghia': 'Định nghĩa', 'dinh-ly': 'Định lý', 'tinh-chat': 'Tính chất', 'cong-thuc': 'Công thức',
    'chu-y': 'Chú ý', 'nhan-xet': 'Nhận xét', 'meo': 'Mẹo nhớ', 'sai-lam': 'Sai lầm thường gặp', 'vi-du': 'Ví dụ',
    'phuong-phap': 'Phương pháp', 'muc-tieu': 'Mục tiêu', 'bai-tap': 'Bài tập'
  };
  var META = { 'lop': 'lop', 'lớp': 'lop', 'chuong': 'chuong', 'chương': 'chuong', 'bai': 'bai', 'bài': 'bai', 'loai': 'loai', 'loại': 'loai',
    'tieu_de': 'tieu_de', 'tiêu_đề': 'tieu_de', 'mo_ta': 'mo_ta', 'mô_tả': 'mo_ta', 'thoi_luong': 'thoi_luong', 'thời_lượng': 'thoi_luong',
    'xuat_ban': 'xuat_ban', 'xuất_bản': 'xuat_ban', 'video': 'video' };

  function slug(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .toLowerCase().replace(/\$[^$]*\$/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'muc';
  }

  function parseLyThuyet(text) {
    var lines = String(text || '').normalize('NFC').replace(/\r\n?/g, '\n').split('\n');
    var meta = {}, errors = [], warnings = [], i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    if (lines[i] && lines[i].trim() === '---') {
      for (i++; i < lines.length && lines[i].trim() !== '---'; i++) {
        var l = lines[i].replace(/\s\/\/.*$/, '').replace(/^\/\/.*$/, '').trim();
        if (!l) continue;
        var m = l.match(/^([^:]+):\s*(.*)$/);
        if (!m) { errors.push({ line: i + 1, msg: 'Dòng phần đầu phải có dạng "tên: giá trị"' }); continue; }
        var k = META[m[1].trim().toLowerCase().replace(/\s+/g, '_')];
        if (k) meta[k] = m[2].trim(); else warnings.push({ line: i + 1, msg: 'Không hiểu mục "' + m[1].trim() + '", bỏ qua' });
      }
      i++;
    } else errors.push({ line: 1, msg: 'File phải bắt đầu bằng phần đầu giữa hai dòng ---' });
    if (!/^(9|10|11|12)$/.test(meta.lop || '')) errors.push({ line: 1, msg: 'Phần đầu: "lop" phải là 9, 10, 11 hoặc 12' });
    if (!/^\d{1,2}$/.test(meta.chuong || '')) errors.push({ line: 1, msg: 'Phần đầu: "chuong" phải là số chương' });
    if (!/^\d{1,3}$/.test(meta.bai || '')) errors.push({ line: 1, msg: 'Phần đầu: "bai" phải là số bài, ví dụ 18' });
    if (!meta.tieu_de) errors.push({ line: 1, msg: 'Phần đầu: thiếu "tieu_de" (tên bài)' });
    meta.lesson = meta.lop + '.' + meta.chuong + '.' + meta.bai;
    meta.xuat_ban = /^(co|có|yes|true|1)$/i.test(meta.xuat_ban || '');
    meta.thoi_luong = Math.max(0, Math.min(240, parseInt(meta.thoi_luong, 10) || 0));

    // Khối: heading (##, ###), hộp ::: ... :::, bảng (| ... |), danh sách (- ), đoạn văn
    var blocks = [], toc = [], box = null, para = [], list = null, table = null;
    function endPara(target) {
      if (table) { (target || blocks).push({ t: 'table', rows: table }); table = null; }
      if (list) { (target || blocks).push({ t: 'list', items: list }); list = null; }
      if (para.length) { (target || blocks).push({ t: 'p', text: para.join('\n') }); para = []; }
    }
    function into() { return box ? (box.sol ? box.solution : box.body) : blocks; }
    for (; i < lines.length; i++) {
      var raw = lines[i], t = raw.trim();
      if (/^\/\//.test(t)) continue;
      var open = t.match(/^:::\s*([a-z\-]+)\s*(.*)$/);
      if (open) {
        endPara(into());
        if (box) { errors.push({ line: i + 1, msg: 'Hộp ":::" ở dòng ' + box.line + ' chưa đóng (thiếu dòng ::: ) trước khi mở hộp mới' }); blocks.push(box); }
        if (!BOXES[open[1]]) errors.push({ line: i + 1, msg: 'Không có loại hộp "' + open[1] + '". Dùng: ' + Object.keys(BOXES).join(', ') });
        box = { t: 'box', kind: open[1], title: open[2], body: [], solution: [], sol: false, line: i + 1 };
        continue;
      }
      if (t === ':::') {
        if (!box) { errors.push({ line: i + 1, msg: 'Dòng ":::" đóng hộp nhưng chưa có hộp nào đang mở' }); continue; }
        endPara(into()); blocks.push(box); box = null; continue;
      }
      if (box && /^---\s*(lời giải|loi giai)\s*$/i.test(t)) { endPara(into()); box.sol = true; continue; }
      var h = t.match(/^(#{2,3})\s+(.+)$/);
      if (h && !box) {
        endPara();
        var id = slug(h[2]), n = 2; while (toc.some(function (x) { return x.id === id; })) id = slug(h[2]) + '-' + n++;
        blocks.push({ t: 'h' + h[1].length, text: h[2], id: id });
        if (h[1].length === 2) toc.push({ id: id, text: h[2] });
        continue;
      }
      if (!t) { endPara(into()); continue; }
      if (/^\|.*\|$/.test(t)) {
        if (para.length || list) endPara(into());
        if (!/^\|[\s:|-]+\|$/.test(t)) (table = table || []).push(cells(t));
        continue;
      }
      if (table) endPara(into());
      var li = raw.match(/^\s*[-•]\s+(.*)$/);
      if (li) { if (para.length) endPara(into()); list = list || []; list.push(li[1]); continue; }
      if (list && /^\s{2,}\S/.test(raw)) { list[list.length - 1] += '\n' + t; continue; }
      if (list) endPara(into());
      para.push(raw);
    }
    endPara(into());
    if (box) { errors.push({ line: box.line, msg: 'Hộp ":::" mở ở đây chưa được đóng (thêm dòng ::: )' }); blocks.push(box); }
    if (!blocks.length) errors.push({ line: 1, msg: 'File chưa có nội dung lý thuyết' });
    var dollars = (text.match(/(^|[^\\])\$/g) || []).length;
    if (dollars % 2) warnings.push({ line: 1, msg: 'Số dấu $ là số lẻ: có công thức thiếu dấu $ đóng' });
    return { meta: meta, blocks: blocks, toc: toc, errors: errors, warnings: warnings };
  }

  // Tách ô bảng theo dấu |, bỏ qua dấu | nằm trong công thức $...$
  function cells(row) {
    var out = [], cur = '', math = false, s = row.replace(/^\|/, '').replace(/\|$/, '');
    for (var k = 0; k < s.length; k++) {
      var ch = s.charAt(k);
      if (ch === '$' && s.charAt(k - 1) !== '\\') math = !math;
      if (ch === '|' && !math) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Định dạng trong dòng: **đậm**, *nghiêng*, giữ nguyên công thức $...$
  function inline(s) {
    var keep = [];
    var t = String(s).replace(/\$\$[\s\S]*?\$\$|\$[^$]*\$/g, function (m) { keep.push(m); return (m.charAt(1) === '$' ? '\u0001' : '') + '\u0000' + (keep.length - 1) + '\u0000'; });
    // Công thức riêng dòng ($$...$$) tự xuống dòng: bỏ dấu xuống dòng thừa quanh nó
    t = t.replace(/\n*\u0001(\u0000\d+\u0000)\n*/g, '$1');
    t = esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/!\[([^\]]*)\]\(([^)]*)\)/g, figure).replace(/\n/g, '<br>');
    return t.replace(/\u0000(\d+)\u0000/g, function (_, k) { return esc(keep[+k]); });
  }
  // Hình: chỉ nhận tên file an toàn trong thư mục hinh/ của chương; ảnh nằm ở assets/hinh/<lop>-<chuong>/
  var IMG_BASE = '';
  function figure(_, alt, src) {
    var f = String(src).replace(/^\.?\/?hinh\//, '');
    if (!IMG_BASE || !/^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp|svg)$/i.test(f)) return '<em class="small">[Hình vẽ]</em>';
    return '<span class="lt-fig"><img src="' + IMG_BASE + f + '" alt="' + alt + '" loading="lazy">' + (alt ? '<span class="lt-cap">' + alt + '</span>' : '') + '</span>';
  }
  function render(blocks, opts) { IMG_BASE = (opts && opts.imgBase) || ''; return renderList(blocks); }
  function renderList(blocks) {
    return blocks.map(function (b) {
      if (b.t === 'h2') return '<h2 id="' + b.id + '">' + inline(b.text) + '</h2>';
      if (b.t === 'h3') return '<h3 id="' + b.id + '">' + inline(b.text) + '</h3>';
      if (b.t === 'p') return '<p>' + inline(b.text) + '</p>';
      if (b.t === 'table') return '<div class="lt-tbl-wrap"><table class="lt-tbl">' + b.rows.map(function (r, i) {
        var tag = i === 0 ? 'th' : 'td';
        return '<tr>' + r.map(function (c) { return '<' + tag + '>' + inline(c) + '</' + tag + '>'; }).join('') + '</tr>';
      }).join('') + '</table></div>';
      if (b.t === 'list') return '<ul>' + b.items.map(function (x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</ul>';
      if (b.t === 'box') {
        var label = BOXES[b.kind] || 'Ghi chú';
        var head = '<div class="lt-box-h"><span class="lt-tag">' + label + '</span>' + (b.title ? '<b>' + inline(b.title) + '</b>' : '') + '</div>';
        var sol = b.solution.length ? '<details class="lt-sol"><summary>Xem lời giải</summary>' + renderList(b.solution) + '</details>' : '';
        return '<div class="lt-box lt-' + b.kind + '">' + head + renderList(b.body) + sol + '</div>';
      }
      return '';
    }).join('');
  }
  return { parseLyThuyet: parseLyThuyet, renderLyThuyet: render, boxes: BOXES };
});
