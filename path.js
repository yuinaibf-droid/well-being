// /api/* をすべて処理する Pages Functions

import { isConfigured, checkPassword, sessionCookie, clearCookie, isLoggedIn, allowLoginAttempt } from '../../src/server/auth.js';
import { parseSubmission, saveSubmission, dailyStats, listVoices, deleteVoice, jstDay } from '../../src/server/stats.js';
import { buildReport } from '../../src/server/xlsx.js';

const MAX_BODY = 4096;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
const error = (message, status) => json({ error: message }, status);

async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try { return JSON.parse(text); } catch { return null; }
}

// 期間の指定：7 / 30 / 90 / 0（全期間）
const period = (url) => {
  const n = Number(url.searchParams.get('days'));
  return [0, 7, 30, 90].includes(n) && url.searchParams.has('days') ? n : 30;
};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const method = request.method;

  // 変更系は、同じサイトからの JSON だけを受け付ける
  if (method !== 'GET') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return error('許可されていない送信元です', 403);
    if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return error('JSON で送ってください', 415);
  }

  // ---------- 参加者 ----------
  if (path === 'submit' && method === 'POST') {
    const submission = parseSubmission(await readBody(request));
    if (!submission) return error('送信内容を確認できませんでした', 400);
    await saveSubmission(env.DB, submission);
    return json({ ok: true });
  }

  // ---------- 管理画面 ----------
  if (!path.startsWith('admin/')) return error('見つかりません', 404);
  if (!isConfigured(env)) return error(`未設定：${['ADMIN_PASSWORD', 'SESSION_SECRET'].filter((k) => !env[k]).join('、')}（Production に設定して再デプロイしてください）`, 500);

  if (path === 'admin/login' && method === 'POST') {
    const attempt = await allowLoginAttempt(request, env);
    if (!attempt.allowed) return error('失敗が続いたため、15分ほど待ってからお試しください', 429);
    const body = await readBody(request);
    if (!body?.password || !(await checkPassword(env, body.password))) return error('パスワードが違います', 401);
    await attempt.reset();
    return json({ ok: true }, 200, { 'Set-Cookie': await sessionCookie(env) });
  }
  if (path === 'admin/logout' && method === 'POST') return json({ ok: true }, 200, { 'Set-Cookie': clearCookie() });

  if (!(await isLoggedIn(request, env))) return error('ログインしてください', 401);

  if (path === 'admin/stats' && method === 'GET') return json(await dailyStats(env.DB, period(url)));

  if (path === 'admin/voices' && method === 'GET') {
    const day = url.searchParams.get('day') || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return error('日付を指定してください', 400);
    return json({ voices: await listVoices(env.DB, { day }) });
  }

  const voice = path.match(/^admin\/voices\/([0-9a-f]{32})$/);
  if (voice && method === 'DELETE') {
    await deleteVoice(env.DB, voice[1]);
    return json({ ok: true });
  }

  if (path === 'admin/export' && method === 'GET') {
    const days = period(url);
    const file = buildReport(await dailyStats(env.DB, days), await listVoices(env.DB, { days }));
    return new Response(file, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="wellbeing-${jstDay()}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return error('見つかりません', 404);
}

export async function onRequest({ request, env }) {
  try {
    return await route(request, env);
  } catch (e) {
    console.error(e);
    return error('サーバーでエラーが起きました。データベースの設定を確認してください', 500);
  }
}
