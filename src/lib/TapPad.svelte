<!--
	タップ練習の部品
	大きなボタンと、1回ごとの判定、1小節ごとの結果を表示する。
-->
<script>
  /** @import { Summary } from "#lib/judge.js" */

  /** @type {{ feedback: string, result: Summary | null, ontap: (stamp: number) => void }} */
  let { feedback, result, ontap } = $props();

  const LABELS = /** @type {Record<string, string>} */ ({
    good: "ちょうど",
    early: "早い",
    late: "遅い",
    extra: "余分",
  });

  /**
   * 指が触れた瞬間を知らせる関数（clickは指を離すまで待つので使わない）
   * @param {PointerEvent} event
   */
  function handleDown(event) {
    event.preventDefault();
    ontap(event.timeStamp);
  }
</script>

<p class="feedback {feedback}">{LABELS[feedback] ?? ""}</p>

<button class="pad" onpointerdown={handleDown} oncontextmenu={(e) => e.preventDefault()}> ここをタップ </button>

<p class="summary">
  {#if result}
    <strong>{result.score}点</strong>
    ちょうど{result.good}・早い{result.early}・遅い{result.late}・抜け{result.miss}・余分{result.extra}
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
