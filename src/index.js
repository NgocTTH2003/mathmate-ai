/**
 * MathMate Worker
 * - /api/auth/*           : tài khoản (email, Google, admin), xem src/auth.js
 * - /api/courses          : danh sách khóa học kèm quyền học của người đang đăng nhập
 * - /api/orders/*         : mua khóa học bằng mã QR chuyển khoản, xem src/billing.js
 * - /api/track            : ghi một sự kiện (ai cũng gọi được, dữ liệu ẩn danh)
 * - /api/admin/*          : thống kê và quản lý (chỉ admin)
 * - Chống crawl, dò mật khẩu: xem src/guard.js
 * - Mọi đường dẫn khác    : file tĩnh trong thư mục public/; trang bài học của khóa có phí
 *                           chỉ mở cho người đã có quyền (kiểm tra ngay trên máy chủ)
 *
 * Cấu hình trên Cloudflare: binding D1 tên DB; secret ADMIN_PASSWORD;
 * tùy chọn: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, BANK_BIN, BANK_ACCOUNT, BANK_ACCOUNT_NAME, BANK_NAME.
 */

import { handleAuth, currentUser } from './auth.js';
import { ensureSchema } from './db.js';
import { hasAccess, isAdminUser, listCourses, handleOrders, handleAdminManage } from './billing.js';
import { handleAdminLogins } from './logins.js';
import { handleBank, handleExams } from './exams.js';
import { isAiBot, apiBlockReason, allow, clientIp } from './guard.js';

const EVENT_TYPES = new Set(['page_view', 'signup', 'login', 'practice_submit', 'soon_click']);
const ROLES = new Set(['guest', 'student', 'teacher']);

// Trang và tệp thuộc khóa học nào (để chặn khi khóa có phí mà người xem chưa mua)
const PROTECTED = [
  { re: /^\/(bai-hoc|lam-bai)(\.html)?$/, course: 'toan-11' },
  { re: /^\/assets\/video\/toan11-/, course: 'toan-11' },
];

// Header bảo mật cho mọi trang: chống nhúng trang giả, chống chèn mã độc từ nơi khác
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });

const clip = (v, n) => String(v == null ? '' : v).slice(0, n);

// So sánh mật khẩu không để lộ thông tin qua thời gian phản hồi
async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([a, b].map((x) => crypto.subtle.digest('SHA-256', enc.encode(x))));
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// Admin: đã đăng nhập bằng tài khoản "admin", hoặc gửi đúng mật khẩu quản trị (cách cũ của trang admin)
async function isAdmin(request, env, user) {
  if (isAdminUser(user)) return true;
  const pw = request.headers.get('X-Admin-Password') || '';
  return !!env.ADMIN_PASSWORD && !!pw && safeEqual(pw, env.ADMIN_PASSWORD);
}

function withSecurityHeaders(res, request) {
  const type = res.headers.get('Content-Type') || '';
  const out = new Response(res.body, res);
  out.headers.set('X-Content-Type-Options', 'nosniff');
  out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  out.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (type.includes('text/html')) {
    out.headers.set('Content-Security-Policy', CSP);
    out.headers.set('X-Frame-Options', 'DENY');
  }
  if (new URL(request.url).protocol === 'https:') out.headers.set('Strict-Transport-Security', 'max-age=31536000');
  return out;
}

// ══════════ Ghi sự kiện ══════════
async function track(request, env) {
  const text = await request.text();
  if (text.length > 2000) return json({ ok: false }, 413);
  let e;
  try { e = JSON.parse(text); } catch (_) { return json({ ok: false }, 400); }
  if (!e || !EVENT_TYPES.has(e.type)) return json({ ok: false }, 400);
  const role = ROLES.has(e.role) ? e.role : 'guest';
  const data = e.data && typeof e.data === 'object' ? JSON.stringify(e.data).slice(0, 1000) : '{}';
  await env.DB.prepare('INSERT INTO events (type, page, sid, role, grade, data) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(e.type, clip(e.page, 120), clip(e.sid, 40), role, clip(e.grade, 4), data)
    .run();
  return json({ ok: true });
}

// ══════════ Báo cáo thống kê ══════════
async function stats(env, body) {
  const days = Math.min(365, Math.max(1, parseInt(body.days, 10) || 30));
  const since = `-${days} days`;
  const W = `created_at >= datetime('now', ?)`;
  const q = (sql) => env.DB.prepare(sql).bind(since);

  const [overview, daily, signRole, signGrade, practice, wrongQ, pages, soon, recent, users, money, pending] = await env.DB.batch([
    q(`SELECT
         SUM(type='page_view') AS views,
         COUNT(DISTINCT CASE WHEN type='page_view' THEN sid END) AS visitors,
         SUM(type='signup') AS signups,
         SUM(type='login') AS logins,
         SUM(type='practice_submit') AS submits,
         ROUND(AVG(CASE WHEN type='practice_submit' THEN json_extract(data,'$.ten') END), 2) AS avg_score,
         SUM(type='soon_click') AS soon_clicks
       FROM events WHERE ${W}`),
    q(`SELECT date(created_at, '+7 hours') AS d, COUNT(*) AS views, COUNT(DISTINCT sid) AS visitors
       FROM events WHERE type='page_view' AND ${W} GROUP BY d ORDER BY d`),
    q(`SELECT role, COUNT(*) AS n FROM events WHERE type='signup' AND ${W} GROUP BY role ORDER BY n DESC`),
    q(`SELECT grade, COUNT(*) AS n FROM events WHERE type='signup' AND role='student' AND ${W} GROUP BY grade ORDER BY grade`),
    q(`SELECT json_extract(data,'$.set') AS set_id, COUNT(*) AS n,
              ROUND(AVG(json_extract(data,'$.ten')), 2) AS avg_score,
              SUM(json_extract(data,'$.ten') >= 8) AS good
       FROM events WHERE type='practice_submit' AND ${W} GROUP BY set_id ORDER BY n DESC`),
    q(`SELECT j.value AS question, COUNT(*) AS n
       FROM events, json_each(events.data, '$.wrong') AS j
       WHERE events.type='practice_submit' AND events.${W} GROUP BY j.value ORDER BY n DESC LIMIT 10`),
    q(`SELECT page, COUNT(*) AS n FROM events WHERE type='page_view' AND ${W} GROUP BY page ORDER BY n DESC LIMIT 10`),
    q(`SELECT json_extract(data,'$.feature') AS feature, COUNT(*) AS n
       FROM events WHERE type='soon_click' AND ${W} GROUP BY feature ORDER BY n DESC LIMIT 10`),
    q(`SELECT type, page, role, grade, data, datetime(created_at, '+7 hours') AS at
       FROM events WHERE ${W} ORDER BY id DESC LIMIT 30`),
    env.DB.prepare(`SELECT COUNT(*) AS total, SUM(role='student') AS students, SUM(role='teacher') AS teachers,
              SUM(access='free') AS free, SUM(role='teacher' AND approved=0) AS teachers_waiting
       FROM users WHERE role != 'admin'`),
    q(`SELECT COALESCE(SUM(amount), 0) AS revenue, COUNT(*) AS paid FROM orders WHERE status='paid' AND decided_at >= datetime('now', ?)`),
    env.DB.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS amount FROM orders WHERE status='pending'`),
  ]);

  return json({
    days,
    overview: overview.results[0] || {},
    daily: daily.results,
    signupsByRole: signRole.results,
    signupsByGrade: signGrade.results,
    practice: practice.results,
    wrongQuestions: wrongQ.results,
    topPages: pages.results,
    soonFeatures: soon.results,
    recent: recent.results,
    users: users.results[0] || {},
    money: money.results[0] || {},
    pending: pending.results[0] || {},
  });
}

async function readBody(request, limit = 4000) {
  const text = await request.text();
  if (text.length > limit) return null;
  try { return text ? JSON.parse(text) : {}; } catch (_) { return null; }
}

async function api(request, env, path) {
  // Chống dò mật khẩu: mỗi IP tối đa 10 lần đăng nhập / đăng ký mỗi phút (thêm khóa 15 phút theo email trong auth.js)
  if (/^\/api\/auth\/(login|register|password)$/.test(path) && !(await allow(env, 'RL_AUTH', clientIp(request)))) {
    return json({ error: 'Bạn thao tác quá nhanh. Đợi một phút rồi thử lại nhé.' }, 429);
  }
  if (path.startsWith('/api/auth/')) return handleAuth(request, env, path);
  if (request.method !== 'POST') return json({ error: 'Chỉ hỗ trợ POST' }, 405);
  // Chống giả mạo yêu cầu từ trang khác (CSRF)
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Yêu cầu không hợp lệ' }, 403);

  if (path === '/api/track') return track(request, env);
  const body = await readBody(request, path.startsWith('/api/bank/') ? 60000 : path === '/api/exams/submit' ? 30000 : 4000);
  if (body === null) return json({ error: 'Dữ liệu không hợp lệ' }, 400);
  const user = await currentUser(request, env);

  if (path === '/api/courses') return listCourses(env, user);
  if (path.startsWith('/api/orders/')) return handleOrders(request, env, path, user, body);
  if (path.startsWith('/api/exams/')) {
    // Nội dung bài giảng, đề: giới hạn theo tài khoản để không ai tải hàng loạt
    if (/^\/api\/exams\/(lesson|get|submit)$/.test(path) && user && !isAdminUser(user) && !(await allow(env, 'RL_CONTENT', 'u' + user.id))) {
      return json({ error: 'Bạn mở bài quá nhanh. Đợi một phút rồi thử lại nhé.' }, 429);
    }
    const r = await handleExams(env, path, user, body); if (r) return r;
  }
  if (path.startsWith('/api/bank/')) { const r = await handleBank(env, path, user, body); if (r) return r; }

  if (path.startsWith('/api/admin/')) {
    if (!(await isAdmin(request, env, user))) {
      return json({ error: env.ADMIN_PASSWORD || isAdminUser(user) ? 'Bạn không có quyền quản trị' : 'Chưa cấu hình secret ADMIN_PASSWORD' }, 401);
    }
    if (path === '/api/admin/check') return json({ ok: true });
    if (path === '/api/admin/stats') return stats(env, body);
    const res = await handleAdminManage(env, path, body);
    if (res) return res;
    const lg = await handleAdminLogins(env, path, body);
    if (lg) return lg.error ? json({ error: lg.error }, lg.status || 400) : json(lg);
  }
  return json({ error: 'Không tìm thấy' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Bot thu thập dữ liệu cho AI và công cụ sao chép trang: chặn ở mọi đường dẫn (trừ robots.txt)
    if (path !== '/robots.txt' && isAiBot(request)) return new Response('Forbidden', { status: 403 });

    if (path.startsWith('/api/')) {
      if (!env.DB) return json({ error: 'Chưa gắn database D1 (binding DB)' }, 500);
      // API chỉ dành cho trình duyệt trên chính trang MathMate, và giới hạn số yêu cầu mỗi phút theo IP
      if (apiBlockReason(request, path)) return json({ error: 'Yêu cầu không hợp lệ' }, 403);
      if (path !== '/api/track' && !(await allow(env, 'RL_API', clientIp(request)))) {
        return json({ error: 'Quá nhiều yêu cầu. Bạn đợi một phút rồi thử lại nhé.' }, 429);
      }
      try {
        await ensureSchema(env);
        return await api(request, env, path);
      } catch (err) {
        return json({ error: 'Lỗi máy chủ, bạn thử lại sau nhé' }, 500);
      }
    }

    // Trang bài học của khóa có phí: kiểm tra quyền trước khi trả file
    const guard = PROTECTED.find((p) => p.re.test(path));
    if (guard && env.DB) {
      try {
        await ensureSchema(env);
        const user = await currentUser(request, env);
        if (!(await hasAccess(env, user, guard.course))) {
          if (path.startsWith('/assets/')) return new Response('Cần mua khóa học để xem nội dung này', { status: 403 });
          return Response.redirect(url.origin + '/khoa-hoc.html?mua=' + guard.course, 302);
        }
      } catch (err) {
        return new Response('Lỗi máy chủ, bạn thử lại sau nhé', { status: 500 });
      }
    }
    return withSecurityHeaders(await env.ASSETS.fetch(request), request);
  },
};
