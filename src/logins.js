/**
 * Nhật ký đăng nhập và thiết bị đang đăng nhập.
 * - login_logs: mỗi lần đăng ký, đăng nhập (đúng hoặc sai), đăng xuất: ai, cách nào, thiết bị, IP, nơi.
 * - sessions: thêm thiết bị, IP, nơi, lần hoạt động gần nhất, để người dùng tự đăng xuất thiết bị lạ.
 * Nhật ký giữ 180 ngày rồi tự xóa.
 */
const KEEP_DAYS = 180;
const clip = (v, n) => String(v == null ? '' : v).slice(0, n);

// Đọc User-Agent ra tên dễ hiểu: "Chrome trên Windows (Máy tính)"
export function parseDevice(ua) {
  ua = String(ua || '');
  if (!ua) return { os: 'Không rõ', browser: 'Không rõ', type: 'Không rõ', label: 'Thiết bị không rõ' };
  let os = 'Không rõ';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile\//.test(ua))) os = 'iPad';
  else if (/iPhone|iPod/.test(ua)) os = 'iPhone';
  else if (/Android/.test(ua)) { const m = ua.match(/Android\s([\d.]+)/); os = 'Android' + (m ? ' ' + m[1].split('.')[0] : ''); }
  else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Windows NT/.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/.test(ua)) os = 'macOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let browser = 'Trình duyệt khác';
  const tests = [
    [/Zalo/i, 'Zalo'], [/FBAN|FBAV|FB_IAB/, 'Facebook'], [/coc_coc|CocCoc/i, 'Cốc Cốc'],
    [/Edg(e|A|iOS)?\//, 'Edge'], [/OPR\/|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'],
    [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari'],
    [/curl|wget|python|node|Go-http|bot|spider|crawl/i, 'Công cụ tự động'],
  ];
  for (const [re, name] of tests) if (re.test(ua)) { browser = name; break; }

  let type = 'Máy tính';
  if (os === 'iPad' || /Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) type = 'Máy tính bảng';
  else if (/Mobi|iPhone|iPod/.test(ua)) type = 'Điện thoại';
  if (browser === 'Công cụ tự động') type = 'Công cụ';
  return { os, browser, type, label: `${browser} trên ${os}` };
}

// IP, nơi truy cập (Cloudflare tự xác định theo IP) và thiết bị của yêu cầu
export function clientInfo(request) {
  const cf = request.cf || {};
  const ua = clip(request.headers.get('User-Agent'), 300);
  const d = parseDevice(ua);
  const place = [cf.city, cf.region && cf.region !== cf.city ? cf.region : '', cf.country].filter(Boolean).join(', ');
  return {
    ip: clip(request.headers.get('CF-Connecting-IP') || '', 45),
    place: clip(place, 80),
    ua,
    device: clip(`${d.label} · ${d.type}`, 100),
  };
}

/**
 * Ghi một dòng nhật ký.
 * event: register | login | logout ; method: password | google | admin ; ok: true/false ; reason khi thất bại
 */
export async function logLogin(env, request, { userId = null, email = '', event = 'login', method = 'password', ok = true, reason = '' }) {
  try {
    const c = clientInfo(request);
    await env.DB.prepare(
      `INSERT INTO login_logs (user_id, email, event, method, ok, reason, ip, place, device, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(userId, clip(email, 120), event, method, ok ? 1 : 0, clip(reason, 40), c.ip, c.place, c.device, c.ua).run();
    if (Math.random() < 0.02) {
      await env.DB.prepare(`DELETE FROM login_logs WHERE created_at < datetime('now', ?)`).bind(`-${KEEP_DAYS} days`).run();
    }
  } catch (_) { /* nhật ký lỗi không được chặn việc đăng nhập */ }
}

// Mã hiển thị của một phiên: 16 ký tự đầu của bản băm, không dùng để đăng nhập được
const sid = (hash) => String(hash).slice(0, 16);

const SESSION_COLS = `substr(token_hash, 1, 16) AS id, device, ip, place, method,
  datetime(created_at, '+7 hours') AS created_at, datetime(COALESCE(last_seen_at, created_at), '+7 hours') AS last_seen_at`;
const LOG_COLS = `l.id, l.event, l.method, l.ok, l.reason, l.ip, l.place, l.device, datetime(l.created_at, '+7 hours') AS created_at`;

// ══════════ Người dùng tự xem và quản lý thiết bị của mình ══════════
export async function handleMySessions(env, user, currentHash, path, body) {
  if (path === '/api/auth/sessions') {
    const [s, l] = await env.DB.batch([
      env.DB.prepare(`SELECT ${SESSION_COLS} FROM sessions WHERE user_id = ? AND expires_at > datetime('now') ORDER BY COALESCE(last_seen_at, created_at) DESC LIMIT 50`).bind(user.id),
      env.DB.prepare(`SELECT ${LOG_COLS} FROM login_logs l WHERE l.user_id = ? ORDER BY l.id DESC LIMIT 30`).bind(user.id),
    ]);
    const cur = sid(currentHash);
    return { sessions: s.results.map((x) => ({ ...x, current: x.id === cur })), logins: l.results };
  }
  if (path === '/api/auth/sessions/revoke') {
    const cur = sid(currentHash);
    if (body.all) {
      const r = await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, currentHash).run();
      return { ok: true, removed: r.meta.changes || 0 };
    }
    const id = String(body.id || '');
    if (!/^[0-9a-f]{16}$/.test(id)) return { error: 'Thiết bị không hợp lệ', status: 400 };
    if (id === cur) return { error: 'Đây là thiết bị bạn đang dùng. Hãy bấm Đăng xuất ở menu tài khoản.', status: 400 };
    const r = await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, 16) = ?').bind(user.id, id).run();
    return { ok: true, removed: r.meta.changes || 0 };
  }
  return null;
}

// ══════════ Admin: nhật ký toàn trang và thiết bị của từng người ══════════
export async function handleAdminLogins(env, path, body) {
  if (path === '/api/admin/logins') {
    const where = [];
    const args = [];
    if (body.status === 'fail') where.push('l.ok = 0');
    if (body.status === 'ok') where.push('l.ok = 1');
    const uid = parseInt(body.user_id, 10);
    if (uid > 0) { where.push('l.user_id = ?'); args.push(uid); }
    const q = String(body.q || '').trim().toLowerCase().slice(0, 60);
    if (q) {
      where.push('(lower(l.email) LIKE ? OR lower(COALESCE(u.name, \'\')) LIKE ? OR l.ip LIKE ? OR lower(l.device) LIKE ?)');
      const like = '%' + q + '%';
      args.push(like, like, like, like);
    }
    const page = Math.max(0, parseInt(body.page, 10) || 0);
    const W = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const [rows, sum] = await env.DB.batch([
      env.DB.prepare(
        `SELECT ${LOG_COLS}, l.user_id, l.email, u.name, u.role
         FROM login_logs l LEFT JOIN users u ON u.id = l.user_id ${W}
         ORDER BY l.id DESC LIMIT 51 OFFSET ?`
      ).bind(...args, page * 50),
      env.DB.prepare(
        `SELECT COUNT(*) AS total, SUM(ok = 1 AND event != 'logout') AS ok, SUM(ok = 0) AS fail,
                COUNT(DISTINCT CASE WHEN ok = 1 THEN user_id END) AS people, COUNT(DISTINCT ip) AS ips
         FROM login_logs WHERE created_at >= datetime('now', '-1 day')`
      ),
    ]);
    const list = rows.results;
    return { logins: list.slice(0, 50), more: list.length > 50, day: sum.results[0] || {} };
  }

  if (path === '/api/admin/users/sessions') {
    const id = parseInt(body.id, 10);
    const u = await env.DB.prepare('SELECT id, name, email, role FROM users WHERE id = ?').bind(id).first();
    if (!u) return { error: 'Không tìm thấy tài khoản', status: 404 };
    const { results } = await env.DB.prepare(
      `SELECT ${SESSION_COLS} FROM sessions WHERE user_id = ? AND expires_at > datetime('now') ORDER BY COALESCE(last_seen_at, created_at) DESC LIMIT 50`
    ).bind(id).all();
    return { user: u, sessions: results };
  }

  if (path === '/api/admin/users/logout') {
    const id = parseInt(body.id, 10);
    const u = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(id).first();
    if (!u) return { error: 'Không tìm thấy tài khoản', status: 404 };
    if (u.role === 'admin') return { error: 'Không đăng xuất tài khoản admin ở đây', status: 400 };
    if (body.session && !/^[0-9a-f]{16}$/.test(String(body.session))) return { error: 'Thiết bị không hợp lệ', status: 400 };
    const r = body.session
      ? await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, 16) = ?').bind(id, String(body.session)).run()
      : await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
    return { ok: true, removed: r.meta.changes || 0 };
  }
  return null;
}
