// リズムの「部品」（1拍〜4拍のかたまり）を定義するファイル
//
// 長さは「ティック」という数で表す。4分音符 = 60ティック。
// 60にしておくと、16分（15ティック）も、3連符・5連符・6連符も整数で表せる。

/**
 * 型の説明（VSCodeが中身を理解して、間違いを教えてくれるようになる）
 * @typedef {{
 *   ticks: number,
 *   duration: string,
 *   dots: number,
 *   rest: boolean,
 *   tie: boolean,
 *   tuplet: number,
 *   span: number,
 *   group?: number | string
 * }} Note 音符・休符（tie が true なら次の音符とタイでつながる）
 *   tuplet は連符の数（3・5・6。連符でなければ 0）、span は連符全体の長さ、group は同じ連符の目印
 * @typedef {{ reading: string, notes: Note[], key?: string }} Unit リズムの部品（key は PATTERNS の名前。苦手の記録に使う）
 * @typedef {Note & {
 *   start: number,
 *   gstart: number,
 *   bar: number,
 *   unitIndex: number,
 *   tiedFromPrev: boolean,
 *   chainTicks: number
 * }} PlacedNote 位置が付いた音符（start = 小節の頭から、gstart = カードの頭から。
 *   tiedFromPrev は前の音符からタイでつながっていること、chainTicks はタイでつながった全体の長さ）
 */

/** 1拍（4分音符）のティック数 */
export const BEAT = 60;

/**
 * 音符を1つ作る関数
 * @param {number} ticks 長さ（ティック）
 * @param {string} duration VexFlowの音符の種類（"w" "h" "q" "8" "16"）
 * @param {number} [dots] 付点の数
 * @returns {Note}
 */
function note(ticks, duration, dots = 0) {
  return { ticks, duration, dots, rest: false, tie: false, tuplet: 0, span: 0 };
}

/**
 * 休符を1つ作る関数
 * @param {number} ticks 長さ（ティック）
 * @param {string} duration VexFlowの音符の種類
 * @returns {Note}
 */
function rest(ticks, duration) {
  return { ticks, duration, dots: 0, rest: true, tie: false, tuplet: 0, span: 0 };
}

/**
 * 3連符の中の8分音符を作る関数
 * @returns {Note}
 */
function triplet() {
  return { ticks: 20, duration: "8", dots: 0, rest: false, tie: false, tuplet: 3, span: 60 };
}

/**
 * 部品の一覧
 * 名前: { reading: 読み方, notes: 音符の並び }
 */
export const PATTERNS = {
  // ── 全音符・2分音符・4分音符 ──
  w: { reading: "ターアーアーアー", notes: [note(240, "w")] },
  h: { reading: "ターアー", notes: [note(120, "h")] },
  hr: { reading: "ウーウン", notes: [rest(120, "h")] },
  q: { reading: "タン", notes: [note(60, "q")] },
  qr: { reading: "ウン", notes: [rest(60, "q")] },

  // ── 8分音符 ──
  ee: { reading: "タタ", notes: [note(30, "8"), note(30, "8")] },
  er: { reading: "タッ", notes: [note(30, "8"), rest(30, "8")] },
  re: { reading: "ウタ", notes: [rest(30, "8"), note(30, "8")] },

  // ── 付点 ──
  hd: { reading: "ターアーアー", notes: [note(180, "h", 1)] },
  qde: { reading: "ターアタ", notes: [note(90, "q", 1), note(30, "8")] },
  eqd: { reading: "タターア", notes: [note(30, "8"), note(90, "q", 1)] },

  // ── 16分音符 ──
  ssss: { reading: "タカタカ", notes: [note(15, "16"), note(15, "16"), note(15, "16"), note(15, "16")] },
  ess: { reading: "タンタカ", notes: [note(30, "8"), note(15, "16"), note(15, "16")] },
  sse: { reading: "タカタン", notes: [note(15, "16"), note(15, "16"), note(30, "8")] },
  ds: { reading: "タッカ", notes: [note(45, "8", 1), note(15, "16")] },
  sd: { reading: "タカー", notes: [note(15, "16"), note(45, "8", 1)] },

  // ── シンコペーション・3連符 ──
  ses: { reading: "タターカ", notes: [note(15, "16"), note(30, "8"), note(15, "16")] },
  eqe: { reading: "タターアタ", notes: [note(30, "8"), note(60, "q"), note(30, "8")] },
  trip: { reading: "タタタ", notes: [triplet(), triplet(), triplet()] },
};
