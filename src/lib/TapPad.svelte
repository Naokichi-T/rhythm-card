<!--
	タップ練習の部品
	大きなボタンと、1回ごとの判定（叩き始め・長さ）、1小節ごとの結果を表示する。
-->
<script>
  /** @import { Summary } from "#lib/judge.js" */

  /**
   * @type {{
   *   feedback: string,
   *   lengthFeedback: string,
   *   result: Summary | null,
   *   onpress: (stamp: number, id: number) => void,
   *   onrelease: (stamp: number, id: number) => void
   * }}
   */
  let { feedback, lengthFeedback, result, onpress, onrelease } = $props();

  const LABELS = /** @type {Record<string, string>} */ ({
    good: "ちょうど",
    early: "早い",
    late: "遅い",
    extra: "余分",
  });

  const LENGTH_LABELS = /** @type {Record<string, string>} */ ({
    ok: "長さ○",
    short: "短い",
    long: "長い",
  });

  /**
   * 指が触れた瞬間を知らせる関数（clickは指を離すまで待つので使わない）
   * @param {PointerEvent & { currentTarget: HTMLButtonElement }} event
   */
  function handleDown(event) {
    event.preventDefault();
    // 指がボタンの外にずれても、離したことが分かるようにする
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 対応していないときは、そのまま続ける
    }
    onpress(event.timeStamp, event.pointerId);
  }

  /**
   * 指が離れた瞬間を知らせる関数
   * @param {PointerEvent} event
   */
  function handleUp(event) {
    onrelease(event.timeStamp, event.pointerId);
  }
</script>

<p class="feedback">
  <span class={feedback}>{LABELS[feedback] ?? ""}</span>
  <span class={lengthFeedback}>{LENGTH_LABELS[lengthFeedback] ?? ""}</span>
</p>

<button class="pad" onpointerdown={handleDown} onpointerup={handleUp} onpointercancel={handleUp} oncontextmenu={(e) => e.preventDefault()}> ここをタップ（音の長さだけ押す） </button>

<p class="summary">
  {#if result}
    <strong>{result.score}点</strong>
    ちょうど{result.good}・早い{result.early}・遅い{result.late}・抜け{result.miss}・余分{result.extra}
    {#if result.lengthTotal}
      <br />
      長さ：○{result.lengthOk}・短い{result.lengthShort}・長い{result.lengthLong}
    {/if}
  {:else}
    1小節ごとに結果が出ます
  {/if}
</p>

<style>
  .feedback {
    height: 2rem;
    margin: 0 0 4px;
    font-size: 1.5rem;
    font-weight: bold;
  }
  .feedback span + span {
    margin-left: 12px;
  }
  .ok {
    color: #1a7f37;
  }
  .short {
    color: #1f5fbf;
  }
  .long {
    color: #b45309;
  }
  .good {
    color: #1a7f37;
  }
  .early {
    color: #1f5fbf;
  }
  .late {
    color: #b45309;
  }
  .extra {
    color: #b91c1c;
  }
  /* 指で叩くので、長押しのメニューや文字の選択が出ないようにする */
  .pad {
    width: 100%;
    height: 180px;
    font-size: 1.2rem;
    color: #222;
    background: #fff;
    border: 3px solid #1f5fbf;
    border-radius: 16px;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .pad:active {
    background: #dce9ff;
  }
  .summary {
    min-height: 3rem;
  }
</style>
