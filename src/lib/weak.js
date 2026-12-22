// 苦手な型を、端末（localStorage）に記録するファイル
//
// 型ごとに「出来」を 0〜1 の数で覚える（1 = できている）。
// 新しい結果ほど強く反映するので、練習してできるようになると苦手から外れる。

import { PATTERNS } from "#lib/patterns.js";

const KEY = "rhythm-card:weak";

/** 新しい結果を反映する割合 */
const RATE = 0.25;

/** 出来がこの数より低い型を「苦手」とする */
const WEAK_LINE = 0.8;

/** 苦手な型に足す出やすさの最大（出来が0なら 1 + 4 = 5倍） */
const BOOST = 4;

/**
 * 記録を読み込む関数
 * @returns {Record<string, number>}
 */
function load() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

/**
 * 結果を記録に足す関数
 * @param {{ key: string, value: number }[]} results 型の名前と出来（0〜1）
 */
export function recordWeak(results) {
  const data = load();
  for (const { key, value } of results) {
    const before = data[key] ?? 1;
    data[key] = before + (value - before) * RATE;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // 保存できないブラウザでは、記録しない
  }
}

/** 型ごとの「何倍出やすくするか」を作る関数 */
export function weakBoost() {
  return Object.fromEntries(Object.entries(load()).map(([key, value]) => [key, 1 + (1 - value) * BOOST]));
}

/** 苦手な型の読み方を、苦手な順に並べる関数 */
export function weakNames() {
  return Object.entries(load())
    .filter(([key, value]) => key in PATTERNS && value < WEAK_LINE)
    .sort((a, b) => a[1] - b[1])
    .map(([key]) => PATTERNS[/** @type {keyof typeof PATTERNS} */ (key)].reading);
}

/** 記録を全部消す関数 */
export function clearWeak() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // 使えないブラウザでは、何もしない
  }
}
