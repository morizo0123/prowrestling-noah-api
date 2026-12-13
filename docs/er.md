# ER図

- 正はDrizzleのスキーマ(`packages/db/src/schema.ts`)。食い違ったらスキーマに合わせる
- スキーマを変える時は、同じPRでこのファイルも直す
- カラム名はスネークケース。TypeScriptではキャメルケースで扱う
- NULL欄の凡例: `×` 必須 / `○` nullを許す / `?` データを集めてから決める

## 全体図

```mermaid
erDiagram
    wrestlers ||--o{ wrestler_links : "持つ"
    wrestlers ||--o{ reign_holders : "戴冠する"
    titles ||--o{ title_reigns : "歴史を持つ"
    title_reigns ||--|{ reign_holders : "王者を持つ"

    titles {
        int id PK
        string slug UK "ghc-heavy"
        string name "GHCヘビー級王座"
        string type "singles / tag"
        string division "heavy / junior / open"
        string established_at "創設日"
        string retired_at "現役はnull"
        string name_en "GHC Heavyweight Championship"
    }

    wrestlers {
        int id PK
        string slug UK "kaito-kiyomiya"
        string name "清宮海斗"
        string name_kana "きよみや かいと"
        string nickname "狂乱のプリンス、なければnull"
        string birth_date "1996-07-17"
        string hometown "埼玉県さいたま市、なければnull"
        int height "cm"
        int weight "kg"
        string blood_type "AB、なければnull"
        string entrance_theme "REGENERATION、なければnull"
        string signature_moves "得意技(読点区切り)"
        string debut_date "2015-12-09"
        string debut_venue "ディファ有明、なければnull"
        string debut_opponent "熊野準、なければnull"
    }

    wrestler_links {
        int id PK
        int wrestler_id FK
        string kind "x / instagram / tiktok / youtube / other"
        string label "清宮チャンネル、なければnull"
        string url
    }

    title_reigns {
        int id PK
        int title_id FK
        int number "何代目。title_idと組で一意"
        string won_at "2026-08-09"
        string lost_at "現王者はnull"
        string end_reason "lost / vacated / stripped、現王者はnull"
        int defenses "防衛回数"
    }

    reign_holders {
        int reign_id PK,FK
        int wrestler_id PK,FK
    }
```

## テーブル定義

### titles (王座)

| カラム         | 型      | NULL | 制約   | 説明                             |
| -------------- | ------- | ---- | ------ | -------------------------------- |
| id             | integer | ×    | PK     |                                  |
| slug           | text    | ×    | UNIQUE | URLとAPIで使う。例: `ghc-heavy`  |
| name           | text    | ×    |        | 例: GHCヘビー級王座              |
| type           | text    | ×    |        | `singles` / `tag`                |
| division       | text    | ×    |        | `heavy` / `junior` / `open`(無差別) |
| established_at | text    | ×    |        | 創設日。`YYYY-MM-DD`             |
| retired_at     | text    | ○    |        | 封印・廃止日。現役はnull         |
| name_en        | text    | ○    |        | 例: GHC Heavyweight Championship |

### wrestlers (レスラー)

| カラム          | 型      | NULL | 制約   | 説明                                       |
| --------------- | ------- | ---- | ------ | ------------------------------------------ |
| id              | integer | ×    | PK     |                                            |
| slug            | text    | ×    | UNIQUE | URLとAPIで使う。例: `kaito-kiyomiya`       |
| name            | text    | ×    |        | 例: 清宮海斗                               |
| name_kana       | text    | ×    |        | 例: きよみや かいと                        |
| nickname        | text    | ○    |        | 例: 狂乱のプリンス                         |
| birth_date      | text    | ○    |        | `YYYY-MM-DD`                               |
| hometown        | text    | ○    |        | 例: 埼玉県さいたま市                       |
| height          | integer | ○    |        | cm                                         |
| weight          | integer | ○    |        | kg                                         |
| blood_type      | text    | ○    |        | 例: AB                                     |
| entrance_theme  | text    | ○    |        | 入場テーマ                                 |
| signature_moves | text    | ○    |        | 得意技。読点区切りの1つの文字列            |
| debut_date      | text    | ○    |        | `YYYY-MM-DD`                               |
| debut_venue     | text    | ○    |        | 例: ディファ有明                           |
| debut_opponent  | text    | ○    |        | 文字列で持つ(相手がwrestlersにいるとは限らない) |

### wrestler_links (レスラーのリンク)

| カラム     | 型      | NULL | 制約                 | 説明                                              |
| ---------- | ------- | ---- | -------------------- | ------------------------------------------------- |
| id         | integer | ×    | PK                   |                                                   |
| wrestler_id | integer | ×    | FK → wrestlers.id    |                                                   |
| kind       | text    | ×    |                      | `x` / `instagram` / `tiktok` / `youtube` / `other` |
| label      | text    | ○    |                      | 例: 清宮チャンネル                                |
| url        | text    | ×    |                      |                                                   |

### title_reigns (在位)

1行 = 1回の戴冠(第○代)。

| カラム     | 型      | NULL | 制約              | 説明                                   |
| ---------- | ------- | ---- | ----------------- | -------------------------------------- |
| id         | integer | ×    | PK                |                                        |
| title_id   | integer | ×    | FK → titles.id    |                                        |
| number     | integer | ×    | UNIQUE(title_id, number) | 何代目                           |
| won_at     | text    | ×    |                   | 獲得日。`YYYY-MM-DD`                   |
| lost_at    | text    | ○    |                   | 陥落日。現王者はnull                   |
| end_reason | text    | ○    |                   | `lost`(陥落) / `vacated`(返上) / `stripped`(剥奪)。現王者はnull |
| defenses   | integer | ×    |                   | 防衛回数。初期値0                      |

### reign_holders (在位の王者)

在位と選手をつなぐ中間テーブル。シングル王座は1在位に1行、タッグ王座は2行。

| カラム      | 型      | NULL | 制約                    | 説明 |
| ----------- | ------- | ---- | ----------------------- | ---- |
| reign_id    | integer | ×    | PK, FK → title_reigns.id |      |
| wrestler_id | integer | ×    | PK, FK → wrestlers.id    |      |

## ルール

- 現王者は保存しない。`title_reigns` の `lost_at` がnullの行から求める
- 歴代王者の一覧は、同じ `title_id` の `title_reigns` を `number` 順に並べたもの(テーブルではなくクエリの結果)
- 前王者は保存しない。返上や王座決定戦があるので、`number` の順で求める
- 同じ選手が何度戴冠してもよい
- 他団体の王座歴は持たない
- レスラーのタイトル歴は保存しない。`reign_holders` から求める

## 未決

- 日付が年や月までしか分からない場合の形式
- ユニット(`units`、`unit_memberships`)はGHCヘビー級が動いてから追加する
- 改名(リングネームの履歴)を持つか
