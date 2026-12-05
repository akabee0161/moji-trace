import { describe, expect, it } from 'vitest';
import { COVER, SHORT_STROKE, START_RADIUS, TOLERANCE, isShortStroke, judgeStroke } from './judge';
import type { Point, Stroke } from './strokes';
import { parseStrokes, strokeLength } from './strokes';
import data from './strokes.json';

const strokes = parseStrokes(data);
const all: { char: string; index: number; stroke: Stroke }[] = Object.entries(strokes.kana).flatMap(
  ([char, kana]) => kana.strokes.map((stroke, index) => ({ char, index, stroke })),
);
const longStrokes = all.filter(({ stroke }) => !isShortStroke(stroke));
const shortStrokes = all.filter(({ stroke }) => isShortStroke(stroke));

/** 種から決まる乱数（テストを毎回同じにする） */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 指のイベントに見立てて、お手本の点を間引き（何点か飛ばす）、±amp だけずらす。始めと終わりは必ず入れる */
function handwritten(stroke: Stroke, random: () => number, amp = 5, skip = 3): Point[] {
  const pts = stroke.points;
  const out: Point[] = [];
  for (let i = 0; i < pts.length; i += skip) {
    const p = pts[i] as Point;
    out.push({ x: p.x + (random() * 2 - 1) * amp, y: p.y + (random() * 2 - 1) * amp });
  }
  const last = pts.at(-1) as Point;
  out.push({ x: last.x + (random() * 2 - 1) * amp, y: last.y + (random() * 2 - 1) * amp });
  return out;
}

const label = (c: { char: string; index: number }) => `${c.char} の ${c.index + 1} 画目`;

describe('constants', () => {
  it('are the numbers decided for the strokes of the 16 kana', () => {
    expect([START_RADIUS, TOLERANCE, COVER, SHORT_STROKE]).toEqual([16, 14, 0.7, 24]);
  });

  it('treats the dakuten and the handakuten as short strokes and every other stroke as long', () => {
    const names = shortStrokes.map(label).sort();
    expect(names).toEqual(
      [
        'ぱ の 4 画目',
        'ば の 4 画目',
        'ば の 5 画目',
        'ぞ の 2 画目',
        'ぞ の 3 画目',
        'ぶ の 5 画目',
        'ぶ の 6 画目',
      ].sort(),
    );
  });
});

describe('judgeStroke accepts', () => {
  it('a shaky trace of every stroke of every kana (±5 units, 10 times each)', () => {
    const random = rng(1);
    for (const c of all) {
      for (let n = 0; n < 10; n++) {
        const result = judgeStroke(handwritten(c.stroke, random), c.stroke);
        expect(result, `${label(c)} ${n} 回目`).toEqual({ ok: true });
      }
    }
  });

  it('a trace started a little before the start and ending a little short', () => {
    for (const c of longStrokes) {
      const pts = c.stroke.points;
      const first = pts[0] as Point;
      const second = pts[Math.min(4, pts.length - 1)] as Point;
      const d = Math.hypot(second.x - first.x, second.y - first.y) || 1;
      const before = {
        x: first.x - ((second.x - first.x) / d) * 8,
        y: first.y - ((second.y - first.y) / d) * 8,
      };
      const cut = pts.slice(0, Math.floor(pts.length * 0.9));
      expect(judgeStroke([before, ...cut], c.stroke), label(c)).toEqual({ ok: true });
    }
  });

  it('a trace that goes all the way along the stroke and then comes back to the start', () => {
    // 先に正しい向きで最後まで辿ってある。位置だけで往復を見分けると、鉤の形の画の正しい跡まで外れるので、通す
    for (const c of longStrokes) {
      const there = c.stroke.points;
      const trace = [...there, ...[...there].reverse()];
      expect(judgeStroke(trace, c.stroke), label(c)).toEqual({ ok: true });
    }
  });

  it('a small tap near the dakuten and the handakuten', () => {
    expect(shortStrokes.length).toBe(7);
    for (const c of shortStrokes) {
      const start = c.stroke.points[0] as Point;
      expect(
        judgeStroke([{ x: start.x + 6, y: start.y - 5 }], c.stroke),
        `${label(c)} 1 点`,
      ).toEqual({ ok: true });
      const tap = [
        { x: start.x + 3, y: start.y + 4 },
        { x: start.x + 3, y: start.y + 4 },
      ];
      expect(judgeStroke(tap, c.stroke), `${label(c)} 2 点`).toEqual({ ok: true });
    }
  });

  it('the circle of the handakuten drawn all the way round', () => {
    const circle = strokes.kana.ぱ?.strokes[3] as Stroke;
    expect(judgeStroke(circle.points, circle)).toEqual({ ok: true });
    expect(judgeStroke([...circle.points].reverse(), circle)).toEqual({ ok: true });
  });
});

describe('judgeStroke rejects', () => {
  it('a trace shifted 25 units away (off)', () => {
    for (const c of longStrokes) {
      for (const [dx, dy] of [
        [25, 0],
        [-25, 0],
        [0, 25],
        [0, -25],
      ] as const) {
        const shifted = c.stroke.points.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        expect(judgeStroke(shifted, c.stroke), `${label(c)} ${dx},${dy}`).toEqual({
          ok: false,
          reason: 'off',
        });
      }
    }
  });

  it('a straight line from the start to the end of a curved stroke (off)', () => {
    const stroke = strokes.kana.う?.strokes[1] as Stroke;
    const line = [stroke.points[0] as Point, stroke.points.at(-1) as Point];
    expect(judgeStroke(line, stroke)).toEqual({ ok: false, reason: 'off' });
  });

  it('a reversed trace (reverse)', () => {
    for (const c of longStrokes) {
      const reversed = [...c.stroke.points].reverse();
      expect(judgeStroke(reversed, c.stroke), label(c)).toEqual({ ok: false, reason: 'reverse' });
    }
  });

  it('a trace that covers only half (short)', () => {
    for (const c of longStrokes) {
      const half = c.stroke.points.slice(0, Math.floor(c.stroke.points.length / 2));
      expect(judgeStroke(half, c.stroke), label(c)).toEqual({ ok: false, reason: 'short' });
    }
  });

  it('a trace that starts far from the start (start)', () => {
    let checked = 0;
    for (const c of longStrokes) {
      const pts = c.stroke.points;
      const tail = pts.slice(Math.floor(pts.length * 0.4));
      const start = pts[0] as Point;
      const tailStart = tail[0] as Point;
      if (Math.hypot(tailStart.x - start.x, tailStart.y - start.y) <= START_RADIUS + 1) {
        continue; // 曲がって、始めの近くに戻ってくる画は、この作り方では「遠い」にならない
      }
      checked++;
      expect(judgeStroke(tail, c.stroke), label(c)).toEqual({ ok: false, reason: 'start' });
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('a single point, and a tap that stays in one place, on a long stroke', () => {
    for (const c of longStrokes) {
      const start = c.stroke.points[0] as Point;
      expect(judgeStroke([start], c.stroke), label(c)).toEqual({ ok: false, reason: 'tooFew' });
      expect(judgeStroke([], c.stroke), label(c)).toEqual({ ok: false, reason: 'tooFew' });
      expect(judgeStroke([start, start], c.stroke), label(c)).toEqual({
        ok: false,
        reason: 'short',
      });
    }
  });

  it('a tap far from a dakuten (start or off) and a drag that wanders away from it', () => {
    const dakuten = strokes.kana.ぞ?.strokes[1] as Stroke;
    const start = dakuten.points[0] as Point;
    expect(judgeStroke([{ x: start.x + 40, y: start.y }], dakuten).ok).toBe(false);
    const wander = [start, { x: start.x + 30, y: start.y + 30 }];
    expect(judgeStroke(wander, dakuten).ok).toBe(false);
    expect(judgeStroke([], dakuten)).toEqual({ ok: false, reason: 'tooFew' });
  });
});

describe('isShortStroke', () => {
  it('uses the length for an open stroke and also catches the small closed circle', () => {
    expect(
      isShortStroke({
        points: [
          { x: 0, y: 0 },
          { x: SHORT_STROKE - 1, y: 0 },
        ],
      }),
    ).toBe(true);
    expect(
      isShortStroke({
        points: [
          { x: 0, y: 0 },
          { x: SHORT_STROKE + 1, y: 0 },
        ],
      }),
    ).toBe(false);
    const circle = strokes.kana.ぱ?.strokes[3] as Stroke;
    expect(strokeLength(circle)).toBeGreaterThan(SHORT_STROKE); // 計画の見込みより長い
    expect(isShortStroke(circle)).toBe(true);
  });
});
