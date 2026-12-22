-- Database MathMate (Cloudflare D1): lưu sự kiện để làm báo cáo thống kê
-- Chạy an toàn nhiều lần: chỉ tạo bảng nếu chưa có.

CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  type       TEXT NOT NULL,              -- page_view, signup, login, practice_submit, soon_click
  page       TEXT NOT NULL DEFAULT '',   -- trang phát sinh sự kiện, ví dụ /lam-bai.html
  sid        TEXT NOT NULL DEFAULT '',   -- mã ẩn danh của trình duyệt (không phải tên, email)
  role       TEXT NOT NULL DEFAULT 'guest', -- guest, student, teacher
  grade      TEXT NOT NULL DEFAULT '',   -- lớp của học sinh (9–12)
  data       TEXT NOT NULL DEFAULT '{}', -- thông tin thêm dạng JSON (điểm, tính năng được bấm...)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))  -- giờ UTC
);

CREATE INDEX IF NOT EXISTS idx_events_type_time ON events(type, created_at);
CREATE INDEX IF NOT EXISTS idx_events_time ON events(created_at);

-- ══════════ Tài khoản người dùng ══════════
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,              -- luôn lưu chữ thường
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'student',   -- student, teacher, admin
  access        TEXT NOT NULL DEFAULT 'standard',  -- standard: khóa có phí phải mua; free: admin cấp, dùng miễn phí toàn bộ
  google_sub    TEXT,                              -- mã tài khoản Google (nếu đăng nhập bằng Google)
  grade         TEXT NOT NULL DEFAULT '',          -- học sinh: 9–12
  school        TEXT NOT NULL DEFAULT '',          -- giáo viên: trường
  teach         TEXT NOT NULL DEFAULT '',          -- giáo viên: khối dạy
  approved      INTEGER NOT NULL DEFAULT 0,        -- giáo viên đã được duyệt chưa
  email_verified INTEGER NOT NULL DEFAULT 0,
  pw_hash       TEXT NOT NULL,                     -- PBKDF2-SHA256, không lưu mật khẩu gốc
  pw_salt       TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

-- Phiên đăng nhập: chỉ lưu bản băm của mã phiên (mã gốc nằm trong cookie của người dùng)
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  remember   INTEGER NOT NULL DEFAULT 0,
  user_agent TEXT NOT NULL DEFAULT '',
  ip         TEXT NOT NULL DEFAULT '',
  place      TEXT NOT NULL DEFAULT '',
  device     TEXT NOT NULL DEFAULT '',
  method     TEXT NOT NULL DEFAULT '',
  last_seen_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- Nhật ký đăng ký / đăng nhập / đăng xuất (giữ 180 ngày)
CREATE TABLE IF NOT EXISTS login_logs (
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
);
CREATE INDEX IF NOT EXISTS idx_login_logs_user ON login_logs(user_id, id);
CREATE INDEX IF NOT EXISTS idx_login_logs_time ON login_logs(created_at);

-- Đăng nhập sai: chặn dò mật khẩu (5 lần sai / 15 phút)
CREATE TABLE IF NOT EXISTS login_fails (
  email      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_fails ON login_fails(email, created_at);

-- ══════════ Khóa học, quyền học, thanh toán ══════════
-- (Worker cũng tự tạo các bảng này và thêm cột còn thiếu khi chạy, xem src/db.js)
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google ON users(google_sub) WHERE google_sub IS NOT NULL;

CREATE TABLE IF NOT EXISTS courses (
  id         TEXT PRIMARY KEY,                     -- ví dụ toan-11
  title      TEXT NOT NULL,
  grade      TEXT NOT NULL DEFAULT '',
  price      INTEGER NOT NULL DEFAULT 0,           -- đồng; 0 là miễn phí
  sort       INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Ai đã có quyền học khóa có phí (sau khi admin duyệt thanh toán)
CREATE TABLE IF NOT EXISTS enrollments (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id  TEXT NOT NULL REFERENCES courses(id),
  source     TEXT NOT NULL DEFAULT 'payment',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, course_id)
);

-- Đơn mua khóa học: chuyển khoản theo mã QR, admin duyệt
CREATE TABLE IF NOT EXISTS orders (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        TEXT NOT NULL UNIQUE,                -- nội dung chuyển khoản, ví dụ MM7K3QXP2A
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id   TEXT NOT NULL REFERENCES courses(id),
  amount      INTEGER NOT NULL,                    -- số tiền (đồng) lấy theo giá lúc tạo đơn
  status      TEXT NOT NULL DEFAULT 'pending',     -- pending, paid, cancelled
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);

-- ══════════ Ngân hàng câu hỏi, đề, lượt làm bài (xem src/exams.js) ══════════
CREATE TABLE IF NOT EXISTS questions (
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
);
CREATE INDEX IF NOT EXISTS idx_questions_lesson ON questions(lesson);
CREATE INDEX IF NOT EXISTS idx_questions_owner ON questions(owner_id);
CREATE TABLE IF NOT EXISTS exams (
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
);
CREATE INDEX IF NOT EXISTS idx_exams_status ON exams(status, grade);
CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_src ON questions(src) WHERE src IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_exams_src ON exams(src) WHERE src IS NOT NULL;
CREATE TABLE IF NOT EXISTS exam_items (
  exam_id     INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id INTEGER NOT NULL REFERENCES questions(id),
  sort        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (exam_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_exam_items_q ON exam_items(question_id);
CREATE TABLE IF NOT EXISTS attempts (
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
);
CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id, exam_id);
CREATE INDEX IF NOT EXISTS idx_attempts_exam ON attempts(exam_id);

-- Bài giảng lý thuyết (nạp từ file ly-thuyet-*.md)
CREATE TABLE IF NOT EXISTS lessons (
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
);
