(() => {
"use strict";

const APP_NAME = "ウェルビーイング診断帳";
const PERIOD = "最近（ここ2週間くらい）";
const DISCLAIMER = "これはウェルビーイングを振り返り、会話を楽しむためのコンテンツであり、心理検査・医療的な診断ではありません。";
const LINE_URL = "https://line.me/R/nv/chat";
const SCALE = ["ほとんど当てはまらない", "あまり当てはまらない", "どちらともいえない", "わりと当てはまる", "とても当てはまる"];
const LOW = 3; // 平均がこの値未満の項目に提案を出す

const CATS = [
  { id: "hapi", name: "ハピ度", desc: "心と体のエネルギー", word: "元気チャージ",
    intro: "やりたいことや、食べること・休むことを味方に、自分のペースでエネルギーをためられているのかも。",
    talk: "最近「やってよかった」と思ったことは？",
    qs: ["最近やりたいことを実行できている", "最近、無理なくご飯を食べられていると感じる", "疲れていても、寝たらリフレッシュできる"],
    tips: ["やりたいことをひとつだけ、5分でできる大きさにしてみるのはどうかな？", "食べやすいものや好きな味を、ひとつ用意してみるのはどうかな？", "寝る前の数分、画面から離れてのんびりしてみるのはどうかな？"] },
  { id: "waku", name: "ワク度", desc: "楽しさ・夢中になっていること", word: "ワクワク発見",
    intro: "楽しみや「好き」を見つけるアンテナが、よく動いているのかも。夢中になった話は、まわりも楽しくしてくれそう。",
    talk: "今いちばん楽しみにしていることは？",
    qs: ["時間を忘れて夢中になれることがある", "楽しみな予定や目標がある", "自分の「好き」を実行できている"],
    tips: ["前に好きだったことを、少しだけ触ってみるのはどうかな？", "今週の小さな楽しみを、ひとつ予定に入れてみるのはどうかな？", "気になっていた曲やお店を、ひとつ試してみるのはどうかな？"] },
  { id: "poka", name: "ポカ度", desc: "安心できるつながりや居場所", word: "ぽかぽかつながり",
    intro: "安心できる人や場所が、そばにあると感じられているのかも。そのあたたかさは、会話の中でもふっと伝わりそう。",
    talk: "ホッとするのは、どんな場所や時間？",
    qs: ["本音で話せる人がいる", "心からホッとできる場所がある", "応援したり支えたりしてくれる人がいる"],
    tips: ["話しやすい人に、ひとことメッセージを送ってみるのはどうかな？", "ホッとできそうな場所に、少しだけ寄ってみるのはどうかな？", "最近うれしかった誰かのひとことを、思い出してみるのはどうかな？"] },
  { id: "suku", name: "スク度", desc: "お金のゆとり", word: "大切づかい",
    intro: "気持ちに無理のない形で、大切なことや好きなものにお金を向けられているのかも。使い道の話に、あなたらしさが出そう。",
    talk: "最近「これにお金を使ってよかった」と思ったものは？",
    qs: ["気持ちに無理のない範囲で、お金のやりくりができている", "好きなものやご褒美にお金を使えている", "自分にとって大切なことに、お金を使えている"],
    tips: ["お金をかけずに楽しめることを、ひとつ探してみるのはどうかな？", "自分にとって大切なことを、3つ書き出してみるのはどうかな？", "無理のない範囲の「小さなご褒美」を、ひとつ考えてみるのはどうかな？"] },
  { id: "yuru", name: "ゆる度", desc: "時間のゆとり・休息", word: "ひと息",
    typeName: "ひと息上手さん",
    intro: "立ち止まったり休んだりする時間を、うまく見つけられているのかも。あなたの休み方は、誰かのヒントになりそう。",
    talk: "おすすめのひと息のつき方は？",
    qs: ["1日の中で「何もしない時間」や深呼吸ができる時間がある", "「〜しなきゃ」と思っても、１回立ち止まることができる", "休日や空き時間に、心と体を休める時間がある"],
    tips: ["ゆっくり深呼吸を1回してみるのはどうかな？", "「〜しなきゃ」と思ったら、「今じゃないとだめ？」と一度聞いてみるのはどうかな？", "空き時間の5分を「何もしない時間」として予約してみるのはどうかな？"] }
];

const QUESTIONS = CATS.flatMap(c => c.qs.map(text => ({ cat: c, text })));

// 送信し直した時に二重に数えないための、毎回ランダムな番号
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");

const freshState = () => ({
  screen: "start", q: 0,
  nickname: "", happy: "", place: "",
  answers: Array(QUESTIONS.length).fill(null),
  tipIndex: { hapi: 0, waku: 0, poka: 0, suku: 0, yuru: 0 },
  seenResult: false, share: null,
  collect: { status: "idle", include: { scores: true, money: false, nickname: false, comment: false }, scoreId: randomId(), voiceId: randomId() }
});
let state = freshState();
const app = document.getElementById("app");
let locked = false;

/* ---------- DOM ---------- */
function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat(Infinity).filter(c => c !== false && c != null));
  return el;
}
function svg(tag, attrs, text) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  if (text != null) el.textContent = text;
  return el;
}
const button = (label, onclick, cls = "", extra = {}) => h("button", { type: "button", class: cls, onclick, ...extra }, label);

function go(screen, patch = {}) {
  Object.assign(state, patch, { screen });
  render(true);
}
function render(moveFocus) {
  const view = SCREENS[state.screen]();
  if (moveFocus) view.classList.add("enter");
  app.replaceChildren(view);
  if (moveFocus) {
    window.scrollTo(0, 0);
    const head = view.querySelector("[data-head]");
    if (head) head.focus({ preventScroll: true });
  }
}

/* ---------- 集計 ---------- */
function computeResult() {
  const scores = CATS.map((cat, i) => {
    const given = state.answers.slice(i * 3, i * 3 + 3).filter(v => v != null);
    return { cat, count: given.length, value: given.length ? given.reduce((a, b) => a + b, 0) / given.length : null };
  });
  const answered = scores.filter(s => s.value != null);
  const max = answered.length ? Math.max(...answered.map(s => s.value)) : null;
  const top = answered.filter(s => Math.abs(s.value - max) < 1e-9);
  const low = answered.filter(s => s.value < LOW - 1e-9);
  const basis = answered.length === CATS.length ? "5つの中では" : "答えた項目の中では";
  const typeNameOf = c => c.typeName || c.word + "さん";
  let name, intro, talk, strengths = [], sources = [];

  if (!answered.length) {
    name = "これから発見さん";
    intro = "今回は選択式の質問をスキップしたので、スコアは出していません。気が向いたら、いつでも戻って答えられます。";
    talk = "5つの項目の中で、気になるものはどれ？";
  } else if (max < LOW) {
    name = "マイペースさん";
    intro = "今回は、全体的に控えめな結果でした。忙しさや季節など、状況によって変わるものです。こうして振り返る時間をとれたことを、まず大切に。";
    talk = "これから少し増やしてみたい時間は、どんな時間？";
    sources = answered;
  } else if (top.length === 1) {
    const c = top[0].cat;
    name = typeNameOf(c);
    intro = (answered.length > 1 ? `${basis}${c.name}が高めでした。` : `今回は${c.name}をもとに紹介します。`) + c.intro;
    talk = c.talk;
    sources = top;
  } else if (top.length === 5) {
    name = "まんまるバランスさん";
    intro = "今回は、5つの項目が同じ高さでした。いろいろな面が、まあるく並んでいる今なのかも。";
    talk = "5つの中で、今いちばん話してみたい項目はどれ？";
    sources = top;
  } else {
    const names = top.map(s => s.cat.name).join("と");
    name = top.length === 2 ? `${top[0].cat.word}×${top[1].cat.word}さん` : "いろどりミックスさん";
    intro = `${basis}${names}が同じ高さで高めでした。いくつもの持ち味が並んでいる今なのかも。`;
    talk = top[0].cat.talk;
    strengths = top.map(s => ({ title: typeNameOf(s.cat), text: s.cat.intro, cat: s.cat }));
    sources = top;
  }
  return { scores, answered, top, low, name, intro, talk, strengths, usesMoney: sources.some(s => s.cat.id === "suku") };
}
const fmt = v => v.toFixed(1);
// タイプ名が長い時は、言葉の切れ目で改行する
const breakable = name => name.split(/(?<=×|ワクワク|ぽかぽか|いろどり|まんまる|これから|元気チャージ|大切|ひと息)/)
  .flatMap((part, i) => i ? [document.createElement("wbr"), part] : [part]);
const tipOf = c => c.tips[state.tipIndex[c.id] % c.tips.length];

/* ---------- 花びらチャート ---------- */
function flower(scores, decorative) {
  const cx = 180, cy = 160, R = 105;
  const root = svg("svg", { viewBox: "0 0 360 310", class: "flower", role: "img" });
  root.setAttribute("aria-label", decorative
    ? "5つの項目：" + CATS.map(c => c.name).join("、")
    : "5項目のバランス：" + scores.map(s => `${s.cat.name} ${s.value == null ? "スキップ" : "5点中" + fmt(s.value) + "点"}`).join("、"));
  const pt = (deg, r) => {
    const a = (deg - 90) * Math.PI / 180;
    return [(cx + r * Math.cos(a)).toFixed(1), (cy + r * Math.sin(a)).toFixed(1)];
  };
  // 花びらの先端がちょうど半径 r になる形
  const petal = (deg, r) =>
    `M${cx} ${cy} C${pt(deg - 44, r * .6)} ${pt(deg - 29, r * 1.138)} ${pt(deg, r)} C${pt(deg + 29, r * 1.138)} ${pt(deg + 44, r * .6)} ${cx} ${cy}Z`;
  scores.forEach((s, i) => {
    const deg = i * 72, color = `var(--${s.cat.id})`;
    root.append(svg("path", { d: petal(deg, R), fill: "none", stroke: "var(--line)", "stroke-width": 2,
      "stroke-dasharray": s.value == null ? "4 5" : "none" }));
    if (s.value != null) {
      root.append(svg("path", { d: petal(deg, R * s.value / 5), fill: color, "fill-opacity": .88, class: "petal" }));
    }
    const [x, y] = pt(deg, R + (i === 0 ? 30 : 36));
    const ly = Number(y) + (i === 0 ? 0 : i === 2 || i === 3 ? 8 : 0);
    root.append(svg("circle", { cx: Number(x) - 31, cy: ly - 5, r: 5, fill: color }));
    root.append(svg("text", { x: Number(x) + 6, y: ly, "text-anchor": "middle" }, s.cat.name));
    if (!decorative) root.append(svg("text", { x: Number(x) + 6, y: ly + 17, "text-anchor": "middle", class: "val" },
      s.value == null ? "スキップ" : fmt(s.value)));
  });
  root.append(svg("circle", { cx, cy, r: 19, fill: "var(--surface)", stroke: "var(--ink)", "stroke-width": 2.5 }));
  root.append(svg("circle", { cx: cx - 6.5, cy: cy - 4, r: 2.4, fill: "var(--ink)" }));
  root.append(svg("circle", { cx: cx + 6.5, cy: cy - 4, r: 2.4, fill: "var(--ink)" }));
  root.append(svg("path", { d: `M${cx - 8} ${cy + 4} Q${cx} ${cy + 13} ${cx + 8} ${cy + 4}`, fill: "none", stroke: "var(--ink)", "stroke-width": 2.5, "stroke-linecap": "round" }));
  return root;
}

/* ---------- 画面 ---------- */
const SCREENS = {
  start() {
    const demo = CATS.map((cat, i) => ({ cat, value: [4.4, 5, 4, 3.7, 4.6][i] }));
    return h("div", { class: "screen" },
      h("h1", { tabindex: "-1", "data-head": true }, "ウェルビーイング", h("br"), "診断帳"),
      h("div", { class: "rainbow", "aria-hidden": "true" }),
      h("p", { class: "center" }, "5つの花びらで、今の自分をのぞいてみよう！正解も、良い悪いもありません。"),
      flower(demo, true),
      h("div", { class: "card" },
        h("p", {}, "ニックネームと自由記述のあと、15問に答えます。答えたくない質問はスキップできます。"),
        h("p", { class: "sub" }, "回答が自動で送られることはありません。結果画面で「主催者に送る」を押した時だけ、選んだ内容が届きます。ページを閉じたり再読み込みしたりすると、画面の回答は消えます。")),
      h("p", { class: "disclaimer" }, DISCLAIMER),
      button("はじめる！", () => go("profile"), "btn-primary"));
  },

  profile() {
    const field = (id, label, key, area, placeholder) => h("label", { class: "field", for: id },
      h("span", {}, label, " ", h("span", { class: "optional" }, "（任意）")),
      h(area ? "textarea" : "input", {
        id, type: area ? null : "text", rows: area ? 3 : null, maxlength: area ? 200 : 20, placeholder,
        value: state[key], autocomplete: "off", enterkeyhint: area ? null : "done",
        oninput: e => { state[key] = e.target.value; state.share = null; },
        onkeydown: area ? null : e => { if (e.key === "Enter") { e.preventDefault(); if (!e.isComposing && e.keyCode !== 229) e.target.blur(); } }
      }));
    return h("div", { class: "screen" },
      h("div", {}, button("← 最初の画面", () => go("start"), "btn-text btn-small")),
      h("h2", { tabindex: "-1", "data-head": true }, "まずは、あなたのことを少し"),
      h("div", { class: "card" },
        field("nickname", "ニックネーム", "nickname", false, "例：たろう"),
        field("happy", "どんな時に幸せを感じますか？", "happy", true, "例：おいしいコーヒーを飲んでいる時"),
        field("place", "ひと息つきたい時に行きたい場所はどこですか？", "place", true, "例：近所の公園のベンチ")),
      h("p", { class: "sub" }, "空欄のままでも進めます。書いた内容は、あとで自分で確認できます。"),
      button(state.seenResult ? "結果を見る" : "質問へ進む", () => state.seenResult ? showResult() : go("question", { q: 0 }), "btn-primary"));
  },

  question() {
    const i = state.q, { cat, text } = QUESTIONS[i], current = state.answers[i];
    const last = i === QUESTIONS.length - 1;
    const advance = () => { locked = false; if (last) showResult(); else go("question", { q: i + 1 }); };
    const choose = v => {
      if (locked) return;
      locked = true;
      state.answers[i] = v; state.share = null;
      app.querySelectorAll(".choice").forEach((el, n) => el.setAttribute("aria-pressed", String(n + 1 === v)));
      setTimeout(advance, 260);
    };
    const nav = fn => () => { if (!locked) fn(); };
    return h("div", { class: "screen q-screen" },
      h("div", { class: "row" },
        button("← 前へ", nav(() => i ? go("question", { q: i - 1 }) : go("profile")), "btn-text btn-small"),
        state.seenResult && button("結果を見る", nav(showResult), "btn-small")),
      h("div", { class: "stack" },
        h("div", { class: "row sub" }, h("span", {}, "質問 ", String(i + 1), " / ", String(QUESTIONS.length)), h("span", {}, `あと${QUESTIONS.length - i}問`)),
        h("div", { class: "progress", role: "progressbar", "aria-label": "質問の進み具合", "aria-valuemin": 1, "aria-valuemax": QUESTIONS.length, "aria-valuenow": i + 1 },
          QUESTIONS.map((q, n) => h("span", { class: `c-${q.cat.id}${state.answers[n] != null ? " done" : n < i ? " skip" : ""}${n === i ? " now" : ""}` })))),
      h("p", { class: "disclaimer" }, `${PERIOD}の自分を思い浮かべて答えてください。`),
      h("div", { class: "card" },
        h("p", { class: `cat c-${cat.id}` }, h("span", { class: "dot" }), `${cat.name} — ${cat.desc}`),
        h("h2", { class: "question", tabindex: "-1", "data-head": true }, text),
        h("div", { class: "choices", role: "group", "aria-label": "当てはまり具合" },
          SCALE.map((label, n) => h("button", { type: "button", class: "choice", "aria-pressed": String(current === n + 1), onclick: () => choose(n + 1) },
            h("b", {}, String(n + 1)), h("span", {}, label))))),
      current == null
        ? button(last ? "スキップして結果を見る" : "この質問はスキップ", nav(advance), "")
        : h("div", { class: "stack" },
            button(last ? "結果を見る" : "次の質問へ", nav(advance), "btn-primary"),
            button("回答を消してスキップ", nav(() => { state.answers[i] = null; state.share = null; advance(); }), "btn-text btn-small")));
  },

  result() {
    const r = computeResult(), nick = state.nickname.trim();
    const answerBlock = (label, value) => h("div", { class: "stack" }, h("h3", {}, label),
      h("p", { class: value.trim() ? "answer" : "answer empty" }, value.trim() || "未記入"));
    return h("div", { class: "screen" },
      h("div", { class: "card center" },
        h("p", { class: "sub wrap" }, nick ? `${nick}さんのプロフィール` : "あなたのプロフィール"),
        h("h2", { class: "type-name", tabindex: "-1", "data-head": true }, "あなたは", h("br"), h("em", {}, breakable(`「${r.name}」`)), "だね！"),
        h("p", {}, r.intro),
        r.strengths.map(s => h("div", { class: "strength" }, h("h3", {}, s.title), h("p", {}, s.text)))),
      h("section", { class: "card" },
        h("h3", {}, "今の5つのバランス"),
        flower(r.scores, false),
        h("ul", { class: "scores" }, r.scores.map(s => h("li", { class: `c-${s.cat.id}` },
          h("span", { class: "name" }, h("span", { class: "dot" }), s.cat.name, h("span", { class: "optional" }, s.cat.desc)),
          h("span", { class: "num" }, s.value == null ? "—" : `${fmt(s.value)} / 5`),
          h("div", { class: "meter", "aria-hidden": "true" }, s.value != null && h("i", { style: `width:${s.value * 20}%` })),
          s.count < 3 && h("span", { class: "optional" }, s.count ? `3問中${s.count}問の回答から計算` : "スキップしたため、計算していません")))),
        h("p", { class: "sub" }, `数字は${PERIOD}の傾向です（回答の平均、1〜5）。優劣ではなく、状況や時期によって変わります。`)),
      r.low.length > 0 && h("section", { class: "card" },
        h("h3", {}, "気が向いたら、小さなひと工夫"),
        h("p", { class: "sub" }, "試すかどうかは、あなたの自由です。"),
        r.low.map(s => {
          const body = h("p", {}, tipOf(s.cat));
          return h("div", { class: `tip c-${s.cat.id}` },
            h("p", { class: "cat" }, h("span", { class: "dot" }), s.cat.name), body,
            button("別の案を見る", () => { state.tipIndex[s.cat.id]++; state.share = null; body.textContent = tipOf(s.cat); }, "btn-small", { "aria-label": `${s.cat.name}の別の案を見る` }));
        })),
      h("section", { class: "card" },
        answerBlock("幸せを感じる時", state.happy),
        answerBlock("ひと息つきたい時に行きたい場所", state.place),
        button("書き直す", () => go("profile"), "btn-small")),
      h("section", { class: "card" },
        h("h3", {}, "おしゃべりのきっかけ"),
        h("p", {}, r.talk)),
      hasSomethingToSend(r) && collectCard(),
      h("p", { class: "disclaimer" }, DISCLAIMER),
      h("div", { class: "stack" },
        button("共有する内容を確認する", () => go("share"), "btn-primary"),
        h("p", { class: "sub center" }, "共有は任意です。次の画面でも、まだ何も送信されません。"),
        button("回答を見直す", () => go("question", { q: 0 })),
        resetControl()));
  },

  share() {
    const r = computeResult();
    if (!state.share) state.share = initialShare(r);
    const sh = state.share;
    const area = h("textarea", { id: "share-text", "aria-label": "共有する文章", value: sh.edited ?? buildShareText(r) });
    const status = h("p", { class: "status", role: "status" });
    const lineGuide = h("div", { class: "stack", hidden: true },
      h("p", {}, "LINEを開いて、送りたいトークの入力欄に貼り付けてください。送信するまで、相手には届きません。"),
      h("a", { class: "btn btn-primary", href: LINE_URL, target: "_blank", rel: "noopener noreferrer" }, "LINEを開く"),
      h("p", { class: "sub" }, "開かない場合（パソコンなど）は、ご自分でLINEを起動して貼り付けてください。"));
    const fieldset = h("fieldset", { class: "checks", disabled: sh.edited != null });
    const rebuild = h("div", { class: "stack", hidden: sh.edited == null },
      h("p", { class: "sub" }, "文章を手直ししたので、項目の選択は固定しています。選び直すには文章を作り直してください（手直しは消えます）。"),
      button("選んだ項目で作り直す", () => {
        sh.edited = null; area.value = buildShareText(r); fieldset.disabled = false; rebuild.hidden = true; changed();
      }, "btn-small"));
    const copyBtn = button("結果をコピー", () => copy(false));
    const lineBtn = button("コピーしてLINEで共有", () => copy(true), "btn-primary");
    const sync = () => { copyBtn.disabled = lineBtn.disabled = !area.value.trim(); };
    const changed = () => { status.textContent = ""; lineGuide.hidden = true; sync(); };

    async function copy(forLine) {
      const ok = await copyText(area);
      status.textContent = ok ? "コピーしました。" : "自動でコピーできませんでした。選択された文章を長押しして「コピー」してください。";
      lineGuide.hidden = !forLine;
    }
    area.addEventListener("input", () => { sh.edited = area.value; fieldset.disabled = true; rebuild.hidden = false; changed(); });

    const item = (key, label, note, disabled) => h("label", { class: "check", for: `inc-${key}` },
      h("input", { type: "checkbox", id: `inc-${key}`, checked: sh.include[key] && !disabled, disabled,
        onchange: e => { sh.include[key] = e.target.checked; area.value = buildShareText(r); changed(); } }),
      h("span", {}, label, note && h("small", {}, note)));
    const moneyNote = r.usesMoney ? "お金の項目の結果が反映されているため、最初は外しています" : null;
    const nick = state.nickname.trim();

    fieldset.append(
      item("nickname", "ニックネーム", nick || "未記入", !nick),
      item("type", "タイプ名", moneyNote),
      item("intro", "紹介文", moneyNote),
      ...r.scores.map(s => item(s.cat.id, `${s.cat.name}のスコア${s.cat.id === "suku" ? "（お金）" : ""}`,
        s.value == null ? "スキップしたため、含められません" : s.cat.id === "suku" ? `${fmt(s.value)} / 5　含めたい時だけ選んでください` : `${fmt(s.value)} / 5`, s.value == null)),
      item("happy", "自由記述：幸せを感じる時", state.happy.trim() || "未記入", !state.happy.trim()),
      item("place", "自由記述：行きたい場所", state.place.trim() || "未記入", !state.place.trim()),
      ...(r.low.length ? [item("tips", "小さなひと工夫", "どの項目が低めだったかが伝わります。お金の案は、お金のスコアを選んだ時だけ入ります")] : []));
    sync();

    return h("div", { class: "screen" },
      h("div", {}, button("← 結果にもどる", () => go("result"), "btn-text btn-small")),
      h("h2", { tabindex: "-1", "data-head": true }, "共有する内容を確認"),
      h("p", {}, "共有したいものだけを選んでください。下の文章は自由に書き直せます。"),
      h("div", { class: "card" }, h("h3", {}, "含める項目"), fieldset),
      h("div", { class: "card" },
        h("h3", {}, "共有される文章"),
        h("p", { class: "sub" }, "この文章だけがコピーされます。"),
        area, rebuild),
      h("div", { class: "stack" }, lineBtn, copyBtn, status, lineGuide));
  }
};

function showResult() { state.seenResult = true; go("result"); }

function resetControl() {
  const confirmBox = h("div", { class: "card", hidden: true });
  const open = button("最初からやり直す", () => { confirmBox.hidden = false; open.hidden = true; confirmBox.querySelector("button").focus(); }, "btn-text");
  confirmBox.append(
    h("p", {}, "入力した内容と回答をすべて消して、最初の画面に戻ります。"),
    button("やめておく", () => { confirmBox.hidden = true; open.hidden = false; open.focus(); }),
    button("すべて消してやり直す", () => { state = freshState(); render(true); }, "btn-primary"));
  return h("div", { class: "stack" }, open, confirmBox);
}

/* ---------- 主催者に送る（任意） ---------- */
const hasSomethingToSend = r => r.answered.length > 0 || [state.nickname, state.happy, state.place].some(v => v.trim());
function collectPayload(r) {
  const c = state.collect, inc = c.include;
  const scores = Object.fromEntries(r.answered
    .filter(s => s.cat.id === "suku" ? inc.money : inc.scores)
    .map(s => [s.cat.id, s.value]));
  const voice = {
    nickname: inc.nickname ? state.nickname.trim() : "",
    happy: inc.comment ? state.happy.trim() : "",
    place: inc.comment ? state.place.trim() : ""
  };
  return {
    scoreId: c.scoreId, voiceId: c.voiceId,
    scores: Object.keys(scores).length ? scores : null,
    voice: Object.values(voice).some(Boolean) ? voice : null
  };
}
function collectCard() {
  const r = computeResult(), c = state.collect;
  const card = h("section", { class: "card", id: "collect" }, h("h3", {}, "主催者に送る（任意）"));
  if (c.status === "done") {
    card.append(h("p", { class: "status", role: "status" }, "送りました！ご協力ありがとうございます。"));
    return card;
  }
  const sending = c.status === "sending";
  const preview = h("p", { class: "answer", id: "collect-preview" });
  const send = button(sending ? "送っています…" : "この内容を主催者に送る", () => sendResult(r), "btn-primary");
  const update = () => {
    const data = collectPayload(r), lines = [];
    if (data.scores) lines.push(...r.scores.filter(s => s.cat.id in data.scores).map(s => `${s.cat.name} ${fmt(s.value)}`));
    if (data.voice) {
      if (data.voice.nickname) lines.push(`ニックネーム：${data.voice.nickname}`);
      if (data.voice.happy) lines.push(`幸せを感じる時：${data.voice.happy}`);
      if (data.voice.place) lines.push(`行きたい場所：${data.voice.place}`);
    }
    preview.textContent = lines.join("\n") || "送る内容が選ばれていません";
    send.disabled = sending || !lines.length;
  };
  const item = (key, label, available) => available && h("label", { class: "check", for: `send-${key}` },
    h("input", { type: "checkbox", id: `send-${key}`, checked: c.include[key], disabled: sending,
      onchange: e => { c.include[key] = e.target.checked; update(); } }),
    h("span", {}, label));
  card.append(
    h("p", {}, "ボタンを押すまで、何も送られません。送るものを選んでください。"),
    h("div", { class: "checks" },
      item("scores", "項目ごとのスコア（お金以外）", r.answered.some(s => s.cat.id !== "suku")),
      item("money", "お金（スク度）のスコア", r.answered.some(s => s.cat.id === "suku")),
      item("nickname", "ニックネーム", state.nickname.trim()),
      item("comment", "自由記述の回答", state.happy.trim() || state.place.trim())),
    h("p", { class: "sub" }, "スコアは、ニックネームや自由記述と結び付けずに保存します。ニックネームと自由記述は、主催者がそのまま読めます。送った後は、この画面から取り消せません。"),
    h("h3", {}, "送る内容"), preview, send,
    ...(c.status === "error" ? [h("p", { class: "status", role: "alert" }, "送れたことを確認できませんでした。通信状況を確かめて、もう一度お試しください。")] : []));
  update();
  return card;
}
async function sendResult(r) {
  const c = state.collect;
  if (c.status === "sending" || c.status === "done") return;
  const finish = status => {
    c.status = status;
    const card = document.getElementById("collect");
    if (card && state.collect === c) card.replaceWith(collectCard());
  };
  const body = JSON.stringify(collectPayload(r));
  finish("sending");
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(), 15000);
  try {
    const res = await fetch("/api/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: abort.signal });
    finish(res.ok ? "done" : "error");
  } catch (e) {
    finish("error");
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 共有 ---------- */
function initialShare(r) {
  const include = { nickname: true, type: !r.usesMoney, intro: !r.usesMoney, happy: false, place: false, tips: false };
  CATS.forEach(c => include[c.id] = c.id !== "suku");
  return { include, edited: null };
}
function buildShareText(r) {
  const inc = state.share.include, blocks = [];
  const head = [`【${APP_NAME}】`];
  if (inc.nickname && state.nickname.trim()) head.push(`ニックネーム：${state.nickname.trim()}`);
  if (inc.type) head.push(`タイプ：「${r.name}」`);
  blocks.push(head);
  if (inc.intro) blocks.push([r.intro, ...r.strengths.map(s => `・${s.title}：${s.text}`)]);
  const scores = r.scores.filter(s => s.value != null && inc[s.cat.id]);
  if (scores.length) blocks.push([`${PERIOD}の傾向（5点満点）`, ...scores.map(s => `・${s.cat.name} ${fmt(s.value)}`)]);
  if (inc.happy && state.happy.trim()) blocks.push(["幸せを感じる時：", state.happy.trim()]);
  if (inc.place && state.place.trim()) blocks.push(["ひと息つきたい時に行きたい場所：", state.place.trim()]);
  const tips = inc.tips ? r.low.filter(s => s.cat.id !== "suku" || inc.suku) : [];
  if (tips.length) blocks.push(["気になっている、小さなひと工夫：", ...tips.map(s => `・${tipOf(s.cat)}`)]);
  blocks.push(["※心理検査・医療的な診断ではありません"]);
  return blocks.map(b => b.join("\n")).join("\n\n");
}
async function copyText(area) {
  try { await navigator.clipboard.writeText(area.value); return true; } catch (e) { /* 下の方法を試す */ }
  area.focus();
  area.select();
  area.setSelectionRange(0, area.value.length);
  try { return document.execCommand("copy"); } catch (e) { return false; }
}

/* 入力がある状態でページを離れる時は、ブラウザの確認を出す */
window.addEventListener("beforeunload", e => {
  if (state.nickname || state.happy || state.place || state.answers.some(v => v != null)) { e.preventDefault(); e.returnValue = ""; }
});

render(false);
})();
