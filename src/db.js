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
  { id: 'on-thi-vao-10', title: 'Ôn thi vào lớp 10', grade: '9', price: 0, sort: 13 },
  { id: 'on-thi-thpt', title: 'Ôn thi tốt nghiệp THPT', grade: '12', price: 0, sort: 14 },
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
  `CREATE INDEX IF NOT EXISTS idx_login_logs_time ON login_logs(created_at)`,  // Ngân hàng câu hỏi, đề / bài tập, lượt làm bài (xem src/exams.js)
  `CREATE TABLE IF NOT EXISTS questions (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     owner_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
     type        TEXT NOT NULL,
     level       TEXT NOT NULL DEFAULT 'th',
     grade       TEXT NOT NULL,
     chapter     TEXT NOT NULL,
     lesson      TEXT NOT NULL,
     content     TEXT NOT NULL,
     solution    TEXT NOT NULL DEFAULT '',
     data        TEXT NOT NULL DEFAULT '{}',
     src         TEXT,
     created_at  TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE INDEX IF NOT EXISTS idx_questions_lesson ON questions(lesson)`,
  `CREATE INDEX IF NOT EXISTS idx_questions_owner ON questions(owner_id)`,
  `CREATE TABLE IF NOT EXISTS exams (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     owner_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
     title       TEXT NOT NULL,
     kind        TEXT NOT NULL DEFAULT 'exercise',
     grade       TEXT NOT NULL,
     chapter     TEXT NOT NULL,
     lesson      TEXT NOT NULL,
     minutes     INTEGER NOT NULL DEFAULT 0,
     status      TEXT NOT NULL DEFAULT 'draft',
     src         TEXT,
     created_at  TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE INDEX IF NOT EXISTS idx_exams_status ON exams(status, grade)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_src ON questions(src) WHERE src IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_exams_src ON exams(src) WHERE src IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS exam_items (
     exam_id     INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
     question_id INTEGER NOT NULL REFERENCES questions(id),
     sort        INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (exam_id, question_id)
   )`,
  `CREATE INDEX IF NOT EXISTS idx_exam_items_q ON exam_items(question_id)`,
  `CREATE TABLE IF NOT EXISTS attempts (
     id          INTEGER PRIMARY KEY AUTOINCREMENT,
     exam_id     INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
     user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     score       REAL NOT NULL,
     max         REAL NOT NULL,
     ten         REAL NOT NULL,
     right_count INTEGER NOT NULL DEFAULT 0,
     total       INTEGER NOT NULL DEFAULT 0,
     seconds     INTEGER NOT NULL DEFAULT 0,
     answers     TEXT NOT NULL DEFAULT '{}',
     created_at  TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, exam_id)`,
  `CREATE INDEX IF NOT EXISTS idx_attempts_exam ON attempts(exam_id)`,
  // Bài giảng lý thuyết (nạp từ file ly-thuyet-*.md trong thư mục noi-dung-bai-hoc)
  `CREATE TABLE IF NOT EXISTS lessons (
     lesson      TEXT PRIMARY KEY,
     owner_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
     grade       TEXT NOT NULL,
     chapter     TEXT NOT NULL,
     title       TEXT NOT NULL,
     summary     TEXT NOT NULL DEFAULT '',
     minutes     INTEGER NOT NULL DEFAULT 0,
     body        TEXT NOT NULL,
     status      TEXT NOT NULL DEFAULT 'draft',
     src         TEXT,
     updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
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
