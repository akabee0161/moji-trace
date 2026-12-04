// タイトル画面の下に出すクレジットの 3 行。ankardo の shared-assets/chiiku/CREDITS.md に従い、
// 筆順データ（KanjiVG。CC BY-SA 3.0）の 1 行を足す。鳴き声は使わない（--no-cry）。
// 3 行目は詳細クレジットのページ（public/credits.html）へのリンク。

import type { CreditLine } from '../common/screens';

export const CREDITS_PAGE = 'credits.html';

/** base は import.meta.env.BASE_URL（末尾に / が付く） */
export function creditLines(base: string): CreditLine[] {
  return [
    'VOICEVOX:ずんだもん',
    '筆順: KanjiVG（CC BY-SA 3.0）',
    { text: 'くわしい出典・ライセンス・加工', href: `${base}${CREDITS_PAGE}` },
  ];
}
