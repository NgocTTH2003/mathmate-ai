/**
 * Tài khoản MathMate: đăng ký, đăng nhập (email, Google, admin), phiên, hồ sơ, đổi mật khẩu.
 * - Mật khẩu: PBKDF2-SHA256, 100.000 vòng, salt riêng cho từng người.
 * - Phiên: mã ngẫu nhiên 32 byte trong cookie HttpOnly; DB chỉ lưu bản băm.
 * - Admin: gõ "admin" ở ô email, mật khẩu là secret ADMIN_PASSWORD trên Cloudflare.
 * - Google: OAuth 2.0, cần biến GOOGLE_CLIENT_ID và secret GOOGLE_CLIENT_SECRET.
 * - Nhật ký: mỗi lần đăng ký/đăng nhập/đăng xuất được ghi vào login_logs (xem src/logins.js).
 */
import { logLogin, clientInfo, handleMySessions } from './logins.js';

const COOKIE = 'mm_session';
const OAUTH_COOKIE = 'mm_oauth';
const ADMIN_LOGIN = 'admin';
const ITER = 100000;
const DAY = 86400;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GRADES = new Set(['9', '10', '11', '12']);
const TEACH = new Set(['', 'Lớp 9', 'Lớp 10', 'Lớp 11', 'Lớp 12', 'Nhiều khối']);
const enc = new TextEncoder();

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const str = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

async function hashPassword(password, saltB64) {
  const salt = saltB64 ? Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0)) : rand(16);
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
  return { hash: b64(bits), salt: b64(salt) };
}

function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function strongPassword(p) {
  return typeof p === 'string' && p.length >= 8 && p.length <= 128 && /[a-zA-Z]/.test(p) && /\d/.test(p);
}

// So sánh chuỗi bí mật (mật khẩu admin) không để lộ thông tin qua thời gian phản hồi
async function safeEqual(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => sha256(String(s))));
  return sameBytes(x, y);
}

// Hồ sơ còn thiếu (thường gặp khi vừa đăng ký bằng Google)
// Học sinh không bắt buộc chọn lớp: tự chọn khóa học muốn mua sau khi đăng nhập
const needsProfile = (u) => u.role === 'teacher' && (u.school || '').length < 3;

// Thông tin người dùng trả về cho trình duyệt (không bao giờ kèm mật khẩu)
const publicUser = (u) => ({
  name: u.name, email: u.email, role: u.role, grade: u.grade,
  school: u.school, teach: u.teach, approved: !!u.approved,
  access: u.role === 'admin' ? 'admin' : (u.access || 'standard'),
  google: !!u.google_sub, hasPassword: !!u.pw_hash, needsProfile: needsProfile(u),
});

function readCookie(request, name) {
  const c = request.headers.get('Cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}

function sessionCookie(token, remember, secure) {
  const parts = [`${COOKIE}=${token}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (secure) parts.push('Secure');
  if (remember) parts.push(`Max-Age=${30 * DAY}`);
  return parts.join('; ');
}
const clearCookie = (secure) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;

async function createSession(env, request, userId, remember, method = 'password') {
  const token = hex(rand(32));
  const days = remember ? 30 : 1;
  const c = clientInfo(request);
  await env.DB.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, remember, user_agent, ip, place, device, method, last_seen_at)
     VALUES (?, ?, datetime('now', ?), ?, ?, ?, ?, ?, ?, datetime('now'))`
  ).bind(await sha256(token), userId, `+${days} days`, remember ? 1 : 0, c.ua.slice(0, 200), c.ip, c.place, c.device, method).run();
  await env.DB.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).bind(userId).run();
  return sessionCookie(token, remember, new URL(request.url).protocol === 'https:');
}

// Người dùng đang đăng nhập (hoặc null)
export async function currentUser(request, env) {
  const token = readCookie(request, COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const hash = await sha256(token);
  const user = await env.DB.prepare(
    `SELECT u.*, s.last_seen_at AS _seen FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
  ).bind(hash).first();
  if (!user) return null;
  // Ghi lần hoạt động gần nhất của thiết bị (tối đa 5 phút một lần), kèm IP và nơi mới nhất
  const seen = user._seen ? Date.parse(user._seen.replace(' ', 'T') + 'Z') : 0;
  if (Date.now() - seen > 5 * 60 * 1000) {
    const c = clientInfo(request);
    await env.DB.prepare(`UPDATE sessions SET last_seen_at = datetime('now'), ip = ?, place = ? WHERE token_hash = ?`)
      .bind(c.ip, c.place, hash).run();
  }
  delete user._seen;
  user._session = hash;
  return user;
}

// ══════════ Các API ══════════
async function register(request, env, body) {
  const email = str(body.email, 120).toLowerCase();
  const name = str(body.name, 80);
  const role = body.role === 'teacher' ? 'teacher' : 'student';
  const errors = {};
  if (name.length < 2) errors.name = 'Nhập họ và tên của bạn';
  if (!EMAIL_RE.test(email)) errors.email = 'Nhập email đúng định dạng, ví dụ ban@gmail.com';
  if (!strongPassword(body.password)) errors.password = 'Mật khẩu cần ít nhất 8 ký tự, có cả chữ và số';
  const grade = str(body.grade, 4), school = str(body.school, 120), teach = str(body.teach, 20);
  if (role === 'teacher' && school.length < 3) errors.school = 'Nhập tên trường bạn đang dạy';
  if (role === 'teacher' && !TEACH.has(teach)) errors.teach = 'Chọn khối lớp';
  if (Object.keys(errors).length) return json({ error: 'Thông tin chưa hợp lệ', fields: errors }, 400);

  const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (exists) return json({ error: 'Email này đã được đăng ký', fields: { email: 'Email này đã được đăng ký. Bạn thử đăng nhập nhé.' } }, 409);

  const pw = await hashPassword(body.password);
  const res = await env.DB.prepare(
    `INSERT INTO users (email, name, role, grade, school, teach, pw_hash, pw_salt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(email, name, role, role === 'student' && GRADES.has(grade) ? grade : '', role === 'teacher' ? school : '', role === 'teacher' ? teach : '', pw.hash, pw.salt).run();
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(res.meta.last_row_id).first();
  const cookie = await createSession(env, request, user.id, true);
  await logLogin(env, request, { userId: user.id, email, event: 'register' });
  return json({ user: publicUser(user) }, 201, { 'Set-Cookie': cookie });
}

async function login(request, env, body) {
  const email = str(body.email, 120).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  const isAdminLogin = email === ADMIN_LOGIN;
  if ((!isAdminLogin && !EMAIL_RE.test(email)) || !password) return json({ error: 'Email hoặc mật khẩu không đúng' }, 401);

  const fails = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM login_fails WHERE email = ? AND created_at > datetime('now', '-15 minutes')`
  ).bind(email).first();
  const method = isAdminLogin ? 'admin' : 'password';
  if (fails && fails.n >= 5) {
    await logLogin(env, request, { email, method, ok: false, reason: 'bi_khoa_15_phut' });
    return json({ error: 'Bạn đã nhập sai quá nhiều lần. Thử lại sau 15 phút nhé.' }, 429);
  }

  // Tài khoản admin toàn quyền: tên "admin", mật khẩu là secret ADMIN_PASSWORD
  if (isAdminLogin) {
    if (!env.ADMIN_PASSWORD || !(await safeEqual(password, env.ADMIN_PASSWORD))) {
      await env.DB.prepare('INSERT INTO login_fails (email) VALUES (?)').bind(email).run();
      await logLogin(env, request, { email, method, ok: false, reason: 'sai_mat_khau' });
      return json({ error: 'Email hoặc mật khẩu không đúng' }, 401);
    }
    await env.DB.prepare('DELETE FROM login_fails WHERE email = ?').bind(email).run();
    await env.DB.prepare(
      `INSERT INTO users (email, name, role, approved, email_verified, pw_hash, pw_salt) VALUES (?, 'Quản trị viên', 'admin', 1, 1, '', '')
       ON CONFLICT(email) DO UPDATE SET role = 'admin'`
    ).bind(ADMIN_LOGIN).run();
    const admin = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(ADMIN_LOGIN).first();
    const cookie = await createSession(env, request, admin.id, body.remember !== false, 'admin');
    await logLogin(env, request, { userId: admin.id, email, method });
    return json({ user: publicUser(admin) }, 200, { 'Set-Cookie': cookie });
  }

  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  // Vẫn tính băm khi không có tài khoản, để thời gian phản hồi giống nhau
  const check = await hashPassword(password, user ? user.pw_salt : b64(rand(16)));
  if (!user || !sameBytes(check.hash, user.pw_hash)) {
    await env.DB.prepare('INSERT INTO login_fails (email) VALUES (?)').bind(email).run();
    await logLogin(env, request, {
      userId: user ? user.id : null, email, method, ok: false,
      reason: !user ? 'khong_co_tai_khoan' : (user.pw_hash ? 'sai_mat_khau' : 'chi_dung_google'),
    });
    return json({ error: 'Email hoặc mật khẩu không đúng' }, 401);
  }
  await env.DB.prepare('DELETE FROM login_fails WHERE email = ?').bind(email).run();
  const cookie = await createSession(env, request, user.id, body.remember !== false);
  await logLogin(env, request, { userId: user.id, email, method });
  return json({ user: publicUser(user) }, 200, { 'Set-Cookie': cookie });
}

async function logout(request, env) {
  const user = await currentUser(request, env);
  if (user) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(user._session).run();
    await logLogin(env, request, { userId: user.id, email: user.email, event: 'logout', method: '' });
  }
  return json({ ok: true }, 200, { 'Set-Cookie': clearCookie(new URL(request.url).protocol === 'https:') });
}

async function updateProfile(env, user, body) {
  const name = str(body.name, 80);
  const errors = {};
  if (name.length < 2) errors.name = 'Nhập họ và tên của bạn';
  let grade = user.grade, school = user.school;
  if (user.role === 'student') {
    grade = str(body.grade, 4);
    if (grade && !GRADES.has(grade)) errors.grade = 'Lớp không hợp lệ';
  } else if (user.role === 'teacher') {
    school = str(body.school, 120);
    if (school.length < 3) errors.school = 'Nhập tên trường bạn đang dạy';
  }
  if (Object.keys(errors).length) return json({ error: 'Thông tin chưa hợp lệ', fields: errors }, 400);
  await env.DB.prepare('UPDATE users SET name = ?, grade = ?, school = ? WHERE id = ?').bind(name, grade, school, user.id).run();
  const fresh = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
  return json({ user: publicUser(fresh) });
}

async function changePassword(request, env, user, body) {
  const cur = typeof body.current === 'string' ? body.current : '';
  if (user.role === 'admin') return json({ error: 'Mật khẩu admin đổi bằng secret ADMIN_PASSWORD trên Cloudflare' }, 400);
  // Tài khoản tạo bằng Google chưa có mật khẩu: được đặt mật khẩu lần đầu mà không cần mật khẩu cũ
  if (user.pw_hash) {
    const check = await hashPassword(cur, user.pw_salt);
    if (!sameBytes(check.hash, user.pw_hash)) return json({ error: 'Mật khẩu hiện tại không đúng', fields: { current: 'Mật khẩu hiện tại không đúng' } }, 400);
  }
  if (!strongPassword(body.password)) return json({ error: 'Mật khẩu mới chưa đủ mạnh', fields: { password: 'Mật khẩu mới cần ít nhất 8 ký tự, có cả chữ và số' } }, 400);
  if (body.password === cur) return json({ error: 'Mật khẩu mới phải khác mật khẩu hiện tại', fields: { password: 'Mật khẩu mới phải khác mật khẩu hiện tại' } }, 400);
  const pw = await hashPassword(body.password);
  await env.DB.prepare('UPDATE users SET pw_hash = ?, pw_salt = ? WHERE id = ?').bind(pw.hash, pw.salt, user.id).run();
  // Đăng xuất mọi thiết bị khác, giữ lại phiên hiện tại
  const token = readCookie(request, COOKIE);
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, await sha256(token)).run();
  return json({ ok: true });
}

// ══════════ Đăng nhập bằng Google (OAuth 2.0) ══════════
const safeNext = (n) => (typeof n === 'string' && /^[a-z0-9\-]+\.html(\?[\w.=&-]{0,80})?(#[\w-]*)?$/i.test(n) ? n : 'tong-quan.html');
const redirect = (url, cookies = []) => {
  const h = new Headers({ Location: url, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(null, { status: 302, headers: h });
};

function googleStart(request, env) {
  const url = new URL(request.url);
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return redirect('/dang-nhap.html?google=chua-cai-dat');
  const state = hex(rand(16));
  const role = url.searchParams.get('role') === 'teacher' ? 'teacher' : 'student';
  const next = safeNext(url.searchParams.get('next'));
  const secure = url.protocol === 'https:';
  const cookie = `${OAUTH_COOKIE}=${state}.${role}.${encodeURIComponent(next)}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=600${secure ? '; Secure' : ''}`;
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/api/auth/google/callback',
    response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account',
  });
  return redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q, [cookie]);
}

async function googleCallback(request, env) {
  const url = new URL(request.url);
  const secure = url.protocol === 'https:';
  const clear = `${OAUTH_COOKIE}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
  const fail = (why) => redirect('/dang-nhap.html?google=' + why, [clear]);

  const [state, role, ...rest] = (readCookie(request, OAUTH_COOKIE) || '').split('.');
  const nextEnc = rest.join('.');
  if (!state || !/^[0-9a-f]{32}$/.test(state) || url.searchParams.get('state') !== state) return fail('loi');
  const code = url.searchParams.get('code');
  if (!code) return fail('huy');

  // Đổi mã lấy token trực tiếp giữa máy chủ MathMate và Google
  const tokRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: url.origin + '/api/auth/google/callback', grant_type: 'authorization_code',
    }),
  });
  if (!tokRes.ok) return fail('loi');
  const tok = await tokRes.json();
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: 'Bearer ' + tok.access_token } });
  if (!infoRes.ok) return fail('loi');
  const g = await infoRes.json();
  const email = str(g.email, 120).toLowerCase();
  if (!g.sub || !EMAIL_RE.test(email) || g.email_verified === false) {
    await logLogin(env, request, { email, method: 'google', ok: false, reason: 'email_chua_xac_minh' });
    return fail('email');
  }
  let event = 'login';

  let user = await env.DB.prepare('SELECT * FROM users WHERE google_sub = ?').bind(String(g.sub)).first();
  if (!user) {
    user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    if (user && user.role === 'admin') {
      await logLogin(env, request, { userId: user.id, email, method: 'google', ok: false, reason: 'admin_khong_dung_google' });
      return fail('loi');
    }
    if (user) {
      // Email đã đăng ký từ trước: gắn thêm Google vào tài khoản đó (Google đã xác minh email).
      // Nếu email đó chưa từng được xác minh, có thể người khác đã đăng ký giả bằng email này:
      // xóa mật khẩu cũ và đăng xuất mọi phiên cũ để chủ thật của email nắm toàn quyền.
      if (!user.email_verified) {
        await env.DB.batch([
          env.DB.prepare(`UPDATE users SET pw_hash = '', pw_salt = '' WHERE id = ?`).bind(user.id),
          env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
        ]);
      }
      await env.DB.prepare('UPDATE users SET google_sub = ?, email_verified = 1 WHERE id = ?').bind(String(g.sub), user.id).run();
    } else {
      const name = str(g.name || email.split('@')[0], 80);
      const res = await env.DB.prepare(
        `INSERT INTO users (email, name, role, google_sub, email_verified, pw_hash, pw_salt) VALUES (?, ?, ?, ?, 1, '', '')`
      ).bind(email, name.length >= 2 ? name : 'Bạn mới', role === 'teacher' ? 'teacher' : 'student', String(g.sub)).run();
      user = { id: res.meta.last_row_id };
      event = 'register';
    }
    user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
  }
  const session = await createSession(env, request, user.id, true, 'google');
  await logLogin(env, request, { userId: user.id, email: user.email, event, method: 'google' });
  const next = needsProfile(user) ? 'tai-khoan.html#ho-so' : safeNext(decodeURIComponent(nextEnc || ''));
  return redirect('/dang-nhap.html?google=ok&next=' + encodeURIComponent(next), [clear, session]);
}

// Bộ định tuyến /api/auth/*
export async function handleAuth(request, env, path) {
  if (path === '/api/auth/google' && request.method === 'GET') return googleStart(request, env);
  if (path === '/api/auth/google/callback' && request.method === 'GET') return googleCallback(request, env);

  // Chống giả mạo yêu cầu từ trang khác (CSRF): chỉ nhận yêu cầu từ chính web MathMate
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Yêu cầu không hợp lệ' }, 403);

  let body = {};
  if (request.method === 'POST') {
    const text = await request.text();
    if (text.length > 4000) return json({ error: 'Dữ liệu quá lớn' }, 413);
    try { body = text ? JSON.parse(text) : {}; } catch (_) { return json({ error: 'Dữ liệu không hợp lệ' }, 400); }
  }

  if (path === '/api/auth/register' && request.method === 'POST') return register(request, env, body);
  if (path === '/api/auth/login' && request.method === 'POST') return login(request, env, body);
  if (path === '/api/auth/logout' && request.method === 'POST') return logout(request, env);

  const user = await currentUser(request, env);
  if (path === '/api/auth/me') return json({ user: user ? publicUser(user) : null });
  if (!user) return json({ error: 'Bạn cần đăng nhập' }, 401);
  if (path === '/api/auth/profile' && request.method === 'POST') return updateProfile(env, user, body);
  if (path === '/api/auth/password' && request.method === 'POST') return changePassword(request, env, user, body);
  if (path.startsWith('/api/auth/sessions')) {
    if (path !== '/api/auth/sessions' && request.method !== 'POST') return json({ error: 'Chỉ hỗ trợ POST' }, 405);
    const r = await handleMySessions(env, user, user._session, path, body);
    if (r) return r.error ? json({ error: r.error }, r.status || 400) : json(r);
  }
  return json({ error: 'Không tìm thấy' }, 404);
}
