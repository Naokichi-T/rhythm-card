// 「自分で作る」で保存したリズムを、端末（localStorage）に出し入れする関数

/** @import { Note } from "#lib/patterns.js" */

/**
 * @typedef {{ id: string, name: string, meter: string, barCount: number, items: Note[] }} Saved 保存したリズム
 */

const KEY = "rhythm-card:custom";

/**
 * 保存したリズムの一覧を読み込む関数
 * @returns {Saved[]}
 */
export function loadSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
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
