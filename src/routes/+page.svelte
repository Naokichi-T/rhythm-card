<!--
	アプリの画面
	screen が "top" のときは設定の画面、"card" のときは出題の練習、"make" のときは自分で作る画面を出す。
-->
<script>
  import "#lib/common.css";
  import PracticePanel from "#lib/PracticePanel.svelte";
  import Editor from "#lib/Editor.svelte";
  import { LEVELS, makePool, toUnits } from "#lib/cards.js";
  import { generateCard } from "#lib/generate.js";
  import { METERS } from "#lib/meters.js";
  import { buildFromUnits } from "#lib/rhythm.js";
  import { settings } from "#lib/settings.svelte.js";

  let screen = $state("top");

  // 出題の設定
  let level = $state(0);
  /** 出題の順番："easy"（やさしい順）、"random"（ランダム）、"auto"（自動生成） */
  let order = $state("easy");
  /** 1回に練習する小節の数（1か2） */
  let bars = $state(1);
  /** タイありのカードを出すか */
  let tie = $state(false);

  // 出題の状態：pool は出す順に並べたカード、position は今何枚目か
  // 自動生成のときは、pool に作った問題を順にためていく（［前へ］で戻れる）
  let pool = $state(/** @type {string[]} */ ([]));
  let position = $state(0);

  /** 今のカード（出題の練習のときだけ作る） */
  const card = $derived(screen === "card" && pool[position] ? buildFromUnits(METERS["4/4"], toUnits(pool[position])) : null);

  /** カードの並びを作り直す関数 */
  function remake() {
    pool = order === "auto" ? [generateCard({ level, bars, tie })] : makePool({ level, bars, tie, random: order === "random" });
    position = 0;
  }

  /** ［始める］を押したときの関数 */
  function begin() {
    remake();
    screen = "card";
  }

  /** 次のカードへ進む関数（最後まで行ったら、自動生成は新しく作り、やさしい順は次のレベルへ） */
  function next() {
    if (position < pool.length - 1) {
      position += 1;
      return;
    }
    if (order === "auto") {
      // 直前と同じ問題にならないように、今の問題を渡す
      pool.push(generateCard({ level, bars, tie, previous: pool[position] }));
      position += 1;
      return;
    }
    if (order === "easy") level = (level + 1) % LEVELS.length;
    remake();
  }

  /** 前のカードへ戻る関数 */
  function previous() {
    if (position > 0) position -= 1;
  }

  /**
   * テンポを変える関数（40〜160の範囲に収める）
   * @param {number} amount 増やす量（マイナスなら減らす）
   */
  function changeTempo(amount) {
    settings.tempo = Math.min(160, Math.max(40, settings.tempo + amount));
  }
</script>

<svelte:head>
  <title>リズムカード</title>
</svelte:head>

<main>
  {#if screen === "top"}
    <h1>リズムカード</h1>

    <h2>レベル</h2>
    <div class="column">
      {#each LEVELS as item, i (item.name)}
        <button class={{ selected: level === i }} onclick={() => (level = i)}>{item.name}</button>
      {/each}
    </div>

    <h2>出題の順番</h2>
    <div class="row">
      <button class={{ selected: order === "easy" }} onclick={() => (order = "easy")}>やさしい順</button>
      <button class={{ selected: order === "random" }} onclick={() => (order = "random")}>ランダム</button>
      <button class={{ selected: order === "auto" }} onclick={() => (order = "auto")}>自動生成</button>
    </div>

    <h2>小節の数</h2>
    <div class="row">
      <button class={{ selected: bars === 1 }} onclick={() => (bars = 1)}>1小節</button>
      <button class={{ selected: bars === 2 }} onclick={() => (bars = 2)}>2小節</button>
    </div>

    <h2>タイ</h2>
    <div class="row">
      <button class={{ selected: !tie }} onclick={() => (tie = false)}>なし</button>
      <button class={{ selected: tie }} onclick={() => (tie = true)}>あり</button>
    </div>

    <div class="row tempo">
      <span>テンポ</span>
      <button onclick={() => changeTempo(-4)}>−</button>
      <input type="range" min="40" max="160" bind:value={settings.tempo} />
      <button onclick={() => changeTempo(4)}>＋</button>
      <strong>{settings.tempo}</strong>
    </div>

    <button class="main" onclick={begin}>始める</button>

    <h2>自分でリズムを作る</h2>
    <button onclick={() => (screen = "make")}>自分で作る</button>
  {:else if screen === "make"}
    <div class="row between">
      <button onclick={() => (screen = "top")}>← 戻る</button>
      <span>自分で作る</span>
    </div>
    <Editor />
  {:else if card}
    <div class="row between">
      <button onclick={() => (screen = "top")}>← 戻る</button>
      <span>レベル{level + 1}　{order === "auto" ? `${position + 1}問目` : `${position + 1} / ${pool.length}`}</span>
    </div>

    <PracticePanel {card} onprev={previous} onnext={next} canprev={position > 0} />
  {/if}
</main>

<style>
  /* レベルのボタンの並び：画面の中央に置き、幅を狭めにする */
  .column {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 420px;
    margin: 0 auto;
  }
  /* ボタンの中の文字は左寄せにして、頭の位置を縦にそろえる */
  .column button {
    text-align: left;
    padding-left: 24px;
  }
</style>
