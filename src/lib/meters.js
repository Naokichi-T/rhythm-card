// 拍子の定義
//
// ticks は長さの単位（4分音符 = 12）。
//   beats      : 1小節の拍の数（メトロノームのクリックとカウントインの数）
//   beatTicks  : 1拍の長さ（2/2は2分音符、6/8は付点4分音符が1拍）
//   barTicks   : 1小節の長さ
//   groupTicks : 8分音符・16分音符の連桁（はり）をまとめる長さ

/**
 * @typedef {{ name: string, beats: number, beatTicks: number, barTicks: number, groupTicks: number }} Meter 拍子
 */

/** @type {Record<string, Meter>} */
export const METERS = {
  "4/4": { name: "4/4", beats: 4, beatTicks: 12, barTicks: 48, groupTicks: 12 },
  "3/4": { name: "3/4", beats: 3, beatTicks: 12, barTicks: 36, groupTicks: 12 },
  "2/4": { name: "2/4", beats: 2, beatTicks: 12, barTicks: 24, groupTicks: 12 },
  "2/2": { name: "2/2", beats: 2, beatTicks: 24, barTicks: 48, groupTicks: 12 },
  "6/8": { name: "6/8", beats: 2, beatTicks: 18, barTicks: 36, groupTicks: 18 },
};

/** 画面に出す拍子の順番 */
export const METER_NAMES = ["4/4", "3/4", "2/4", "2/2", "6/8"];
