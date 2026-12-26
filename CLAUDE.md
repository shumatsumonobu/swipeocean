# CLAUDE.md

このファイルは Claude Code (claude.ai/code) がこのリポジトリで作業する際のガイドです。

## コマンド

```bash
npm run dev         # 開発サーバー起動 (node_modules自動判定付き、HMR付き)
npm run build       # Next.js ビルド（cf:deploy/preview が内部で使用）
npm run lint        # ESLint
npm run check       # 型の検査（tsc --noEmit）+ テスト（vitest）。コードを変えたら、終える前に実行する
npm run check:e2e   # 開発サーバーを起動し、画面を Chrome で開いて確かめる（scripts/check-e2e.mjs）。画面を変えたあとと、デプロイの前に実行する
npm run cf:preview  # Workers 用ビルド → ローカル起動（WSL経由、一発実行）
npm run cf:deploy   # Workers 用ビルド → Cloudflare にデプロイ（WSL経由、一発実行）
```

- コードに変更があるまま Claude が作業を終えようとすると、Stop フック（`.claude/settings.json` → `scripts/check-stop.mjs`）が `npm run check` を実行し、失敗したら結果を差し戻す。差し戻されたら直してから終える。直さないと決めた時は、理由を報告する
- テストは、テストするファイルの隣に `{名前}.test.ts` で置く。画面を足したら、`scripts/check-e2e.mjs` の `PAGES` にパスを足す
- `npm run check` に lint は入れていない。`npm run lint`（`next lint`）は、今の Next.js に無いコマンドで失敗するため。lint を ESLint の直接の実行に直したら、`check` に `npm run -s lint` を足す

テストフレームワークは未導入。

## 環境

動かす場所は、次の3つの語で呼ぶ。会話、文書、コードのコメントで、同じ語を使う（指す先を取り違えると、本番のデータを書き換える事故になる）

| 呼び方 | 指す物 |
|---|---|
| 開発環境 | 自分の PC で動かす時（`npm run dev`、`npm run cf:preview`） |
| 検証環境 | Cloudflare の上で、公開の前に試す場所（作った製品だけ） |
| 本番環境 | Cloudflare の上で、利用者が使う場所（`npm run cf:deploy` の先） |

- 検証環境と本番環境を対象にする操作（デプロイ、データベースの作成、表の定義の適用）は、その場でユーザーに確かめてから行う
- 「本番ビルド」は作り方の名前（`next build` で作った物）で、環境の名前ではない。自分の PC で動かす本番ビルドは、開発環境

## アーキテクチャ

Swipe Ocean は Big Five（OCEAN）ベースのパーソナリティチェックアプリ。コアバリューは「今日のキミを肯定する。気が向いたら、また。」（詳細は `docs/concept.md`）。画像を左右にスワイプし、クライアント側でスコアを算出、8つのパーソナリティタイプのいずれかを判定する。どのタイプにも良いところがあり、パーソナリティを評価・判定するのではなく「今の自分」を肯定する体験を提供する。

**技術スタック:** Next.js 16 (App Router) + React 19 + Tailwind CSS 3 + TypeScript (strict)

**デプロイ:** Cloudflare Workers（`@opennextjs/cloudflare` + `wrangler`）— `npm run cf:deploy` で WSL 自動呼び出し（Windows では `resvg.wasm?module` のファイル名制約でエラーになるため）

**本番 URL:** https://swipeocean.surf

**パスエイリアス:** `@/*` → `./src/*`

### ユーザーフロー & データパイプライン

1. **トップ** (`/`) — 「やってみる！」CTAでスタート
2. **スワイプ** (`/swipe`) — 80枚から特性ごとに均等（5特性 × high/low バランス考慮）に10枚選出（1特性2枚）。左スワイプ="今はちがう"、右スワイプ="今の私っぽい"。結果は `localStorage` に `swipeResults` と `selectedImages` として保存
3. **結果リダイレクト** (`/result`) — localStorage から結果を読み取り、特性ごとのスコア（0〜1）を算出、`determinePersonalityType()` でタイプ判定後、`/result/[type]` にリダイレクト
4. **結果詳細** (`/result/[type]`) — サーバーコンポーネントでOGPメタデータ生成、クライアントコンポーネントでレーダーチャート・スコア・あるある・おすすめ・キャラクター・シェアボタンを表示。あるある・おすすめはデータプールからランダム選出（表示ごとに変化）

### スコア計算 & タイプ判定

スワイプ結果からクライアント側で5特性スコア（0〜1）を算出し、閾値ベースで8タイプに判定。ロジックは `src/app/result/page.tsx`（スコア計算）と `src/data/personalityTypes.ts`（`determinePersonalityType()`）。仕様は `docs/spec.md`。

### 多言語対応パターン

クライアント側のみ。各ページで `translations` オブジェクト（`ja` / `en` キー）を定義。言語設定は `?l=en` クエリパラメータで制御（デフォルトは `ja`）。切替ボタンは遷移先の言語名をその言語で表示（"English" / "日本語"）。パラメータは `langParam` 変数パターンで画面遷移時に引き継がれる。

### 主要データファイル

- `src/data/images.json` — 画像80枚（5特性 × 2方向 × 8枚）のメタデータ（id, src, trait, direction）。画像は `public/images/swipe/` に配置
- `src/data/personalityTypes.ts` — 8タイプの定義（名前・説明・アドバイス・あるある・おすすめ、日英対応）+ `determinePersonalityType()` 判定関数
- `src/types/index.ts` — 全TypeScript型定義（`ImageMeta`, `SwipeResult`, `CheckScores`, `PersonalityType` 等）

### 結果ページの機能

- **ランダム表示:** あるある・おすすめをプールからランダム選出（表示ごとに変化）
- **シェア導線:** 結果は `/result/[type]` をXシェア（OGP展開）。シェアリンク流入者には「自分もやってみる！」CTA → `/?friend={typeId}` でホーム誘導（`personalityTypes` キーでホワイトリスト検証）


### OGP画像

タイプ別の静的OGP画像（1200×630 PNG）を `public/images/ogp/` に配置。Cloudflare Workers では `next/og` が動作しないため、`scripts/gen-ogp.mjs` でローカル生成（詳細は `docs/design/ogp.md`）。

### キャラクター

- **キャラクター:** `public/images/characters/type_{type}.png`。設計は `docs/design/character.md`

### Dev Mode

URLに `?dev=1` を付与すると有効化。結果ページにタイプ切替ドロップダウンが表示される。パラメータは `devParam` 変数パターンで画面遷移時に引き継がれる。

## UI文言ガイドライン

ターゲットは10〜20代の若年層。「やってみたい！」と思える親しみやすさが最優先。

### 日本語

- **口調:** 気楽な友達のタメ口。敬語（〜です/ます/〜してください）は使わない。堅い説明文・学術的な表現はNG
  - OK: `直感でいこ！` / NG: `直感で選んでください`
  - OK: `おつかれ！` / NG: `おつかれさまでした`
- **言い切り（最重要）:** **端的に言い切る**。語尾の「だよ／だよね／よ／ね／〜かな／〜ちゃう／〜かも／〜からね／〜だったりしない？」は基本カット → 言い切り（。）か体言止めでズバッと。軟弱・回りくどい・ヘッジ表現はNG（なよなよさせない）
  - OK: `その好奇心がキミの原動力。` / NG: `好奇心がキミの原動力だよね`
  - OK: `決めたらやり切る。計画して、コツコツ続ける力。` / NG: `コツコツ頑張れるかのスコアだよ`
- **短く・パンチ・直感的:** 1文を短く。「才能」→「武器」のようにズバッと刺さる言葉を選ぶ。回りくどさを削る
  - OK: `自由な発想は、キミだけの武器。` / NG: `その自由な発想は、キミにしかない才能だよ`
- **ひらがな多め:** 漢字を使いすぎない。柔らかい印象のためにひらがなを優先する
  - OK: `今はちがう` / NG: `当てはまらない`
- **記号・感嘆符:** 「！」「？」を活かしてテンポよく。キミ呼びは維持
  - OK: `タイプ判定！` / NG: `タイプ判定`
  - OK: `Big Five（OCEAN）ってなに？` / NG: `Big Five（OCEAN）理論とは`

### 英語

- **口調:** カジュアル・フレンドリー。SNS投稿のようなテンション
  - OK: `Go with your gut!` / NG: `Please select intuitively`
  - OK: `That's me!` / NG: `This matches my personality`
  - OK: `Your swipes do the rest` / NG: `Your responses will be analyzed`
- **短くてキャッチー:** 文より句、フレーズ重視
  - OK: `Try again` / NG: `Take the test again`
  - OK: `Getting ready...` / NG: `Please wait while we prepare`

### 共通ルール

- personalityTypes.ts のタイプ説明文（descriptionJa/En, adviceJa/En, scenariosJa/En）も同じトーンを維持
- 専門用語（Big Five, OCEAN）はそのまま使うが、説明は噛み砕く
- neuroticism は「神経症的傾向」ではなく「繊細性」、英語も "Sensitivity" と表記

## デザイン

When building, restyling, auditing, or reviewing a screen, follow the design-discipline skill, and speak to me in Japanese, in the casual form (タメ口), not the polite form (です・ます). This applies to every kind of work in this repository, including the skill's fixed questions.

- 見た目の決定は `.design/declaration.md`（色・書体・余白・角丸・テーマ数の宣言。置き場はスキルの既定）。まだ無いので、次に画面を触るとき `/design-discipline-init` を1回実行して作る（宣言は subject から導かれ、コードの既存値がある場所は宣言の definition sites に書かれる）。以後のセッションはそれを読んで作る
- 画面ができたら `/design-discipline-inspect` で修正箇所の一覧（repair list）を出し、`/design-discipline-fix` で修正する
- init・inspect・fix は、effort を medium にして実行する（xhigh でも、画面全体の直しは同じ物が挙がった）
- スキルの定義は `.claude/skills/design-discipline/`（コマンドは init / review / inspect / fix の4つ）。同じフォルダの `frontend-design` は配色・書体の判断層で、無いと design-discipline が動かないので消さない
- ボタンと入力の欄は、最初の画面から `src/components/` の共通の部品にして使う。画面に、ボタンの様式と `<input>` を直接書かない。字のリンク、閉じる印、ヘッダー、ロゴも同じ（画面ごとに書くと、あとで全部の画面を直す事になる）

## Git ルール

- コミットメッセージに `Co-Authored-By: Claude` を入れない
- コミットメッセージは英語で書く
- ファイル個別指定せず `git add -A` を使う

## コーディング規約

- **ボタン:** すべて `rounded-full`。明示的な指示がない限り border-radius を変更しない。
- **フォント:** Zen Maru Gothic（Google Fonts）をグローバル適用。
- **カラーテーマ:** プライマリUIはシアン→ブルーのグラデーション。各タイプ固有のアクセントカラーは `personalityTypes.ts` で定義。
- **ログ:** `console.log` / `console.error` 等のメッセージはすべて英語で書く（Cloudflare ダッシュボードでの文字化け防止、他ライブラリのログとの統一）。
- **状態管理:** 外部ライブラリ不使用。React hooks + localStorage のみ。
- **ドキュメント:** `docs/` に日本語で格納。構成は `docs/README.md` 参照。`docs/standards.md` の命名規則に従うこと。
- ユーザーとのやり取り、ファイル内容: **日本語**
- ファイル名: **英語**
- **絵文字禁止**（ソースコード・ドキュメント・シェルスクリプト）。ログ表示は `[INFO]` / `[WARN]` / `[ERROR]` 等のテキストラベルで代替
- **判定記号も禁止**（`◎ ○ ● △ ▲ × ✕ ✖ ✗ ✔ ✓ ★ ☆ ⭐`）
  - 表で優劣・可否を示すときは語で書く（`あり / なし`）。列に並ぶ語は全文字が違うものを選ぶ（`対応 / 非対応` は共通文字が多く見分けにくい）
  - 段階評価は `N/5` のように分母を書く
  - 対象外: 掛け算の `×`、矢印、em dash、注釈の `※`、罫線
- **画像生成:** 設計の総論は `docs/design.md`、アセット別は `docs/design/*.md`。プロンプトは `scripts/prompts/` 配下の JSON で一元管理。

## 仮の物

仮の物（仮の絵、仮の値、まだ無い機能の代わりに置いた物）は、置いた時に、この節に1行で書く（何が仮か、どのファイルか）。本物に替えたら、行を消す

- 仮の物そのものを、画面のレビューと採点の対象にしない。仮の物が原因の欠点は、そう書いて採点から外す（仮の物を直しても、本物に替えた時に決め直しになる）
- 仮の物から決まる値と部品を、作り込まない

## ドキュメント体制（SoT）

1つの情報は1か所だけに書く。ほかの場所からは、ファイル名で指す

| 情報 | 持つ場所 |
|---|---|
| コアバリュー、世界観 | [docs/concept.md](docs/concept.md) |
| 何を作るか（機能、画面） | [docs/spec.md](docs/spec.md) |
| アセットの設計（総論） | [docs/design.md](docs/design.md) |
| アセットごとの設計 | `docs/design/`（一覧は docs/README.md） |
| デプロイ、ドメイン取得の手順 | [docs/deploy.md](docs/deploy.md) |
| SEO の設計 | [docs/seo.md](docs/seo.md) |
| 命名規則、決まりの書き方、文書の文体 | [docs/standards.md](docs/standards.md) |
| セキュリティ対策 | [docs/security.md](docs/security.md) |
| 画面の文言の採点基準 | [docs/copy.md](docs/copy.md) |
| 写真と動画の形式・大きさ・読み込み方 | [docs/media.md](docs/media.md) |
| D1 の索引と SQL の決まり（D1 を使う製品だけが読む） | [docs/d1.md](docs/d1.md) |
| Google のサインインの設定の決まり（Google のサインインを使う製品だけが読む） | [docs/google-signin.md](docs/google-signin.md) |
| 見た目の決定（色、書体、余白、角丸、テーマ数） | `.design/declaration.md`（`/design-discipline-init` が作る。テンプレートには無い） |
| デモ動画、スクリーンショットの生成手順 | [docs/launch/assets.md](docs/launch/assets.md) |
| コマンド、構成、守る決まり | この CLAUDE.md |
| docs/ の文書の一覧 | [docs/README.md](docs/README.md) |

- 文書（docs/ の文書、CLAUDE.md、README.md、`.claude/` の文書）を書く・直すときは、docs/standards.md の「文書の文体」に従う。文書の書き方の決まりを足すときは、その節に足す
- 文書に書くファイルは、このリポの中のパスで指す（ほかのリポのパスは、このリポだけを開いた人と Claude には開けない）。このリポに無い文書に触れるときは、「このリポに置かない」とだけ書く

## 共通ルールを読む場面

次の文書は、セッションの開始時には読み込まれない。表の場面になったら、作業の前に読む。共通ルールの文書を足す・消すときは、この表と「ドキュメント体制（SoT）」の表を一緒に直す

| 場面 | 読む文書 |
|---|---|
| 文書（md）を書く・直す。守る決まりを足す。ファイルかフォルダに名前を付ける | docs/standards.md |
| 画面に出す文言を書く・直す | docs/copy.md |
| 写真か動画を画面に足す | docs/media.md |
| 外部のリソース（スクリプト、API、CDN、フォント、画像）を足す。デプロイの前 | docs/security.md |
| D1 の表の定義（`migrations/`）か SQL を足す・変える | docs/d1.md（足したあとの確かめ方も、この文書にある） |
| Google のサインインを足す。Google の側の設定（プロジェクト、同意画面、クライアント）を作る・変える | docs/google-signin.md |

次の2つは docs/security.md の決まりで、コードを書くたびに関係するので、ここにも書く

- 外部リンクには `rel="noopener noreferrer"` を付ける。`window.open` は第3引数に `noopener,noreferrer` を渡す
- 認証トークンなどの機密データを localStorage に保存しない

## 仕様の扱い

- 最初に `docs/spec.md` を読む。詳細は、spec.md と [docs/README.md](docs/README.md) からリンクで進む
- 実装の前に、その機能に関わる docs/ のファイルを読む
- 画面に出す固定文は、仕様の文を一字一句そのまま使う。文言を新しく書く・直すときは、docs/copy.md で採点してから見せる
- 写真か動画を `public/` に足すときは、docs/media.md の決まりで載せる。足したら `node scripts/check-media.mjs` を実行する。この検査は `npm run lint` に入れていない（`public/` に前からある PNG・JPEG・GIF で止まるため）。前からあるファイルの指摘は、足したファイルの指摘と分けて読む
- コードが仕様と食い違っていたら、コードを仕様に合わせる
- 仕様を変えるときは、変える前に案をユーザーに見せる。同意を得たら、docs/ を先に直してからコードを直す
