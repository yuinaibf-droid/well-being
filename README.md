# ウェルビーイング診断帳 + 管理画面

Cloudflare Pages（ページ配信）＋ Pages Functions（API）＋ D1（データベース）で動きます。
ビルド不要のHTML / CSS / JavaScriptです。

| 画面 | URL |
|---|---|
| 診断ページ（参加者用） | `/` |
| 管理画面（パスワード保護） | `/admin/` |

これはウェルビーイングを振り返り、会話を楽しむためのコンテンツであり、心理検査・医療的な診断ではありません。

---

## 公開までの手順（はじめの1回だけ）

用意するもの：[Node.js](https://nodejs.org/)（LTS版）、Cloudflareアカウント（無料）

このフォルダは **独立した新しいプロジェクト** です。ほかのサイトのフォルダに上書きしないでください。

### 1. 準備
```bash
cd wellbeing-shindan
npm install
npx wrangler login          # ブラウザが開くのでCloudflareにログイン
```

### 2. データベースを作る
```bash
npx wrangler d1 create wellbeing-db
```
表示された `database_id` を **`wrangler.toml` の `database_id` に貼り付け** て保存します。
（`wrangler.toml` への追記を聞かれた場合は「No」で構いません）

```bash
npm run db:init:remote      # 表を作る
```
Cloudflareの画面から行う場合は、D1 → wellbeing-db → Console に `setup.sql` の中身を貼り付けて実行します。

### 3. 公開する
```bash
npx wrangler pages project create wellbeing-shindan --production-branch main
npm run deploy
```
`https://wellbeing-shindan.pages.dev` のようなURLが発行されます（名前が使用済みの場合は少し違うURLになります）。

### 4. 管理画面のパスワードを設定する
```bash
npx wrangler pages secret put ADMIN_PASSWORD --project-name wellbeing-shindan
npx wrangler pages secret put SESSION_SECRET --project-name wellbeing-shindan
npm run deploy              # もう一度デプロイして反映
```
- `ADMIN_PASSWORD`：管理画面のパスワード（12文字以上推奨）
- `SESSION_SECRET`：ランダムな長い文字列（例：`openssl rand -hex 32` の結果）

### 5. 動作を確認する
1. スマホで公開URLを開き、最後まで答えて「主催者に送る」を押す
2. `https://（公開URL）/admin/` にログインして、今日の回答数が増えていることを確認する
3. 「Excelに出力」でファイルを開けることを確認する

### GitHub連携で公開する場合
Cloudflareダッシュボード → Workers & Pages → Pages → Gitに接続。
フレームワーク「なし」、ビルドコマンド「空欄」、出力ディレクトリ `public`。
手順2（D1作成と `database_id` の貼り付け）と手順4（シークレット）も必要です。

> 画面へのファイルのドラッグ＆ドロップでの公開は、API（`functions/`）が動かないので使わないでください。

---

## パソコン上で動作確認する
```bash
cp .dev.vars.example .dev.vars     # パスワードを編集
npm run db:init:local
npm run dev                        # → http://localhost:8788
```
ローカル確認は Chrome か Edge を使ってください。

---

## 管理画面でできること
- 日ごとの回答数と、5項目の平均（直近7日・30日・90日・全期間）
- 日付を選んで内訳と届いたコメントを表示、不要なコメントの削除
- **Excelに出力**：「日ごと集計」「期間全体」「コメント」の3シート

## 保存するデータ
- 参加者が結果画面の「主催者に送る」を押した時だけ、選んだ内容を保存します
- スコアと、ニックネーム・自由記述は、別々の表に結び付けずに保存します（時刻も保存しません）
- 15問それぞれの回答は送りません
- お金のスコア、ニックネーム、自由記述は、参加者がチェックした場合だけ届きます
- 回答が3件未満の平均は表示しません。ただし、少人数では個人を推測できる場合があります
- 全部消す場合は、D1 の Console で `DELETE FROM scores;` と `DELETE FROM voices;` を実行します

## 注意
- 公開URLを知っている人は誰でも回答を送れます。やり直せば同じ人が複数回送れます
- ログインに続けて失敗すると、同じ接続元は15分ほどログインできません

## フォルダ構成
```
wellbeing-shindan/
├─ public/                    … 公開されるファイル
│  ├─ index.html              … 診断ページ
│  ├─ admin/index.html        … 管理画面
│  ├─ assets/css/             … style.css（診断）/ admin.css（管理）
│  ├─ assets/js/              … app.js（診断）/ admin.js（管理）
│  └─ _headers                … セキュリティヘッダー
├─ functions/api/[[path]].js  … API
├─ src/server/                … auth.js（認証）/ stats.js（集計）/ xlsx.js（Excel）
├─ schema.sql / setup.sql     … データベースの表
├─ wrangler.toml              … Cloudflareの設定
└─ .dev.vars.example          … ローカル用パスワードの見本
```

## よくある編集
| やりたいこと | 場所 |
|---|---|
| 質問・タイプ名・提案の文章 | `public/assets/js/app.js` の `CATS` |
| 色 | `style.css` と `admin.css` の先頭 `:root` |
| 平均を表示する最少件数 | `src/server/stats.js` の `MIN_PEOPLE` |
