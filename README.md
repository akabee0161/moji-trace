# もじなぞり

2 歳向けの知育ゲーム。字が読めなくても遊べる。

公開先: https://ankardo.com/play/moji-trace/

## 作り方

- Vite + TypeScript + Vitest + Biome。`base` は `/play/moji-trace/`、ビルドの出力は `out/play/moji-trace/`
- `src/common/`: 知育ゲームで共通の部分（素材の一覧・音・長押し・タイトル画面・「？」・⏏・はねる動き）。ankardo の `templates/chiiku-game/` の写し（写した元は `template.md`）
- `src/game/`: このゲームの遊び
- `public/chiiku/`: 共通素材（絵・声・一覧・クレジット）。ankardo の `shared-assets/chiiku/` のコピーで、手で直さない。コピーし直すには ankardo のフォルダで `./scripts/copy-assets.sh chiiku <このリポジトリのパス> [--no-cry]`（鳴き声 `cry/` を使わないゲームは `--no-cry`）。コピー元は `chiiku-assets.md`

```sh
npx npm@10 ci   # ロックファイルは CI と同じ npm 10 で作る。`npm install` は使わない（手元の npm が違うとロックが壊れ、deploy が止まる。依存を足すときは CLAUDE.md の手順）
npm run dev     # 開発サーバ（素材を入れてから）
npm test        # Vitest
npm run lint    # Biome
npm run build   # tsc → vite build（out/ に出る）
```

## 筆順データ

`src/game/strokes.json` は、KanjiVG（CC BY-SA 3.0。コミット `9b39713b8901dbd8ac7fc69d27935168e3e44553`）の 16 字を、折れ線に変えたもの（`id`・コミット・ライセンスを書いてある）。**共通素材（ankardo の `shared-assets/chiiku/`）には入れない**。作り直すときは、SVG を 1 つずつ `gh api` で取り（ネットワークを使うのはここだけ）、フォルダに置いてから変換する。

```sh
mkdir kvg   # このリポジトリの外に作る
# 16 字: 03044 03046 0304d 03059 0305e 03061 03066 03068 0306a 0306b 0306d 03070 03071 03075 03076 0308a
gh api -H "Accept: application/vnd.github.raw" \
  "repos/KanjiVG/kanjivg/contents/kanji/03044.svg?ref=9b39713b8901dbd8ac7fc69d27935168e3e44553" > kvg/03044.svg
node scripts/build-strokes.mjs kvg 9b39713b8901dbd8ac7fc69d27935168e3e44553   # src/game/strokes.json を書く
```

パスは M と c（相対の 3 次ベジェ）だけを読む。ほかのコマンドが出たら、字と画を示して止まる。字を足すときは `items.json` の `kana` の最初の 1 字から決める。

## クレジット

- 声: VOICEVOX:ずんだもん（タイトル画面の下に出す）
- 素材の出典と条件は `public/chiiku/CREDITS.md`
