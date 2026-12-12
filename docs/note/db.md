# DB 学習ノート

ノアAPIで、ER設計から Drizzle のスキーマを書いて Turso に反映するまでに学んだこと。
環境構築(monorepo、ライブラリのインストール)は含めない。

---

## 1. 設計の考え方

### 実体と関係を分ける

- 実体 = 王座、レスラー、在位 → それぞれ独立したテーブル
- 関係 = 「誰がどの在位の王者か」 → 中間テーブル

| テーブル | 1行が表すもの |
|---|---|
| `titles` | 1つの王座(GHCヘビー級王座) |
| `wrestlers` | 1人のレスラー |
| `title_reigns` | 1回の在位(第51代) |
| `reign_holders` | 在位と選手のつながり(在位Xの王者は選手Y) |
| `wrestler_links` | 1つのリンク(Xのアカウントなど) |

### 「1行が何を表すか」でテーブル名を決める

- `title_reigns` を `title_histories` にしたかったが、`history` は「履歴全体」の意味で、1行の名前に合わない
- `reign` は「1回の在位」なので、1行と一致する
- 使い分け: **テーブル(1行)は reign、それを並べた一覧は history**
  - 例: `getTitleHistory(slug)` は、同じ `title_id` の `title_reigns` を `number` 順に並べて返す
- 歴代王者の一覧はテーブルではなく、クエリの結果

### 計算で求められるものは保存しない

保存すると二重管理になり、ずれる原因になる。

| 保存しない | どう求めるか |
|---|---|
| 現王者 | `title_reigns` の `lost_at` が null の行 |
| 戴冠回数 | `reign_holders` を数える |
| 前王者 | `number` の順で求める(返上や王座決定戦があるので「奪取した」を前提にしない) |
| レスラーのタイトル歴 | `reign_holders` から求める |
| 当時の所属ユニット | 日付の重なりから求める |

### 多対多は中間テーブルにする

- タッグ王座は、1回の在位に王者が2人いる
- `title_reigns` に `wrestler_id` を1つ持たせると、2人目を入れる場所がない
- → `reign_holders` に分ける。シングルなら1行、タッグなら2行
- 「清宮の戴冠歴」は `reign_holders` の `wrestler_id` で探せば、シングルもタッグもまとめて取れる

```
title_reigns                      reign_holders
| id  | title_id | number |       | reign_id | wrestler_id |
| 300 | 2(タッグ) | 60     |       | 300      | 5           |
                                  | 300      | 8           |
```

### カラムの持ち方

| 悩んだこと | 決めたこと | 理由 |
|---|---|---|
| 身長 `"180cm"` | `int height`(cm) | 数値なら並べ替えや絞り込みができる |
| 誕生日 `"1996.7.17"` | `"1996-07-17"` | `YYYY-MM-DD` に揃える。0埋めしないと文字列の並びが日付順にならない |
| SNSのリンク | `wrestler_links` に分ける | 選手によって持つ種類がばらばら。カラムにすると空が増える |
| デビュー戦の相手 | 文字列で持つ | 相手がノアの選手とは限らない |
| タイトル歴 | 持たない | `reign_holders` から求められる |
| 得意技 | 1つの文字列 | 技で検索したくなったら別テーブルにする |
| 現役かどうか | `retired_at` が null か | 日付があれば足りる |

### 名前のルール

- DBのカラムは**スネークケース**(`established_at`)。TypeScriptではキャメルケース(`establishedAt`)
- ER図のコメントは日本語でよいが、カラム名に日本語は使わない(`防衛回数` → `defenses`)
- テーブル名は小文字の複数形

### int と number

- ER図の型名は mermaid では自由な文字列で、`int` も `number` も表示が変わるだけ
- 違いは「どの層の言葉か」
  - `int` = DBの型(SQLiteの `INTEGER`)
  - `number` = TypeScriptの型
- ER図はDBの設計図なので `int` を使う

```
ER図: int → Drizzle: integer('id') → SQLite: INTEGER → TypeScriptでは: number
```

---

## 2. ER図とドキュメントの管理

- ER図は mermaid で書き、`docs/er.md` に置く。GitHubがそのまま図として表示する
- 同じ図を仕様書とER図の2か所に書かない(食い違うため)。仕様書にはリンクだけ置く
- 設計の段階はER図が正。実装したあとは**Drizzleのスキーマが正**で、ER図はその説明書き
- スキーマを変える時は、同じPRでER図も直す
- `er.md` のテーブル定義の表に NULL 欄を作り、`.notNull()` を付けるかを決める材料にする

### mermaid でハマったところ

- 線に書いた名前と、定義したテーブル名が違うと、**線の名前で別の空の箱が作られる**
  - `title_holders` と `reign_holders` を間違えて、本物のテーブルが線につながらなかった
  - 確認方法: プレビューで箱の数が想定どおりか見る
- 日本語のラベルは `"持つ"` のように引用符で囲む(描けなくなるのを防ぐ)
- コメントが長いと図の横幅が広がる。例は短くして、詳しい例は表に書く

---

## 3. Drizzle でスキーマを書く

### テーブルとカラム

```ts
export const titles = sqliteTable('titles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  type: text('type', { enum: ['singles', 'tag'] }).notNull(),
  establishedAt: text('established_at').notNull(),
  retiredAt: text('retired_at'),
  nameEn: text('name_en')
});
```

| 書き方 | 意味 |
|---|---|
| `integer('id')` / `text('name')` | カラム。`('...')` はDBでのカラム名 |
| `establishedAt: text('established_at')` | TypeScriptはキャメルケース、DBはスネークケース |
| `.notNull()` | 必須。付けなければ null を許す |
| `.unique()` | 一意 |
| `.default(0)` | 初期値 |
| `.primaryKey({ autoIncrement: true })` | 自動で番号を振る主キー |
| `{ enum: [...] }` | TypeScriptの型を `'singles' \| 'tag'` に絞る。**DB側のチェックではない** |

### 外部キー

```ts
titleId: integer('title_id')
  .notNull()
  .references(() => titles.id),
```

- `references` で参照先を指定する。`() =>` の形なので、書く順番はあまり気にしなくてよい
- 参照される側を先に書くと読みやすい
- 外部キーが必須なら `.notNull()` を忘れない(忘れると持ち主のいない行が入る)

### 第3引数で書くもの(複数カラムにまたがる制約)

```ts
export const titleReigns = sqliteTable(
  'title_reigns',
  { /* カラム */ },
  (t) => [unique().on(t.titleId, t.number)]
);
```

- 王座ごとに第○代が重複しないように、`(title_id, number)` の組を一意にする
- 第3引数の関数は、配列を返す

### 複合主キー

```ts
export const reignHolders = sqliteTable(
  'reign_holders',
  {
    reignId: integer('reign_id').notNull().references(() => titleReigns.id),
    wrestlerId: integer('wrestler_id').notNull().references(() => wrestlers.id)
  },
  (t) => [primaryKey({ columns: [t.reignId, t.wrestlerId] })]
);
```

- 主キーは「その行を1つに特定する印」。`reign_holders` は `id` がなく、**2つのカラムの組**で特定する
- 同じ組が2回入ることも防げる
- **やりがちなミス**: カラムに `.primaryKey()` を付けると、そのカラム**だけ**が主キーになる
  - `reign_id` だけが主キーだと、1つの在位に1行しか入れられず、タッグ王座が書けない
  - 複合主キーは、第3引数の `primaryKey({ columns: [...] })` で書く

### ハマったところ

| 間違い | 正しい書き方 |
|---|---|
| `number: text('number')`(何代目を文字列にした) | `integer('number')`。文字列だと `"10"` が `"2"` より前に並ぶ |
| `defenses` に初期値がない | `.notNull().default(0)` |
| 空のテーブル `sqliteTable('x', {})` | SQLiteはカラムのないテーブルを作れない。書くまでコメントアウトする |
| `.notNull()` の付け忘れ(リンクのURLなど) | ER図の NULL 欄が `×` のカラムに付ける |

### NULL の決め方

- データを集める前は決められないので、`er.md` の NULL 欄を `?` にして保留にした
- 迷うなら**null を許す**
  - 必須にして、あとから抜けのある選手が出ると、シードがエラーで止まる
  - 必須に変えるのは簡単だが、外すのはデータの作り直しが必要なことがある
- ER図とスキーマの NULL が食い違わないように、変えたら両方直す

---

## 4. drizzle-kit で Turso に反映する

### drizzle.config.ts

```ts
import { defineConfig } from 'drizzle-kit';

process.loadEnvFile('../../.env');

export default defineConfig({
  dialect: 'turso',
  schema: './src/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN!
  }
});
```

- `dialect: 'turso'` にすると `authToken` が使える(`'sqlite'` ではなく)
- `process.loadEnvFile()` は Node 24 の機能で、dotenv が不要。パスは**コマンドを実行する場所**が基準
- `process.env.X!` の `!` は、「必ずある」とTypeScriptに伝える(型は `string | undefined`)
- `.env` はルートに1つだけ置いて、`packages/db` と `apps/api` の両方で使う

### コマンド

| コマンド | 内容 |
|---|---|
| `pnpm --filter @noah/db db:push` | スキーマをDBに直接反映する。設計を試している間はこれ |
| `pnpm --filter @noah/db db:studio` | ブラウザでテーブルを見る。反映の確認に使う |

- `push` は履歴を残さない。変更の履歴を残したくなったら `generate` と `migrate` に切り替える
- Studioでテーブルができているのを見て、スキーマ → 設定 → 接続 → Turso が全部通っていると確認できた

### Tursoのトークン

- 手元でシードやマイグレーションをするには Read & Write が必要
- このアプリのAPIとMCPは読み取り専用なので、公開する場合は**Read-onlyのトークンを別に発行**する
- 無期限のトークンが漏れたら `turso db tokens invalidate <DB名>` で無効化する(発行済みのものがすべて使えなくなる)
- リポジトリが Public なので、`.env` を `.gitignore` に入れ、`.env.example` には変数名だけ書く(値は書かない)

---

## 5. TypeScript 7 / pnpm の注意

- `types: ["node"]` を `tsconfig.json` に書かないと、`process` が型エラーになる(型定義が自動では読み込まれない)
- `baseUrl` は TypeScript 7 で廃止。パスエイリアスは `paths` だけで書く
- `tsconfig.json` の `include` に、`src` の外にある `drizzle.config.ts` も入れる
- pnpm は `packageManager` に書いたバージョンに、自動で切り替わる
- `pnpm-workspace.yaml` の `allowBuilds` に、`esbuild: true` を書く(`drizzle-kit` と `tsx` が内部で使う)

---

## 6. 次にやること

- [ ] `packages/db` の `client.ts` にDBへの接続を書く
- [ ] GHCヘビー級のデータを集める(手で写すか、スクリプトで取得するか)
- [ ] シーダーを書く
- [ ] `packages/core` に取得処理を書く(`relations` はここで使う)
- [ ] ユニット(`units`、`unit_memberships`)を追加する
