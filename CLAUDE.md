# CLAUDE.md

もじなぞり（moji-trace）で作業する際の指針。

作り方の詳しい説明と注意は `docs/development.md`。

## ブランチとプレビュー

- 機能ブランチから `develop` への PR を最初に作る。`develop` にマージすると、Cloudflare Access の受付の後ろに確認用のプレビューが固定の URL に自動で上がる（`.github/workflows/preview.yml`）
- 本番に出すときは、`develop` から `main` への PR をマージする（`deploy.yml` が本番に出す）
- `develop` と `main` へは、直接 push しない。マージは依頼者が行う。**例外は 1 つだけ**: 開いている `develop` → `main` の PR についたレビューの指摘に対応するときは、その PR のブランチである `develop` へ直接 push してよい（新しい PR は作らない。マージはしない）。機能の追加や、指摘以外の直しは、これまでどおり機能ブランチから `develop` への PR にする。`develop` へ push すると、確認用のプレビューが上がり直す
- `preview.yml` は `develop` への push と、`develop` を選んだ手動実行（`workflow_dispatch`）だけで動き、`wrangler deploy` は書かない。ankardo の `.claude/skills/new-game/preview.yml` の写しで、`wrangler.toml` の `preview_urls = true` は確認用プレビューのためである（本番の `workers.dev` は開かない）
- `develop` ができるまでの最初の PR（ゲームの公開そのもの）だけは `main` に向ける
- `production` environment に保護ルール（必須レビュアー）は設けていない（依頼者の判断）。`main` へのマージが、承認の待ちなしに、そのまま本番に出る。マージする前に、プレビューで確かめる
- `package-lock.json` は、CI と同じ npm（Node 22 の npm 10）で、`node_modules` の無い場所で作る（`npx npm@10 install --package-lock-only`）。手元の npm が違うと、`npm ci` が止まって本番デプロイが失敗する。出す前に `npx npm@10 ci` が通ることと、全パッケージに `integrity` があることを確かめる。詳しくは ankardo の `.claude/skills/new-game/SKILL.md`

## 共通部分（src/common/）とゲームの部分

- `src/common/`（素材の一覧の読み込み・音・長押し・タイトル画面・「？」・⏏・はねる動き・共通の見た目）は、知育ゲームで共通の部分。**このゲームだけの決まりを入れない**。このゲームの遊びは `src/game/` に書く
- `src/common/` は ankardo のひな形 `templates/chiiku-game/` の写しで、写した元は `template.md`。共通部分を直したら、ほかのゲームにも要るかを考え、要るなら ankardo のひな形にも同じ直しを入れる（PR を分ける）。要らないなら `src/game/` に置く

- 問題を出すゲームは、`src/common/` の区切りを使う。`ROUND_SIZE`（5 問）・`createProgressDots(total)`（正解した数を見せる点。点数ではない）・`showRoundEnd`（つづける／やめる。どちらも通常のタップ）
- 正解は `playCorrect(audio, 声の URL)`（音 → 声の順。`true` が返ったときだけ次へ進む。`false` は ⏏ などで切られた印）、間違いは `playWrong(audio)`。揺れは `createBouncer('wiggle', WIGGLE_MS)`。素材の URL は `assetUrl('voice/…')`

## 守ること（知育ゲームの決まり）

- 字が読めない子どもが遊ぶ。指示は声、ボタンは絵だけ。字を出すのは、親のための題・クレジット・「？」の説明だけ
- 時間制限・ゲームオーバー・点数を付けない。記録はサーバーにも端末にも残さない（`localStorage` も使わない）
- 最初に大きな「はじめる」ボタンを押してもらう。その**タッチの中で**（`await` の前に）`audio.unlock()` を呼ぶ。そうしないと iOS Safari は音を出さない（`showTitle` の `unlock` がそれを行う）
- 消音スイッチは無視しない（利用者の意思）。鳴らないときは、「？」で保護者に消音ボタンと音量を確かめてもらう。`audio.ts` の `unlock()` の決まりを変えない
- ゲームを終えるボタン（⏏）は長押し 1.5 秒で、タイトル画面に戻る（子どもが間違えて出ないように）。`createExitButton` を使う
- 触れて選ぶ絵・ボタンは `attachActivate(el, 処理)`（`src/common/activate.ts`）で受ける。触れた瞬間（pointerdown）・Enter／スペース・click だけの起動（スクリーンリーダーなど）のすべてに応え、同じ操作の click で 2 度呼ばない。自分で `pointerdown` と `keydown` を書かない
- タイトル画面の「はじめる」だけは `attachActivate` を使わず、`pointerup` と `click` の早い方で始める。iOS Safari は、触れた瞬間（`pointerdown`）では音の解禁を許さず、指を離したときから許すため。この順序（`started` の確認 → `unlock` → `onStart`、すべて同期）を変えない
- 押している間にボタンが外れたら、⏏ の長押しはその押下を取り消す（区切りの画面などの後に、同じボタンが戻っても終えない）
- 同じ絵を続けて叩いたら前の声を止めて最初から鳴らし、別の絵を叩いたら前の声を止める
- 素材は ankardo の `shared-assets/chiiku/` が正で、`public/chiiku/` はそのコピー。**手で直さない**。直すときは ankardo の素材を直し、`ankardo/scripts/copy-assets.sh chiiku . [--no-cry]` でコピーし直す（コピー元の commit は `chiiku-assets.md`）。鳴き声（`cry/`）を使わないゲームは `--no-cry` を付ける（CC BY-SA の録音を配らず、画面のクレジットも VOICEVOX の 1 行だけで済む）。クレジットは `public/chiiku/CREDITS.md`
- 種類は 21（たべもの 5）、種類キーは `sea`（みずのいきもの。金魚を含むため）。素材の一覧（`items.json`）を正とし、ゲーム側に一覧を書き写さない

## このゲームの遊びの決まり

- 絵を 1 つ出し、名前の最初の 1 字（`items.json` の `kana` の最初の 1 字。16 種類）を、お手本の薄い字の上から、書き順どおり 1 画ずつ、指でなぞる。字の一覧はゲームに書き写さず、`items.json` から作る。`kana` は NFC の 1 文字（ぱ = U+3071）。結合文字（NFD）が入っていたら、どの項目かを示して止める
- 1 回 5 問（`ROUND_SIZE`）。**1 回の 5 問は字が重ならない**ように選ぶ。同じ字の絵が複数ある（い・と・に）ときは、その中から 1 つ。5 問のあとは `showRoundEnd`
- 1 問: 絵が左、右になぞる字の枠（正方形）。お手本は灰色の薄い線。**今なぞる画だけ**、書き始めの印（丸。半径 6.5。依頼者が見本から選んだ。丸は押す所ではなく、始点の許す範囲は判定の START_RADIUS）と矢印と書き順の番号を付ける。声は「なぞってね」（`voice/trace.wav`）を問題が出るたびに 1 回（🔊 で聞き直せる）
- なぞる: 今の画だけを判定し、ほかの画に触れても何も起きない。画面の別の場所の指（2 本目）は無視する。枠の外から指を始めても、枠の中に入ったら跡を取る（`setPointerCapture`）。離したときに判定する
- 外れても、不正解の音は鳴らさない。跡がすっと消えて、書き始めの印が揺れる。何度でもやり直せる。**ヒント・飛ばすボタンは入れない**
- 正解（全部の画をなぞれた）: 字が濃い色になってはね、正解の音 → 字の読み上げ（`voice/kana-<コードポイント 16 進>.wav`。い は `kana-3044`）→ 絵がはねて名前（`voice/<id>.wav`）→ 少し待って次の問題。点は 1 つ灯る。読み上げ・名前を二重に鳴らさない。⏏ で終えたら、声の途中でも待ちの間でも、次の問題へ進まない
- 判定は画面に依らない関数 `judgeStroke`（`src/game/judge.ts`）。数値は下の「判定の数値」に書く

### 筆順データ（KanjiVG）

- `src/game/strokes.json` は、KanjiVG（コミット `9b39713b8901dbd8ac7fc69d27935168e3e44553`）の 16 字を、折れ線に変換したもの。KanjiVG は CC BY-SA 3.0（帰属表示と、改変したものを同じ条件で配ること）
- **筆順データは、ankardo の共通素材（`shared-assets/chiiku/`）に入れない**。CC BY-SA の加工物を、使わないゲームに配らないため。このゲームのリポジトリだけに置く
- クレジットは 3 行（`VOICEVOX:ずんだもん`・`筆順: KanjiVG（CC BY-SA 3.0）`・詳細ページ `public/credits.html` へのリンク）。鳴き声は使わない（`copy-assets.sh chiiku . --no-cry`）
- 取り込みは `scripts/build-strokes.mjs`（スクリプトはネットワークを使わない。16 字の SVG は `gh api` で取る。手順は `docs/strokes.md`）

### 判定の数値

`src/game/judge.ts` の `judgeStroke(trace, stroke)`。座標は KanjiVG の枠（0〜109）にそろえる。**今の画だけ**を、次の順で見る。数値は `src/game/judge.test.ts`（16 字・48 画すべてを、お手本の点を ±5 ずらし、何点か飛ばして、10 回ずつなぞった跡が通る。25 ずれ・逆向き・半分・始めが遠い・1 点が通らない）で確かめてある。

| 順 | 見ること | 理由（`reason`） | 数値 |
|---|---|---|---|
| 1 | 点の数（長い画は 2 点以上。短い画は 1 点でよい） | `tooFew` | |
| 2 | 跡のどの点も、お手本の線から近い（点の間は 2 単位ごとに補って見る。曲がった画の端と端を結んだ線を通さない） | `off` | `TOLERANCE` = 14 |
| 3 | 向きが逆でない（跡の終わりが、始めよりお手本の線の先にある。弧の長さで比べる） | `reverse` | |
| 4 | 始めの点が、お手本の始まりの近く | `start` | `START_RADIUS` = 16 |
| 5 | お手本の線の長さの 7 割以上を辿っている | `short` | `COVER` = 0.7 |

- **短い画**（濁点: 長さ 11.6。半濁点の円: 約 30 で、始まりと終わりが近い小さな閉じた画）は、2 と 4 と「終わりが始まりから 24 以内」だけを見る。長さ 24 未満（`SHORT_STROKE`）に、小さな閉じた画を足してある（`isShortStroke`）。半濁点の円は、円をなぞっても、ちょんと触れても通る
- 向きを端点の距離でなく弧の長さで比べるのは、鉤のように戻る画（う の 2 画目など）で、前半だけの跡が「逆」に見えたため
- 枠の外（絵の上など）から始めた指は、枠の中へ入った点から跡を取る。枠の中に一度も入らなかった指は、何も起こさない
- ゆるめの設計として、次の 2 つは通す（レビューの指摘に、コードで確かめて見送った）。(1) 画を最後まで辿ってから始めに戻る往復: 先に正しい向きで辿ってあり、位置だけで見分けると、鉤の形の画（う の 1 画目など）の正しい跡まで外れる。(2) 偏差が `TOLERANCE`（14）に収まる曲がり（す の 2 画目は最大 9.1）を、始点と終点を結ぶ直線でなぞること。偏差が 14 を超える曲がり（う の 2 画目など）は外れる
- 外れても、不正解の音は鳴らさず、跡が消えて印が揺れる。何度でもやり直せる
- 値を変えるときは、`judge.test.ts` の定数のテストと、`CLAUDE.md` のこの表を一緒に直す

## 確認

```sh
npx vitest run && npx biome check . && npm run build
```
