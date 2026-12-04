# NoahAPI 仕様書

- 版: 0.1
- 更新日: 2026-12-04
- 印の意味: 印なしは決定事項。**(案)** はたたき台で、実装しながら変えてよいもの。未決事項は末尾にまとめる

---

## 1. 概要

プロレスリング・ノアの歴代チャンピオン、レスラー、ユニットを扱うAPIとWeb画面を作る。

| 項目 | 内容 |
|---|---|
| 目的 | ノアの歴史を辿れるようにする |
| ベース | キン肉マンAPIと同じスタック + MCPサーバー |
| 利用範囲 | 個人利用 |
| データ | サイトから取得する(王座の履歴、レスラー情報) |
| 中心データ | 歴代チャンピオン、レスラー、ユニット |
| 派生版 | Next.js版(比較学習。キャッシュ設計も行う) |
| 目標 | フルスペック(全機能)。最初はGHCヘビー級から |
| 進め方 | 実装は自分で行い、必要な時に相談する |

### 対象外

- Vite版のSSR
- tRPC(型共有はHono RPCを使う)

---

## 2. 技術スタック

### 共通

| 役割 | 技術 |
|---|---|
| 言語 | TypeScript |
| ランタイム | Node.js 24系 (案) |
| パッケージ管理 | pnpm workspace |
| API | Hono + `@hono/zod-openapi` + Swagger UI |
| バリデーション | Zod v4 (MCP SDK v2の前提) |
| ORM / DB | Drizzle ORM + Turso (libSQL) |
| MCP | MCP TypeScript SDK v2 (`@modelcontextprotocol/server` + `@modelcontextprotocol/hono`) |
| 図 | mermaid (ER図、シーケンス図) |

### Vite版

| 役割 | 技術 |
|---|---|
| サーバー | `@hono/node-server` |
| FE | React + Vite |
| UI | shadcn/ui (Radix + Tailwind CSS v4) |
| データ取得 | TanStack Query |
| ルーティング | React Router |
| 型共有 | Hono RPC (`hc`) |

### Next.js版

| 役割 | 技術 |
|---|---|
| フレームワーク | Next.js 16.5系 (App Router) |
| UI | shadcn/ui (案) |
| データ取得 | Server Componentsから `core` を直接呼ぶ |
| REST | 同じHonoアプリをRoute Handlerに載せる |
| キャッシュ | Cache Components (`use cache`) |

> Next.jsは2026-12-15にセキュリティリリースが予定されている(16.5.x系)。公開後にパッチを当てる。

---

## 3. 構成

### 第1段階: Vite版

```
apps/
  api/
    src/
      routes/     OpenAPIHono (REST)
      mcp/        MCPツール
      index.ts    マウントと起動
  web/            React + Vite
packages/
  db/             Drizzleスキーマ、マイグレーション、シーダー
  core/           services (DBを引く処理)、Zodスキーマ
docs/
  spec.md
  er.md
  sequences/
```

### 第2段階: Next.js版を追加

```
apps/
  next/           Next.js版
packages/
  routes/         apps/api から移す
  mcp/            apps/api から移す
```

### 依存のルール

- DBを引く処理は `core` に置き、REST、MCP、Next.jsの画面で共有する
- `db` と `core` は Hono にも Next.js にも依存させない
- Next.jsのキャッシュ指定は `apps/next` の中に閉じる

### Hono RPCの注意

- トップレベルも `OpenAPIHono` を使う
- RESTのルートはチェーンで受け、その戻り値の型を公開する
- MCPは `hc` から呼ばないので、チェーンの外でマウントする

```ts
const app = new OpenAPIHono()

const routes = app
  .route('/api/v1/wrestlers', wrestlerRoutes)
  .route('/api/v1/titles', titleRoutes)

app.route('/mcp', mcpApp)

export type AppType = typeof routes
```

---

## 4. データモデル (案)

```mermaid
erDiagram
    wrestlers ||--o{ reign_holders : "戴冠する"
    titles ||--o{ title_reigns : "歴史を持つ"
    title_reigns ||--|{ reign_holders : "王者を持つ"
    wrestlers ||--o{ unit_memberships : "所属する"
    units ||--o{ unit_memberships : "メンバーを持つ"

    wrestlers {
        int id PK
        string slug UK
        string name
    }
    titles {
        int id PK
        string slug UK
        string name
    }
    title_reigns {
        int id PK
        int title_id FK
        int number "何代目"
        string won_at
        string lost_at "現王者はnull"
        string end_reason "陥落や返上"
        int defenses
    }
    reign_holders {
        int reign_id PK, FK
        int wrestler_id PK, FK
    }
    units {
        int id PK
        string slug UK
        string name
    }
    unit_memberships {
        int id PK
        int unit_id FK
        int wrestler_id FK
        string joined_at
        string left_at "nullable"
    }
```

### ルール

- タッグ王座は、1つの戴冠(`title_reigns`)に複数の `reign_holders` を持つ
- 同じ選手が何度戴冠してもよい
- 現王者は `lost_at` が null
- `title_reigns` は `(title_id, number)` を一意にする
- 返上や王座決定戦があるので、「前王者から奪取した」ことを前提にしない
- ユニットは再加入があるので、`unit_memberships` は独自のIDを持つ
- 王者の「当時の所属ユニット」は保存せず、日付の重なりから求める

プロフィール項目(身長、体重、画像など)は、サイトで取得できる内容を確認してから追加する。

---

## 5. REST API (案)

読み取り専用。一覧は `limit` / `offset` でページネーションする。

| メソッド | パス | 内容 |
|---|---|---|
| GET | `/api/v1/wrestlers` | レスラー一覧 |
| GET | `/api/v1/wrestlers/{slug}` | レスラー詳細(戴冠歴、所属ユニット) |
| GET | `/api/v1/titles` | 王座一覧 |
| GET | `/api/v1/titles/{slug}` | 王座の詳細と歴代王者 |
| GET | `/api/v1/units` | ユニット一覧 |
| GET | `/api/v1/units/{slug}` | ユニット詳細とメンバー |

- 存在しない `slug` は404を返す
- `/api/v1/units/{slug}?at=YYYY-MM-DD` (その時点のメンバー)は、加入日と脱退日が取得できる場合に追加する

---

## 6. MCPサーバー

- エンドポイント: `/mcp`
- 読み取り専用
- RESTと同じ `core` の処理を呼ぶ
- ローカルで使う場合も、Host / Originの検証を有効にする

| ツール (案) | 入力 | 返すもの |
|---|---|---|
| `search_wrestlers` | `query` | 条件に合うレスラー |
| `get_wrestler` | `slug` | レスラー詳細 |
| `get_title_history` | `slug` | 歴代王者 |
| `get_unit_members` | `slug` | ユニットのメンバー |

各ツールの `description` には、返す内容と `slug` の例を書く。

---

## 7. 画面 (案)

| パス | 内容 |
|---|---|
| `/` | 入口 |
| `/titles` | 王座一覧 |
| `/titles/:slug` | 歴代王者の履歴 |
| `/wrestlers` | レスラー一覧 |
| `/wrestlers/:slug` | レスラー詳細 |
| `/units` | ユニット一覧 |
| `/units/:slug` | ユニット詳細 |
| `/docs` | APIドキュメントとTry it |

ダークモードはキン肉マンAPIと同じくLight / Dark / Systemに対応する。

---

## 8. シーケンス図

### 8.1 王座履歴の表示 (Vite版)

```mermaid
sequenceDiagram
    autonumber
    actor U as ユーザー
    participant W as React
    participant A as Hono
    participant S as core
    participant D as Turso

    U->>W: 王座ページを開く
    W->>A: GET /api/v1/titles/ghc-heavy
    A->>A: Zodで検証
    A->>S: getTitleHistory(slug)
    S->>D: クエリ
    D-->>S: 結果
    alt 王座がある
        S-->>A: 履歴データ
        A-->>W: 200 JSON
        W-->>U: 歴代王者を表示
    else 王座がない
        S-->>A: null
        A-->>W: 404
        W-->>U: Not Foundを表示
    end
```

### 8.2 MCP経由

```mermaid
sequenceDiagram
    autonumber
    actor U as ユーザー
    participant C as AIクライアント
    participant M as MCPサーバー
    participant S as core
    participant D as Turso

    U->>C: GHCヘビーの歴代王者を聞く
    C->>M: tools/call get_title_history
    M->>S: getTitleHistory(slug)
    S->>D: クエリ
    D-->>S: 結果
    S-->>M: 履歴データ
    M-->>C: ツール結果
    C-->>U: 回答
```

### 8.3 シードとキャッシュ無効化 (Next.js版)

```mermaid
sequenceDiagram
    autonumber
    participant Sd as シーダー
    participant D as Turso
    participant R as revalidate API
    participant C as Nextのキャッシュ
    actor U as ユーザー
    participant P as 王座ページ

    Sd->>D: データを投入
    Sd->>R: POST /api/revalidate
    R->>C: タグを失効させる
    U->>P: ページを開く
    P->>C: getCachedTitleHistory(slug)
    alt キャッシュあり
        C-->>P: 保存済みの結果
    else キャッシュなし
        C->>D: クエリ
        D-->>C: 最新データ
        C-->>P: 結果を保存して返す
    end
    P-->>U: 表示
```

---

## 9. キャッシュ設計

データが変わるのはシーダーを実行した時なので、長くキャッシュして投入後に失効させる。

### 9.1 Next.js版

`next.config.ts` で `cacheComponents: true` を指定する。

| データ | 寿命 | タグ |
|---|---|---|
| 王座一覧 | `max` | `titles` |
| 王座履歴 | `max` | `titles`, `title:{slug}`, `wrestler:{slug}` |
| レスラー一覧 | `max` | `wrestlers` |
| レスラー詳細 | `max` | `wrestlers`, `wrestler:{slug}` |
| ユニット | `max` | `units`, `unit:{slug}`, `wrestler:{slug}` |
| 自由検索 | キャッシュしない | なし |

- シーダー実行後に `POST /api/revalidate` を呼び、`revalidateTag(tag, { expire: 0 })` で失効させる
- このエンドポイントはトークン(`REVALIDATE_TOKEN`)で保護する
- 全件投入後は `titles`, `wrestlers`, `units` を失効させる
- 詳細ページは `generateStaticParams` で事前生成する (案)
- 既定のキャッシュはメモリ上。サーバーレスに置く場合は `use cache: remote` を検討する
- RESTとMCPは `core` を直接呼ぶので、このキャッシュの対象外
- 動作確認は `next build && next start` でも行う

### 9.2 Vite版 (案)

| 層 | 方法 |
|---|---|
| サーバー | 最初はキャッシュしない |
| HTTP | HonoでETag / `Cache-Control` |
| ブラウザ | TanStack Queryの `staleTime` |

### 9.3 比較する項目

- DBクエリの回数
- 表示までの時間
- シード後、画面に反映されるまでの時間
- データ取得まわりのコード量と書き方

---

## 10. 実装の順番

### 第1段階: Vite版

- [ ] monorepoを用意し、キン肉マンAPIの設定を移す
- [ ] `packages/db` にスキーマを書き、ER図を更新する
- [ ] GHCヘビー級のデータをシードする
- [ ] `packages/core` に取得処理を書く
- [ ] REST + zod-openapi + Swagger UI
- [ ] Hono RPCで型を共有し、王座履歴の画面を作る
- [ ] レスラーの画面を作る
- [ ] ユニットを追加する
- [ ] MCPサーバーを追加する
- [ ] 他の王座(タッグ、ジュニアなど)へ広げる

### 第2段階: Next.js版

- [ ] `routes` と `mcp` を `packages` に移す
- [ ] `apps/next` を作り、王座履歴ページを表示する
- [ ] RESTをRoute Handlerに載せる (`hono/vercel` の `handle`)
- [ ] MCPをRoute Handlerに載せる(動作は要検証)
- [ ] キャッシュと無効化を実装する
- [ ] Vite版と比較する

### 運用

- スキーマを変える時はER図も直す
- 分岐や登場人物が多い処理はシーケンス図を書く

---

## 11. 未決事項

| 項目 | 内容 |
|---|---|
| ユニットの期間 | 加入日と脱退日がサイトから取れるか。取れない場合は `joined_at` もnullableにするか、期間を持たない |
| 日付の形式 | 年や月までしか分からないデータがあるか |
| データ取得方法 | 手作業で写すか、スクリプトで取得するか(スクリプトの場合はサイトの利用規約を確認する) |
| レスラーの項目 | プロフィールと画像をどこまで持つか |
| 改名 | リングネームの履歴を持つか |
| リポジトリ名 | `prowrestling-noth-api` は `noah` の誤字かどうか |
| デザイン | テーマカラー、フォント |
| デプロイ | 公開先を用意するか |
