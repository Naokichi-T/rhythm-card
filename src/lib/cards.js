// レベルごとのカード集と、出題する順番を作る関数
//
// カードの書き方：
//   ・patterns.js の部品の名前を空白で区切って並べる（合計が1小節ぶんになるようにする）
//   ・部品の名前のうしろに「~」を付けると、その部品の最後の音符が次の音符とタイでつながる
//   ・「|」で小節を区切る（2小節のカード）
// 各レベルの中は、やさしい順に並べてある。

import { PATTERNS } from "#lib/patterns.js";

/** @import { Unit } from "#lib/patterns.js" */

export const LEVELS = [
  {
    name: "レベル1：4分音符・2分音符と休符",
    // タイなしのカード
    cards: ["q q q q", "q q q qr", "q qr q qr", "h q q", "q q h", "h h", "q q qr q", "qr q q q", "h qr q", "w"],
    // タイありのカード（1小節）
    tied: ["q q~ q q", "q~ q q q", "h~ q q", "q h~ q", "q~ q q~ q", "q q~ q~ q"],
    // 小節をまたぐタイのカード（2小節）
    cross: ["q q q q~ | q q h", "q q h~ | h q q", "h q q~ | q h q"],
  },
  {
    name: "レベル2：8分音符",
    cards: ["ee q q q", "q q ee q", "ee q ee q", "ee ee q q", "q ee ee q", "ee ee ee q", "ee ee ee ee", "er q er q", "q re q q", "re re ee q"],
    tied: ["ee~ ee q q", "q ee~ ee q", "ee~ q q q", "q q ee~ ee", "ee ee~ ee q", "ee~ ee~ ee q"],
    cross: ["q q q ee~ | ee q q q", "q q ee ee~ | q q q q", "ee ee ee ee~ | ee q q q"],
  },
  {
    name: "レベル3：付点",
    cards: ["hd q", "hd qr", "q hd", "qde q q", "q q qde", "qde qde", "qde ee q", "ee qde q", "eqd q q", "qde eqd"],
    tied: ["qde~ q q", "q qde~ q", "hd~ q", "eqd~ q q", "qde~ ee q", "q eqd~ q"],
    cross: ["q q qde~ | q q q q", "q q eqd~ | q q q q", "q hd~ | q q q q"],
  },
  {
    name: "レベル4：16分音符",
    cards: ["ssss q q q", "ssss q ssss q", "ess q ess q", "sse q sse q", "ee ssss ee q", "ess sse q q", "ds q ds q", "ds ds ee q", "sd q ssss q", "ess ds sse q"],
    tied: ["ssss~ q q q", "q ssss~ q q", "ess~ q q q", "q sse~ q q", "ds~ q q q", "ssss~ ssss q q"],
    cross: ["q q q ssss~ | q q q q", "q q q ess~ | q q q q", "q q q ds~ | ssss q q q"],
  },
  {
    name: "レベル5：シンコペーション・3連符",
    cards: ["eqe q q", "q q eqe", "eqe eqe", "ses q ses q", "ses ee q q", "trip q trip q", "ee trip ee q", "trip trip h", "eqe ses q", "ssss trip ses q"],
    tied: ["eqe~ q q", "q eqe~ q", "trip~ q q q", "q trip~ q q", "ses~ q q q", "trip~ trip q q"],
    cross: ["q q q trip~ | q q q q", "q q eqe~ | q q q q", "q q q ses~ | q q q q"],
  },
];

/**
 * カードの文字列（例 "ee q q q" や "q q h~ | h q q"）を、小節ごとの部品の配列に直す関数
 * @param {string} card
 * @returns {Unit[][]}
 */
export function toUnits(card) {
  return card.split("|").map((bar) =>
    bar
      .trim()
      .split(/\s+/)
      .map((token) => {
        const tie = token.endsWith("~");
        const key = /** @type {keyof typeof PATTERNS} */ (tie ? token.slice(0, -1) : token);
        const base = PATTERNS[key];

        // 部品の音符をコピーして使う（タイの印を付けても元のデータを汚さないため）
        const unit = { key, reading: base.reading, notes: base.notes.map((n) => ({ ...n })) };
        if (tie) unit.notes[unit.notes.length - 1].tie = true;
        return unit;
      }),
  );
}

/**
 * 配列を混ぜたコピーを作る関数
 * @template T
 * @param {T[]} list
 * @returns {T[]}
 */
function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 出題するカードを、出す順番に並べて作る関数
 * @param {object} options
 * @param {number} options.level レベル（0から）
 * @param {number} options.bars 1回の小節の数（1か2）
 * @param {boolean} options.tie タイありのカードにするか
 * @param {boolean} options.random ランダムにするか（しないときはやさしい順）
 * @returns {string[]} カードの文字列の並び
 */
export function makePool({ level, bars, tie, random }) {
  const data = LEVELS[level];
  const base = tie ? data.tied : data.cards;
  const sequence = random ? shuffle(base) : [...base];

  if (bars === 1) return sequence;

  // 2小節：同じレベルの2枚を組み合わせる（1と2、3と4…）
  /** @type {string[]} */
  const pairs = [];
  for (let i = 0; i < sequence.length; i += 2) {
    pairs.push(`${sequence[i]} | ${sequence[(i + 1) % sequence.length]}`);
  }

  // タイありのときは、小節をまたぐタイのカードも加える
  if (tie) pairs.push(...data.cross);
  return random ? shuffle(pairs) : pairs;
}
