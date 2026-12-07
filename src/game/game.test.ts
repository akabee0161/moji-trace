import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioPlayer } from '../common/audio';
import { EXIT_HOLD_MS } from '../common/exit-button';
import { ROUND_SIZE } from '../common/progress';
import { NEXT_GAP_MS, startGame } from './game';
import { type Question, buildQuestions } from './questions';
import { type Point, type Stroke, parseStrokes } from './strokes';
import data from './strokes.json';
import { realItems, seeded } from './test-helpers';

const FILE = realItems();
const STROKES = parseStrokes(data);
/** テストでは、画面の 1 単位（KanjiVG の枠）を 2px にする */
const SCALE = 2;

function fire(el: Element, type: string) {
  el.dispatchEvent(new Event(type, { bubbles: true }));
}

function pointer(type: string, target: Element, p: Point, id = 1) {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: p.x * SCALE,
      clientY: p.y * SCALE,
      pointerId: id,
      pointerType: 'touch',
      isPrimary: id === 1,
    }),
  );
}

/** お手本の点（間引く）をなぞる指。始め・終わりは必ず入れる */
function swipe(target: Element, points: Point[], id = 1) {
  const picked = points.filter((_, i) => i % 4 === 0);
  const last = points.at(-1) as Point;
  if (picked.at(-1) !== last) picked.push(last);
  pointer('pointerdown', target, picked[0] as Point, id);
  for (const p of picked.slice(1)) pointer('pointermove', target, p, id);
  pointer('pointerup', target, last, id);
}

/** Promise の続き（then）を流し切る */
async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

type Pending = { url: string; resolve: (done: boolean) => void };

/** playToEnd は、テストが finish() を呼ぶまで鳴り続ける。stop() で全部 false になる */
function fakeAudio() {
  const pending: Pending[] = [];
  const audio = {
    unlock: vi.fn(),
    play: vi.fn().mockResolvedValue(undefined),
    // 実物と同じに、別の音を鳴らすと、鳴っていた音は切られる（false で解決する）
    playToEnd: vi.fn((url: string) => {
      for (const p of pending.splice(0)) p.resolve(false);
      return new Promise<boolean>((resolve) => pending.push({ url, resolve }));
    }),
    preload: vi.fn(),
    stop: vi.fn(() => {
      for (const p of pending.splice(0)) p.resolve(false);
    }),
  };
  /** 鳴っている音を 1 つずつ最後まで鳴らす（正解の音 → 字の読み → 名前） */
  const finish = async () => {
    for (let i = 0; i < 5; i++) {
      await flush();
      const p = pending.shift();
      if (!p) return;
      p.resolve(true);
    }
    await flush();
  };
  return { audio, finish, pending };
}

/** seed から決まる問題の並び（ゲームと同じ乱数の使い方: 1 回分ずつ buildQuestions を呼ぶ） */
function questionsFor(seed: number, rounds = 1): Question[][] {
  const random = seeded(seed);
  return Array.from({ length: rounds }, () => buildQuestions(FILE, STROKES, random));
}

/** 最初の問題の画数が min 以上になる seed */
function seedWithFirstStrokes(min: number): number {
  for (let seed = 1; seed < 200; seed++) {
    const first = questionsFor(seed)[0]?.[0];
    if (first && first.strokes.length >= min) return seed;
  }
  throw new Error('seed が無い');
}

const hex = (kana: string) => (kana.codePointAt(0) ?? 0).toString(16);

describe('startGame', () => {
  let root: HTMLElement;
  let fake: ReturnType<typeof fakeAudio>;
  let audio: AudioPlayer;
  let onExit: Mock<() => void>;
  let seed: number;

  const box = () => root.querySelector<HTMLElement>('.trace-box') as HTMLElement;
  const strokesOf = (): Stroke[] => STROKES.kana[box().dataset.kana ?? '']?.strokes ?? [];
  const currentStroke = () => Number(box().dataset.stroke);
  const doneCount = () => root.querySelectorAll('.model.done').length;
  const dotsOn = () => root.querySelectorAll('.dot.on').length;
  const played = () => (fake.audio.play.mock.calls as [string][]).map(([url]) => url);
  const toEnd = () => (fake.audio.playToEnd.mock.calls as [string][]).map(([url]) => url);
  const traceAsks = () => played().filter((u) => /\/voice\/trace\.wav$/.test(u));
  const pictureSrc = () => root.querySelector('.prompt-picture img')?.getAttribute('src') ?? '';
  const guide = () => root.querySelector('.guide') as Element;

  /** 今の問題の、残りの画を全部正しくなぞり、声を最後まで鳴らし、次の問題までの間を待つ */
  const solveCurrent = async () => {
    for (let i = currentStroke(); i < strokesOf().length; i++) {
      swipe(box(), (strokesOf()[i] as Stroke).points);
    }
    await fake.finish();
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS);
  };

  const start = (s: number, audioOverride?: AudioPlayer) => {
    seed = s;
    document.body.replaceChildren();
    root = document.createElement('div');
    document.body.append(root);
    startGame(root, {
      file: FILE,
      strokes: STROKES,
      audio: audioOverride ?? audio,
      onExit,
      random: seeded(s),
    });
    const rect = {
      left: 0,
      top: 0,
      right: 109 * SCALE,
      bottom: 109 * SCALE,
      width: 109 * SCALE,
      height: 109 * SCALE,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    };
    box().getBoundingClientRect = () => rect as DOMRect;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    fake = fakeAudio();
    audio = fake.audio as unknown as AudioPlayer;
    onExit = vi.fn();
    start(seedWithFirstStrokes(3));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows one picture, the frame for the letter, the mark for the first stroke, 5 dark dots, and says "nazotte ne" once', () => {
    const first = (questionsFor(seed)[0] as Question[])[0] as Question;
    expect(root.querySelector('.exit-button')?.textContent).toBe('⏏');
    expect(root.querySelector('.help-button')?.textContent).toBe('？');
    expect(root.querySelector('.replay')?.textContent).toBe('🔊');
    expect(pictureSrc()).toContain(`img/${first.item.id}.webp`);
    expect(box().dataset.kana).toBe(first.kana);
    expect(root.querySelectorAll('.model')).toHaveLength(first.strokes.length);
    expect(root.querySelectorAll('.guide')).toHaveLength(1);
    expect(root.querySelector('.guide-number')?.textContent).toBe('1');
    expect(root.querySelectorAll('.dot')).toHaveLength(ROUND_SIZE);
    expect(dotsOn()).toBe(0);
    expect(traceAsks()).toHaveLength(1);
    expect(played().filter((u) => /kana-/.test(u))).toHaveLength(0);
  });

  it('says "nazotte ne" again when the speaker button is pressed', () => {
    const replay = root.querySelector('.replay');
    if (!replay) throw new Error('no replay');
    fire(replay, 'pointerdown');
    expect(traceAsks()).toHaveLength(2);
  });

  it('turns the stroke dark and moves the mark to the next number after a correct stroke', () => {
    swipe(box(), (strokesOf()[0] as Stroke).points);
    expect(doneCount()).toBe(1);
    expect(currentStroke()).toBe(1);
    expect(root.querySelector('.guide-number')?.textContent).toBe('2');
    expect(dotsOn()).toBe(0);
    swipe(box(), (strokesOf()[1] as Stroke).points);
    expect(doneCount()).toBe(2);
    expect(root.querySelector('.guide-number')?.textContent).toBe('3');
  });

  it('reads the letter, bounces the picture, says the name, lights a dot and moves on after the last stroke', async () => {
    const [round] = questionsFor(seed);
    const first = (round as Question[])[0] as Question;
    for (let i = 0; i < strokesOf().length; i++) swipe(box(), (strokesOf()[i] as Stroke).points);
    expect(dotsOn()).toBe(1);
    expect(box().classList.contains('complete')).toBe(true);
    await fake.finish();
    const urls = toEnd();
    expect(urls[0]).toMatch(/sfx\/correct\.wav$/);
    expect(urls[1]).toMatch(new RegExp(`voice/kana-${hex(first.kana)}\\.wav$`));
    expect(urls[2]).toMatch(new RegExp(`voice/${first.item.id}\\.wav$`));
    expect(root.querySelector('.prompt-picture')?.classList.contains('bounce')).toBe(true);
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS);
    const second = (round as Question[])[1] as Question;
    expect(box().dataset.kana).toBe(second.kana);
    expect(box().dataset.stroke).toBe('0');
    expect(pictureSrc()).toContain(`img/${second.item.id}.webp`);
    expect(dotsOn()).toBe(1);
    expect(traceAsks()).toHaveLength(2);
  });

  describe('a trace that does not match the stroke', () => {
    const expectNothingHappened = () => {
      expect(doneCount()).toBe(0);
      expect(currentStroke()).toBe(0);
      expect(root.querySelector('.trail')?.getAttribute('points') ?? '').toBe('');
      expect(guide().classList.contains('wiggle')).toBe(true);
      // 不正解の音は鳴らさない
      expect(played().filter((u) => /wrong/.test(u))).toHaveLength(0);
      expect(toEnd()).toHaveLength(0);
    };

    it('is shifted away', () => {
      const shifted = (strokesOf()[0] as Stroke).points.map((p) => ({ x: p.x + 25, y: p.y }));
      swipe(box(), shifted);
      expectNothingHappened();
    });

    it('is reversed', () => {
      swipe(box(), [...(strokesOf()[0] as Stroke).points].reverse());
      expectNothingHappened();
    });

    it('is a short part of the stroke', () => {
      const points = (strokesOf()[0] as Stroke).points;
      swipe(box(), points.slice(0, Math.floor(points.length / 3)));
      expectNothingHappened();
    });

    it('lets the player try again at once', () => {
      swipe(box(), [...(strokesOf()[0] as Stroke).points].reverse());
      swipe(box(), (strokesOf()[0] as Stroke).points);
      expect(doneCount()).toBe(1);
    });

    it('is cancelled by the system and leaves nothing behind', () => {
      const points = (strokesOf()[0] as Stroke).points;
      pointer('pointerdown', box(), points[0] as Point);
      pointer('pointermove', box(), points[4] as Point);
      pointer('pointercancel', box(), points[4] as Point);
      expect(doneCount()).toBe(0);
      expect(root.querySelector('.trail')?.getAttribute('points') ?? '').toBe('');
    });
  });

  it('does nothing for the stroke that is not the current one', () => {
    swipe(box(), (strokesOf()[1] as Stroke).points);
    expect(doneCount()).toBe(0);
    expect(currentStroke()).toBe(0);
  });

  it('ignores a second finger while the first one is tracing', () => {
    const points = (strokesOf()[0] as Stroke).points;
    const far: Point = { x: 5, y: 100 };
    pointer('pointerdown', box(), points[0] as Point, 1);
    pointer('pointerdown', box(), far, 2);
    pointer('pointermove', box(), far, 2);
    for (let i = 4; i < points.length; i += 4) pointer('pointermove', box(), points[i] as Point, 1);
    pointer('pointerup', box(), far, 2);
    expect(doneCount()).toBe(0); // 2 本目の指が離れても、判定は始まらない
    pointer('pointerup', box(), points.at(-1) as Point, 1);
    expect(doneCount()).toBe(1);
  });

  it('starts the trace from the point where a finger that began outside the box enters it', () => {
    const points = (strokesOf()[0] as Stroke).points;
    const outside: Point = { x: -40, y: 50 }; // 枠の左の外（絵の上など）
    pointer('pointerdown', box(), outside);
    pointer('pointermove', box(), { x: -20, y: 50 });
    for (let i = 0; i < points.length; i += 4) pointer('pointermove', box(), points[i] as Point);
    pointer('pointerup', box(), points.at(-1) as Point);
    expect(doneCount()).toBe(1);
  });

  it('does nothing for a finger that stays outside the box', () => {
    pointer('pointerdown', box(), { x: -40, y: 50 });
    pointer('pointermove', box(), { x: -30, y: 60 });
    pointer('pointerup', box(), { x: -30, y: 60 });
    expect(doneCount()).toBe(0);
    expect(root.querySelector('.trail')?.getAttribute('points') ?? '').toBe('');
    expect(guide().classList.contains('wiggle')).toBe(false);
    expect(root.querySelectorAll('.trail-ghost')).toHaveLength(0);
  });

  it('says the letter and the name only once even with taps and a second finger right after the last stroke', async () => {
    const strokes = strokesOf();
    for (let i = 0; i < strokes.length; i++) swipe(box(), (strokes[i] as Stroke).points);
    swipe(box(), (strokes.at(-1) as Stroke).points);
    swipe(box(), (strokes.at(-1) as Stroke).points, 2);
    swipe(box(), (strokes[0] as Stroke).points);
    await fake.finish();
    const kanaUrls = toEnd().filter((u) => /voice\/kana-/.test(u));
    expect(kanaUrls).toHaveLength(1);
    expect(dotsOn()).toBe(1);
    await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 3);
    expect(traceAsks()).toHaveLength(2); // 次の問題へは 1 回だけ
  });

  it('shows the end of the round after 5 questions, and continues with new questions', async () => {
    for (let i = 0; i < ROUND_SIZE; i++) await solveCurrent();
    expect(root.querySelector('.round-end')).not.toBeNull();
    expect(root.querySelector('.trace-box')).toBeNull();
    const again = root.querySelector('.continue-button');
    if (!again) throw new Error('no continue button');
    again.dispatchEvent(new Event('click', { bubbles: true }));
    expect(box()).not.toBeNull();
    expect(dotsOn()).toBe(0);
    expect(box().dataset.kana).toBe(((questionsFor(seed, 2)[1] as Question[])[0] as Question).kana);
    expect(new Set(questionsFor(seed, 2)[1]?.map((q) => q.kana)).size).toBe(ROUND_SIZE);
  });

  it('exits once when "quit" is pressed at the end of the round', async () => {
    for (let i = 0; i < ROUND_SIZE; i++) await solveCurrent();
    const quit = root.querySelector('.quit-button');
    if (!quit) throw new Error('no quit button');
    quit.dispatchEvent(new Event('click', { bubbles: true }));
    quit.dispatchEvent(new Event('click', { bubbles: true }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  describe('holding the exit button', () => {
    const holdExit = () => {
      const exit = root.querySelector('.exit-button');
      if (!exit) throw new Error('no exit button');
      fire(exit, 'pointerdown');
      vi.advanceTimersByTime(EXIT_HOLD_MS);
    };

    it('exits after 1.5 seconds and stops the audio', () => {
      holdExit();
      expect(fake.audio.stop).toHaveBeenCalled();
      expect(onExit).toHaveBeenCalledTimes(1);
    });

    it('does not go on to the next question when it ends the game while the voice is still playing', async () => {
      const strokes = strokesOf();
      for (let i = 0; i < strokes.length; i++) swipe(box(), (strokes[i] as Stroke).points);
      await flush();
      holdExit();
      await fake.finish();
      await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 3);
      expect(traceAsks()).toHaveLength(1);
      expect(onExit).toHaveBeenCalledTimes(1);
    });

    it('does not go on to the next question when it ends the game during the wait after the voice', async () => {
      const strokes = strokesOf();
      for (let i = 0; i < strokes.length; i++) swipe(box(), (strokes[i] as Stroke).points);
      // 声の途中（1.1 秒）から押し始め、声が終わったあとの待ち（NEXT_GAP_MS）の間に、1.5 秒の長押しが終わる
      const exit = root.querySelector('.exit-button');
      if (!exit) throw new Error('no exit button');
      fire(exit, 'pointerdown');
      await vi.advanceTimersByTimeAsync(1100);
      await fake.finish();
      await vi.advanceTimersByTimeAsync(EXIT_HOLD_MS - 1100);
      expect(onExit).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(NEXT_GAP_MS * 3);
      expect(traceAsks()).toHaveLength(1);
    });
  });

  describe('when the voices cannot be loaded', () => {
    it('keeps going and shows no message', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const broken = {
        unlock: vi.fn(),
        play: vi.fn().mockRejectedValue(new Error('load failed')),
        playToEnd: vi.fn().mockRejectedValue(new Error('load failed')),
        preload: vi.fn(),
        stop: vi.fn(),
      } as unknown as AudioPlayer;
      start(seed, broken);
      const second = ((questionsFor(seed)[0] as Question[])[1] as Question).kana;
      const strokes = strokesOf();
      for (let i = 0; i < strokes.length; i++) swipe(box(), (strokes[i] as Stroke).points);
      await flush();
      await vi.advanceTimersByTimeAsync(NEXT_GAP_MS);
      await flush();
      expect(box().dataset.kana).toBe(second);
      expect(root.textContent).not.toMatch(/読み込めません|できません|エラー/);
    });
  });

  it('shows no text in the trace box except the stroke number', () => {
    expect(root.querySelector('.trace-box')?.textContent).toBe('1');
  });
});
