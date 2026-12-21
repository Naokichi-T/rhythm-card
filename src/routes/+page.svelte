<!--
	アプリの画面
	screen が "top" のときは設定の画面、"card" のときは練習の画面を出す。
-->
<script>
  import { onDestroy } from "svelte";
  import RhythmCard from "#lib/RhythmCard.svelte";
  import { LEVELS, toUnits } from "#lib/cards.js";
  import { toNotes } from "#lib/rhythm.js";
  import { startPlayer } from "#lib/player.js";

  let screen = $state("top");

  // 設定
  let level = $state(0);
  let random = $state(false);
  let tempo = $state(60);
  let sound = $state("clap");
  let metronome = $state(true);
  let showMarks = $state(true);
  let showReading = $state(true);

  // 出題の状態：order はカード番号を出す順に並べたもの、position は今何枚目か
  let order = $state(/** @type {number[]} */ ([]));
  let position = $state(0);

  // 再生の状態
  let playing = $state(false);
  let activeBeat = $state(-1);
  let countNumber = $state(0);
  /** @type {(() => void) | null} 再生を止める関数（止まっているときは null） */
  let stopPlayer = null;

  const units = $derived(screen === "card" ? toUnits(LEVELS[level].cards[order[position]]) : []);

  /** カードを出す順番を作る関数（ランダムのときは混ぜる） */
  function makeOrder() {
    const numbers = LEVELS[level].cards.map((_, i) => i);
    if (random) {
      for (let i = numbers.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
      }
    }
    return numbers;
  }

  /** ［始める］を押したときの関数 */
  function begin() {
    order = makeOrder();
    position = 0;
    screen = "card";
  }

  /** 次のカードへ進む関数（最後まで行ったら、順番のときは次のレベルへ） */
  function next() {
    stop();
    if (position < order.length - 1) {
      position += 1;
      return;
    }
    if (!random) level = (level + 1) % LEVELS.length;
    order = makeOrder();
    position = 0;
  }

  /** 前のカードへ戻る関数 */
  function previous() {
    stop();
    if (position > 0) position -= 1;
  }

  /** 再生を始める関数 */
  function play() {
    stop();
    playing = true;
    stopPlayer = startPlayer({
      notes: toNotes(units),
      getTempo: () => tempo,
      getSound: () => sound,
      getMetronome: () => metronome,
      onBeat: (beat, countIn) => {
        countNumber = countIn ? beat + 1 : 0;
        activeBeat = countIn ? -1 : beat;
      },
    });
  }

  /** 再生を止める関数 */
  function stop() {
    stopPlayer?.();
    stopPlayer = null;
    playing = false;
    activeBeat = -1;
    countNumber = 0;
  }

  /**
   * テンポを変える関数（40〜160の範囲に収める）
   * @param {number} amount 増やす量（マイナスなら減らす）
   */
  function changeTempo(amount) {
    tempo = Math.min(160, Math.max(40, tempo + amount));
  }

  onDestroy(stop);
</script>

<svelte:head>
  <title>リズムカード</title>
</svelte:head>

{#snippet tempoControl()}
  <div class="row tempo">
    <span>テンポ</span>
    <button onclick={() => changeTempo(-4)}>−</button>
    <input type="range" min="40" max="160" bind:value={tempo} />
    <button onclick={() => changeTempo(4)}>＋</button>
    <strong>{tempo}</strong>
  </div>
{/snippet}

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
      <button class={{ selected: !random }} onclick={() => (random = false)}>やさしい順</button>
      <button class={{ selected: random }} onclick={() => (random = true)}>ランダム</button>
    </div>

    {@render tempoControl()}

    <button class="main" onclick={begin}>始める</button>
  {:else}
    <div class="row between">
      <button
        onclick={() => {
          stop();
          screen = "top";
        }}>← 戻る</button
      >
      <span>レベル{level + 1}　{position + 1} / {order.length}</span>
    </div>

    <RhythmCard {units} {showMarks} {showReading} {activeBeat} />

    <p class="count">{countNumber || ""}</p>

    <div class="row">
      <button onclick={previous} disabled={position === 0}>前へ</button>
      <button class="main" onclick={() => (playing ? stop() : play())}>
        {playing ? "■ 止める" : "▶ 聴く"}
      </button>
      <button onclick={next}>次へ</button>
    </div>

    {@render tempoControl()}

    <div class="row">
      <button class={{ selected: sound === "clap" }} onclick={() => (sound = "clap")}>手拍子</button>
      <button class={{ selected: sound === "long" }} onclick={() => (sound = "long")}>伸ばす音</button>
      <button class={{ selected: metronome }} onclick={() => (metronome = !metronome)}> メトロノーム </button>
    </div>
    <div class="row">
      <button class={{ selected: showMarks }} onclick={() => (showMarks = !showMarks)}>×とマス目</button>
      <button class={{ selected: showReading }} onclick={() => (showReading = !showReading)}> 読み方 </button>
    </div>
  {/if}
</main>

<style>
  :global(body) {
    margin: 0;
    background: #f3f1ec;
    color: #222;
    font-family: system-ui, sans-serif;
  }
  main {
    max-width: 820px;
    margin: 0 auto;
    padding: 16px;
    text-align: center;
  }
  h2 {
    font-size: 1rem;
    margin: 20px 0 8px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 8px;
    margin: 12px 0;
  }
  .between {
    justify-content: space-between;
  }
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
  button {
    min-height: 44px;
    padding: 8px 16px;
    font-size: 1rem;
    color: #222;
    background: #fff;
    border: 2px solid #bbb;
    border-radius: 10px;
    touch-action: manipulation;
  }
  button:disabled {
    opacity: 0.4;
  }
  .selected {
    border-color: #1f5fbf;
    background: #dce9ff;
  }
  .main {
    min-width: 160px;
    color: #fff;
    background: #1f5fbf;
    border-color: #1f5fbf;
    font-weight: bold;
  }
  .count {
    height: 2.4rem;
    margin: 8px 0 0;
    font-size: 2rem;
  }
  .tempo input {
    flex: 1;
    max-width: 320px;
  }
</style>
