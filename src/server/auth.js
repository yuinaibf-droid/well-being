// 管理画面の認証：署名付きCookie（HttpOnly / Secure / SameSite=Strict）

const COOKIE = 'wb_admin';
const MAX_AGE = 60 * 60 * 24 * 7;     // ログインは7日間有効
const WINDOW = 15 * 60;               // 15分の間に
const MAX_FAILS = 10;                 // 10回失敗したら一時停止

const encoder = new TextEncoder();
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

async function hmac(key, message) {
  const k = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, encoder.encode(message)));
}

// 長さも内容も、比較にかかる時間から推測されないようにする
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const isConfigured = (env) => Boolean(env.ADMIN_PASSWORD && env.SESSION_SECRET);

// パスワードを変えると、それまでのログインは無効になる
const sessionKey = (env) => `${env.SESSION_SECRET}|${env.ADMIN_PASSWORD}`;

export async function checkPassword(env, password) {
  const [a, b] = await Promise.all([hmac(env.SESSION_SECRET, String(password)), hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD)]);
  return safeEqual(a, b);
}

export async function sessionCookie(env) {
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE;
  const token = `${expires}.${await hmac(sessionKey(env), String(expires))}`;
  return `${COOKIE}=${token}; Path=/api; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Strict`;
}

export const clearCookie = () => `${COOKIE}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export async function isLoggedIn(request, env) {
  const match = (request.headers.get('Cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([0-9a-f]+)`));
  if (!match || Number(match[1]) < Date.now() / 1000) return false;
  return safeEqual(match[2], await hmac(sessionKey(env), match[1]));
}

// ログイン試行を1回数え、上限を超えていたら false
export async function allowLoginAttempt(request, env) {
  const ip = await hmac(env.SESSION_SECRET, request.headers.get('CF-Connecting-IP') || 'local');
  const now = Math.floor(Date.now() / 1000);
  const row = await env.DB.prepare(
    `INSERT INTO login_attempts (ip_hash, count, window_start) VALUES (?1, 1, ?2)
     ON CONFLICT(ip_hash) DO UPDATE SET
       count = CASE WHEN window_start <= ?2 - ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ?2 - ?3 THEN ?2 ELSE window_start END
     RETURNING count`
  ).bind(ip, now, WINDOW).first();
  return { allowed: row.count <= MAX_FAILS, reset: () => env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash = ?1').bind(ip).run() };
}
