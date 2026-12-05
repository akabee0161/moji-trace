import { describe, expect, it } from 'vitest';
import { ROUND_SIZE } from '../common/progress';
import { buildQuestions, firstKana } from './questions';
import { type StrokeData, parseStrokes } from './strokes';
import data from './strokes.json';
import { itemsOf, realItems, seeded } from './test-helpers';

const FILE = realItems();
const STROKES = parseStrokes(data);
const SEEDS = Array.from({ length: 200 }, (_, i) => i);

describe('firstKana', () => {
  it('returns the first character of kana', () => {
    expect(
      firstKana({ id: 'dog', category: 'animal', label: 'いぬ', kana: 'いぬ', reading: 'いぬ' }),
    ).toBe('い');
  });

  it('keeps a composed voiced kana as one character', () => {
    const item = { id: 'x', category: 'x', label: 'ぱん', kana: 'ぱん', reading: 'ぱん' };
    expect(firstKana(item)).toBe('ぱ');
    expect(firstKana(item).length).toBe(1);
  });

  it('throws an error naming the item for a decomposed kana', () => {
    const decomposed = 'ば'.normalize('NFD'); // は + 濁点
    expect(decomposed.length).toBe(2);
    const item = {
      id: 'bus',
      category: 'x',
      label: 'ばす',
      kana: `${decomposed}す`,
      reading: 'ばす',
    };
    expect(() => firstKana(item)).toThrowError(/結合.*bus/);
  });

  it('throws an error naming the item when the first character is not hiragana', () => {
    const item = {
      id: 'tomato',
      category: 'x',
      label: 'トマト',
      kana: 'トマト',
      reading: 'トマト',
    };
    expect(() => firstKana(item)).toThrowError(/tomato/);
  });
});

describe('buildQuestions', () => {
  it('makes 5 questions with 5 different kana', () => {
    for (const seed of SEEDS) {
      const questions = buildQuestions(FILE, STROKES, seeded(seed));
      expect(questions).toHaveLength(ROUND_SIZE);
      expect(new Set(questions.map((q) => q.kana)).size, `seed ${seed}`).toBe(ROUND_SIZE);
    }
  });

  it("every question's item starts with its kana and carries the strokes of that kana", () => {
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, STROKES, seeded(seed))) {
        expect(firstKana(q.item), q.item.id).toBe(q.kana);
        expect(q.strokes).toBe(STROKES.kana[q.kana]?.strokes);
        expect(q.strokes.length).toBeGreaterThan(0);
      }
    }
  });

  it('can use every one of the 16 kana over many rounds', () => {
    const used = new Set<string>();
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, STROKES, seeded(seed))) {
        used.add(q.kana);
      }
    }
    expect([...used].sort()).toEqual(Object.keys(STROKES.kana).sort());
    expect(used.size).toBe(16);
  });

  it('picks different pictures for kana that have several (い, と, に)', () => {
    const seen = new Map<string, Set<string>>();
    for (const seed of SEEDS) {
      for (const q of buildQuestions(FILE, STROKES, seeded(seed))) {
        seen.set(q.kana, (seen.get(q.kana) ?? new Set()).add(q.item.id));
      }
    }
    expect(seen.get('い')?.size).toBe(3);
    expect(seen.get('と')?.size).toBe(3);
    expect(seen.get('に')?.size).toBe(2);
  });

  it('is the same for the same random numbers', () => {
    const a = buildQuestions(FILE, STROKES, seeded(7)).map((q) => q.item.id);
    const b = buildQuestions(FILE, STROKES, seeded(7)).map((q) => q.item.id);
    expect(a).toEqual(b);
  });

  it('throws an error naming the item whose first kana has no strokes', () => {
    const without: StrokeData = {
      ...STROKES,
      kana: Object.fromEntries(Object.entries(STROKES.kana).filter(([k]) => k !== 'ぶ')),
    };
    expect(() => buildQuestions(FILE, without, seeded(1))).toThrowError(/pig.*ぶ/);
  });

  it('throws an error for a decomposed kana', () => {
    const file = itemsOf(['い', 'う', 'き', 'す', 'ち']);
    const items = file.items.map((it, i) =>
      i === 4 ? { ...it, kana: 'ば'.normalize('NFD') } : it,
    );
    expect(() => buildQuestions({ ...file, items }, STROKES, seeded(1))).toThrowError(/item-4/);
  });

  it('throws an error when there are fewer than 5 different kana', () => {
    const file = itemsOf(['いぬ', 'いるか', 'いちご', 'うし', 'うま', 'きりん']);
    expect(() => buildQuestions(file, STROKES, seeded(1))).toThrowError(/3 種類/);
  });
});
