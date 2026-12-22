/**
 * Chuẩn bị database: tự tạo bảng và thêm cột còn thiếu ngay lần đầu Worker chạy,
 * nên database cũ (đã có người dùng) được nâng cấp mà không mất dữ liệu.
 * Cấu trúc đầy đủ giống database/schema.sql.
 */

// Khóa học mặc định. Giá (đồng) admin đổi được trong trang quản trị; 0 nghĩa là miễn phí.
export const DEFAULT_COURSES = [
  { id: 'toan-9', title: 'Toán lớp 9', grade: '9', price: 0, sort: 9 },
  { id: 'toan-10', title: 'Toán lớp 10', grade: '10', price: 149000, sort: 10 },
  { id: 'toan-11', title: 'Toán lớp 11', grade: '11', price: 0, sort: 11 },
  { id: 'toan-12', title: 'Toán lớp 12', grade: '12', price: 199000, sort: 12 },
];

const CREATE = [
  `CREATE TABLE IF NOT EXISTS courses (
     id         TEXT PRIMARY KEY,
     title      TEXT NOT NULL,
     grade      TEXT NOT NULL DEFAULT '',
     price      INTEGER NOT NULL DEFAULT 0,
     sort       INTEGER NOT NULL DEFAULT 0,
     updated_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE TABLE IF NOT EXISTS enrollments (
     user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     course_id  TEXT NOT NULL REFERENCES courses(id),
     source     TEXT NOT NULL DEFAULT 'payment',
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     PRIMARY KEY (user_id, course_id)
   )`,
  `CREATE TABLE IF NOT EXISTS orders (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     code        TEXT NOT NULL UNIQUE,
     user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     course_id   TEXT NOT NULL REFERENCES courses(id),
     amount      INTEGER NOT NULL,
     status      TEXT NOT NULL DEFAULT 'pending',
     created_at  TEXT NOT NULL DEFAULT (datetime('now')),
     decided_at  TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id)`,
  // Nhật ký đăng nhập: ai, cách nào, thành công hay không, thiết bị, IP, nơi (giữ 180 ngày)
  `CREATE TABLE IF NOT EXISTS login_logs (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
     email       TEXT NOT NULL DEFAULT '',
     event       TEXT NOT NULL DEFAULT 'login',
     method      TEXT NOT NULL DEFAULT 'password',
     ok          INTEGER NOT NULL DEFAULT 1,
     reason      TEXT NOT NULL DEFAULT '',
     ip          TEXT NOT NULL DEFAULT '',
     place       TEXT NOT NULL DEFAULT '',
     device      TEXT NOT NULL DEFAULT '',
     user_agent  TEXT NOT NULL DEFAULT '',
     created_at  TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE INDEX IF NOT EXISTS idx_login_logs_user ON login_logs(user_id, id)`,
  `CREATE INDEX IF NOT EXISTS idx_login_logs_time ON login_logs(created_at)`,
];

// Cột thêm cho bảng sessions: thiết bị đang đăng nhập
const SESSION_COLS = {
  ip: `TEXT NOT NULL DEFAULT ''`,
  place: `TEXT NOT NULL DEFAULT ''`,
  device: `TEXT NOT NULL DEFAULT ''`,
  method: `TEXT NOT NULL DEFAULT ''`,
  last_seen_at: 'TEXT',
};

let ready = null;

export function ensureSchema(env) {
  if (!ready) {
    ready = (async () => {
      const info = await env.DB.prepare('PRAGMA table_info(users)').all();
      const cols = new Set((info.results || []).map((c) => c.name));
      if (!cols.size) throw new Error('Chưa có bảng users: hãy chạy database/schema.sql trước');
      // access: 'standard' (đăng ký thường, khóa có phí phải mua) hoặc 'free' (admin cấp, dùng miễn phí toàn bộ)
      if (!cols.has('access')) await env.DB.prepare(`ALTER TABLE users ADD COLUMN access TEXT NOT NULL DEFAULT 'standard'`).run();
      if (!cols.has('google_sub')) await env.DB.prepare(`ALTER TABLE users ADD COLUMN google_sub TEXT`).run();
      const sinfo = await env.DB.prepare('PRAGMA table_info(sessions)').all();
      const scols = new Set((sinfo.results || []).map((c) => c.name));
      for (const [name, type] of Object.entries(SESSION_COLS)) {
        if (scols.size && !scols.has(name)) await env.DB.prepare(`ALTER TABLE sessions ADD COLUMN ${name} ${type}`).run();
      }
      await env.DB.batch([
        ...CREATE.map((s) => env.DB.prepare(s)),
        env.DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google ON users(google_sub) WHERE google_sub IS NOT NULL`),
        ...DEFAULT_COURSES.map((c) =>
          env.DB.prepare('INSERT OR IGNORE INTO courses (id, title, grade, price, sort) VALUES (?, ?, ?, ?, ?)')
            .bind(c.id, c.title, c.grade, c.price, c.sort)),
      ]);
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}
