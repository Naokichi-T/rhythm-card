<!--
	「自分で作る」画面
	拍子と小節の数（1〜4）を選び、音符・休符を1つずつ入力してリズムを作る。
	作ったリズムは、そのまま聴いたり叩いたりできる。名前を付けて端末に保存もできる。
-->
<script>
  import { onMount } from "svelte";
  import PracticePanel from "#lib/PracticePanel.svelte";
  import { METERS, METER_NAMES } from "#lib/meters.js";
  import { buildCustom, decompose } from "#lib/rhythm.js";
  import { loadSaved, writeSaved } from "#lib/store.js";

  /** @import { Note } from "#lib/patterns.js" */
  /** @import { Saved } from "#lib/store.js" */

  /** 入力できる音符の長さ：[ボタンの文字, ティック, VexFlowの種類] */
  const DURATIONS = [
    ["全", 48, "w"],
    ["2分", 24, "h"],
    ["4分", 12, "q"],
    ["8分", 6, "8"],
    ["16分", 3, "16"],
  ];

  let meterName = $state("4/4");
  let barCount = $state(1);
  let items = $state(/** @type {Note[]} */ ([]));
  /** 次に入れるのが休符か */
  let asRest = $state(false);
  /** 次に入れるのが付点か */
  let dotted = $state(false);
  let name = $state("");
  let saved = $state(/** @type {Saved[]} */ ([]));

  const meter = $derived(METERS[meterName]);
  const total = $derived(meter.barTicks * barCount);
  /** 入力済みの長さ */
  const used = $derived(items.reduce((sum, n) => sum + n.ticks, 0));
  /** 今の小節に、あと何ティック入るか（全部入力したら 0） */
  const room = $derived(used >= total ? 0 : meter.barTicks - (used % meter.barTicks));
  const card = $derived(buildCustom(meter, barCount, items));
  const last = $derived(items.at(-1));

  onMount(() => {
    saved = loadSaved();
  });

  /**
   * 音符・休符を1つ追加する関数
   * @param {number} ticks 付点なしの長さ
   * @param {string} duration VexFlowの種類
   */
  function add(ticks, duration) {
    const size = dotted ? ticks * 1.5 : ticks;
    items.push({
      ticks: size,
      duration,
      dots: dotted ? 1 : 0,
      rest: asRest,
      triplet: false,
      tie: false,
    });
    // 付点と休符は、1つ入れたら元に戻す
    dotted = false;
    asRest = false;
  }

  /**
   * この長さのボタンが押せるか（付点付き16分は扱わない）
   * @param {number} ticks
   */
  function fits(ticks) {
    const size = dotted ? ticks * 1.5 : ticks;
    return Number.isInteger(size) && size <= room;
  }

  /** 最後の音符のタイを付けたり外したりする関数 */
  function toggleTie() {
    if (last && !last.rest) last.tie = !last.tie;
  }

  /** 最後の1つを消す関数 */
  function undo() {
    items.pop();
  }

  /** 全部消す関数 */
  function clearAll() {
    items = [];
  }

  /** この小節の残りを休符で埋める関数 */
  function fillRest() {
    if (room > 0) items.push(...decompose(room));
  }

  /**
   * 拍子を変える関数（入力済みの音符があるときは確認する）
   * @param {string} next
   */
  function changeMeter(next) {
    if (next === meterName) return;
    if (items.length > 0 && !confirm("拍子を変えると、入力した音符が消えます。よろしいですか？")) return;
    items = [];
    meterName = next;
  }

  /**
   * 小節の数を変える関数（減らしたときは、はみ出した音符を消す）
   * @param {number} count
   */
  function changeBars(count) {
    barCount = count;
    const limit = meter.barTicks * count;
    let sum = 0;
    items = items.filter((n) => (sum += n.ticks) <= limit);
  }

  /** 今のリズムを保存する関数 */
  function save() {
    /** @type {Saved} */
    const entry = {
      id: String(Date.now()),
      name: name.trim() || "自分のリズム",
      meter: meterName,
      barCount,
      items: $state.snapshot(items),
    };
    saved = [entry, ...saved];
    writeSaved($state.snapshot(saved));
    name = "";
  }

  /**
   * 保存したリズムを開く関数
   * @param {Saved} entry
   */
  function open(entry) {
    meterName = entry.meter in METERS ? entry.meter : "4/4";
    barCount = entry.barCount;
    items = entry.items.map((n) => ({ ...n }));
    name = entry.name;
  }

  /**
   * 保存したリズムを削除する関数
   * @param {Saved} entry
   */
  function remove(entry) {
    if (!confirm(`「${entry.name}」を削除しますか？`)) return;
    saved = saved.filter((s) => s.id !== entry.id);
    writeSaved($state.snapshot(saved));
  }
</script>

{#snippet inputs()}
  <h2>拍子</h2>
  <div class="row">
    {#each METER_NAMES as m (m)}
      <button class={{ selected: meterName === m }} onclick={() => changeMeter(m)}>{m}</button>
    {/each}
  </div>

  <h2>小節の数</h2>
  <div class="row">
    {#each [1, 2, 3, 4] as n (n)}
      <button class={{ selected: barCount === n }} onclick={() => changeBars(n)}>{n}</button>
    {/each}
  </div>

  <h2>音符を入れる</h2>
  <div class="row">
    {#each DURATIONS as [label, ticks, duration] (label)}
      <button disabled={!fits(Number(ticks))} onclick={() => add(Number(ticks), String(duration))}>
        {label}
      </button>
    {/each}
  </div>
  <div class="row">
    <button class={{ selected: asRest }} onclick={() => (asRest = !asRest)}>休符</button>
    <button class={{ selected: dotted }} onclick={() => (dotted = !dotted)}>付点</button>
    <button class={{ selected: last?.tie }} disabled={!last || last.rest} onclick={toggleTie}>タイ</button>
  </div>
  <div class="row">
    <button disabled={items.length === 0} onclick={undo}>1つ戻す</button>
    <button disabled={room === 0} onclick={fillRest}>この小節の残りを休符に</button>
    <button disabled={items.length === 0} onclick={clearAll}>全部消す</button>
  </div>
  <p class="hint">
    入力した長さ：{used} / {total}（足りない分は、最後に休符で埋めます）
  </p>

  <h2>保存</h2>
  <div class="row">
    <input type="text" placeholder="名前" bind:value={name} maxlength="30" />
    <button disabled={items.length === 0} onclick={save}>保存</button>
  </div>

  {#if saved.length > 0}
    <h2>保存したリズム</h2>
    <ul class="saved">
      {#each saved as entry (entry.id)}
        <li>
          <span>{entry.name}（{entry.meter}・{entry.barCount}小節）</span>
          <button onclick={() => open(entry)}>開く</button>
          <button onclick={() => remove(entry)}>削除</button>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

<PracticePanel {card} middle={inputs} />

<style>
  .hint {
    margin: 4px 0;
    font-size: 0.9rem;
    color: #666;
  }
  input[type="text"] {
    min-height: 44px;
    padding: 0 12px;
    font-size: 1rem;
    border: 2px solid #bbb;
    border-radius: 10px;
    box-sizing: border-box;
  }
  .saved {
    max-width: 480px;
    margin: 0 auto;
    padding: 0;
    list-style: none;
  }
  .saved li {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 8px 0;
    text-align: left;
  }
  .saved li span {
    flex: 1;
  }
</style>
