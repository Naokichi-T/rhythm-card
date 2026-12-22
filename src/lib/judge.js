// タップのタイミングと長さを判定する関数
//
// 時刻はすべて「秒」。お手本の音が鳴る時刻と、押した・離した時刻を比べる。

/** 叩き始め：この差（秒）までは「ちょうど」 */
const GOOD = 0.1;

/** 叩き始め：この差（秒）まではその音を叩いたとみなす。超えたら「余分」 */
export const MATCH = 0.25;

/** 長さ：音符の長さのこの割合より早く離すと「短い」 */
const SHORT_RATIO = 0.6;

/** 長さ：音符が終わってからこの時間（秒）より後まで押していると「長い」 */
export const LONG_MARGIN = 0.25;

/**
 * 判定の係を作る関数
 */
export function createJudge() {
  /**
   * 叩くはずの音
   * duration が 0 の音は、長さを判定しない
   * @type {{ bar: number, time: number, duration: number, unit?: string, diff: number, hit: boolean, length: "ok" | "short" | "long" | null }[]}
   */
  let onsets = [];
  /** @type {{ bar: number, start: number, length: number }[]} 叩く番の始まりの時刻と長さ */
  let bars = [];
  /** @type {{ bar: number, diff: number | null }[]} タップの記録（diff が null は余分） */
  let taps = [];
  /** 今押している指と、叩いた音の組 */
  const holding = new Map();

  return {
    /**
     * 叩く番の始まりを覚える関数
     * @param {number} bar 何周目か（0から）
     * @param {number} start 始まりの時刻
     * @param {number} [length] 長さ（秒）。これより後のタップは数えない（まねっこのお手本中など）
     */
    addBar(bar, start, length = Infinity) {
      bars.push({ bar, start, length });
    },

    /**
     * 叩くはずの音を覚える関数
     * @param {number} bar 何小節目か
     * @param {number} time 鳴る時刻
     * @param {number} duration 長さを判定する音は長さ（秒）、しない音は0
     * @param {string} [unit] その音がある部品の名前（苦手の記録に使う）
     */
    addOnset(bar, time, duration, unit) {
      onsets.push({ bar, time, duration, unit, diff: 0, hit: false, length: null });
    },

    /**
     * 押したときの判定をする関数
     * @param {number} time 押した時刻
     * @param {number | string} id どの指（キー）で押したか
     * @returns {"good" | "early" | "late" | "extra" | null} null はカウントイン中やお手本中
     */
    press(time, id) {
      // まだ叩かれていない音の中で、いちばん近いものを探す
      let best = null;
      for (const o of onsets) {
        if (o.hit || Math.abs(time - o.time) > MATCH) continue;
        if (!best || Math.abs(time - o.time) < Math.abs(time - best.time)) best = o;
      }

      if (best) {
        best.hit = true;
        if (best.duration) holding.set(id, { onset: best, pressed: time });
        const diff = time - best.time;
        best.diff = diff;
        taps.push({ bar: best.bar, diff });
        if (Math.abs(diff) <= GOOD) return "good";
        return diff < 0 ? "early" : "late";
      }

      // どの小節の余分なタップかを調べる
      const current = bars.filter((b) => b.start <= time + MATCH).at(-1);
      if (!current || time > current.start + current.length + MATCH) return null;
      taps.push({ bar: current.bar, diff: null });
      return "extra";
    },

    /**
     * 指を離したときに、長さを判定する関数
     * @param {number} time 離した時刻
     * @param {number | string} id どの指（キー）を離したか
     * @returns {"ok" | "short" | "long" | null} null は長さを判定しない音
     */
    release(time, id) {
      const held = holding.get(id);
      if (!held) return null;
      holding.delete(id);

      const { onset, pressed } = held;
      // 小節の結果を出すときに「長い」と決まっていたら、そのまま
      if (onset.length) return onset.length;

      if (time - pressed < onset.duration * SHORT_RATIO) onset.length = "short";
      else if (time > onset.time + onset.duration + LONG_MARGIN) onset.length = "long";
      else onset.length = "ok";
      return onset.length;
    },

    /**
     * 1小節の結果をまとめる関数
     * @param {number} bar 何小節目か
     */
    summary(bar) {
      const expected = onsets.filter((o) => o.bar === bar);
      const mine = taps.filter((t) => t.bar === bar);
      const diffs = mine.flatMap((t) => (t.diff === null ? [] : [t.diff]));

      // この時点でまだ押している音は「長い」
      for (const { onset } of holding.values()) {
        if (onset.bar === bar) onset.length ??= "long";
      }

      const good = diffs.filter((d) => Math.abs(d) <= GOOD).length;
      const early = diffs.filter((d) => d < -GOOD).length;
      const late = diffs.filter((d) => d > GOOD).length;
      const extra = mine.length - diffs.length;
      const miss = expected.filter((o) => !o.hit).length;

      const lengthTotal = expected.filter((o) => o.duration).length;
      const lengthOk = expected.filter((o) => o.length === "ok").length;
      const lengthShort = expected.filter((o) => o.length === "short").length;
      const lengthLong = expected.filter((o) => o.length === "long").length;

      // 叩き始め：ちょうど＝1点、早い・遅い＝0.5点。長さ：ちょうど＝1点。
      // 余分なタップがあると下がる
      const total = expected.length + lengthTotal + extra;
      const points = good + (early + late) * 0.5 + lengthOk;
      const score = total ? Math.round((points / total) * 100) : 0;

      // ずれの平均（ミリ秒）。プラスは遅め、マイナスは早め
      const average = diffs.length ? Math.round((diffs.reduce((sum, d) => sum + d, 0) / diffs.length) * 1000) : null;

      // 部品ごとの出来（1 = ちょうど、0.5 = 早い・遅い、0 = 抜け。長さを外すと半分）
      const units = expected.flatMap((o) => {
        if (!o.unit) return [];
        let value = !o.hit ? 0 : Math.abs(o.diff) <= GOOD ? 1 : 0.5;
        if (o.duration && o.length !== "ok") value *= 0.5;
        return [{ key: o.unit, value }];
      });

      return {
        // 1回も叩いていない周は、苦手の記録に入れない
        played: mine.length > 0,
        units,
        good,
        early,
        late,
        extra,
        miss,
        lengthTotal,
        lengthOk,
        lengthShort,
        lengthLong,
        score,
        average,
      };
    },
  };
}

/** @typedef {ReturnType<ReturnType<typeof createJudge>["summary"]>} Summary */
