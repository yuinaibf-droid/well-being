(() => {
'use strict';

const root = document.getElementById('admin');
let days = 30;
let stats = null;
let selected = null;
let requestNo = 0; // 古い通信の結果で画面を上書きしないための番号

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== false && c != null));
  return el;
}

async function api(path, options = {}) {
  const res = await fetch(`/api/admin/${path}`, {
    ...options,
    headers: options.method ? { 'Content-Type': 'application/json' } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || '通信に失敗しました'), { status: res.status });
  return data;
}

// ---------- ログイン ----------
function showLogin(message = '') {
  stats = null;
  requestNo++;
  const input = h('input', { type: 'password', id: 'password', autocomplete: 'current-password', required: true });
  const error = h('p', { class: 'error', role: 'alert' }, message);
  const submit = h('button', { type: 'submit', class: 'primary' }, 'ログイン');
  const form = h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      submit.disabled = true;
      error.textContent = '';
      try {
        await api('login', { method: 'POST', body: JSON.stringify({ password: input.value }) });
        await load();
      } catch (err) {
        error.textContent = err.message;
        submit.disabled = false;
      }
    },
  }, h('label', { for: 'password' }, 'パスワード', input), submit, error);
  root.replaceChildren(h('div', { class: 'card login' }, h('h1', {}, '管理画面'), h('p', { class: 'sub' }, 'ウェルビーイング診断帳'), form));
  input.focus();
}

// ---------- 読み込み ----------
async function load() {
  const no = ++requestNo;
  try {
    const data = await api(`stats?days=${days}`);
    if (no !== requestNo) return;
    stats = data;
    if (!stats.days.some((d) => d.day === selected)) selected = stats.days[0]?.day || null;
    render();
  } catch (err) {
    if (no !== requestNo) return;
    if (err.status === 401) return showLogin();
    root.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'error', role: 'alert' }, err.message),
      h('button', { type: 'button', onclick: load }, 'もう一度読み込む')));
  }
}

const dayLabel = (day) => `${day.replaceAll('-', '/')}（${'日月火水木金土'[new Date(`${day}T00:00:00Z`).getUTCDay()]}）`;
const avg = (item) => (item.average !== null ? item.average.toFixed(2) : item.count ? '—' : '');

// ---------- 画面 ----------
function render() {
  const todayData = stats.days.find((d) => d.day === stats.today);
  const tile = (label, value) => h('div', { class: 'tile' }, h('span', { class: 'sub' }, label), h('strong', {}, String(value)));

  const periodSelect = h('select', { id: 'period', onchange: (e) => { days = Number(e.target.value); load(); } },
    [[7, '直近7日'], [30, '直近30日'], [90, '直近90日'], [0, '全期間']].map(([v, label]) => h('option', { value: v, selected: v === days }, label)));

  root.replaceChildren(
    h('div', { class: 'row' },
      h('div', {}, h('h1', {}, '日ごとの集計'), h('p', { class: 'sub' }, 'ウェルビーイング診断帳 管理画面')),
      h('div', { class: 'row' },
        h('button', { type: 'button', onclick: load }, '更新'),
        h('button', { type: 'button', onclick: async () => { try { await api('logout', { method: 'POST', body: '{}' }); showLogin(); } catch (e) { alert(e.message); } } }, 'ログアウト'))),
    h('div', { class: 'card' },
      h('div', { class: 'row' },
        h('label', { for: 'period' }, '期間 ', periodSelect),
        h('button', { type: 'button', class: 'primary', id: 'export', onclick: (e) => exportExcel(e.currentTarget) }, 'Excelに出力')),
      h('p', { class: 'error', id: 'export-error', role: 'alert' }),
      h('p', { class: 'sub' }, '表示中の期間の「日ごと集計」「期間全体」「コメント」を、1つのExcelファイル（.xlsx）に保存します。')),
    h('div', { class: 'tiles' },
      tile('今日の回答数', todayData?.people || 0),
      tile('期間の回答数', stats.total.people),
      tile('期間のコメント', stats.total.voices)),
    ...(stats.days.length ? [tableCard(), ...detailCard()] : [h('div', { class: 'card' }, h('p', {}, 'この期間の回答はまだありません。参加者が結果画面の「主催者に送る」を押すと、ここに表示されます。'))]),
  );
}

async function exportExcel(button) {
  const error = document.getElementById('export-error');
  button.disabled = true;
  error.textContent = '';
  try {
    const res = await fetch(`/api/admin/export?days=${days}`);
    if (res.status === 401) return showLogin('もう一度ログインしてください');
    if (!res.ok) throw new Error();
    const url = URL.createObjectURL(await res.blob());
    const link = h('a', { href: url, download: `wellbeing-${stats.today}.xlsx` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    error.textContent = '出力できませんでした。もう一度お試しください。';
  } finally {
    button.disabled = false;
  }
}

function tableCard() {
  return h('div', { class: 'card' },
    h('h2', {}, '日ごとの平均（1〜5）'),
    h('div', { class: 'scroll' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, '日付'), h('th', {}, '回答数'),
        stats.categories.map((c) => h('th', { class: `c-${c.id}` }, h('span', { class: 'dot' }), c.name)), h('th', {}, 'コメント'))),
      h('tbody', {}, stats.days.map((d) => h('tr', { 'aria-selected': String(d.day === selected) },
        h('td', {}, h('button', { type: 'button', 'aria-label': `${dayLabel(d.day)}の内訳を見る`, onclick: () => { selected = d.day; render(); } }, dayLabel(d.day))),
        h('td', {}, String(d.people)),
        stats.categories.map((c) => h('td', {}, avg(d.items[c.id]))),
        h('td', {}, String(d.voices))))))),
    h('p', { class: 'sub' }, `回答が${stats.minPeople}件未満の平均は、個人が推測できないように「—」にしています。回答数は送信された件数です。日付を押すと下に内訳が出ます。`));
}

function detailCard() {
  const d = stats.days.find((x) => x.day === selected);
  const list = h('div', { class: 'card' }, h('h2', {}, '届いたコメント'), h('p', { class: 'sub' }, '読み込んでいます…'));
  loadVoices(d.day, list);
  return [
    h('div', { class: 'card' },
      h('h2', {}, `${dayLabel(d.day)}の内訳`),
      h('ul', { class: 'bars' }, stats.categories.map((c) => {
        const item = d.items[c.id];
        return h('li', { class: `c-${c.id}` }, h('span', {}, h('span', { class: 'dot' }), c.name),
          h('div', { class: 'bar', 'aria-hidden': 'true' }, item.average !== null && h('i', { style: `width:${item.average * 20}%` })),
          h('span', { class: 'num' }, `${item.average !== null ? item.average.toFixed(2) : '—'}（${item.count}件）`));
      }))),
    list,
  ];
}

async function loadVoices(day, card) {
  const title = h('h2', {}, '届いたコメント');
  try {
    const { voices } = await api(`voices?day=${day}`);
    const field = (label, value) => value && h('p', {}, h('small', {}, label), value);
    card.replaceChildren(title, ...(voices.length ? voices.map((v) => {
      const remove = h('button', { type: 'button' }, '削除');
      let armed = false;
      remove.addEventListener('click', async () => {
        // 押し間違いを防ぐため、2回押して削除する
        if (!armed) { armed = true; remove.textContent = 'もう一度押すと削除'; remove.classList.add('primary'); return; }
        remove.disabled = true;
        try { await api(`voices/${v.id}`, { method: 'DELETE' }); await load(); }
        catch (err) { if (err.status === 401) return showLogin(); remove.disabled = false; remove.textContent = '削除できませんでした。もう一度'; }
      });
      return h('div', { class: 'voice' },
        h('div', { class: 'row' }, h('strong', {}, v.nickname || '（ニックネームなし）'), remove),
        field('幸せを感じる時', v.happy), field('ひと息つきたい時に行きたい場所', v.place));
    }) : [h('p', { class: 'sub' }, 'この日のコメントはありません。')]));
  } catch (err) {
    if (err.status === 401) return showLogin();
    card.replaceChildren(title, h('p', { class: 'error' }, err.message));
  }
}

load();
})();
