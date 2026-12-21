// レベルごとのカード集
//
// 1枚のカード = 4/4拍子の1小節。
// patterns.js の部品の名前を空白で区切って並べる（合計4拍になるようにする）。
// 各レベルの中は、やさしい順に並べてある。

import { PATTERNS } from "#lib/patterns.js";

export const LEVELS = [
  {
    name: "レベル1：4分音符・2分音符と休符",
    cards: ["q q q q", "q q q qr", "q qr q qr", "h q q", "q q h", "h h", "q q qr q", "qr q q q", "h qr q", "w"],
  },
  {
    name: "レベル2：8分音符",
    cards: ["ee q q q", "q q ee q", "ee q ee q", "ee ee q q", "q ee ee q", "ee ee ee q", "ee ee ee ee", "er q er q", "q re q q", "re re ee q"],
  },
  {
    name: "レベル3：付点",
    cards: ["hd q", "hd qr", "q hd", "qde q q", "q q qde", "qde qde", "qde ee q", "ee qde q", "eqd q q", "qde eqd"],
  },
  {
    name: "レベル4：16分音符",
    cards: ["ssss q q q", "ssss q ssss q", "ess q ess q", "sse q sse q", "ee ssss ee q", "ess sse q q", "ds q ds q", "ds ds ee q", "sd q ssss q", "ess ds sse q"],
  },
  {
    name: "レベル5：シンコペーション・3連符",
    cards: ["eqe q q", "q q eqe", "eqe eqe", "ses q ses q", "ses ee q q", "trip q trip q", "ee trip ee q", "trip trip h", "eqe ses q", "ssss trip ses q"],
  },
];

/**
 * カードの文字列（例 "ee q q q"）を、部品の配列に直す関数
 * @param {string} card
 */
export function toUnits(card) {
  return card.split(" ").map((key) => PATTERNS[/** @type {keyof typeof PATTERNS} */ (key)]);
}
