// 筆順データ（src/game/strokes.json）。KanjiVG（CC BY-SA 3.0）を折れ線にしたもの。ゲームのリポジトリだけに置く。

/** KanjiVG の枠（0〜BOX）の座標 */
export type Point = { x: number; y: number };
/** 折れ線。書き順の 1 画 */
export type Stroke = { points: Point[] };
/** id は KanjiVG の id（例 'kvg:03044'） */
export type KanaStrokes = { id: string; strokes: Stroke[] };
export type StrokeData = {
  source: { commit: string; license: string };
  /** キーは 1 字（'い'） */
  kana: Record<string, KanaStrokes>;
};

export const BOX = 109;

function fail(where: string, why: string): never {
  throw new Error(`strokes.json: ${where}: ${why}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown, where: string): string {
  if (typeof value !== 'string' || value === '') {
    fail(where, `空でない文字列でない（${JSON.stringify(value)}）`);
  }
  return value;
}

function parsePoint(value: unknown, where: string): Point {
  if (!isRecord(value)) {
    fail(where, '{ x, y } のオブジェクトでない');
  }
  const { x, y } = value;
  for (const [name, n] of [
    ['x', x],
    ['y', y],
  ] as const) {
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > BOX) {
      fail(`${where}.${name}`, `0〜${BOX} の数でない（${JSON.stringify(n)}）`);
    }
  }
  return { x: x as number, y: y as number };
}

/** 形が違えば、どの項目が違うかを示す Error を投げる。 */
export function parseStrokes(data: unknown): StrokeData {
  if (!isRecord(data)) {
    fail('(全体)', 'オブジェクトでない');
  }
  const rawSource = data.source;
  if (!isRecord(rawSource)) {
    fail('source', 'オブジェクトでない');
  }
  const source = {
    commit: nonEmptyString(rawSource.commit, 'source.commit'),
    license: nonEmptyString(rawSource.license, 'source.license'),
  };
  if (!isRecord(data.kana)) {
    fail('kana', 'オブジェクトでない');
  }
  const kana: Record<string, KanaStrokes> = {};
  for (const [char, raw] of Object.entries(data.kana)) {
    const where = `kana.${char}`;
    if ([...char].length !== 1 || char.normalize('NFC') !== char) {
      fail(where, 'キーが、合成された 1 文字（NFC）でない');
    }
    if (!isRecord(raw)) {
      fail(where, 'オブジェクトでない');
    }
    const id = nonEmptyString(raw.id, `${where}.id`);
    if (!Array.isArray(raw.strokes) || raw.strokes.length === 0) {
      fail(`${where}.strokes`, '空でない配列でない');
    }
    const strokes = raw.strokes.map((rawStroke: unknown, i: number): Stroke => {
      const strokeWhere = `${where}.strokes[${i}]`;
      if (!isRecord(rawStroke) || !Array.isArray(rawStroke.points) || rawStroke.points.length < 2) {
        fail(`${strokeWhere}.points`, '2 点以上の配列でない');
      }
      return {
        points: rawStroke.points.map((p: unknown, j: number) =>
          parsePoint(p, `${strokeWhere}.points[${j}]`),
        ),
      };
    });
    kana[char] = { id, strokes };
  }
  return { source, kana };
}

/** 折れ線の長さ（KanjiVG の枠の単位） */
export function strokeLength(stroke: Stroke): number {
  let total = 0;
  for (let i = 1; i < stroke.points.length; i++) {
    const a = stroke.points[i - 1] as Point;
    const b = stroke.points[i] as Point;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}
