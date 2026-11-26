// 回答の受け取りと、日ごとの集計

export const CATS = [
  { id: 'hapi', name: 'ハピ度' },
  { id: 'waku', name: 'ワク度' },
  { id: 'poka', name: 'ポカ度' },
  { id: 'suku', name: 'スク度' },
  { id: 'yuru', name: 'ゆる度' },
];

// これより少ない回答の平均は、個人が推測できるので表示しない
export const MIN_PEOPLE = 3;

// 日本時間の日付（YYYY-MM-DD）
export const jstDay = (offsetDays = 0) =>
  new Date(Date.now() + 9 * 3600e3 - offsetDays * 86400e3).toISOString().slice(0, 10);

// 期間の開始日。days が 0 なら全期間
export const fromDay = (days) => (days > 0 ? jstDay(days - 1) : '0000-00-00');

const isId = (v) => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// 受け取るのは決まった項目だけ。おかしな値は捨てる
export function parseSubmission(body) {
  if (!body || !isId(body.scoreId) || !isId(body.voiceId)) return null;

  let scores = null;
  const values = CATS.map(({ id }) => {
    const v = body.scores ? body.scores[id] : null;
    return typeof v === 'number' && v >= 1 && v <= 5 ? v : null;
  });
  if (values.some((v) => v !== null)) scores = values;

  let voice = null;
  if (body.voice) {
    const v = [text(body.voice.nickname, 20), text(body.voice.happy, 200), text(body.voice.place, 200)];
    if (v.some(Boolean)) voice = v;
  }
  return scores || voice ? { scoreId: body.scoreId, voiceId: body.voiceId, scores, voice } : null;
}

// 同じ番号で送り直された場合は、最新の内容に置き換える（二重に数えない）
export async function saveSubmission(db, { scoreId, voiceId, scores, voice }) {
  const day = jstDay();
  await db.batch([
    scores
      ? db.prepare('INSERT OR REPLACE INTO scores (id, day, hapi, waku, poka, suku, yuru) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(scoreId, day, ...scores)
      : db.prepare('DELETE FROM scores WHERE id = ?1').bind(scoreId),
    voice
      ? db.prepare('INSERT OR REPLACE INTO voices (id, day, nickname, happy, place) VALUES (?1, ?2, ?3, ?4, ?5)').bind(voiceId, day, ...voice)
      : db.prepare('DELETE FROM voices WHERE id = ?1').bind(voiceId),
  ]);
}

const AGGREGATES = CATS.map(({ id }) => `AVG(${id}) AS ${id}_avg, COUNT(${id}) AS ${id}_count`).join(', ');

function summarize(row) {
  const items = {};
  for (const { id } of CATS) {
    const count = row?.[`${id}_count`] || 0;
    const average = count >= MIN_PEOPLE ? Math.round(row[`${id}_avg`] * 100) / 100 : null;
    items[id] = { count, average };
  }
  return items;
}

export async function dailyStats(db, days) {
  const from = fromDay(days);
  const [daily, total, voices] = await db.batch([
    db.prepare(`SELECT day, COUNT(*) AS people, ${AGGREGATES} FROM scores WHERE day >= ?1 GROUP BY day`).bind(from),
    db.prepare(`SELECT COUNT(*) AS people, ${AGGREGATES} FROM scores WHERE day >= ?1`).bind(from),
    db.prepare('SELECT day, COUNT(*) AS voices FROM voices WHERE day >= ?1 GROUP BY day').bind(from),
  ]);
  const byDay = new Map();
  for (const row of daily.results) byDay.set(row.day, { day: row.day, people: row.people, voices: 0, items: summarize(row) });
  for (const row of voices.results) {
    if (!byDay.has(row.day)) byDay.set(row.day, { day: row.day, people: 0, voices: 0, items: summarize(null) });
    byDay.get(row.day).voices = row.voices;
  }
  const list = [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day));
  return {
    today: jstDay(),
    minPeople: MIN_PEOPLE,
    categories: CATS,
    days: list,
    total: {
      people: total.results[0].people,
      voices: list.reduce((sum, d) => sum + d.voices, 0),
      items: summarize(total.results[0]),
    },
  };
}

export async function listVoices(db, { day, days }) {
  const query = day
    ? db.prepare('SELECT id, day, nickname, happy, place FROM voices WHERE day = ?1 ORDER BY id').bind(day)
    : db.prepare('SELECT id, day, nickname, happy, place FROM voices WHERE day >= ?1 ORDER BY day DESC, id').bind(fromDay(days));
  return (await query.all()).results;
}

export const deleteVoice = (db, id) => db.prepare('DELETE FROM voices WHERE id = ?1').bind(id).run();
