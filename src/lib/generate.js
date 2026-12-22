// 問題を自動で作るファイル
//
// patterns.js の部品をランダムに並べて、cards.js と同じ書き方の文字列を作る。
//   例："ee q ssss~ q"（1小節）、"q q h~ | ee q q"（2小節）
// そのため、画面や再生の側は、用意したカードと同じように扱える。

import { PATTERNS, BEAT } from "#lib/patterns.js";
import { toUnits } from "#lib/cards.js";
import { buildFromUnits } from "#lib/rhythm.js";
import { METERS } from "#lib/meters.js";

/** @typedef {keyof typeof PATTERNS} Key 部品の名前 */
/** @typedef {Partial<Record<string, number>>} Boost 苦手な部品を何倍出やすくするか */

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
 * @param {Boost} [boost] 苦手の倍率
 * @returns {Key}
 */
function pick(keys, boost) {
  /** @param {Key} key */
  const weight = (key) => (WEIGHTS[key] ?? 3) * (boost?.[key] ?? 1);
  let left = Math.random() * keys.reduce((sum, key) => sum + weight(key), 0);
  for (const key of keys) {
    left -= weight(key);
    if (left < 0) return key;
  }
  return keys[keys.length - 1];
}

/**
 * 1小節ぶんの部品を並べる関数
 * そのレベルの新しい部品が入っていて、休符が多すぎないものができるまで作り直す。
 * @param {number} level レベル（0から）
 * @param {Boost} [boost] 苦手の倍率
 * @returns {Key[]}
 */
function makeBar(level, boost) {
  const usable = NEW_UNITS.slice(0, level + 1).flat();

  while (true) {
    /** @type {Key[]} */
    const keys = [];
    let beat = 0;
    while (beat < BEATS) {
      const key = pick(
        usable.filter((k) => fits(k, beat)),
        boost,
      );
      keys.push(key);
      beat += beatsOf(key);
    }

    const hasNew = keys.some((k) => NEW_UNITS[level].includes(k));
    if (hasNew && restTicks(keys) <= MAX_REST) return keys;
  }
}

/**
 * 休符の長さの合計を調べる関数
 * @param {Key[]} keys
 */
function restTicks(keys) {
  return keys
    .flatMap((k) => PATTERNS[k].notes)
    .filter((n) => n.rest)
    .reduce((sum, n) => sum + n.ticks, 0);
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
 * @param {Boost} [options.boost] 苦手な部品を出やすくする倍率
 * @returns {string} cards.js と同じ書き方の文字列
 */
export function generateCard({ level, bars, tie, previous, boost }) {
  while (true) {
    const barKeys = Array.from({ length: bars }, () => makeBar(level, boost));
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

// ── ここから聴き当て ──

/**
 * 叩く位置の並びを文字列にする関数（同じなら、手拍子では同じに聞こえる）
 * @param {string} text cards.js と同じ書き方の文字列
 */
function soundOf(text) {
  return buildFromUnits(METERS["4/4"], toUnits(text))
    .notes.filter((n) => !n.rest && !n.tiedFromPrev)
    .map((n) => n.gstart)
    .join(",");
}

/**
 * 1〜2拍だけ違うリズムを1つ作る関数（作れなければ null）
 * @param {string} answer 正解
 * @param {number} level レベル（0から）
 * @returns {string | null}
 */
function changeOne(answer, level) {
  const bars = answer.split(" | ").map((bar) => bar.split(" "));
  const tokens = bars[Math.floor(Math.random() * bars.length)];

  // 入れ替えられる場所（部品の区切りにそろった、1拍か2拍ぶん）を集める
  /** @type {{ index: number, count: number, beat: number, length: number }[]} */
  const spans = [];
  let beat = 0;
  for (let i = 0; i < tokens.length; i++) {
    let length = 0;
    for (let j = i; j < tokens.length; j++) {
      length += beatsOf(/** @type {Key} */ (tokens[j].replace("~", "")));
      if (length > 2) break;
      spans.push({ index: i, count: j - i + 1, beat, length });
    }
    beat += beatsOf(/** @type {Key} */ (tokens[i].replace("~", "")));
  }
  if (spans.length === 0) return null;
  const span = spans[Math.floor(Math.random() * spans.length)];

  // 同じ長さになるように、部品を並べ直す
  const usable = NEW_UNITS.slice(0, level + 1).flat();
  /** @type {string[]} */
  const fill = [];
  let at = span.beat;
  const end = span.beat + span.length;
  while (at < end) {
    const key = pick(usable.filter((k) => fits(k, at) && at + beatsOf(k) <= end));
    fill.push(key);
    at += beatsOf(key);
  }
  // タイは同じ場所に残す
  if (tokens[span.index + span.count - 1].endsWith("~")) fill[fill.length - 1] += "~";
  tokens.splice(span.index, span.count, ...fill);

  // 休符が多すぎるものは使わない
  const tooManyRests = bars.some((bar) => restTicks(bar.map((t) => /** @type {Key} */ (t.replace("~", "")))) > MAX_REST);
  return tooManyRests ? null : bars.map((bar) => bar.join(" ")).join(" | ");
}

/**
 * 聴き当ての問題（正解と、選択肢3つ）を作る関数
 * @param {Parameters<typeof generateCard>[0]} options
 * @returns {{ answer: string, choices: string[] }}
 */
export function generateQuiz(options) {
  while (true) {
    const answer = generateCard(options);
    const choices = [answer];
    const sounds = [soundOf(answer)];

    for (let i = 0; i < 200 && choices.length < 3; i++) {
      const other = changeOne(answer, options.level);
      if (!other) continue;
      // タイありのときは、選択肢にもタイが残っているものだけにする
      if (options.tie && !buildFromUnits(METERS["4/4"], toUnits(other)).notes.some((n) => n.tiedFromPrev)) continue;
      const sound = soundOf(other);
      if (sounds.includes(sound)) continue;
      choices.push(other);
      sounds.push(sound);
    }
    // 3つそろわなければ、正解から作り直す
    if (choices.length < 3) continue;

    // 正解の位置を混ぜる
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [choices[i], choices[j]] = [choices[j], choices[i]];
    }
    return { answer, choices };
  }
}

/**
 * 正解の中で、別の選択肢と違っている部品の名前を調べる関数（苦手の記録用）
 * @param {string} answer 正解
 * @param {string} other 別の選択肢
 * @returns {string[]}
 */
export function differentUnits(answer, other) {
  /**
   * 部品を「小節・拍・名前」の文字列にする
   * @param {string} text
   */
  const list = (text) =>
    text.split(" | ").flatMap((bar, b) => {
      let beat = 0;
      return bar.split(" ").map((token) => {
        const key = /** @type {Key} */ (token.replace("~", ""));
        const item = { id: `${b}:${beat}:${key}`, key };
        beat += beatsOf(key);
        return item;
      });
    });

  const others = new Set(list(other).map((item) => item.id));
  return list(answer)
    .filter((item) => !others.has(item.id))
    .map((item) => item.key);
}
