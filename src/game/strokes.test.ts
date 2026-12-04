import { describe, expect, it } from 'vitest';
import { BOX, parseStrokes, strokeLength } from './strokes';
import data from './strokes.json';

// KanjiVG の画数（下調べ 2026-12-04）
const STROKE_COUNTS: Record<string, number> = {
  て: 1,
  い: 2,
  う: 2,
  す: 2,
  ち: 2,
  と: 2,
  ね: 2,
  り: 2,
  に: 3,
  ぞ: 3,
  き: 4,
  な: 4,
  ふ: 4,
  ぱ: 4,
  ば: 5,
  ぶ: 6,
};

describe('parseStrokes', () => {
  it('parses the real strokes.json', () => {
    const parsed = parseStrokes(data);
    expect(Object.keys(parsed.kana).sort()).toEqual(Object.keys(STROKE_COUNTS).sort());
    for (const [char, count] of Object.entries(STROKE_COUNTS)) {
      expect(parsed.kana[char]?.strokes, char).toHaveLength(count);
    }
    expect(parsed.kana.い?.id).toBe('kvg:03044');
    expect(parsed.source.commit).toBe('9b39713b8901dbd8ac7fc69d27935168e3e44553');
    expect(parsed.source.license).toBe('CC BY-SA 3.0');
  });

  it('has every point inside the 0 to 109 box and no gap of more than 2 units', () => {
    const parsed = parseStrokes(data);
    for (const [char, kana] of Object.entries(parsed.kana)) {
      for (const stroke of kana.strokes) {
        for (const p of stroke.points) {
          expect(p.x, char).toBeGreaterThanOrEqual(0);
          expect(p.x, char).toBeLessThanOrEqual(BOX);
          expect(p.y, char).toBeGreaterThanOrEqual(0);
          expect(p.y, char).toBeLessThanOrEqual(BOX);
        }
        stroke.points.slice(1).forEach((p, i) => {
          const q = stroke.points[i] as { x: number; y: number };
          expect(Math.hypot(p.x - q.x, p.y - q.y), char).toBeLessThanOrEqual(2);
        });
      }
    }
  });

  it('keeps the dakuten as 2 short strokes and the handakuten as 1 closed stroke', () => {
    const parsed = parseStrokes(data);
    const length = (char: string, i: number) =>
      strokeLength(parsed.kana[char]?.strokes[i] ?? { points: [] });
    expect(length('ば', 3)).toBeLessThan(24);
    expect(length('ば', 4)).toBeLessThan(24);
    expect(length('ぱ', 3)).toBeLessThan(60);
    const circle = parsed.kana.ぱ?.strokes[3]?.points ?? [];
    const first = circle[0] as { x: number; y: number };
    const last = circle.at(-1) as { x: number; y: number };
    expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeLessThan(3);
  });

  const clone = () => JSON.parse(JSON.stringify(data));

  it('rejects a broken file naming the item', () => {
    const broken = clone();
    broken.kana.い.strokes[0].points[3] = { x: 'a', y: 1 };
    expect(() => parseStrokes(broken)).toThrowError('kana.い.strokes[0].points[3]');
  });

  it('rejects a point outside the box naming the item', () => {
    const broken = clone();
    broken.kana.う.strokes[1].points[0] = { x: 120, y: 5 };
    expect(() => parseStrokes(broken)).toThrowError('kana.う.strokes[1].points[0]');
  });

  it('rejects a kana key that is not a single character', () => {
    const broken = clone();
    broken.kana.いう = broken.kana.い;
    expect(() => parseStrokes(broken)).toThrowError('kana.いう');
  });

  it('rejects a stroke with fewer than 2 points', () => {
    const broken = clone();
    broken.kana.い.strokes[0].points = [{ x: 1, y: 1 }];
    expect(() => parseStrokes(broken)).toThrowError('kana.い.strokes[0].points');
  });

  it('rejects a missing source', () => {
    const broken = clone();
    broken.source = undefined;
    expect(() => parseStrokes(broken)).toThrowError('source');
  });
});

describe('strokeLength', () => {
  it('adds up the distance between the points', () => {
    expect(
      strokeLength({
        points: [
          { x: 0, y: 0 },
          { x: 3, y: 4 },
          { x: 3, y: 10 },
        ],
      }),
    ).toBe(11);
  });

  it('is 0 for a stroke with one point', () => {
    expect(strokeLength({ points: [{ x: 5, y: 5 }] })).toBe(0);
  });
});
