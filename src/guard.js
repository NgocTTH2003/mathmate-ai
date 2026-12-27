/**
 * Chống thu thập dữ liệu tự động (crawl) và dò mật khẩu.
 *
 * 1. Chặn bot thu thập dữ liệu cho AI (GPTBot, CCBot, ClaudeBot, Bytespider...) ở mọi trang.
 * 2. API chỉ phục vụ trình duyệt thật: chặn curl, wget, python, trình duyệt không giao diện,
 *    và yêu cầu gửi từ trang web khác (Sec-Fetch-Site: cross-site).
 * 3. Giới hạn số yêu cầu mỗi phút theo IP và theo tài khoản (Rate Limiting của Cloudflare,
 *    khai báo trong wrangler.jsonc; nếu chưa có thì dùng bộ đếm tạm trong bộ nhớ).
 * Nội dung bài giảng và đề chỉ trả cho người đã đăng nhập (xem src/exams.js).
 */

// Bot thu thập dữ liệu cho AI và công cụ sao chép trang: chặn hoàn toàn
const AI_BOTS = /GPTBot|ChatGPT-User|OAI-SearchBot|CCBot|ClaudeBot|Claude-Web|anthropic-ai|Bytespider|PerplexityBot|Amazonbot|meta-externalagent|FacebookBot|Diffbot|ImagesiftBot|Omgili|Timpibot|cohere-ai|YouBot|Applebot-Extended|PetalBot|DataForSeoBot|AhrefsBot|SemrushBot|MJ12bot|DotBot|BLEXBot|HTTrack|WebCopier|Offline Explorer|SiteSnagger|WebZIP|Teleport|Wget|scrapy/i;

// Công cụ tự động: không được gọi API
const AUTOMATION = /curl|wget|python|scrapy|httpclient|http-client|go-http|java\/|okhttp|axios|node-fetch|undici|libwww|aiohttp|httpx|postman|insomnia|headlesschrome|phantomjs|selenium|puppeteer|playwright|bot\b|spider|crawl/i;

export function isAiBot(request) {
  return AI_BOTS.test(request.headers.get('User-Agent') || '');
}

// Yêu cầu API có phải từ trình duyệt thật trên chính trang MathMate không
export function apiBlockReason(request, path) {
  const ua = request.headers.get('User-Agent') || '';
  // Google gọi lại sau khi đăng nhập là một lần chuyển trang từ accounts.google.com
  if (path.startsWith('/api/auth/google')) return '';
  if (!ua || ua.length < 20 || AUTOMATION.test(ua)) return 'automation';
  if ((request.headers.get('Sec-Fetch-Site') || '') === 'cross-site') return 'cross-site';
  return '';
}

// Bộ đếm dự phòng trong bộ nhớ (mỗi máy chủ Cloudflare đếm riêng, chỉ dùng khi chưa khai báo binding)
const mem = new Map();
function memLimit(name, key, limit) {
  const now = Date.now(), k = name + ':' + key;
  let e = mem.get(k);
  if (!e || now - e.t > 60000) e = { t: now, n: 0 };
  e.n++;
  mem.set(k, e);
  if (mem.size > 5000) for (const [kk, v] of mem) if (now - v.t > 60000) mem.delete(kk);
  return e.n <= limit;
}

// Giới hạn mỗi phút: tên binding → số lần dự phòng
const FALLBACK = { RL_API: 150, RL_AUTH: 10, RL_CONTENT: 40 };

export async function allow(env, name, key) {
  if (!key) return true;
  const rl = env[name];
  if (rl && typeof rl.limit === 'function') {
    try { return (await rl.limit({ key: String(key) })).success; } catch (_) { /* lỗi binding: dùng bộ đếm dự phòng */ }
  }
  return memLimit(name, key, FALLBACK[name] || 100);
}

export const clientIp = (request) => request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'local';
