<!--
	「自分で作る」画面
	拍子・数え方・小節の数（1〜4）を選び、音符・休符・連符を1つずつ入力してリズムを作る。
	作ったリズムは、そのまま聴いたり叩いたりできる。名前を付けて端末に保存もできる。
-->
<script>
  import { onMount } from "svelte";
  import PracticePanel from "#lib/PracticePanel.svelte";
  import { QUICK_METERS, NUMERATORS, DENOMINATORS, createMeter, countOptions, defaultGrouping } from "#lib/meters.js";
  import { buildCustom, decompose, openTuplet, tupletRests, NORMAL_COUNT, BASE_DURATIONS } from "#lib/rhythm.js";
  import { loadSaved, writeSaved, VERSION } from "#lib/store.js";

  /** @import { Note } from "#lib/patterns.js" */
  /** @import { Saved } from "#lib/store.js" */

  /** 入力できる音符の長さ：[ボタンの文字, ティック, VexFlowの種類] */
  const DURATIONS = [
    ["全", 240, "w"],
    ["2分", 120, "h"],
    ["4分", 60, "q"],
    ["8分", 30, "8"],
    ["16分", 15, "16"],
  ];

  /** 連符1つの長さの上限（4分音符4つぶん） */
  const TUPLET_MAX = 240;

  // 今の拍子と数え方
  let num = $state(4);
  let den = $state(4);
  let grouping = $state("1");
  // プルダウンで選んでいる値（［変更］を押すまでは反映しない）
  let pickNum = $state(4);
  let pickDen = $state(4);

  let barCount = $state(1);
  let items = $state(/** @type {Note[]} */ ([]));
  /** 次に入れるのが休符か */
  let asRest = $state(false);
  /** 次に入れるのが付点か */
  let dotted = $state(false);
  /** 押してある連符のボタン（3・5・6。押していなければ 0） */
  let tupletCount = $state(0);
  /** 作ったばかりで、まだ空の連符の枠 */
  let emptyFrame = $state(/** @type {{ tuplet: number, span: number, group: number, used: number } | null} */ (null));
  let name = $state("");
  let saved = $state(/** @type {Saved[]} */ ([]));

  const meter = $derived(createMeter(num, den, grouping));
  const options = $derived(countOptions(num, den));
  const total = $derived(meter.barTicks * barCount);
  /** 入力済みの長さ */
  const used = $derived(items.reduce((sum, n) => sum + n.ticks, 0));
  /** 今の小節に、あと何ティック入るか（全部入力したら 0） */
  const room = $derived(used >= total ? 0 : meter.barTicks - (used % meter.barTicks));
  /** 中身を入れている途中の連符（なければ null） */
  const frame = $derived(openTuplet(items) ?? emptyFrame);
  const card = $derived(buildCustom(meter, barCount, items, emptyFrame));
  const last = $derived(items.at(-1));

  onMount(() => {
    saved = loadSaved();
  });

  /**
   * 付点を考えた長さを計算する関数
   * @param {number} ticks 付点なしの長さ
   */
  function sizeOf(ticks) {
    return dotted ? ticks * 1.5 : ticks;
  }

  /**
   * この長さのボタンが押せるかを調べる関数
   * @param {number} ticks 付点なしの長さ
   */
  function fits(ticks) {
    const size = sizeOf(ticks);

    // 連符の中：元の音符の何個ぶんかの長さだけ入れられる
    if (frame) {
      const base = frame.span / NORMAL_COUNT[frame.tuplet];
      return size % base === 0 && (size * NORMAL_COUNT[frame.tuplet]) / frame.tuplet <= frame.span - frame.used;
    }
    // 連符の枠を作るとき：押した長さが、元の音符になる
    if (tupletCount) {
      const span = ticks * NORMAL_COUNT[tupletCount];
      return !dotted && ticks in BASE_DURATIONS && span <= TUPLET_MAX && span <= room;
    }
    // ふつうの入力（付点16分は扱わない）
    return size % 15 === 0 && size <= room;
  }

  /**
   * 長さのボタンを押したときの関数（音符・休符を足すか、連符の枠を作る）
   * @param {number} ticks 付点なしの長さ
   * @param {string} duration VexFlowの種類
   */
  function add(ticks, duration) {
    if (!frame && tupletCount) {
      // 同じ番号にならないように、今ある番号の次を使う
      const group = Math.max(0, ...items.map((n) => Number(n.group ?? 0))) + 1;
      emptyFrame = { tuplet: tupletCount, span: ticks * NORMAL_COUNT[tupletCount], group, used: 0 };
      tupletCount = 0;
      return;
    }

    const size = sizeOf(ticks);
    items.push({
      // 連符の中の音は、そのぶん短くなる
      ticks: frame ? (size * NORMAL_COUNT[frame.tuplet]) / frame.tuplet : size,
      duration,
      dots: dotted ? 1 : 0,
      rest: asRest,
      tie: false,
      tuplet: frame?.tuplet ?? 0,
      span: frame?.span ?? 0,
      group: frame?.group,
    });
    emptyFrame = null;
    // 付点と休符は、1つ入れたら元に戻す
    dotted = false;
    asRest = false;
  }

  /**
   * 連符のボタンを押したときの関数（もう一度押すと取り消し）
   * @param {number} count 3・5・6
   */
  function chooseTuplet(count) {
    tupletCount = tupletCount === count ? 0 : count;
    dotted = false;
  }

  /** 最後の音符のタイを付けたり外したりする関数 */
  function toggleTie() {
    if (last && !last.rest) last.tie = !last.tie;
  }

  /** 入力の途中の状態（付点・休符・連符）を元に戻す関数 */
  function resetInput() {
    asRest = false;
    dotted = false;
    tupletCount = 0;
    emptyFrame = null;
  }

  /** 最後の1つを消す関数（空の連符の枠があれば、枠を消す） */
  function undo() {
    if (emptyFrame) emptyFrame = null;
    else items.pop();
  }

  /** 全部消す関数 */
  function clearAll() {
    items = [];
    resetInput();
  }

  /** 連符の残り（連符の中でなければ、この小節の残り）を休符で埋める関数 */
  function fillRest() {
    if (frame) items.push(...tupletRests(frame));
    else if (room > 0) items.push(...decompose(meter, meter.barTicks - room, room));
    resetInput();
  }

  /**
   * 拍子を変える関数（入力済みの音符があるときは確認する）
   * @param {number} nextNum 分子
   * @param {number} nextDen 分母
   */
  function changeMeter(nextNum, nextDen) {
    if (nextNum === num && nextDen === den) return;
    if (items.length > 0 && !confirm("拍子を変えると、入力した音符が消えます。よろしいですか？")) return;
    clearAll();
    num = nextNum;
    den = nextDen;
    pickNum = nextNum;
    pickDen = nextDen;
    grouping = defaultGrouping(nextNum, nextDen);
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
    resetInput();
  }

  /** 今のリズムを保存する関数 */
  function save() {
    /** @type {Saved} */
    const entry = {
      id: String(Date.now()),
      name: name.trim() || "自分のリズム",
      meter: meter.name,
      grouping: meter.grouping,
      barCount,
      items: $state.snapshot(items),
      v: VERSION,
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
    const [n, d] = entry.meter.split("/").map(Number);
    num = pickNum = n;
    den = pickDen = d;
    grouping = entry.grouping ?? defaultGrouping(n, d);
    barCount = entry.barCount;
    items = entry.items.map((item) => ({ ...item }));
    name = entry.name;
    resetInput();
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

  /**
   * 長さを「分母の音符いくつぶん」の数にする関数（小数は2けたまで）
   * @param {number} ticks
   */
  function inUnits(ticks) {
    return Math.round((ticks / meter.unit) * 100) / 100;
  }
</script>

{#snippet inputs()}
  <h2>拍子</h2>
  <div class="row">
    {#each QUICK_METERS as [n, d] (`${n}/${d}`)}
      <button class={["meter", { selected: num === n && den === d }]} aria-label="{n}/{d}" onclick={() => changeMeter(n, d)}>
        <span>{n}</span>
        <span>{d}</span>
      </button>
    {/each}
  </div>
  <div class="row">
    <select aria-label="拍子の上の数字" bind:value={pickNum}>
      {#each NUMERATORS as n (n)}
        <option value={n}>{n}</option>
      {/each}
    </select>
    <span>/</span>
    <select aria-label="拍子の下の数字" bind:value={pickDen}>
      {#each DENOMINATORS as d (d)}
        <option value={d}>{d}</option>
      {/each}
    </select>
    <button disabled={pickNum === num && pickDen === den} onclick={() => changeMeter(pickNum, pickDen)}>変更</button>
  </div>

  {#if options.length > 1}
    <h2>数え方</h2>
    <div class="row">
      {#each options as option (option.id)}
        <button class={{ selected: meter.grouping === option.id }} onclick={() => (grouping = option.id)}>{option.label}</button>
      {/each}
    </div>
  {/if}
  {#if meter.beats.some((b) => b !== meter.beats[0])}
    <p class="hint">テンポの数字は、分母の音符2つぶんの速さです</p>
  {/if}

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
    <button class={{ selected: dotted }} disabled={tupletCount > 0} onclick={() => (dotted = !dotted)}>付点</button>
    <button class={{ selected: last?.tie }} disabled={!last || last.rest} onclick={toggleTie}>タイ</button>
  </div>
  <div class="row">
    {#each [3, 5, 6] as count (count)}
      <button class={{ selected: tupletCount === count || frame?.tuplet === count }} disabled={frame !== null} onclick={() => chooseTuplet(count)}>{count}連</button>
    {/each}
  </div>
  <p class="hint">
    {#if frame}
      {frame.tuplet}連符の中を入力中（あと{(frame.span - frame.used) / (frame.span / frame.tuplet)}つぶん）
    {:else if tupletCount}
      {tupletCount}連符のもとになる音符の長さを押してください
    {/if}
  </p>
  <div class="row">
    <button disabled={items.length === 0 && !emptyFrame} onclick={undo}>1つ戻す</button>
    <button disabled={room === 0} onclick={fillRest}>{frame ? "連符の残りを休符に" : "この小節の残りを休符に"}</button>
    <button disabled={items.length === 0 && !emptyFrame} onclick={clearAll}>全部消す</button>
  </div>
  <p class="hint">
    入力した長さ：{inUnits(used)} / {inUnits(total)}（分母の音符の数。足りない分は、最後に休符で埋めます）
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
  /* 拍子のボタンは、数字を上下に重ねる */
  .meter {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-weight: bold;
    line-height: 1.1;
  }
  select {
    min-height: 44px;
    padding: 0 8px;
    font-size: 1.1rem;
    border: 2px solid #bbb;
    border-radius: 10px;
    background: #fff;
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
