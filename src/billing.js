/**
 * Khóa học, quyền truy cập, đơn thanh toán bằng mã QR chuyển khoản, và công cụ admin.
 *
 * Bảo vệ tiền của chủ trang:
 * - Số tài khoản nhận tiền CHỈ lấy từ biến môi trường trên máy chủ (BANK_BIN, BANK_ACCOUNT,
 *   BANK_ACCOUNT_NAME, BANK_NAME). Trình duyệt không gửi lên được, nên không ai đổi được.
 * - Mã QR (chuẩn VietQR/NAPAS) do máy chủ tạo; số tiền lấy theo giá trong database.
 * - Mỗi đơn có mã nội dung chuyển khoản ngẫu nhiên. Khóa học chỉ mở khi admin duyệt
 *   sau khi tự kiểm tra tiền đã về trong ứng dụng ngân hàng.
 */
import { json } from './auth.js';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ACCESS = new Set(['standard', 'free']);

// Giai đoạn mở miễn phí: mọi khóa học đều học được, không tạo đơn thanh toán.
// Khi muốn bắt đầu thu phí: đổi thành false, rồi đặt giá từng khóa trong trang quản trị.
export const FREE_FOR_ALL = true;

// ══════════ Quyền truy cập ══════════
export const isAdminUser = (u) => !!u && u.role === 'admin';

export async function hasAccess(env, user, courseId) {
  if (FREE_FOR_ALL) return true;
  const course = await env.DB.prepare('SELECT price FROM courses WHERE id = ?').bind(courseId).first();
  if (!course || course.price <= 0) return true;
  if (!user) return false;
  if (isAdminUser(user) || user.access === 'free') return true;
  const e = await env.DB.prepare('SELECT 1 AS ok FROM enrollments WHERE user_id = ? AND course_id = ?').bind(user.id, courseId).first();
  return !!e;
}

// ══════════ Mã QR VietQR (chuẩn EMVCo của NAPAS) ══════════
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
function crc16(s) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function vietQR({ bin, account, amount, info }) {
  const merchant = tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', account)) + tlv('02', 'QRIBFTTA');
  let p = tlv('00', '01') + tlv('01', '12') + tlv('38', merchant) + tlv('53', '704') +
    tlv('54', String(amount)) + tlv('58', 'VN') + tlv('62', tlv('08', info)) + '6304';
  return p + crc16(p);
}

function bankConfig(env) {
  const bin = String(env.BANK_BIN || '').trim(), account = String(env.BANK_ACCOUNT || '').trim();
  if (!/^\d{6}$/.test(bin) || !/^[0-9A-Za-z]{4,19}$/.test(account)) return null;
  return {
    bin, account,
    accountName: String(env.BANK_ACCOUNT_NAME || '').trim().toUpperCase().slice(0, 60),
    bankName: String(env.BANK_NAME || '').trim().slice(0, 60),
  };
}

function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(8));
  return 'MM' + [...r].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
}

function orderView(o, bank) {
  const v = { code: o.code, courseId: o.course_id, courseTitle: o.title, amount: o.amount, status: o.status, createdAt: o.created_at };
  if (o.status === 'pending' && bank) {
    v.pay = {
      qr: vietQR({ bin: bank.bin, account: bank.account, amount: o.amount, info: o.code }),
      bankName: bank.bankName, account: bank.account, accountName: bank.accountName, content: o.code,
    };
  }
  return v;
}

// ══════════ API cho người học ══════════
export async function listCourses(env, user) {
  const { results } = await env.DB.prepare('SELECT id, title, grade, price FROM courses ORDER BY sort, id').all();
  let enrolled = new Set(), pending = {};
  if (user) {
    const [e, p] = await env.DB.batch([
      env.DB.prepare('SELECT course_id FROM enrollments WHERE user_id = ?').bind(user.id),
      env.DB.prepare(`SELECT course_id, code FROM orders WHERE user_id = ? AND status = 'pending'`).bind(user.id),
    ]);
    enrolled = new Set(e.results.map((r) => r.course_id));
    p.results.forEach((r) => { pending[r.course_id] = r.code; });
  }
  const all = isAdminUser(user) || (user && user.access === 'free');
  return json({
    courses: results.map((c) => ({
      id: c.id, title: c.title, grade: c.grade, price: FREE_FOR_ALL ? 0 : c.price,
      access: FREE_FOR_ALL || c.price <= 0 || !!all || enrolled.has(c.id),
      pending: pending[c.id] || null,
    })),
  });
}

export async function handleOrders(request, env, path, user, body) {
  if (!user) return json({ error: 'Bạn cần đăng nhập để mua khóa học' }, 401);
  const bank = bankConfig(env);

  if (path === '/api/orders/create') {
    const courseId = String(body.course || '').slice(0, 40);
    const course = await env.DB.prepare('SELECT id, title, price FROM courses WHERE id = ?').bind(courseId).first();
    if (!course) return json({ error: 'Không tìm thấy khóa học' }, 404);
    if (FREE_FOR_ALL) return json({ error: 'Hiện tất cả khóa học đều miễn phí, bạn vào học luôn nhé.' }, 400);
    if (await hasAccess(env, user, courseId)) return json({ error: 'Bạn đã có quyền học khóa này rồi' }, 400);
    if (!bank) return json({ error: 'Chủ trang chưa cài đặt tài khoản nhận tiền. Bạn quay lại sau nhé.' }, 503);
    // Dùng lại đơn đang chờ của chính khóa này, để không sinh nhiều mã
    let o = await env.DB.prepare(
      `SELECT o.*, c.title FROM orders o JOIN courses c ON c.id = o.course_id
       WHERE o.user_id = ? AND o.course_id = ? AND o.status = 'pending'`
    ).bind(user.id, courseId).first();
    if (!o) {
      const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM orders WHERE user_id = ? AND status = 'pending'`).bind(user.id).first();
      if (n && n.n >= 5) return json({ error: 'Bạn đang có quá nhiều đơn chờ duyệt. Hủy bớt đơn cũ rồi thử lại.' }, 429);
      for (let i = 0; i < 3 && !o; i++) {
        const code = newCode();
        try {
          await env.DB.prepare('INSERT INTO orders (code, user_id, course_id, amount) VALUES (?, ?, ?, ?)')
            .bind(code, user.id, courseId, course.price).run();
          o = await env.DB.prepare('SELECT o.*, c.title FROM orders o JOIN courses c ON c.id = o.course_id WHERE o.code = ?').bind(code).first();
        } catch (_) { /* trùng mã (rất hiếm), thử mã khác */ }
      }
      if (!o) return json({ error: 'Không tạo được đơn, bạn thử lại nhé' }, 500);
    }
    return json({ order: orderView(o, bank) });
  }

  if (path === '/api/orders/mine') {
    const { results } = await env.DB.prepare(
      `SELECT o.*, c.title FROM orders o JOIN courses c ON c.id = o.course_id
       WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 20`
    ).bind(user.id).all();
    return json({ orders: results.map((o) => orderView(o, bank)) });
  }

  if (path === '/api/orders/cancel') {
    const code = String(body.code || '').slice(0, 20);
    await env.DB.prepare(`UPDATE orders SET status = 'cancelled', decided_at = datetime('now') WHERE code = ? AND user_id = ? AND status = 'pending'`)
      .bind(code, user.id).run();
    return json({ ok: true });
  }
  return json({ error: 'Không tìm thấy' }, 404);
}

// ══════════ API quản trị (chỉ admin) ══════════
export async function handleAdminManage(env, path, body) {
  if (path === '/api/admin/users') {
    const q = '%' + String(body.q || '').trim().toLowerCase().slice(0, 60) + '%';
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.role, u.grade, u.school, u.access, u.approved,
              (u.google_sub IS NOT NULL) AS google, datetime(u.created_at, '+7 hours') AS created_at,
              datetime(u.last_login_at, '+7 hours') AS last_login_at,
              (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) AS courses,
              (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > datetime('now')) AS devices,
              (SELECT COUNT(DISTINCT l.device) FROM login_logs l WHERE l.user_id = u.id AND l.ok = 1 AND l.created_at >= datetime('now', '-30 days')) AS devices30
       FROM users u WHERE lower(u.email) LIKE ? OR lower(u.name) LIKE ?
       ORDER BY ${body.sort === 'devices' ? 'devices DESC, devices30 DESC,' : ''} u.id DESC LIMIT 100`
    ).bind(q, q).all();
    return json({ users: results });
  }

  if (path === '/api/admin/users/update') {
    const id = parseInt(body.id, 10);
    const u = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(id).first();
    if (!u) return json({ error: 'Không tìm thấy tài khoản' }, 404);
    if (u.role === 'admin') return json({ error: 'Không đổi quyền của tài khoản admin ở đây' }, 400);
    if (body.access !== undefined) {
      if (!ACCESS.has(body.access)) return json({ error: 'Loại tài khoản không hợp lệ' }, 400);
      await env.DB.prepare('UPDATE users SET access = ? WHERE id = ?').bind(body.access, id).run();
    }
    if (body.approved !== undefined && u.role === 'teacher') {
      await env.DB.prepare('UPDATE users SET approved = ? WHERE id = ?').bind(body.approved ? 1 : 0, id).run();
    }
    return json({ ok: true });
  }

  if (path === '/api/admin/courses') {
    const { results } = await env.DB.prepare(
      `SELECT c.id, c.title, c.grade, c.price,
              (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS buyers
       FROM courses c ORDER BY c.sort, c.id`
    ).all();
    return json({ courses: results });
  }

  if (path === '/api/admin/courses/update') {
    const price = parseInt(body.price, 10);
    if (!Number.isFinite(price) || price < 0 || price > 50000000) return json({ error: 'Giá không hợp lệ (0 đến 50.000.000 đồng)' }, 400);
    const r = await env.DB.prepare(`UPDATE courses SET price = ?, updated_at = datetime('now') WHERE id = ?`).bind(price, String(body.id || '')).run();
    if (!r.meta.changes) return json({ error: 'Không tìm thấy khóa học' }, 404);
    return json({ ok: true });
  }

  if (path === '/api/admin/orders') {
    const status = ['pending', 'paid', 'cancelled'].includes(body.status) ? body.status : 'pending';
    const { results } = await env.DB.prepare(
      `SELECT o.id, o.code, o.amount, o.status, datetime(o.created_at, '+7 hours') AS created_at,
              datetime(o.decided_at, '+7 hours') AS decided_at, c.title AS course, u.email, u.name, u.role
       FROM orders o JOIN courses c ON c.id = o.course_id JOIN users u ON u.id = o.user_id
       WHERE o.status = ? ORDER BY o.id DESC LIMIT 200`
    ).bind(status).all();
    return json({ orders: results });
  }

  if (path === '/api/admin/orders/approve' || path === '/api/admin/orders/cancel') {
    const id = parseInt(body.id, 10);
    const o = await env.DB.prepare(`SELECT * FROM orders WHERE id = ? AND status = 'pending'`).bind(id).first();
    if (!o) return json({ error: 'Đơn không còn ở trạng thái chờ duyệt' }, 409);
    if (path.endsWith('/cancel')) {
      await env.DB.prepare(`UPDATE orders SET status = 'cancelled', decided_at = datetime('now') WHERE id = ? AND status = 'pending'`).bind(id).run();
      return json({ ok: true });
    }
    await env.DB.batch([
      env.DB.prepare(`UPDATE orders SET status = 'paid', decided_at = datetime('now') WHERE id = ? AND status = 'pending'`).bind(id),
      env.DB.prepare(`INSERT OR IGNORE INTO enrollments (user_id, course_id, source) VALUES (?, ?, 'payment')`).bind(o.user_id, o.course_id),
    ]);
    return json({ ok: true });
  }
  return null;
}
