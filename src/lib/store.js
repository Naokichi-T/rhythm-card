// 「自分で作る」で保存したリズムを、端末（localStorage）に出し入れする関数

/** @import { Note } from "#lib/patterns.js" */

/**
 * @typedef {{ id: string, name: string, meter: string, grouping?: string, barCount: number, items: Note[], v?: number }} Saved
 *   保存したリズム（grouping は数え方、v はデータの形の番号）
 */

/** 今のデータの形の番号（2 は「4分音符 = 60ティック」） */
export const VERSION = 2;

const KEY = "rhythm-card:custom";

/**
 * 前の形（4分音符 = 12ティック）で保存したリズムを、今の形に直す関数
 * @param {any} entry 保存されていたリズム
 * @returns {Saved}
 */
function upgrade(entry) {
  if (entry.v === VERSION) return entry;
  const items = entry.items.map((/** @type {any} */ { triplet, ...n }) => ({ ...n, ticks: n.ticks * 5, tuplet: 0, span: 0 }));
  return { ...entry, items, v: VERSION };
}

/**
 * 保存したリズムの一覧を読み込む関数
 * @returns {Saved[]}
 */
export function loadSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.map(upgrade) : [];
  } catch {
    return [];
  }
}

/**
 * リズムの一覧を保存する関数
 * @param {Saved[]} list
 */
export function writeSaved(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 保存できないブラウザでは、今回だけ使う
  }
}
