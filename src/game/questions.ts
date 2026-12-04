// 1 回分（5 問）の問題を作る。1 問は、絵 1 つと、その名前の最初の 1 字（kana の最初の 1 字）の筆順。
// 5 問の字は全部違う。同じ字の絵が複数あれば（い・と・に）、その中から 1 つ。
// 続けて遊ぶときの重複は避けない（記録を残さないため）。

import type { Item, ItemsFile } from '../common/assets';
import { ROUND_SIZE } from '../common/progress';
import type { Stroke, StrokeData } from './strokes';

export type Question = {
  item: Item;
  /** なぞる字（item.kana の最初の 1 字） */
  kana: string;
  strokes: Stroke[];
};

/** kana の最初の 1 字。ひらがなでない・結合文字（濁点が別の文字）で入っていれば、どの絵かを示す Error */
export function firstKana(item: Item): string {
  if (item.kana !== item.kana.normalize('NFC')) {
    throw new Error(
      `kana が結合文字（濁点・半濁点が別の文字）で入っている絵: ${item.id}（「${item.kana}」）。合成された 1 文字にする`,
    );
  }
  const first = [...item.kana][0];
  if (first === undefined || !/^[ぁ-ゖ]$/.test(first)) {
    throw new Error(`最初の字がひらがなでない絵: ${item.id}（「${item.kana}」）`);
  }
  return first;
}

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** 1 回分（ROUND_SIZE 問）。足りないときは、どの絵・何が足りないかを示す Error を投げる */
export function buildQuestions(
  file: ItemsFile,
  data: StrokeData,
  random: () => number = Math.random,
): Question[] {
  const byKana = new Map<string, Item[]>();
  for (const item of file.items) {
    const kana = firstKana(item);
    if (!data.kana[kana]) {
      throw new Error(
        `最初の字の筆順が strokes.json に無い: ${item.id}（「${item.kana}」の「${kana}」）`,
      );
    }
    byKana.set(kana, [...(byKana.get(kana) ?? []), item]);
  }
  if (byKana.size < ROUND_SIZE) {
    throw new Error(
      `問題を作れない: 字が重ならない ${ROUND_SIZE} 問にするには、最初の字が ${ROUND_SIZE} 種類以上要る（${byKana.size} 種類）`,
    );
  }
  return shuffle([...byKana.keys()], random)
    .slice(0, ROUND_SIZE)
    .map((kana) => {
      const item = shuffle(byKana.get(kana) as Item[], random)[0] as Item;
      return { item, kana, strokes: (data.kana[kana] as { strokes: Stroke[] }).strokes };
    });
}
