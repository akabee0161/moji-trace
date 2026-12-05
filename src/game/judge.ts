// なぞった跡が、お手本の 1 画に合っているかを見る。画面に依らない（座標は KanjiVG の枠 0〜109）。ゆるめに見る。
import type { Point, Stroke } from './strokes';
import { strokeLength } from './strokes';

export type Judge =
  | { ok: true }
  | { ok: false; reason: 'start' | 'off' | 'short' | 'reverse' | 'tooFew' };

/** (a) 始めの点が、お手本の始まりからこの距離以内 */
export const START_RADIUS = 16;
/** (b) 跡のどの点も、お手本の線からこの距離以内 */
export const TOLERANCE = 14;
/** (c) お手本の線のこの割合以上の長さを辿っている */
export const COVER = 0.7;
/** これ未満の画（濁点など）は、(a)(b) と「終わりが始まりから離れていない」だけを見る */
export const SHORT_STROKE = 24;
/** 跡の点の間が開いていても、まっすぐ結んだ線が曲がった画に化けないよう、この間隔で補う */
const DENSE_STEP = 2;

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 短い画か。長さが SHORT_STROKE 未満のもの（濁点）と、始まりと終わりが近い小さな閉じた画（半濁点の円。
 * 長さは約 30 で SHORT_STROKE を超えるが、円なので「向き」も「辿った長さ」も決められない）。
 */
export function isShortStroke(stroke: Stroke): boolean {
  const length = strokeLength(stroke);
  if (length < SHORT_STROKE) {
    return true;
  }
  const first = stroke.points[0] as Point;
  const last = stroke.points.at(-1) as Point;
  return length < SHORT_STROKE * 2 && dist(first, last) <= length * 0.2;
}

/** 跡の隣り合う点の間を、DENSE_STEP 以下の間隔で補う */
function densify(trace: Point[]): Point[] {
  const out: Point[] = [];
  trace.forEach((p, i) => {
    const prev = trace[i - 1];
    if (prev) {
      const steps = Math.ceil(dist(prev, p) / DENSE_STEP);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push({ x: prev.x + (p.x - prev.x) * t, y: prev.y + (p.y - prev.y) * t });
      }
    }
    out.push(p);
  });
  return out;
}

/** 点から折れ線までの最短距離と、その位置までの折れ線の長さ（弧の長さ） */
function project(p: Point, points: Point[], cumulative: number[]): { d: number; s: number } {
  let best = { d: Number.POSITIVE_INFINITY, s: 0 };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as Point;
    const b = points[i] as Point;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const len2 = abx * abx + aby * aby;
    const t =
      len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2));
    const d = Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
    if (d < best.d) {
      best = { d, s: (cumulative[i - 1] as number) + Math.sqrt(len2) * t };
    }
  }
  return best;
}

/** trace は指の跡（KanjiVG の枠の座標）。stroke はお手本の 1 画 */
export function judgeStroke(trace: Point[], stroke: Stroke): Judge {
  const short = isShortStroke(stroke);
  if (trace.length < (short ? 1 : 2)) {
    return { ok: false, reason: 'tooFew' };
  }
  const model = stroke.points;
  const first = model[0] as Point;
  const cumulative = [0];
  for (let i = 1; i < model.length; i++) {
    cumulative.push((cumulative[i - 1] as number) + dist(model[i - 1] as Point, model[i] as Point));
  }
  const length = cumulative.at(-1) as number;

  const dense = densify(trace);
  const projected = dense.map((p) => project(p, model, cumulative));
  // (b) 跡のどの点も、お手本の線から離れすぎていない
  if (projected.some((p) => p.d > TOLERANCE)) {
    return { ok: false, reason: 'off' };
  }
  const traceStart = trace[0] as Point;
  const traceEnd = trace.at(-1) as Point;

  if (short) {
    // (a) と、「終わりが始まりから離れていない」だけ
    if (dist(traceStart, first) > START_RADIUS) {
      return { ok: false, reason: 'start' };
    }
    return dist(traceEnd, traceStart) > SHORT_STROKE ? { ok: false, reason: 'off' } : { ok: true };
  }

  // (d) 向きが逆でない: 跡の終わりが、始めよりお手本の線の先にある（弧の長さで比べる。
  //     鉤のように戻る画は、端点どうしの距離では向きが決まらない）。
  //     最後まで辿って始めに戻る往復は通す: 先に正しい向きで辿ってあり、害が小さい。位置だけで往復を見分けると、
  //     鉤の形の画（う の 1 画目など）で、折り返しの跡が手前の線に寄って測られ、正しい跡まで外れる（試して、40 回中 7 回）
  const positions = projected.map((p) => p.s);
  if ((positions.at(-1) as number) < (positions[0] as number)) {
    return { ok: false, reason: 'reverse' };
  }
  // (a) 始めの点が、お手本の始まりの近く
  if (dist(traceStart, first) > START_RADIUS) {
    return { ok: false, reason: 'start' };
  }
  // (c) お手本の線の COVER 以上の長さを辿っている
  const covered = Math.max(...positions) - Math.min(...positions);
  return covered >= length * COVER ? { ok: true } : { ok: false, reason: 'short' };
}
