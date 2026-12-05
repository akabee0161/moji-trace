# もじなぞり Handover

## 進捗
作業: 幼児向け知育ゲーム
工程:
1. 共通素材を作る（forge のコピー・21 種類の絵・声・鳴き声・copy-assets.sh）（完了）
2. なまえタッチを作って公開する（完了）
3. ひな形を作り、残りの 8 本を作って公開する ← 今ここ
段階: 実装（8 本中 7 本）
次にやること:
- 8 本目 `draw-and-move`（うごくおえかき・ぬりえ）の小さな計画を、ankardo で書く（このゲームの作業は終わり）

## 今の状態

- 公開済み: 本番 https://ankardo.com/play/moji-trace/（PR #1・#2 をマージし、deploy 成功。依頼者が動作を確認済み）。develop のプレビューも動作確認済み
- ankardo のカタログ登録は済み（ankardo PR #56）。personal-work-hub のリンク集は PR #17
- 遊び: 絵の名前の最初のひらがな 16 種類を、書き順どおりに 1 画ずつなぞる。1 回 5 問。判定は `src/game/judge.ts`。数値と、見送った 2 点（往復・直線の近道）は CLAUDE.md の「判定の数値」
- 書き始めの丸は半径 6.5（`src/game/game.ts` の `MARK_RADIUS`。依頼者が見本 3 案から選んだ）
- 筆順データは KanjiVG（CC BY-SA 3.0）を折れ線にしたもの。このリポジトリだけに置く（`src/game/strokes.json`、取り込みは `scripts/build-strokes.mjs`）
- 素材（`public/chiiku/`）は、ankardo の `scripts/copy-assets.sh chiiku . --no-cry` で入れたコピー。手で直さない
- ひな形・共通部分の課題は ankardo の ISSUES.md（5〜15）に残してある。このゲームでは直さない
