<!--
	リズムカードを描く部品（1〜4小節）
	1小節ごとに1段（長い小節は2段以上）で、上から順に積み重ねる。五線は描かず、音符だけを表示する。
	下に×印・マス目・読み方を並べる。タイも描く。
	横の位置はすべて「ティック」から計算するので、音符と×印の位置がそろう。
-->
<script>
  import { Beam, Dot, Formatter, Renderer, Stave, StaveNote, StaveTie, Tuplet, Voice } from "vexflow";
  import { NORMAL_COUNT, splitRows } from "#lib/rhythm.js";

  /** @import { Card, Reading } from "#lib/rhythm.js" */
  /** @import { PlacedNote } from "#lib/patterns.js" */

  /**
   * erase：消す拍の範囲（from 以上 to 未満。カードの頭から数える）
   * hidden：楽譜を全部隠す（まねっこ用）
   * @type {{ card: Card, showMarks?: boolean, showReading?: boolean, activeBeat?: number, erase?: { from: number, to: number } | null, hidden?: boolean }}
   */
  let { card, showMarks = true, showReading = true, activeBeat = -1, erase = null, hidden = false } = $props();

  /** 1段の横幅 */
  const WIDTH = 672;
  /** 左右の余白 */
  const PAD = 16;
  const SCORE_HEIGHT = 130;
  /** 音符を拡大する倍率 */
  const SCALE = 1.6;

  /** マス目1つの長さ（16分音符） */
  const CELL = 15;

  /**
   * @typedef {{ b: number, from: number, to: number, notes: PlacedNote[], readings: Reading[], previous: PlacedNote | undefined }} Row
   *   楽譜の1段（b = 何小節目か、from〜to = 小節の中の範囲、previous = 1つ前の音符）
   */

  const meter = $derived(card.meter);
  /** 全部の段の一覧 */
  const rows = $derived(
    card.bars.flatMap((bar, b) =>
      splitRows(card.meter, bar.notes).map(({ from, to }) => {
        /** @param {{ start: number }} item この段に入るか */
        const inside = (item) => item.start >= from && item.start < to;
        const notes = bar.notes.filter(inside);
        const first = card.notes.findIndex((n) => n.bar === b && n.start === notes[0]?.start);
        return /** @type {Row} */ ({ b, from, to, notes, readings: bar.readings.filter(inside), previous: card.notes[first - 1] });
      }),
    ),
  );
  /** 再生中の拍がある小節（0から）と、その小節の中で何拍目か */
  const activeBar = $derived(Math.floor(activeBeat / meter.beats.length));
  const activeBeatInBar = $derived(activeBeat % meter.beats.length);
  /** 1ティックの横幅（いちばん長い段に合わせる） */
  const tickWidth = $derived((WIDTH - PAD * 2) / Math.max(...rows.map((row) => row.to - row.from)));
  /** 1段の高さ */
  const height = $derived(SCORE_HEIGHT + (showMarks ? 70 : 0) + (showReading ? 40 : 0));

  /**
   * ティックの位置を横の座標に直す関数
   * @param {Row} row 何段目の中の話か
   * @param {number} tick 小節の頭からのティック
   */
  function xOf(row, tick) {
    return PAD + (tick - row.from) * tickWidth;
  }

  /**
   * ある拍が、この段のどこにあるかを調べる関数（この段になければ null）
   * @param {Row} row
   * @param {number} k 小節の中で何拍目か（0から）
   */
  function beatRange(row, k) {
    const from = Math.max(row.from, meter.beatStarts[k]);
    const to = Math.min(row.to, meter.beatStarts[k] + meter.beats[k]);
    return to > from ? { from, to } : null;
  }

  /**
   * 再生中の拍のうち、この段にある部分を調べる関数（なければ空の一覧）
   * @param {Row} row
   */
  function activeRanges(row) {
    if (activeBeat < 0 || activeBar !== row.b) return [];
    const range = beatRange(row, activeBeatInBar);
    return range ? [range] : [];
  }

  /**
   * 読み方の文字の大きさを決める関数（せまい所では、となりと重ならないように小さくする）
   * @param {Reading} r
   */
  function fontSizeOf(r) {
    return Math.min(24, (r.ticks * tickWidth * 0.95) / r.text.length);
  }

  /**
   * 先読みで、ある段にかぶせる「ふた」の一覧を作る関数（左の位置と幅は％）
   * @param {Row} row
   */
  function coversOf(row) {
    if (!erase) return [];
    const covers = [];
    for (let k = 0; k < meter.beats.length; k++) {
      const beat = row.b * meter.beats.length + k;
      const range = beatRange(row, k);
      if (!range || beat < erase.from || beat >= erase.to) continue;
      // 端の拍は、余白まで隠す
      const left = range.from === row.from ? 0 : xOf(row, range.from);
      const right = range.to === row.to ? WIDTH : xOf(row, range.to);
      // 幅を少し足して、となりのふたとの間にすき間が出ないようにする
      covers.push({ beat, left: (left / WIDTH) * 100, width: ((right - left) / WIDTH) * 100 + 0.1 });
    }
    return covers;
  }

  /**
   * 音符を置く中心の座標（マス目の中心に合わせる）
   * @param {Row} row
   * @param {PlacedNote} n
   */
  function centerOf(row, n) {
    const cell = n.tuplet ? n.span / n.tuplet : CELL;
    return xOf(row, n.start) + (cell / 2) * tickWidth;
  }

  /**
   * マス目を作る関数（ふつうは16分音符ずつ。連符のところは、連符の数だけに分ける）
   * @param {Row} row
   * @returns {{ x: number, width: number, mark: string, filled: boolean }[]}
   */
  function cellsOf(row) {
    const result = [];
    let start = row.from;

    while (start < row.to) {
      const head = row.notes.find((n) => n.start === start);
      const tuplet = head?.tuplet ? head : null;
      const length = tuplet ? tuplet.span : CELL;
      const count = tuplet ? tuplet.tuplet : 1;

      for (let i = 0; i < count; i++) {
        const tick = start + (i * length) / count;
        const found = row.notes.find((n) => n.start === tick);
        result.push({
          x: xOf(row, tick),
          width: (length / count) * tickWidth,
          // 休符は「0」、タイの続きは「ー」、音符は「×」
          mark: found ? (found.rest ? "0" : found.tiedFromPrev ? "ー" : "×") : "",
          filled: found !== undefined && !found.rest && !found.tiedFromPrev,
        });
      }
      start += length;
    }
    return result;
  }

  /**
   * 音符を描く処理を作る関数（Svelteのアタッチメント。内容が変わると描き直される）
   * @param {Row} row 描く段
   */
  function drawScore(row) {
    /**
     * @param {HTMLDivElement} element
     */
    return (element) => {
      const list = row.notes;
      const beamStarts = meter.beamStarts;
      const width = tickWidth;
      let cancelled = false;

      // 音符のフォントの読み込みを待ってから描く
      document.fonts.ready.then(() => {
        if (cancelled) return;
        element.innerHTML = "";

        const renderer = new Renderer(element, Renderer.Backends.SVG);
        renderer.resize(WIDTH, SCORE_HEIGHT);
        // VexFlowは外側の枠にも横幅を固定で書き込むので、消してカードの幅に合わせる
        element.style.width = "";
        const context = renderer.getContext();
        context.scale(SCALE, SCALE);

        // 五線は描かない（音符の高さの基準としてだけ使う）
        const stave = new Stave(0, 0, WIDTH / SCALE);
        stave.setContext(context);

        const staveNotes = list.map((n) => {
          const staveNote = new StaveNote({
            keys: ["b/4"],
            duration: n.duration + (n.rest ? "r" : ""),
            dots: n.dots,
            stemDirection: 1,
          });
          if (n.dots) Dot.buildAndAttach([staveNote], { all: true });
          staveNote.setStave(stave);
          return staveNote;
        });

        // 連桁：同じ区切りの中（連符は同じ連符の中）で、休符で途切れずに続く8分・16分音符をつなぐ
        /** @type {Beam[]} */
        const beams = [];
        /** @type {StaveNote[]} */
        let run = [];
        /** @type {number | string} */
        let runKey = "";
        const flush = () => {
          if (run.length > 1) beams.push(new Beam(run));
          run = [];
        };
        list.forEach((n, i) => {
          const key = n.tuplet ? `t${n.group}` : beamStarts.findLastIndex((s) => s <= n.start);
          const beamable = !n.rest && ["8", "16"].includes(n.duration);
          if (!beamable || key !== runKey) flush();
          if (beamable) {
            run.push(staveNotes[i]);
            runKey = key;
          }
        });
        flush();

        // 連符：同じ目印の音をまとめて、数字とかぎ線を付ける
        /** @type {Tuplet[]} */
        const tuplets = [];
        const groups = new Set(list.filter((n) => n.tuplet).map((n) => n.group));
        for (const group of groups) {
          const idx = list.flatMap((n, i) => (n.group === group ? [i] : []));
          const count = list[idx[0]].tuplet;
          tuplets.push(
            new Tuplet(
              idx.map((i) => staveNotes[i]),
              { numNotes: count, notesOccupied: NORMAL_COUNT[count], ratioed: false },
            ),
          );
        }

        // 段の長さを「16分音符いくつぶん」で伝える
        const voice = new Voice({ numBeats: (row.to - row.from) / CELL, beatValue: 16 }).setMode(Voice.Mode.SOFT);
        voice.addTickables(staveNotes);
        const longest = (WIDTH - PAD * 2) / width;
        new Formatter().joinVoices([voice]).format([voice], ((row.to - row.from) / longest) * ((WIDTH - PAD * 2) / SCALE));

        // 自動で決まった横の位置を、ティックから計算した位置へずらす
        staveNotes.forEach((staveNote, i) => {
          const tickContext = staveNote.getTickContext();
          const now = (staveNote.getNoteHeadBeginX() + staveNote.getNoteHeadEndX()) / 2;
          tickContext.setX(tickContext.getX() + centerOf(row, list[i]) / SCALE - now);
        });

        voice.draw(context, stave);
        beams.forEach((beam) => beam.setContext(context).draw());
        tuplets.forEach((tuplet) => tuplet.setContext(context).draw());

        // タイ：同じ段の中は2つの音符を結ぶ。段の最後の音から次の段へは「途中まで」の線を描く
        list.forEach((n, i) => {
          if (!n.tie) return;
          const nextInBar = staveNotes[i + 1];
          new StaveTie({
            firstNote: staveNotes[i],
            lastNote: nextInBar ?? null,
            firstIndexes: [0],
            lastIndexes: [0],
          })
            .setContext(context)
            .draw();
        });
        // 前の段から続いているタイ：この段の頭の音に、途中からの線を描く
        if (row.previous?.tie && list[0]?.tiedFromPrev) {
          new StaveTie({
            firstNote: null,
            lastNote: staveNotes[0],
            firstIndexes: [0],
            lastIndexes: [0],
          })
            .setContext(context)
            .draw();
        }
      });

      return () => {
        cancelled = true;
      };
    };
  }
</script>

<div class={["card", { hidden }]}>
  {#each rows as row, i (i)}
    <!-- 同じ小節の続きの段は、区切りの線を点線にする -->
    <div class={["bar", { continued: i > 0 && rows[i - 1].b === row.b }]} style:aspect-ratio="{WIDTH} / {height}">
      <!-- 再生中の拍の目印 -->
      {#each activeRanges(row) as range (range.from)}
        <div class="active" style:left="{(xOf(row, range.from) / WIDTH) * 100}%" style:width="{(((range.to - range.from) * tickWidth) / WIDTH) * 100}%"></div>
      {/each}

      <!-- 拍の区切りの線 -->
      {#each meter.beatStarts.filter((s) => s > row.from && s < row.to) as start (start)}
        <!-- 読み方の文字に重ならないように、読み方を出すときは線を短くする -->
        <div class="divider" style:left="{(xOf(row, start) / WIDTH) * 100}%" style:bottom="{showReading ? (44 / height) * 100 : 8}%"></div>
      {/each}

      <div class="score" style:height="{(SCORE_HEIGHT / height) * 100}%" {@attach drawScore(row)}></div>

      <svg viewBox="0 {SCORE_HEIGHT} {WIDTH} {height - SCORE_HEIGHT}" class="below">
        {#if showMarks}
          {#each cellsOf(row) as cell, c (c)}
            <text x={cell.x + cell.width / 2} y={SCORE_HEIGHT + 24} class={["mark", { tied: cell.mark === "ー" }]}>{cell.mark}</text>
            <rect x={cell.x + 2} y={SCORE_HEIGHT + 36} width={cell.width - 4} height="26" class="cell" />
            {#if cell.filled}
              <!-- 狭いマスでは、丸を小さくする -->
              <circle cx={cell.x + cell.width / 2} cy={SCORE_HEIGHT + 49} r={Math.min(9, cell.width / 2 - 3)} />
            {/if}
          {/each}
        {/if}

        {#if showReading}
          {#each row.readings as r (r.start)}
            <text x={xOf(row, r.start + r.ticks / 2)} y={height - 14} class="reading" style:font-size="{fontSizeOf(r)}px">{r.text}</text>
          {/each}
        {/if}
      </svg>

      <!-- 先読み：消す拍の上に、ふたをかぶせる（端の拍は余白まで隠す） -->
      {#each coversOf(row) as cover (cover.beat)}
        <div class={["cover", { now: cover.beat === activeBeat }]} style:left="{cover.left}%" style:width="{cover.width}%"></div>
      {/each}
    </div>
  {/each}
</div>

<style>
  .card {
    width: 100%;
    background: #fff;
    border-radius: 16px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.15);
    overflow: hidden;
  }
  /* 2段目以降は、上に区切りの線を引く */
  .bar {
    position: relative;
    width: 100%;
  }
  .bar + .bar {
    border-top: 2px solid #e4e0d6;
  }
  .bar + .bar.continued {
    border-top: 1px dashed #e4e0d6;
  }
  .active {
    position: absolute;
    top: 0;
    bottom: 0;
    background: #fff1b8;
  }
  /* まねっこで楽譜を隠すとき（場所は空けたままにする） */
  .hidden .bar {
    visibility: hidden;
  }
  /* 先読みのふた。今の拍は、目印と同じ色にする */
  .cover {
    position: absolute;
    top: 0;
    bottom: 0;
    background: #fff;
  }
  .cover.now {
    background: #fff1b8;
  }
  .divider {
    position: absolute;
    top: 8%;
    border-left: 1px dashed #ccc;
  }
  .score {
    position: relative;
  }
  /*
		VexFlowが作るSVGを、カードの幅に合わせて拡大・縮小する。
		VexFlowはSVGに直接 width / height を書き込むので、!important で上書きする。
	*/
  .score :global(svg) {
    display: block;
    width: 100% !important;
    height: 100% !important;
  }
  .below {
    position: relative;
    display: block;
    width: 100%;
  }
  .mark {
    font-size: 26px;
    text-anchor: middle;
  }
  /* タイの続き（ー）は薄い灰色にする */
  .tied {
    fill: #999;
  }
  .reading {
    text-anchor: middle;
  }
  .cell {
    fill: none;
    stroke: #444;
    stroke-width: 1.5;
  }
</style>
