<!--
	テンポ・お手本の音・メトロノームの設定（練習画面と聴き当てで共通）
-->
<script>
  import { settings } from "#lib/settings.svelte.js";

  /** メトロノームの選択肢：[設定の値, ボタンの文字] */
  const METRONOMES = [
    ["off", "なし"],
    ["head", "頭だけ"],
    ["24", "2と4"],
    ["beat", "拍"],
    ["double", "2倍"],
  ];

  /**
   * テンポを変える関数（40〜160の範囲に収める）
   * @param {number} amount 増やす量（マイナスなら減らす）
   */
  function changeTempo(amount) {
    settings.tempo = Math.min(160, Math.max(40, settings.tempo + amount));
  }
</script>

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

<div class="row">
  <span>メトロノーム</span>
  {#each METRONOMES as [value, label] (value)}
    <button class={{ selected: settings.metronome === value }} onclick={() => (settings.metronome = value)}>{label}</button>
  {/each}
</div>
