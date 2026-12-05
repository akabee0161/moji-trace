// もじなぞりの遊び。絵を 1 つ出し、名前の最初の 1 字を、お手本の薄い字の上から、書き順どおり 1 画ずつ、指でなぞる。
//  - 今なぞる画だけ、書き始めの印（大きな丸と番号と矢印）を付ける。ほかの画は薄いまま
//  - 離したときに judgeStroke で判定する。合えば画が濃くなり、次の画の印へ。外れたら、不正解の音は鳴らさず、
//    跡がすっと消えて、書き始めの印が揺れる（何度でもやり直せる。ヒント・飛ばすボタンは無い）
//  - 全部の画をなぞれたら、点が 1 つ灯り、正解の音 → 字の読み上げ → 絵がはねて名前。鳴り終わって NEXT_GAP_MS 後に次の問題
// 1 回 5 問（questions.ts。字は重ならない）。5 問のあとは区切りの画面（showRoundEnd）。

import { attachActivate } from '../common/activate';
import { type ItemsFile, assetUrl } from '../common/assets';
import type { AudioPlayer } from '../common/audio';
import { WIGGLE_MS, createBouncer } from '../common/bounce';
import { createExitButton } from '../common/exit-button';
import { playCorrect } from '../common/feedback';
import { createHelp } from '../common/help';
import { ROUND_SIZE, createProgressDots } from '../common/progress';
import { showRoundEnd } from '../common/round-end';
import { judgeStroke } from './judge';
import { type Question, buildQuestions } from './questions';
import { BOX, type Point, type Stroke, type StrokeData } from './strokes';

export type GameDeps = {
  file: ItemsFile;
  strokes: StrokeData;
  audio: AudioPlayer;
  /** ゲームを終えるとき（⏏ の長押し・区切りの画面の「やめる」）。タイトル画面に戻る */
  onExit: () => void;
  /** 問題の並びを決める乱数（テスト用。既定は Math.random） */
  random?: () => number;
};

/** 名前の声が鳴り終わってから、次の問題を出すまでの間 */
export const NEXT_GAP_MS = 500;
/** 外れた跡が消えるまでの時間（style.css の .trail-ghost の動きと合わせる） */
const GHOST_MS = 350;
/** 書き始めの印の丸の半径（枠の単位）。枠が 250px なら直径 30px 前後（依頼者が 12-05 に 6.5 で決めた。11 は字に対して大きすぎた） */
const MARK_RADIUS = 6.5;

const SVG_NS = 'http://www.w3.org/2000/svg';

const kanaUrl = (kana: string) =>
  assetUrl(`voice/kana-${(kana.codePointAt(0) ?? 0).toString(16)}.wav`);
const nameUrl = (id: string) => assetUrl(`voice/${id}.wav`);

function svgEl<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

const pointsAttr = (points: Point[]) => points.map((p) => `${p.x},${p.y}`).join(' ');

/** 書き始めの点から、少し進んだ向き（度）。矢印の向きに使う */
function startAngle(stroke: Stroke): number {
  const first = stroke.points[0] as Point;
  const ahead = stroke.points.find((p) => Math.hypot(p.x - first.x, p.y - first.y) >= 8);
  const to = ahead ?? (stroke.points.at(-1) as Point);
  return (Math.atan2(to.y - first.y, to.x - first.x) * 180) / Math.PI;
}

export function startGame(root: HTMLElement, deps: GameDeps): void {
  const { file, strokes: strokeData, audio, onExit } = deps;
  const random = deps.random ?? Math.random;

  const bouncer = createBouncer();
  const wiggler = createBouncer('wiggle', WIGGLE_MS);

  let questions: Question[] = [];
  let index = 0;
  let solved = 0;
  // 今なぞる画（0 から）
  let strokeIndex = 0;
  // 全部の画をなぞれた後、次の問題を出すまで、なぞる操作と 🔊 を受け付けない（連打・2 本目の指で二重に進まないように）
  let locked = false;
  // 問題を出し直す・終えるたびに増やす。古い問題の続き（声の後の待ち）が、後から動かないように
  let turn = 0;
  let nextTimer: ReturnType<typeof setTimeout> | undefined;
  const ghostTimers = new Set<ReturnType<typeof setTimeout>>();

  // いま指で跡を取っている指の id（1 本だけ。2 本目は無視する）と、その跡（枠の座標）
  let activeId: number | null = null;
  let trace: Point[] = [];

  const ask = () => {
    // 声が読み込めなくても、遊びは続ける（前の声は audio.play が止める）
    audio.play(assetUrl('voice/trace.wav')).catch((error: unknown) => {
      console.error(error);
    });
  };

  const stopAll = () => {
    turn++;
    clearTimeout(nextTimer);
    for (const timer of ghostTimers) clearTimeout(timer);
    ghostTimers.clear();
    bouncer.clear();
    wiggler.clear();
  };

  // ⏏・？・🔊・点の並び・絵・なぞる枠は、問題を描き直しても同じものを使う（長押しの途中や、開いた説明が消えないように）
  const exit = createExitButton(() => {
    stopAll();
    activeId = null;
    audio.stop();
    onExit();
  });
  const help = createHelp();

  const replay = document.createElement('button');
  replay.type = 'button';
  replay.className = 'replay';
  replay.setAttribute('aria-label', 'もういちど きく');
  replay.textContent = '🔊';
  attachActivate(replay, () => {
    if (!locked) ask();
  });

  const dots = createProgressDots(ROUND_SIZE);
  const top = document.createElement('div');
  top.className = 'play-top';
  top.append(replay);
  const bottom = document.createElement('div');
  bottom.className = 'play-bottom';
  bottom.append(dots.el);

  // 左に絵（押せない）、右になぞる枠。stage 全体が指を受ける（枠の外から始めた指も、枠の座標で判定する）
  const picture = document.createElement('div');
  picture.className = 'prompt-picture';
  picture.setAttribute('role', 'img');
  const pictureImg = document.createElement('img');
  pictureImg.alt = '';
  pictureImg.draggable = false;
  picture.append(pictureImg);
  const prompt = document.createElement('div');
  prompt.className = 'prompt';
  prompt.append(picture);

  const box = document.createElement('div');
  box.className = 'trace-box';
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'なぞる もじ');
  const pad = document.createElement('div');
  pad.className = 'trace-pad';
  pad.append(box);

  const stage = document.createElement('div');
  stage.className = 'stage';
  stage.append(prompt, pad);

  const screen = document.createElement('main');
  screen.className = 'play-screen';
  screen.append(exit, help, top, stage, bottom);

  // 問題ごとに作り直す SVG の部品
  let svg: SVGSVGElement;
  let models: SVGPolylineElement[] = [];
  let trail: SVGPolylineElement;
  let guideMove: SVGGElement;
  let guide: SVGGElement;
  let guideNumber: SVGTextElement;
  let guideArrow: SVGPolygonElement;

  const currentQuestion = () => questions[index] as Question;

  /** 印を、今なぞる画の書き始めに置く */
  const placeGuide = () => {
    const stroke = currentQuestion().strokes[strokeIndex] as Stroke;
    const first = stroke.points[0] as Point;
    guideMove.setAttribute('transform', `translate(${first.x} ${first.y})`);
    guideArrow.setAttribute(
      'transform',
      `rotate(${startAngle(stroke).toFixed(1)}) translate(${MARK_RADIUS + 3} 0)`,
    );
    guideNumber.textContent = String(strokeIndex + 1);
    box.dataset.stroke = String(strokeIndex);
  };

  const buildSvg = (question: Question) => {
    svg = svgEl('svg', { class: 'trace-svg', viewBox: `0 0 ${BOX} ${BOX}` });
    const modelLayer = svgEl('g', { class: 'models' });
    models = question.strokes.map((stroke) =>
      svgEl('polyline', { class: 'model', points: pointsAttr(stroke.points) }),
    );
    modelLayer.append(...models);
    trail = svgEl('polyline', { class: 'trail', points: '' });
    guideMove = svgEl('g', { class: 'guide-move' });
    guide = svgEl('g', { class: 'guide' });
    guideArrow = svgEl('polygon', { class: 'guide-arrow', points: '0,-5.5 9,0 0,5.5' });
    const circle = svgEl('circle', { class: 'guide-circle', r: String(MARK_RADIUS) });
    guideNumber = svgEl('text', {
      class: 'guide-number',
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
    });
    guide.append(guideArrow, circle, guideNumber);
    guideMove.append(guide);
    svg.append(modelLayer, trail, guideMove);
    box.replaceChildren(svg);
    box.dataset.kana = question.kana;
    box.classList.remove('complete');
    placeGuide();
  };

  // ---- なぞる操作 ----

  const toBox = (e: PointerEvent): Point | null => {
    const rect = box.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * BOX,
      y: ((e.clientY - rect.top) / rect.height) * BOX,
    };
  };

  const inBox = (p: Point) => p.x >= 0 && p.x <= BOX && p.y >= 0 && p.y <= BOX;

  const clearTrail = () => {
    activeId = null;
    trace = [];
    trail.setAttribute('points', '');
  };

  /** 外れた跡を、すっと消す（消える動きのための写しを残して、本物は直ちに空にする。すぐ書き直せるように） */
  const fadeTrail = () => {
    const ghost = svgEl('polyline', {
      class: 'trail-ghost',
      points: trail.getAttribute('points') ?? '',
    });
    svg.insertBefore(ghost, guideMove);
    const timer = setTimeout(() => {
      ghost.remove();
      ghostTimers.delete(timer);
    }, GHOST_MS);
    ghostTimers.add(timer);
    clearTrail();
  };

  const finishQuestion = async (question: Question) => {
    locked = true;
    const mine = turn;
    guideMove.remove();
    box.classList.add('complete');
    bouncer.bounce(box);
    solved++;
    dots.set(solved);
    // 正解の音 → 字の読み上げ。false は ⏏ などで切られた印。終えた後・描き直した後は、次へ進まない
    if (!(await playCorrect(audio, kanaUrl(question.kana))) || mine !== turn) return;
    bouncer.bounce(picture);
    let done = true;
    try {
      done = await audio.playToEnd(nameUrl(question.item.id));
    } catch (error) {
      console.error(error);
    }
    if (!done || mine !== turn) return;
    nextTimer = setTimeout(next, NEXT_GAP_MS);
  };

  const release = () => {
    stage.classList.remove('tracing');
  };

  const judgeTrace = () => {
    const question = currentQuestion();
    const stroke = question.strokes[strokeIndex] as Stroke;
    const result = judgeStroke(trace, stroke);
    if (!result.ok) {
      // 不正解の音は鳴らさない。跡が消えて、印が揺れる
      fadeTrail();
      wiggler.bounce(guide as unknown as HTMLElement);
      return;
    }
    clearTrail();
    models[strokeIndex]?.classList.add('done');
    strokeIndex++;
    if (strokeIndex < question.strokes.length) {
      placeGuide();
      return;
    }
    void finishQuestion(question);
  };

  stage.addEventListener('pointerdown', (e) => {
    if (locked || activeId !== null) return; // 全部なぞれた後・2 本目の指は無視する
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = toBox(e);
    if (!p) return;
    activeId = e.pointerId;
    // 枠の外（絵の上など）から始めた指は、枠の中へ入った点から跡を取る。外の点を判定に渡すと、正しくなぞっても外れる
    trace = inBox(p) ? [p] : [];
    stage.classList.add('tracing');
    try {
      stage.setPointerCapture?.(e.pointerId);
    } catch {
      // 取れなくても、そのまま続ける
    }
    trail.setAttribute('points', pointsAttr(trace));
  });

  stage.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activeId) return;
    const events = e.getCoalescedEvents?.() ?? [];
    for (const ev of events.length > 0 ? events : [e]) {
      const p = toBox(ev);
      if (p && inBox(p)) trace.push(p);
    }
    trail.setAttribute('points', pointsAttr(trace));
  });

  stage.addEventListener('pointerup', (e) => {
    if (e.pointerId !== activeId) return;
    const p = toBox(e);
    if (p && inBox(p)) trace.push(p);
    activeId = null;
    release();
    // 枠の中に一度も入らなかった指（ほかの場所を触っただけ）は、何も起こさない
    if (trace.length === 0) {
      clearTrail();
      return;
    }
    judgeTrace();
  });

  stage.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== activeId) return;
    release();
    clearTrail();
  });

  // ---- 問題と区切り ----

  const next = () => {
    index++;
    if (index < questions.length) {
      render();
      return;
    }
    stopAll();
    // 正解の後の待ちの間に「？」を開いていたら、画面が替わる前に閉じる（「つづける」で戻ったとき開いたまま出ないように）
    help.closeIfOpen();
    showRoundEnd(root, {
      total: ROUND_SIZE,
      audio,
      onContinue: startRound,
      // 「もういっかい やる？」の途中で押しても、タイトル画面に声が残らないように止める
      onQuit: () => {
        audio.stop();
        onExit();
      },
    });
  };

  function render() {
    stopAll();
    locked = false;
    strokeIndex = 0;
    activeId = null;
    trace = [];
    release();
    const question = currentQuestion();

    audio.preload([
      assetUrl('voice/trace.wav'),
      kanaUrl(question.kana),
      nameUrl(question.item.id),
      assetUrl('sfx/correct.wav'),
    ]);

    pictureImg.src = assetUrl(`img/${question.item.id}.webp`);
    picture.setAttribute('aria-label', question.item.label);
    buildSvg(question);
    ask();
  }

  function startRound() {
    questions = buildQuestions(file, strokeData, random);
    index = 0;
    solved = 0;
    dots.set(0);
    root.replaceChildren(screen);
    render();
  }

  startRound();
}
