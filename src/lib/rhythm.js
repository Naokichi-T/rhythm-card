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
  [360, "w", 1],
  [240, "w", 0],
  [180, "h", 1],
  [120, "h", 0],
  [90, "q", 1],
  [60, "q", 0],
  [45, "8", 1],
  [30, "8", 0],
  [15, "16", 0],
];

/** 楽譜の1段に入れる長さの上限（4分音符6つぶん） */
const ROW_MAX = 360;

/** 連符の「ふつうの音符いくつぶんの長さか」（3連は2つぶん、5連・6連は4つぶん） */
export const NORMAL_COUNT = /** @type {Record<number, number>} */ ({ 3: 2, 5: 4, 6: 4 });

/** ふつうの音符の長さから、VexFlowの種類を調べる表 */
export const BASE_DURATIONS = /** @type {Record<number, string>} */ ({ 15: "16", 30: "8", 60: "q", 120: "h" });

/**
 * 休符を1つ作る関数
 * @param {number} ticks 長さ
 * @param {string} duration VexFlowの種類
 * @param {number} [dots] 付点の数
 * @returns {Note}
 */
function makeRest(ticks, duration, dots = 0) {
  return { ticks, duration, dots, rest: true, tie: false, tuplet: 0, span: 0 };
}

/**
 * 小節の中の指定した範囲を、拍の区切りに合わせて休符に分ける関数
 * @param {Meter} meter 拍子
 * @param {number} start 始まりの位置（小節の頭から）
 * @param {number} length 長さ
 * @returns {Note[]}
 */
export function decompose(meter, start, length) {
  // 小節まるごとが空いていて、1つの休符で書けるときは1つにする
  if (start === 0 && length === meter.barTicks) {
    const whole = REST_SIZES.find(([size]) => size === length);
    if (whole) return [makeRest(...whole)];
  }

  /** @type {Note[]} */
  const rests = [];
  const end = start + length;
  let at = start;

  while (at < end) {
    // 4/4で、前半や後半がまるごと空いているときは2分休符にする
    if (meter.name === "4/4" && at % 120 === 0 && end - at >= 120) {
      rests.push(makeRest(120, "h"));
      at += 120;
      continue;
    }
    // 次の拍の区切りまでで、いちばん長い休符を選ぶ
    const next = meter.beatStarts.find((s) => s > at) ?? meter.barTicks;
    const limit = Math.min(next, end) - at;
    const found = REST_SIZES.find(([size]) => size <= limit);
    if (!found) break;
    rests.push(makeRest(...found));
    at += found[0];
  }
  return rests;
}

/**
 * まだ中身が足りない連符を調べる関数（なければ null）
 * @param {Note[]} items 入力した音符の並び
 * @returns {{ tuplet: number, span: number, group: number | string, used: number } | null}
 */
export function openTuplet(items) {
  const last = items.at(-1);
  if (!last?.tuplet || last.group === undefined) return null;
  const used = items.filter((n) => n.group === last.group).reduce((sum, n) => sum + n.ticks, 0);
  return used < last.span ? { tuplet: last.tuplet, span: last.span, group: last.group, used } : null;
}

/**
 * 連符の空いているところを埋める休符を作る関数
 * @param {{ tuplet: number, span: number, group: number | string, used: number }} frame 連符の枠
 * @returns {Note[]}
 */
export function tupletRests(frame) {
  const slot = frame.span / frame.tuplet;
  const duration = BASE_DURATIONS[frame.span / NORMAL_COUNT[frame.tuplet]];
  return Array.from({ length: (frame.span - frame.used) / slot }, () => ({
    ticks: slot,
    duration,
    dots: 0,
    rest: true,
    tie: false,
    tuplet: frame.tuplet,
    span: frame.span,
    group: frame.group,
  }));
}

/**
 * 1小節を、楽譜の段に分ける関数（長い小節だけ2段以上になる）
 * 音符や連符の途中では切らず、できるだけ拍の区切りで、同じくらいの長さに分ける。
 * @param {Meter} meter 拍子
 * @param {PlacedNote[]} notes その小節の音符
 * @returns {{ from: number, to: number }[]}
 */
export function splitRows(meter, notes) {
  /** @type {{ from: number, to: number }[]} */
  const rows = [];
  // 切ってよい場所：音符の始まり（連符の中は、先頭だけ）
  const cuts = notes.filter((n, i) => i > 0 && !(n.tuplet && notes[i - 1].group === n.group)).map((n) => n.start);
  let from = 0;

  while (meter.barTicks - from > ROW_MAX) {
    const rest = meter.barTicks - from;
    const target = from + rest / Math.ceil(rest / ROW_MAX);
    const usable = cuts.filter((c) => c > from && c <= from + ROW_MAX);
    if (usable.length === 0) break;

    const onBeat = usable.filter((c) => meter.beatStarts.includes(c));
    // 目標に近い場所を選ぶ（拍の区切りがあれば、そちらを優先）
    const candidates = onBeat.length > 0 ? onBeat : usable;
    const to = candidates.reduce((best, c) => (Math.abs(c - target) < Math.abs(best - target) ? c : best));
    rows.push({ from, to });
    from = to;
  }
  rows.push({ from, to: meter.barTicks });
  return rows;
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
  // 連符の中の音は、長さにかかわらず短く読む
  if (n.tuplet) return n.rest ? "ウ" : "タ";

  // 4分音符より短い音
  if (n.ticks < BEAT) {
    if (n.rest) return "ウ";
    if (n.ticks < 30) return n.start % 30 === 0 ? "タ" : "カ";
    return n.ticks === 45 ? "タッ" : "タ";
  }

  // 4分音符以上の音（8分音符いくつぶんか）
  const eighths = Math.round(n.ticks / 30);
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
  const raw = unitBars.map((units, b) =>
    units.flatMap((unit, unitIndex) =>
      // 連符には、部品ごとの目印を付ける
      unit.notes.map((note) => ({ note: note.tuplet ? { ...note, group: `${b}-${unitIndex}` } : note, unitIndex })),
    ),
  );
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
 * @param {{ tuplet: number, span: number, group: number | string, used: number } | null} [frame] 作ったばかりで、まだ空の連符の枠
 * @returns {Card}
 */
export function buildCustom(meter, barCount, items, frame = null) {
  // 中身が足りない連符は、休符を足して形を整える
  const open = openTuplet(items) ?? frame;
  const allItems = open ? [...items, ...tupletRests(open)] : items;

  /** @type {Note[][]} */
  const bars = Array.from({ length: barCount }, () => []);
  let used = 0;

  for (const item of allItems) {
    const b = Math.floor(used / meter.barTicks);
    // 小節に入りきらない音は使わない
    if (b >= barCount || (used % meter.barTicks) + item.ticks > meter.barTicks) break;
    bars[b].push({ ...item });
    used += item.ticks;
  }

  // 足りない分を休符で埋める
  for (const bar of bars) {
    const sum = bar.reduce((total, n) => total + n.ticks, 0);
    bar.push(...decompose(meter, sum, meter.barTicks - sum));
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
