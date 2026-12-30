// KanjiVG（CC BY-SA 3.0）の SVG を、折れ線の筆順データ（src/game/strokes.json）に変える。
// ネットワークを使わない。SVG は、先に gh api で取って、フォルダに置いておく（`docs/strokes.md`）。
//
//   node scripts/build-strokes.mjs <SVG のフォルダ> <KanjiVG のコミット> [出力先]
//
// 元の SVG のパスは M（始点）と c（相対の 3 次ベジェ）だけ。ほかのコマンドが出たら、字と画を示して止まる。

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LICENSE = 'CC BY-SA 3.0';
/** 折れ線の隣り合う点の間は、これ以下にする（丸めの誤差を見込んで 2 より小さく） */
const MAX_STEP = 1.9;

const round = (value) => Math.round(value * 100) / 100;

function parsePath(d, where) {
  const commands = [...d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)];
  if (commands.length === 0 || commands[0][1] !== 'M') {
    throw new Error(`${where}: パスが M で始まらない`);
  }
  let start = null;
  let current = null;
  const points = [];
  for (const [index, [, command, rest]] of commands.entries()) {
    const nums = (rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    if (command === 'M' && index === 0) {
      if (nums.length !== 2) {
        throw new Error(`${where}: M の数が 2 個でない（${nums.length} 個）`);
      }
      start = { x: nums[0], y: nums[1] };
      current = start;
      points.push({ x: round(start.x), y: round(start.y) });
    } else if (command === 'c') {
      if (nums.length === 0 || nums.length % 6 !== 0) {
        throw new Error(`${where}: c の数が 6 の倍数でない（${nums.length} 個）`);
      }
      for (let i = 0; i < nums.length; i += 6) {
        const c1 = { x: current.x + nums[i], y: current.y + nums[i + 1] };
        const c2 = { x: current.x + nums[i + 2], y: current.y + nums[i + 3] };
        const end = { x: current.x + nums[i + 4], y: current.y + nums[i + 5] };
        const longest = Math.max(
          Math.hypot(c1.x - current.x, c1.y - current.y),
          Math.hypot(c2.x - c1.x, c2.y - c1.y),
          Math.hypot(end.x - c2.x, end.y - c2.y),
        );
        // 3 次ベジェの速さは、制御点の隣どうしの距離の 3 倍を超えない。だから、隣り合う点の間も超えない
        const steps = Math.max(1, Math.ceil((3 * longest) / MAX_STEP));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          const u = 1 - t;
          const x =
            u ** 3 * current.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * end.x;
          const y =
            u ** 3 * current.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * end.y;
          points.push(
            s === steps ? { x: round(end.x), y: round(end.y) } : { x: round(x), y: round(y) },
          );
        }
        current = end;
      }
    } else {
      throw new Error(`${where}: M と c 以外のコマンド ${command} がある`);
    }
  }
  return points;
}

/** KanjiVG の SVG 1 つ（1 字）を、{ id, char, strokes: [{ points }] } にする。 */
export function convertSvg(svgText) {
  const head = svgText.match(/<g id="kvg:([0-9a-f]+)" kvg:element="([^"]+)"/);
  if (!head) {
    throw new Error('SVG に字の <g id="kvg:…" kvg:element="…"> が無い');
  }
  const [, code, char] = head;
  const paths = [...svgText.matchAll(/<path id="kvg:([0-9a-f]+)-s(\d+)" d="([^"]*)"/g)];
  if (paths.length === 0) {
    throw new Error(`${char}: 画が無い`);
  }
  const strokes = paths.map(([, pathCode, number, d], index) => {
    if (pathCode !== code || Number(number) !== index + 1) {
      throw new Error(
        `${char}: ${index + 1} 番目のパスの id が s${index + 1} でない（kvg:${pathCode}-s${number}）`,
      );
    }
    return { points: parsePath(d, `${char}: ${index + 1} 画目`) };
  });
  return { id: `kvg:${code}`, char, strokes };
}

/** SVG の文字列の一覧から、strokes.json の中身を作る。 */
export function buildStrokeData(svgTexts, commit) {
  const kana = {};
  for (const text of svgTexts) {
    const { id, char, strokes } = convertSvg(text);
    if (char in kana) {
      throw new Error(`${char}: 同じ字の SVG が 2 つある`);
    }
    kana[char] = { id, strokes };
  }
  return { source: { commit, license: LICENSE }, kana };
}

/** 読みやすいように、1 画を 1 行にして書く。 */
export function serialize(data) {
  const chars = Object.entries(data.kana).map(([char, { id, strokes }]) => {
    const lines = strokes.map(
      (stroke) =>
        `      { "points": [${stroke.points.map((p) => `{ "x": ${p.x}, "y": ${p.y} }`).join(', ')}] }`,
    );
    return `    ${JSON.stringify(char)}: {\n      "id": ${JSON.stringify(id)},\n      "strokes": [\n${lines.join(',\n')}\n      ]\n    }`;
  });
  return `{\n  "source": ${JSON.stringify(data.source)},\n  "kana": {\n${chars.join(',\n')}\n  }\n}\n`;
}

function main(argv) {
  const [dir, commit, out = 'src/game/strokes.json'] = argv;
  if (!dir || !commit) {
    console.error(
      '使い方: node scripts/build-strokes.mjs <SVG のフォルダ> <KanjiVG のコミット> [出力先]',
    );
    process.exit(1);
  }
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.svg'))
    .sort();
  const data = buildStrokeData(
    files.map((name) => readFileSync(join(dir, name), 'utf8')),
    commit,
  );
  writeFileSync(out, serialize(data));
  console.log(`${Object.keys(data.kana).length} 字を ${out} に書いた`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
