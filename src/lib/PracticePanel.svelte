<!--
	練習の部品：カードの表示、聴く、叩く（判定）、テンポや音の設定をまとめて受け持つ。
	出題の画面と「自分で作る」画面の両方で使う。
	card が変わったら、再生を止めて前回の結果を消す。
-->
<script>
  import { onDestroy, untrack } from "svelte";
  import RhythmCard from "#lib/RhythmCard.svelte";
  import TapPad from "#lib/TapPad.svelte";
  import { startPlayer } from "#lib/player.js";
  import { createJudge } from "#lib/judge.js";
  import { settings } from "#lib/settings.svelte.js";

  /** @import { Card } from "#lib/rhythm.js" */
  /** @import { Summary } from "#lib/judge.js" */

  /**
   * @type {{
   *   card: Card,
   *   onprev?: () => void,
   *   onnext?: () => void,
   *   canprev?: boolean,
   *   middle?: import("svelte").Snippet
   * }}
   */
  let { card, onprev, onnext, canprev = false, middle } = $props();

  // 再生の状態
  let playing = $state(false);
  let activeBeat = $state(-1);
  let countNumber = $state(0);
  /** @type {ReturnType<typeof startPlayer> | null} 再生の操作（止まっているときは null） */
  let player = null;

  // タップ練習の状態
  let tapping = $state(false);
  let feedback = $state("");
  let lengthFeedback = $state("");
  let result = $state(/** @type {Summary | null} */ (null));
  /** @type {ReturnType<typeof createJudge> | null} */
  let judge = null;

  // カードが変わったら、再生を止めて結果を消す
  $effect(() => {
    void card;
    untrack(() => {
      stop();
      result = null;
    });
  });

  /**
   * 再生かタップ練習を始める関数
   * @param {boolean} practice true ならタップ練習
   */
  function play(practice) {
    stop();
    playing = true;
    tapping = practice;
    feedback = "";
    lengthFeedback = "";
    if (practice) result = null;

    const current = practice ? createJudge() : null;
    judge = current;

    player = startPlayer({
      card,
      getTempo: () => settings.tempo,
      getSound: () => settings.sound,
      getMetronome: () => settings.metronome,
      onBeat: (beat, countIn) => {
        countNumber = countIn ? beat + 1 : 0;
        activeBeat = countIn ? -1 : beat;
      },
      tap: current
        ? {
            onBar: current.addBar,
            onOnset: (bar, time, duration) => current.addOnset(bar, time, settings.judgeLength ? duration : 0),
            onBarEnd: (bar) => (result = current.summary(bar)),
          }
        : undefined,
    });
  }

  /** 再生を止める関数 */
  function stop() {
    player?.stop();
    player = null;
    judge = null;
    playing = false;
    tapping = false;
    activeBeat = -1;
    countNumber = 0;
  }

  /**
   * テンポを変える関数（40〜160の範囲に収める）
   * @param {number} amount 増やす量（マイナスなら減らす）
   */
  function changeTempo(amount) {
    settings.tempo = Math.min(160, Math.max(40, settings.tempo + amount));
  }

  /**
   * 押したときの関数
   * @param {number} stamp イベントの時刻（ミリ秒）
   * @param {number | string} id どの指（キー）か
   */
  function handlePress(stamp, id) {
    if (!player || !judge) return;
    if (settings.tapSound) player.hold(id);

    const kind = judge.press(player.heardTime(stamp), id);
    if (kind) {
      feedback = kind;
      lengthFeedback = "";
    }
  }

  /**
   * 指を離したときの関数
   * @param {number} stamp イベントの時刻（ミリ秒）
   * @param {number | string} id どの指（キー）か
   */
  function handleRelease(stamp, id) {
    if (!player || !judge) return;
    player.release(id);

    const kind = judge.release(player.heardTime(stamp), id);
    if (kind) lengthFeedback = kind;
  }

  /**
   * スペースキーでもタップできるようにする関数（パソコン用）
   * @param {KeyboardEvent} event
   */
  function handleKey(event) {
    if (!tapping || event.code !== "Space") return;
    event.preventDefault();
    if (!event.repeat) handlePress(event.timeStamp, "space");
  }

  /**
   * スペースキーを離したときの関数
   * @param {KeyboardEvent} event
   */
  function handleKeyUp(event) {
    if (!tapping || event.code !== "Space") return;
    event.preventDefault();
    handleRelease(event.timeStamp, "space");
  }

  onDestroy(stop);
</script>

<svelte:window onkeydown={handleKey} onkeyup={handleKeyUp} />

<RhythmCard {card} showMarks={settings.showMarks} showReading={settings.showReading} {activeBeat} />

<p class="count">{countNumber || ""}</p>

{#if tapping}
  <!-- タップ練習中：叩くことに集中できるように、ほかの操作は隠す -->
  <TapPad {feedback} {lengthFeedback} {result} onpress={handlePress} onrelease={handleRelease} />
  <div class="row">
    <button class="main" onclick={stop}>■ 止める</button>
    <button class={{ selected: settings.tapSound }} onclick={() => (settings.tapSound = !settings.tapSound)}> タップ音 </button>
  </div>
{:else}
  {@render middle?.()}

  <div class="row">
    {#if onprev}
      <button onclick={onprev} disabled={!canprev}>前へ</button>
    {/if}
    <button class="main" onclick={() => (playing ? stop() : play(false))}>
      {playing ? "■ 止める" : "▶ 聴く"}
    </button>
    {#if onnext}
      <button onclick={onnext}>次へ</button>
    {/if}
  </div>
  <div class="row">
    <button class="main tap" onclick={() => play(true)}>👏 叩く</button>
    <button class={{ selected: settings.judgeLength }} onclick={() => (settings.judgeLength = !settings.judgeLength)}> 長さも判定 </button>
  </div>

  {#if result}
    <!-- 止めたあとに、最後の1周の結果を出す -->
    <div class="result">
      <p>
        前回：<strong>{result.score}点</strong>
        {#if result.average !== null}
          （平均 {result.average > 0 ? "+" : ""}{result.average}ミリ秒）
        {/if}
      </p>
    </div>
  {/if}

  <div class="row tempo">
    <span>テンポ</span>
    <button onclick={() => changeTempo(-4)}>−</button>
    <input type="range" min="40" max="160" bind:value={settings.tempo} />
    <button onclick={() => changeTempo(4)}>＋</button>
    <strong>{settings.tempo}</strong>
  </div>

  <div class="row">
    <button class={{ selected: settings.sound === "clap" }} onclick={() => (settings.sound = "clap")}> 手拍子 </button>
    <button class={{ selected: settings.sound === "long" }} onclick={() => (settings.sound = "long")}> 伸ばす音 </button>
  </div>
  <!-- メトロノーム：なし／拍／2倍（「叩く」のときは「なし」でも拍が鳴る） -->
  <div class="row">
    <span>メトロノーム</span>
    <button class={{ selected: settings.metronome === "off" }} onclick={() => (settings.metronome = "off")}> なし </button>
    <button class={{ selected: settings.metronome === "beat" }} onclick={() => (settings.metronome = "beat")}> 拍 </button>
    <button class={{ selected: settings.metronome === "double" }} onclick={() => (settings.metronome = "double")}> 2倍 </button>
  </div>
  <div class="row">
    <button class={{ selected: settings.showMarks }} onclick={() => (settings.showMarks = !settings.showMarks)}> ×とマス目 </button>
    <button class={{ selected: settings.showReading }} onclick={() => (settings.showReading = !settings.showReading)}> 読み方 </button>
  </div>
{/if}

<style>
  .count {
    height: 2.4rem;
    margin: 8px 0 0;
    font-size: 2rem;
  }
  .tap {
    min-width: 200px;
  }
  .result p {
    margin: 8px 0 0;
  }
</style>
