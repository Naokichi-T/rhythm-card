// 部品の並びから、画面表示や再生に使う情報を組み立てる関数

/** @import { Unit, PlacedNote } from "#lib/patterns.js" */

/**
 * 1小節ぶんの音符を、始まりの位置（ティック）付きで並べる関数
 * @param {Unit[]} units 部品の配列
 * @returns {PlacedNote[]} 音符の配列（start = 小節の頭から何ティック目か）
 */
export function toNotes(units) {
  let start = 0;
  /** @type {PlacedNote[]} */
  const notes = [];

  units.forEach((unit, unitIndex) => {
    for (const n of unit.notes) {
      notes.push({ ...n, start, unitIndex });
      start += n.ticks;
    }
  });

  return notes;
}

/**
 * 部品ごとの「読み方」と始まりの位置を作る関数
 * @param {Unit[]} units
 */
export function toReadings(units) {
  let start = 0;

  return units.map((unit) => {
    const ticks = unit.notes.reduce((sum, n) => sum + n.ticks, 0);
    const reading = { text: unit.reading, start, ticks };
    start += ticks;
    return reading;
  });
}
