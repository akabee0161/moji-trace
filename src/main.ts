import { loadItems } from './common/assets';
import { createAudio } from './common/audio';
import './common/common.css';
import { showTitle } from './common/screens';
import { creditLines } from './game/credits';
import { startGame } from './game/game';
import { parseStrokes } from './game/strokes';
import strokesData from './game/strokes.json';
import './style.css';

const root = document.getElementById('app');
if (!root) {
  throw new Error('#app が無い');
}
const app: HTMLElement = root;

async function main() {
  // 素材の一覧が読めて、形が合っていなければ、下の catch で知らせる
  const file = await loadItems(`${import.meta.env.BASE_URL}chiiku/items.json`);
  // 筆順データの形が違えば、どの項目かを示して、下の catch で知らせる
  const strokes = parseStrokes(strokesData);
  const audio = createAudio();

  const showHome = () =>
    showTitle(app, {
      title: 'もじなぞり',
      credits: creditLines(import.meta.env.BASE_URL),
      unlock: () => audio.unlock(),
      onStart: () => startGame(app, { file, strokes, audio, onExit: showHome }),
    });
  showHome();
}

main().catch((error: unknown) => {
  console.error(error);
  app.textContent = '読み込めませんでした。もう一度ひらいてください。';
});
