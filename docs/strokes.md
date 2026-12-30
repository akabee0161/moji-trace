# 筆順データ

筆順データの中身と、作り直し方。紹介は [README](../README.md) にある。

`src/game/strokes.json` は、KanjiVG（CC BY-SA 3.0。コミット `9b39713b8901dbd8ac7fc69d27935168e3e44553`）の 16 字を、折れ線に変えたもの（`id`・コミット・ライセンスを書いてある）。**共通素材（ankardo の `shared-assets/chiiku/`）には入れない**。作り直すときは、SVG を 1 つずつ `gh api` で取り（ネットワークを使うのはここだけ）、フォルダに置いてから変換する。

```sh
mkdir kvg   # このリポジトリの外に作る
# 16 字: 03044 03046 0304d 03059 0305e 03061 03066 03068 0306a 0306b 0306d 03070 03071 03075 03076 0308a
gh api -H "Accept: application/vnd.github.raw" \
  "repos/KanjiVG/kanjivg/contents/kanji/03044.svg?ref=9b39713b8901dbd8ac7fc69d27935168e3e44553" > kvg/03044.svg
node scripts/build-strokes.mjs kvg 9b39713b8901dbd8ac7fc69d27935168e3e44553   # src/game/strokes.json を書く
```

パスは M と c（相対の 3 次ベジェ）だけを読む。ほかのコマンドが出たら、字と画を示して止まる。字を足すときは `items.json` の `kana` の最初の 1 字から決める。
