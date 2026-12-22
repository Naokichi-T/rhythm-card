// カードの中身（音符の並び）から、画面表示や再生に使う情報を組み立てる関数

import { BEAT } from "#lib/patterns.js";

/** @import { Unit, Note, PlacedNote } from "#lib/patterns.js" */
/** @import { Meter } from "#lib/meters.js" */

/**
 * @typedef {{ text: string, start: number, ticks: number }} Reading 読み方（start = 小節の頭から）
 * @typedef {{ notes: PlacedNote[], readings: Reading[], keys?: (string | undefined)[] }} Bar 1小節ぶん（keys は部品の名前。自分で作ったリズムにはない）
 * @typedef {{ meter: Meter, bars: Bar[], total: number, notes: PlacedNote[] }} Card
 *   カード1枚（total = 全体の長さ。notes は全小節の音符を並べたもの）
 */

/** 休符を作るときの長さの候補（長い順）：[ティック, 音符の種類, 付点の数] */
/** @type {[number, string, number][]} */
const REST_SIZES = [
  [48, "w", 0],
  [36, "h", 1],
  [24, "h", 0],
  [18, "q", 1],
  [12, "q", 0],
  [9, "8", 1],
  [6, "8", 0],
  [3, "16", 0],
];

/**
 * 指定した長さを、いくつかの休符に分ける関数
 * @param {number} ticks 長さ（ティック）
 * @returns {Note[]}
 */
export function decompose(ticks) {
  /** @type {Note[]} */
  const rests = [];
  let left = ticks;

  for (const [size, duration, dots] of REST_SIZES) {
    while (left >= size) {
      rests.push({
        ticks: size,
        duration,
        dots,
        rest: true,
        triplet: false,
        tie: false,
      });
      left -= size;
    }
  }
  return rests;
}

/**
 * 小節ごとの音符に、位置とタイの情報を付ける関数
 * @param {Meter} meter 拍子
 * @param {{ note: Note, unitIndex: number }[][]} bars 小節ごとの音符
 * @returns {{ all: PlacedNote[], placed: PlacedNote[][] }}
 */
function place(meter, bars) {
  const placed = bars.map((bar, b) => {
    let start = 0;
    return bar.map(({ note, unitIndex }) => {
      /** @type {PlacedNote} */
      const placedNote = {
        ...note,
        start,
        gstart: b * meter.barTicks + start,
        bar: b,
        unitIndex,
        tiedFromPrev: false,
        chainTicks: note.ticks,
      };
      start += note.ticks;
      return placedNote;
    });
  });

  const all = placed.flat();

  // タイは「次が音符」のときだけ有効にする（休符や最後の音符のタイは無効）
  all.forEach((n, i) => {
    const next = all[i + 1];
    if (n.tie && (n.rest || !next || next.rest)) n.tie = false;
    if (n.tie && next) next.tiedFromPrev = true;
  });

  // タイでつながった全体の長さを、先頭の音符に覚えさせる
  all.forEach((n, i) => {
    if (n.tiedFromPrev) return;
    let sum = n.ticks;
    for (let j = i + 1; j < all.length && all[j].tiedFromPrev; j++) sum += all[j].ticks;
    n.chainTicks = sum;
  });

  return { all, placed };
}

/**
 * タイでつながった続きの部品の読み方を作る関数（先頭の「タ」を「ー」にする）
 * @param {string} text 元の読み方
 */
function tieReading(text) {
  const rest = text.slice(1);
  if (rest.startsWith("ン")) return "ー" + rest.slice(1);
  if (rest.startsWith("ー")) return rest;
  return "ー" + rest;
}

/**
 * 音符1つの読み方を作る関数（自分で作ったリズム用）
 * @param {PlacedNote} n
 */
function noteReading(n) {
  if (n.tiedFromPrev) return "ー";

  // 8分より短い・8分前後の音
  if (n.ticks < BEAT) {
    if (n.rest) return "ウ";
    if (n.ticks < 6) return n.start % 6 === 0 ? "タ" : "カ";
    return n.ticks === 9 ? "タッ" : "タ";
  }

  // 4分音符より長い音（8分音符いくつぶんか）
  const eighths = Math.round(n.ticks / 6);
  if (n.rest) {
    return eighths % 2 === 0 ? "ウー".repeat(eighths / 2 - 1) + "ウン" : "ウー".repeat((eighths - 1) / 2) + "ウ";
  }
  if (eighths === 2) return "タン";
  return "ター" + "アー".repeat(Math.floor((eighths - 2) / 2)) + (eighths % 2 ? "ア" : "");
}

/**
 * 部品の並び（小節ごと）から、カードを作る関数
 * @param {Meter} meter 拍子
 * @param {Unit[][]} unitBars 小節ごとの部品の並び
 * @returns {Card}
 */
export function buildFromUnits(meter, unitBars) {
  const raw = unitBars.map((units) => units.flatMap((unit, unitIndex) => unit.notes.map((note) => ({ note, unitIndex }))));
  const { all, placed } = place(meter, raw);

  const bars = placed.map((notes, b) => ({
    notes,
    keys: unitBars[b].map((unit) => unit.key),
    // 部品ごとに、読み方と位置を作る（タイの続きは「ー」から始まる読み方にする）
    readings: unitBars[b].map((unit, u) => {
      const mine = notes.filter((n) => n.unitIndex === u);
      return {
        text: mine[0].tiedFromPrev ? tieReading(unit.reading) : unit.reading,
        start: mine[0].start,
        ticks: mine.reduce((sum, n) => sum + n.ticks, 0),
      };
    }),
  }));

  return { meter, bars, total: meter.barTicks * bars.length, notes: all };
}

/**
 * 自分で入力した音符の並びから、カードを作る関数
 * 入力が足りない部分は休符で埋める。
 * @param {Meter} meter 拍子
 * @param {number} barCount 小節の数
 * @param {Note[]} items 入力した音符・休符の並び
 * @returns {Card}
 */
export function buildCustom(meter, barCount, items) {
  /** @type {Note[][]} */
  const bars = Array.from({ length: barCount }, () => []);
  let used = 0;

  for (const item of items) {
    const b = Math.floor(used / meter.barTicks);
    // 小節に入りきらない音は使わない
    if (b >= barCount || (used % meter.barTicks) + item.ticks > meter.barTicks) break;
    bars[b].push({ ...item, triplet: false });
    used += item.ticks;
  }

  // 足りない分を休符で埋める
  for (const bar of bars) {
    const sum = bar.reduce((total, n) => total + n.ticks, 0);
    bar.push(...decompose(meter.barTicks - sum));
  }

  const { all, placed } = place(
    meter,
    bars.map((bar) => bar.map((note, unitIndex) => ({ note, unitIndex }))),
  );

  return {
    meter,
    bars: placed.map((notes) => ({
      notes,
      readings: notes.map((n) => ({ text: noteReading(n), start: n.start, ticks: n.ticks })),
    })),
    total: meter.barTicks * barCount,
    notes: all,
  };
}
