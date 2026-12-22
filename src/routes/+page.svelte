<!--
	アプリの画面
	screen が "top" のときは設定の画面、"card" のときは出題の練習、"quiz" は聴き当て、"make" は自分で作る画面を出す。
-->
<script>
  import { onMount } from "svelte";
  import "#lib/common.css";
  import PracticePanel from "#lib/PracticePanel.svelte";
  import Editor from "#lib/Editor.svelte";
  import Quiz from "#lib/Quiz.svelte";
  import { weakBoost, weakNames, clearWeak } from "#lib/weak.js";
  import { LEVELS, makePool, toUnits } from "#lib/cards.js";
  import { generateCard } from "#lib/generate.js";
  import { METERS } from "#lib/meters.js";
  import { buildFromUnits } from "#lib/rhythm.js";
  import { settings, loadSettings, saveSettings, resetSettings } from "#lib/settings.svelte.js";

  let screen = $state("top");

  /** 保存した設定を読み込んだか（読み込む前に、最初の値で上書き保存しないため） */
  let loaded = $state(false);
  /** 記録を消したときに、表示を作り直すための番号 */
  let weakVersion = $state(0);

  // 画面が出たら設定を読み込んで、その後は変わるたびに保存する
  onMount(() => {
    loadSettings();
    loaded = true;
  });
  $effect(() => {
    if (loaded) saveSettings();
  });

  // 出題の状態：pool は出す順に並べたカード、position は今何枚目か
  // 自動生成のときは、pool に作った問題を順にためていく（［前へ］で戻れる）
  let pool = $state(/** @type {string[]} */ ([]));
  let position = $state(0);

  /** 今のカード（出題の練習のときだけ作る） */
  const card = $derived(screen === "card" && pool[position] ? buildFromUnits(METERS["4/4"], toUnits(pool[position])) : null);

  /** 問題を自動で作る画面かどうか（苦手の設定を出すため） */
  const generating = $derived(settings.kind === "quiz" || settings.order === "auto");
  /** 苦手な型の読み方の一覧（最初の画面に戻るたびに読み直す） */
  const weak = $derived(screen === "top" && generating && weakVersion >= 0 ? weakNames() : []);

  /** 苦手の記録を消す関数 */
  function resetWeak() {
    if (!confirm("苦手の記録を消しますか？")) return;
    clearWeak();
    weakVersion += 1;
  }

  /**
   * 自動で問題を1つ作る関数
   * @param {string} [previous] 直前の問題
   */
  function makeAuto(previous) {
    return generateCard({ level: settings.level, bars: settings.bars, tie: settings.tie, previous, boost: settings.weakOn ? weakBoost() : undefined });
  }

  /** カードの並びを作り直す関数 */
  function remake() {
    pool = settings.order === "auto" ? [makeAuto()] : makePool({ level: settings.level, bars: settings.bars, tie: settings.tie, random: settings.order === "random" });
    position = 0;
  }

  /** ［始める］を押したときの関数 */
  function begin() {
    if (settings.kind === "quiz") {
      screen = "quiz";
      return;
    }
    remake();
    screen = "card";
  }

  /** 次のカードへ進む関数（最後まで行ったら、自動生成は新しく作り、やさしい順は次のレベルへ） */
  function next() {
    if (position < pool.length - 1) {
      position += 1;
      return;
    }
    if (settings.order === "auto") {
      // 直前と同じ問題にならないように、今の問題を渡す
      pool.push(makeAuto(pool[position]));
      position += 1;
      return;
    }
    if (settings.order === "easy") settings.level = (settings.level + 1) % LEVELS.length;
    remake();
  }

  /** 前のカードへ戻る関数 */
  function previous() {
    if (position > 0) position -= 1;
  }

  /** 設定を最初の状態に戻す関数（苦手の記録と、自分で作ったリズムは消さない） */
  function reset() {
    if (confirm("設定を初期状態に戻しますか？\n（苦手の記録と、自分で作ったリズムは残ります）")) resetSettings();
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
  <title>リズムカード｜聴いて叩くリズム練習</title>
</svelte:head>

<main>
  {#if screen === "top"}
    <h1>リズムカード</h1>

    <h2>練習の種類</h2>
    <div class="row">
      <button class={{ selected: settings.kind === "normal" }} onclick={() => (settings.kind = "normal")}>叩く・聴く</button>
      <button class={{ selected: settings.kind === "mane" }} onclick={() => (settings.kind = "mane")}>まねっこ</button>
      <button class={{ selected: settings.kind === "quiz" }} onclick={() => (settings.kind = "quiz")}>聴き当て</button>
    </div>

    <h2>レベル</h2>
    <div class="column">
      {#each LEVELS as item, i (item.name)}
        <button class={{ selected: settings.level === i }} onclick={() => (settings.level = i)}>{item.name}</button>
      {/each}
    </div>

    <!-- 聴き当ては、いつも自動生成なので順番は選ばない -->
    {#if settings.kind !== "quiz"}
      <h2>出題の順番</h2>
      <div class="row">
        <button class={{ selected: settings.order === "easy" }} onclick={() => (settings.order = "easy")}>やさしい順</button>
        <button class={{ selected: settings.order === "random" }} onclick={() => (settings.order = "random")}>ランダム</button>
        <button class={{ selected: settings.order === "auto" }} onclick={() => (settings.order = "auto")}>自動生成</button>
      </div>
    {/if}

    <h2>小節の数</h2>
    <div class="row">
      <button class={{ selected: settings.bars === 1 }} onclick={() => (settings.bars = 1)}>1小節</button>
      <button class={{ selected: settings.bars === 2 }} onclick={() => (settings.bars = 2)}>2小節</button>
    </div>

    <h2>タイ</h2>
    <div class="row">
      <button class={{ selected: !settings.tie }} onclick={() => (settings.tie = false)}>なし</button>
      <button class={{ selected: settings.tie }} onclick={() => (settings.tie = true)}>あり</button>
    </div>

    {#if generating}
      <h2>苦手を多めに</h2>
      <div class="row">
        <button class={{ selected: !settings.weakOn }} onclick={() => (settings.weakOn = false)}>切</button>
        <button class={{ selected: settings.weakOn }} onclick={() => (settings.weakOn = true)}>入</button>
      </div>
      <p class="weak">
        {weak.length ? `今の苦手：${weak.join("、")}` : "苦手の記録はまだありません"}
        {#if weak.length}
          <button onclick={resetWeak}>記録を消す</button>
        {/if}
      </p>
    {/if}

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

    <div class="row reset">
      <button onclick={reset}>設定を初期状態に戻す</button>
    </div>
  {:else if screen === "make"}
    <div class="row between">
      <button onclick={() => (screen = "top")}>← 戻る</button>
      <span>自分で作る</span>
    </div>
    <Editor />
  {:else if screen === "quiz"}
    <div class="row between">
      <button onclick={() => (screen = "top")}>← 戻る</button>
      <span>聴き当て　レベル{settings.level + 1}</span>
    </div>
    <Quiz level={settings.level} bars={settings.bars} tie={settings.tie} weakOn={settings.weakOn} />
  {:else if card}
    <div class="row between">
      <button onclick={() => (screen = "top")}>← 戻る</button>
      <span>レベル{settings.level + 1}　{settings.order === "auto" ? `${position + 1}問目` : `${position + 1} / ${pool.length}`}</span>
    </div>

    <PracticePanel {card} onprev={previous} onnext={next} canprev={position > 0} mane={settings.kind === "mane"} />
  {/if}
</main>

<style>
  .reset {
    margin-top: 32px;
  }
  .weak {
    margin: 4px 0;
    font-size: 0.9rem;
    color: #666;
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
</style>
