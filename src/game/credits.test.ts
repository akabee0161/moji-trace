import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREDITS_PAGE, creditLines } from './credits';

describe('creditLines', () => {
  it('has the 3 lines (VOICEVOX, KanjiVG, the credits page) under the base', () => {
    const lines = creditLines('/play/moji-trace/');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('VOICEVOX:ずんだもん');
    expect(lines[1]).toBe('筆順: KanjiVG（CC BY-SA 3.0）');
    expect(lines[2]).toEqual({
      text: expect.any(String),
      href: `/play/moji-trace/${CREDITS_PAGE}`,
    });
  });
});

describe('public/credits.html', () => {
  const html = readFileSync(`public/${CREDITS_PAGE}`, 'utf-8');

  it('names KanjiVG with its author, site and license, and says the strokes were changed to polylines', () => {
    expect(html).toContain('KanjiVG');
    expect(html).toContain('Ulrich Apel');
    expect(html).toContain('http://kanjivg.tagaini.net');
    expect(html).toContain('https://creativecommons.org/licenses/by-sa/3.0/');
    expect(html).toContain('CC BY-SA 3.0');
    expect(html).toContain('9b39713b8901dbd8ac7fc69d27935168e3e44553');
    expect(html).toContain('折れ線');
    expect(html).toContain('加工');
  });

  it('names VOICEVOX and its terms', () => {
    expect(html).toContain('VOICEVOX:ずんだもん');
    expect(html).toContain('https://zunko.jp/con_ongen_kiyaku.html');
  });

  it('has a lang, a charset and a viewport so that it reads well on a phone', () => {
    expect(html).toContain('<html lang="ja">');
    expect(html).toContain('charset="UTF-8"');
    expect(html).toContain('name="viewport"');
  });
});
