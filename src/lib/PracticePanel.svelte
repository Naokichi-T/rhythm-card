<!--
	練習の部品：カードの表示、聴く、叩く（判定）、まねっこをまとめて受け持つ。
	出題の画面と「自分で作る」画面の両方で使う。
	card が変わったら、再生を止めて前回の結果を消す。
-->
<script>
  import { onDestroy, untrack } from "svelte";
  import RhythmCard from "#lib/RhythmCard.svelte";
  import TapPad from "#lib/TapPad.svelte";
  import SoundSettings from "#lib/SoundSettings.svelte";
  import { recordWeak } from "#lib/weak.js";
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
   *   middle?: import("svelte").Snippet,
   *   mane?: boolean
   * }}
   */
  let { card, onprev, onnext, canprev = false, middle, mane = false } = $props();

  // 再生の状態
  let playing = $state(false);
  let activeBeat = $state(-1);
  let countNumber = $state(0);
  /** まねっこのお手本が鳴っている間は true */
  let demo = $state(false);
  /** @type {ReturnType<typeof startPlayer> | null} 再生の操作（止まっているときは null） */
  let player = null;

  // タップ練習の状態
  let tapping = $state(false);
  let feedback = $state("");
  let lengthFeedback = $state("");
  let result = $state(/** @type {Summary | null} */ (null));
  /** @type {ReturnType<typeof createJudge> | null} */
  let judge = null;

  /** 画面の拍の目印。メトロノーム「なし」で叩くときは、目印も出さない */
  const highlight = $derived(tapping && settings.metronome === "off" ? -1 : activeBeat);

  /** 先読みで消す拍の範囲 */
  const erase = $derived.by(() => {
    if (!tapping || !settings.readAhead || demo || activeBeat < 0) return null;
    const beats = card.bars.length * card.meter.beats.length;
    // 最後の拍では、そこだけを消して、次の周の頭が見えるようにする
    if (activeBeat === beats - 1) return { from: activeBeat, to: beats };
    return { from: 0, to: activeBeat + 1 };
  });

  /** まねっこで「楽譜を隠す」とき。止めて結果が出たあとは、答え合わせのために見せる */
  const hidden = $derived(mane && !settings.maneShow && (tapping || !result));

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
      mane: practice && mane,
      onBeat: (beat, countIn, isDemo) => {
        demo = isDemo;
        countNumber = countIn ? beat + 1 : 0;
        activeBeat = countIn ? -1 : beat;
      },
      tap: current
        ? {
            onBar: current.addBar,
            onOnset: (bar, time, duration, unit) => current.addOnset(bar, time, settings.judgeLength ? duration : 0, unit),
            onBarEnd: (bar) => {
              const summary = current.summary(bar);
              result = summary;
              // 苦手の記録（叩いた周だけ）
              if (summary.played) recordWeak(summary.units);
            },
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
    demo = false;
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

<RhythmCard {card} showMarks={settings.showMarks} showReading={settings.showReading} activeBeat={highlight} {erase} {hidden} />

<!-- カウントインの数字。まねっこでは、どちらの番かも出す -->
<p class="count">{countNumber || (tapping && mane && activeBeat >= 0 ? (demo ? "🎵 お手本" : "👏 あなたの番") : "")}</p>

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
    <button class="main tap" onclick={() => play(true)}>{mane ? "👏 まねっこ" : "👏 叩く"}</button>
    <button class={{ selected: settings.judgeLength }} onclick={() => (settings.judgeLength = !settings.judgeLength)}> 長さも判定 </button>
    <button class={{ selected: settings.readAhead }} onclick={() => (settings.readAhead = !settings.readAhead)}> 先読み </button>
  </div>
  {#if mane}
    <div class="row">
      <span>楽譜</span>
      <button class={{ selected: settings.maneShow }} onclick={() => (settings.maneShow = true)}>見る</button>
      <button class={{ selected: !settings.maneShow }} onclick={() => (settings.maneShow = false)}>隠す</button>
    </div>
  {/if}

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

  <SoundSettings />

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
