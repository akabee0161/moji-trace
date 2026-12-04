import { describe, expect, it } from 'vitest';
import { buildStrokeData, convertSvg } from './build-strokes.mjs';

const svg = (body, id = '03044', char = 'い') => `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="109" height="109" viewBox="0 0 109 109">
<g id="kvg:StrokePaths_${id}" style="fill:none;stroke:#000000;">
<g id="kvg:${id}" kvg:element="${char}">
${body}
</g>
</g>
</svg>`;

const gaps = (points) =>
  points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));

describe('convertSvg', () => {
  const sample = svg(
    `<path id="kvg:03044-s1" d="M10,10c0,10,10,20,20,20"/>
<path id="kvg:03044-s2" d="M50,50c5,0,10,0,15,0"/>`,
  );

  it('keeps the start and the end of every stroke and returns them in stroke order', () => {
    const result = convertSvg(sample);
    expect(result.id).toBe('kvg:03044');
    expect(result.char).toBe('い');
    expect(result.strokes).toHaveLength(2);
    const [first, second] = result.strokes.map((s) => s.points);
    expect(first[0]).toEqual({ x: 10, y: 10 });
    expect(first.at(-1)).toEqual({ x: 30, y: 30 });
    expect(second[0]).toEqual({ x: 50, y: 50 });
    expect(second.at(-1)).toEqual({ x: 65, y: 50 });
  });

  it('makes a polyline whose points are at most 2 units apart', () => {
    for (const stroke of convertSvg(sample).strokes) {
      expect(stroke.points.length).toBeGreaterThan(2);
      for (const gap of gaps(stroke.points)) {
        expect(gap).toBeLessThanOrEqual(2);
      }
    }
  });

  it('reads a path with several c segments, each relative to the end of the one before', () => {
    const result = convertSvg(svg('<path id="kvg:03044-s1" d="M0,0c0,0,5,5,10,10 5,5,5,5,5,5"/>'));
    expect(result.strokes[0]?.points.at(-1)).toEqual({ x: 15, y: 15 });
  });

  it('reads numbers written without a separator before a minus sign', () => {
    const result = convertSvg(svg('<path id="kvg:03044-s1" d="M20,20c0-5,5-10,10-10"/>'));
    expect(result.strokes[0]?.points.at(-1)).toEqual({ x: 30, y: 10 });
  });

  it('stops naming the character and the stroke when a command other than M and c appears', () => {
    const broken = svg(
      '<path id="kvg:03044-s1" d="M1,1c1,1,2,2,3,3"/>\n<path id="kvg:03044-s2" d="M1,1L5,5"/>',
    );
    expect(() => convertSvg(broken)).toThrowError(/い.*2 画目.*L/);
  });

  it('stops when the numbers of a c segment are not a multiple of 6', () => {
    const broken = svg('<path id="kvg:03044-s1" d="M1,1c1,1,2,2,3"/>');
    expect(() => convertSvg(broken)).toThrowError(/い.*1 画目/);
  });

  it('stops when the stroke ids are not s1, s2, ... in order', () => {
    const broken = svg(
      '<path id="kvg:03044-s2" d="M1,1c1,1,2,2,3,3"/>\n<path id="kvg:03044-s1" d="M1,1c1,1,2,2,3,3"/>',
    );
    expect(() => convertSvg(broken)).toThrowError(/い.*s1/);
  });

  it('stops when the svg has no strokes', () => {
    expect(() => convertSvg(svg(''))).toThrowError(/い/);
  });
});

describe('buildStrokeData', () => {
  it('keys the strokes by the character and records where they came from', () => {
    const a = svg('<path id="kvg:03044-s1" d="M1,1c1,1,2,2,3,3"/>');
    const b = svg('<path id="kvg:03046-s1" d="M2,2c1,1,2,2,3,3"/>', '03046', 'う');
    const data = buildStrokeData([a, b], 'abc123');
    expect(Object.keys(data.kana)).toEqual(['い', 'う']);
    expect(data.kana.い.id).toBe('kvg:03044');
    expect(data.source).toEqual({ commit: 'abc123', license: 'CC BY-SA 3.0' });
  });

  it('stops when the same character comes twice', () => {
    const a = svg('<path id="kvg:03044-s1" d="M1,1c1,1,2,2,3,3"/>');
    expect(() => buildStrokeData([a, a], 'abc123')).toThrowError(/い/);
  });
});
