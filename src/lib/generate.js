// 問題を自動で作るファイル
//
// patterns.js の部品をランダムに並べて、cards.js と同じ書き方の文字列を作る。
//   例："ee q ssss~ q"（1小節）、"q q h~ | ee q q"（2小節）
// そのため、画面や再生の側は、用意したカードと同じように扱える。

import { PATTERNS, BEAT } from "#lib/patterns.js";

/** @typedef {keyof typeof PATTERNS} Key 部品の名前 */

/** レベルごとに新しく出てくる部品（下のレベルの部品も混ぜて使う） */
/** @type {Key[][]} */
const NEW_UNITS = [
  ["q", "qr", "h", "hr", "w"],
  ["ee", "er", "re"],
  ["hd", "qde", "eqd"],
  ["ssss", "ess", "sse", "ds", "sd"],
  ["ses", "eqe", "trip"],
];

/** 1小節の拍の数（自動生成は4/4だけ） */
const BEATS = 4;

/** 休符の長さの上限（1小節あたり。2拍ぶん） */
const MAX_REST = BEAT * 2;

/** 出やすさ（書いていない部品は3）。全音符や2分休符は出にくくする */
/** @type {Partial<Record<Key, number>>} */
const WEIGHTS = { w: 1, hr: 1, qr: 2 };

/**
 * 部品の長さ（拍の数）を調べる関数
 * @param {Key} key
 */
function beatsOf(key) {
  return PATTERNS[key].notes.reduce((sum, n) => sum + n.ticks, 0) / BEAT;
}

/**
 * その拍の位置に置けるかを調べる関数（読みやすい並びにするため）
 * @param {Key} key
 * @param {number} beat 何拍目か（0から）
 */
function fits(key, beat) {
  const length = beatsOf(key);
  if (beat + length > BEATS) return false;
  if (length === 2) return beat === 0 || beat === 2; // 2拍の部品は1拍目か3拍目
  if (length === 3) return beat <= 1; // 付点2分音符は1拍目か2拍目
  return true;
}

/**
 * 出やすさに合わせて、部品を1つ選ぶ関数
 * @param {Key[]} keys 候補
 * @returns {Key}
 */
function pick(keys) {
  const total = keys.reduce((sum, key) => sum + (WEIGHTS[key] ?? 3), 0);
  let left = Math.random() * total;
  for (const key of keys) {
    left -= WEIGHTS[key] ?? 3;
    if (left < 0) return key;
  }
  return keys[keys.length - 1];
}

/**
 * 1小節ぶんの部品を並べる関数
 * そのレベルの新しい部品が入っていて、休符が多すぎないものができるまで作り直す。
 * @param {number} level レベル（0から）
 * @returns {Key[]}
 */
function makeBar(level) {
  const usable = NEW_UNITS.slice(0, level + 1).flat();

  while (true) {
    /** @type {Key[]} */
    const keys = [];
    let beat = 0;
    while (beat < BEATS) {
      const key = pick(usable.filter((k) => fits(k, beat)));
      keys.push(key);
      beat += beatsOf(key);
    }

    const hasNew = keys.some((k) => NEW_UNITS[level].includes(k));
    const restTicks = keys
      .flatMap((k) => PATTERNS[k].notes)
      .filter((n) => n.rest)
      .reduce((sum, n) => sum + n.ticks, 0);
    if (hasNew && restTicks <= MAX_REST) return keys;
  }
}

/**
 * タイを付けられる場所（部品と部品の境目）を調べる関数
 * 左の部品の最後と、右の部品の最初がどちらも音符ならつなげられる。
 * @param {Key[]} keys 全部の小節の部品を1列に並べたもの
 * @returns {number[]} 左側の部品の番号
 */
function tiePlaces(keys) {
  const places = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const last = PATTERNS[keys[i]].notes.at(-1);
    const first = PATTERNS[keys[i + 1]].notes[0];
    if (last && !last.rest && !first.rest) places.push(i);
  }
  return places;
}

/**
 * 問題を1つ作る関数
 * @param {object} options
 * @param {number} options.level レベル（0から）
 * @param {number} options.bars 小節の数（1か2）
 * @param {boolean} options.tie タイを付けるか
 * @param {string} [options.previous] 直前の問題（同じものが続かないようにする）
 * @returns {string} cards.js と同じ書き方の文字列
 */
export function generateCard({ level, bars, tie, previous }) {
  while (true) {
    const barKeys = Array.from({ length: bars }, () => makeBar(level));
    const flat = barKeys.flat();
    /** @type {string[]} 部品の名前（タイを付けるものには後で "~" を足す） */
    const tokens = [...flat];

    if (tie) {
      const places = tiePlaces(flat);
      // タイを付ける場所がなければ作り直す（全音符だけの小節など）
      if (places.length === 0) continue;

      // 2小節のときは、半分の確率で小節をまたぐタイにする（できる場合）
      const cross = barKeys[0].length - 1;
      const useCross = bars === 2 && places.includes(cross) && Math.random() < 0.5;
      const at = useCross ? cross : places[Math.floor(Math.random() * places.length)];
      tokens[at] += "~";
    }

    // 小節ごとに区切って、1つの文字列にする
    let used = 0;
    const text = barKeys.map((keys) => tokens.slice(used, (used += keys.length)).join(" ")).join(" | ");
    if (text !== previous) return text;
  }
}
