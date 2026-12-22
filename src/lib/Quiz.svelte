<!--
	聴き当ての画面
	お手本を聴いて、3つの楽譜の中から同じリズムを選ぶ。
-->
<script>
  import { onDestroy, onMount } from "svelte";
  import RhythmCard from "#lib/RhythmCard.svelte";
  import SoundSettings from "#lib/SoundSettings.svelte";
  import { startPlayer } from "#lib/player.js";
  import { generateQuiz, differentUnits } from "#lib/generate.js";
  import { toUnits } from "#lib/cards.js";
  import { buildFromUnits } from "#lib/rhythm.js";
  import { METERS } from "#lib/meters.js";
  import { settings } from "#lib/settings.svelte.js";
  import { recordWeak, weakBoost } from "#lib/weak.js";

  /** @type {{ level: number, bars: number, tie: boolean, weakOn: boolean }} */
  let { level, bars, tie, weakOn } = $props();

  /** 今の問題（画面が出てから作る） */
  let quiz = $state(/** @type {{ answer: string, choices: string[] } | null} */ (null));
  /** 選んだ楽譜（まだ選んでいないときは null） */
  let chosen = $state(/** @type {string | null} */ (null));
  let asked = $state(0);
  let correct = $state(0);

  /** 再生中の音（"answer" か、楽譜の文字列。止まっているときは null） */
  let playing = $state(/** @type {string | null} */ (null));
  let countNumber = $state(0);
  /** @type {ReturnType<typeof startPlayer> | null} */
  let player = null;

  /**
   * 文字列からカードを作る関数
   * @param {string} text
   */
  function cardOf(text) {
    return buildFromUnits(METERS["4/4"], toUnits(text));
  }

  /** 次の問題を作る関数 */
  function next() {
    stop();
    chosen = null;
    quiz = generateQuiz({ level, bars, tie, previous: quiz?.answer, boost: weakOn ? weakBoost() : undefined });
  }

  /**
   * リズムを1回だけ鳴らす関数
   * @param {string} id どれを鳴らすか（"answer" か、楽譜の文字列）
   */
  function play(id) {
    if (!quiz) return;
    stop();
    playing = id;
    player = startPlayer({
      card: cardOf(id === "answer" ? quiz.answer : id),
      getTempo: () => settings.tempo,
      getSound: () => settings.sound,
      getMetronome: () => settings.metronome,
      onBeat: (beat, countIn) => (countNumber = countIn ? beat + 1 : 0),
      once: true,
      // 最後の音が鳴り終わるのを少し待ってから止める
      onEnd: () => setTimeout(() => playing === id && stop(), 200),
    });
  }

  /** 再生を止める関数 */
  function stop() {
    player?.stop();
    player = null;
    playing = null;
    countNumber = 0;
  }

  /**
   * 楽譜を選んだときの関数
   * @param {string} choice
   */
  function choose(choice) {
    if (!quiz || chosen !== null) return;
    stop();
    chosen = choice;
    asked += 1;

    const right = choice === quiz.answer;
    if (right) correct += 1;

    // 苦手の記録：違っていた部分の型を、正解なら「できた」、間違いなら「できなかった」にする
    const others = right ? quiz.choices.filter((c) => c !== choice) : [choice];
    const keys = new Set(others.flatMap((other) => differentUnits(quiz?.answer ?? "", other)));
    recordWeak([...keys].map((key) => ({ key, value: right ? 1 : 0 })));
  }

  onMount(next);
  onDestroy(stop);
</script>

{#if quiz}
  <div class="row">
    <button class="main" onclick={() => (playing === "answer" ? stop() : play("answer"))}>
      {playing === "answer" ? "■ 止める" : "▶ 問題を聴く"}
    </button>
  </div>
  <p class="count">{countNumber || ""}</p>

  {#if chosen !== null}
    <p class="judge">{chosen === quiz.answer ? "⭕ 正解！" : "❌ 残念"}　（{correct} / {asked}問 正解）</p>
    <div class="row">
      <button class="main" onclick={next}>次へ</button>
    </div>
  {/if}

  {#each quiz.choices as choice, i (choice)}
    <div class={["choice", { right: chosen !== null && choice === quiz.answer, wrong: chosen === choice && choice !== quiz.answer }]}>
      <RhythmCard card={cardOf(choice)} showMarks={settings.showMarks} showReading={settings.showReading} />
      <div class="row">
        {#if chosen === null}
          <button onclick={() => choose(choice)}>{"ABC"[i]} を選ぶ</button>
        {:else}
          <!-- 答えたあとは、どれがどう聞こえるかを比べられる -->
          <button onclick={() => (playing === choice ? stop() : play(choice))}>
            {playing === choice ? "■ 止める" : `▶ ${"ABC"[i]} を聴く`}
          </button>
        {/if}
      </div>
    </div>
  {/each}

  <SoundSettings />
{/if}

<style>
  .count {
    height: 2.4rem;
    margin: 0;
    font-size: 2rem;
  }
  .judge {
    font-size: 1.3rem;
    font-weight: bold;
  }
  /* 答えたあと、正解は緑、選んで間違えたものは赤の枠にする */
  .choice {
    padding: 4px;
    border: 4px solid transparent;
    border-radius: 20px;
  }
  .right {
    border-color: #1a7f37;
  }
  .wrong {
    border-color: #b91c1c;
  }
</style>
