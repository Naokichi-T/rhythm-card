// タップのタイミングを判定する関数
//
// 時刻はすべて「秒」。お手本の音が鳴る時刻と、タップした時刻を比べる。

/** この差（秒）までは「ちょうど」 */
const GOOD = 0.06;

/** この差（秒）まではその音を叩いたとみなす。超えたら「余分」 */
export const MATCH = 0.18;

/**
 * 判定の係を作る関数
 */
export function createJudge() {
  /** @type {{ bar: number, time: number, hit: boolean }[]} 叩くはずの音 */
  let onsets = [];
  /** @type {{ bar: number, start: number }[]} 小節の始まりの時刻 */
  let bars = [];
  /** @type {{ bar: number, diff: number | null }[]} タップの記録（diff が null は余分） */
  let taps = [];

  return {
    /**
     * 小節の始まりを覚える関数
     * @param {number} bar 何小節目か（0から）
     * @param {number} start 始まりの時刻
     */
    addBar(bar, start) {
      bars.push({ bar, start });
    },

    /**
     * 叩くはずの音を覚える関数
     * @param {number} bar 何小節目か
     * @param {number} time 鳴る時刻
     */
    addOnset(bar, time) {
      onsets.push({ bar, time, hit: false });
    },

    /**
     * タップを判定する関数
     * @param {number} time タップした時刻
     * @returns {"good" | "early" | "late" | "extra" | null} null はカウントイン中のタップ
     */
    tap(time) {
      // まだ叩かれていない音の中で、いちばん近いものを探す
      let best = null;
      for (const o of onsets) {
        if (o.hit || Math.abs(time - o.time) > MATCH) continue;
        if (!best || Math.abs(time - o.time) < Math.abs(time - best.time)) best = o;
      }

      if (best) {
        best.hit = true;
        const diff = time - best.time;
        taps.push({ bar: best.bar, diff });
        if (Math.abs(diff) <= GOOD) return "good";
        return diff < 0 ? "early" : "late";
      }

      // どの小節の余分なタップかを調べる
      const current = bars.filter((b) => b.start <= time + MATCH).at(-1);
      if (!current) return null;
      taps.push({ bar: current.bar, diff: null });
      return "extra";
    },

    /**
     * 1小節の結果をまとめる関数
     * @param {number} bar 何小節目か
     */
    summary(bar) {
      const expected = onsets.filter((o) => o.bar === bar);
      const mine = taps.filter((t) => t.bar === bar);
      const diffs = mine.flatMap((t) => (t.diff === null ? [] : [t.diff]));

      const good = diffs.filter((d) => Math.abs(d) <= GOOD).length;
      const early = diffs.filter((d) => d < -GOOD).length;
      const late = diffs.filter((d) => d > GOOD).length;
      const extra = mine.length - diffs.length;
      const miss = expected.filter((o) => !o.hit).length;

      // ちょうど＝1点、早い・遅い＝0.5点。余分なタップがあると下がる
      const total = expected.length + extra;
      const score = total ? Math.round(((good + (early + late) * 0.5) / total) * 100) : 0;

      // ずれの平均（ミリ秒）。プラスは遅め、マイナスは早め
      const average = diffs.length ? Math.round((diffs.reduce((sum, d) => sum + d, 0) / diffs.length) * 1000) : null;

      return { good, early, late, extra, miss, score, average };
    },
  };
}

/** @typedef {ReturnType<ReturnType<typeof createJudge>["summary"]>} Summary */
