// 拍子の定義
//
// 長さは「ティック」という数で表す。4分音符 = 60ティック。
// 60にしておくと、16分（15）も、3連符・5連符・6連符も整数で表せる。
//
// 拍子は「分子 / 分母」と「数え方（区切り）」から、そのつど組み立てる。
//   数え方 "1"     ：分母の音符1つを1拍として数える（6/4なら4分音符で6拍）
//   数え方 "3+3"   ：まとめて数える（6/8なら付点4分音符で2拍）
//   数え方 "3+2"   ：長さの違う拍を作る（5拍子・7拍子）

/**
 * @typedef {{
 *   name: string,
 *   num: number,
 *   den: number,
 *   unit: number,
 *   grouping: string,
 *   beats: number[],
 *   beatStarts: number[],
 *   barTicks: number,
 *   tempoTicks: number,
 *   beamStarts: number[],
 *   subStarts: number[]
 * }} Meter 拍子
 *   unit       : 分母の音符1つの長さ
 *   beats      : 拍ごとの長さ（メトロノームのクリックとカウントインの数）
 *   beatStarts : 拍が始まる位置（小節の頭から）
 *   barTicks   : 1小節の長さ
 *   tempoTicks : テンポの「1拍」にあたる長さ
 *   beamStarts : 8分・16分音符の連桁（はり）をまとめる区切りの位置
 *   subStarts  : メトロノーム「2倍」で、拍の間に鳴らす位置
 */

/** 4分音符の長さ */
const QUARTER = 60;

/** よく使う拍子（ボタンで選べるもの）：[分子, 分母] */
export const QUICK_METERS = [
  [4, 4],
  [3, 4],
  [2, 4],
  [2, 2],
  [3, 8],
  [6, 8],
];

/** プルダウンで選べる分子 */
export const NUMERATORS = Array.from({ length: 16 }, (_, i) => i + 1);

/** プルダウンで選べる分母 */
export const DENOMINATORS = [2, 4, 8, 16];

/** 分母の音符の名前 */
const NOTE_NAMES = /** @type {Record<number, string>} */ ({ 2: "2分音符", 4: "4分音符", 8: "8分音符", 16: "16分音符" });

/** 分母の音符3つぶん（付点の音符）の名前 */
const DOTTED_NAMES = /** @type {Record<number, string>} */ ({ 2: "付点全音符", 4: "付点2分音符", 8: "付点4分音符", 16: "付点8分音符" });

/**
 * 3つずつの区切りを作る関数（9なら "3+3+3"）
 * @param {number} num 分子（3の倍数）
 */
function threes(num) {
  return Array(num / 3)
    .fill(3)
    .join("+");
}

/**
 * その拍子で選べる数え方の一覧を作る関数
 * @param {number} num 分子
 * @param {number} den 分母
 * @returns {{ id: string, label: string }[]}
 */
export function countOptions(num, den) {
  const options = [{ id: "1", label: `${NOTE_NAMES[den]}で${num}拍` }];

  if (num % 3 === 0) {
    options.push({ id: threes(num), label: `${DOTTED_NAMES[den]}で${num / 3}拍` });
  }
  const uneven = num === 5 ? ["3+2", "2+3"] : num === 7 ? ["2+2+3", "2+3+2", "3+2+2"] : [];
  for (const id of uneven) options.push({ id, label: `${id}にまとめる` });

  return options;
}

/**
 * 最初に選んでおく数え方を決める関数
 * @param {number} num 分子
 * @param {number} den 分母
 */
export function defaultGrouping(num, den) {
  if (den >= 8 && num >= 6 && num % 3 === 0) return threes(num);
  if (den >= 8 && num === 5) return "3+2";
  if (den >= 8 && num === 7) return "2+2+3";
  return "1";
}

/**
 * 長さの並びから、それぞれが始まる位置を作る関数
 * @param {number[]} lengths
 */
function startsOf(lengths) {
  let at = 0;
  return lengths.map((length) => {
    const start = at;
    at += length;
    return start;
  });
}

/**
 * 連桁をまとめる区切りの位置を作る関数
 * @param {number} num 分子
 * @param {number} den 分母
 * @param {string} grouping 数え方
 */
function beamStartsOf(num, den, grouping) {
  const unit = (QUARTER * 4) / den;
  const barTicks = unit * num;

  // 8分・16分の拍子で、3拍子系と5・7拍子は、まとまりごとにつなぐ
  if (den >= 8 && (num % 3 === 0 || num === 5 || num === 7)) {
    const id = num % 3 === 0 ? threes(num) : grouping !== "1" ? grouping : defaultGrouping(num, den);
    return startsOf(id.split("+").map((n) => Number(n) * unit));
  }
  // それ以外は、4分音符ごと
  return Array.from({ length: Math.ceil(barTicks / QUARTER) }, (_, i) => i * QUARTER);
}

/**
 * 拍子を組み立てる関数
 * @param {number} num 分子
 * @param {number} den 分母
 * @param {string} [grouping] 数え方（省略したり、使えない値のときは最初の数え方）
 * @returns {Meter}
 */
export function createMeter(num, den, grouping) {
  const id = countOptions(num, den).some((o) => o.id === grouping) ? /** @type {string} */ (grouping) : defaultGrouping(num, den);
  const unit = (QUARTER * 4) / den;
  const beats = id === "1" ? Array(num).fill(unit) : id.split("+").map((n) => Number(n) * unit);
  const beatStarts = startsOf(beats);

  // 長さがそろっている拍はその長さ、そろっていない拍は「2つぶん」をテンポの1拍にする
  const even = beats.every((b) => b === beats[0]);

  // 「2倍」：分母の音符で数えるときは拍の半分、まとめて数えるときは分母の音符ごと
  const subStarts = beats.flatMap((length, i) => {
    const step = id === "1" ? length / 2 : unit;
    const list = [];
    for (let at = step; at < length; at += step) list.push(beatStarts[i] + at);
    return list;
  });

  return {
    name: `${num}/${den}`,
    num,
    den,
    unit,
    grouping: id,
    beats,
    beatStarts,
    barTicks: unit * num,
    tempoTicks: even ? beats[0] : unit * 2,
    beamStarts: beamStartsOf(num, den, id),
    subStarts,
  };
}

/** 用意したカード・自動生成・聴き当てで使う拍子 */
export const METERS = { "4/4": createMeter(4, 4) };
