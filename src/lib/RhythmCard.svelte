<!--
	リズムカードを描く部品（1〜4小節）
	1小節ごとに1段で、上から順に積み重ねる。五線は描かず、音符だけを表示する。
	下に×印・マス目・読み方を並べる。タイも描く。
	横の位置はすべて「ティック」から計算するので、音符と×印の位置がそろう。
-->
<script>
  import { Beam, Dot, Formatter, Renderer, Stave, StaveNote, StaveTie, Tuplet, Voice } from "vexflow";
  import { BEAT } from "#lib/patterns.js";

  /** @import { Card, Bar } from "#lib/rhythm.js" */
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

  const meter = $derived(card.meter);
  /** 再生中の拍がある段（0から）と、その段の中で何拍目か */
  const activeRow = $derived(Math.floor(activeBeat / meter.beats));
  const activeBeatInBar = $derived(activeBeat % meter.beats);
  /** 1ティックの横幅 */
  const tickWidth = $derived((WIDTH - PAD * 2) / meter.barTicks);
  /** 1段の高さ */
  const height = $derived(SCORE_HEIGHT + (showMarks ? 70 : 0) + (showReading ? 40 : 0));

  /**
   * 先読みで、ある段にかぶせる「ふた」の一覧を作る関数（左の位置と幅は％）
   * @param {number} row 何段目か（0から）
   */
  function coversOf(row) {
    if (!erase) return [];
    const covers = [];
    for (let k = 0; k < meter.beats; k++) {
      const beat = row * meter.beats + k;
      if (beat < erase.from || beat >= erase.to) continue;
      // 端の拍は、余白まで隠す
      const left = k === 0 ? 0 : xOf(k * meter.beatTicks);
      const right = k === meter.beats - 1 ? WIDTH : xOf((k + 1) * meter.beatTicks);
      // 幅を少し足して、となりのふたとの間にすき間が出ないようにする
      covers.push({ beat, left: (left / WIDTH) * 100, width: ((right - left) / WIDTH) * 100 + 0.1 });
    }
    return covers;
  }

  /**
   * ティックの位置を横の座標に直す関数
   * @param {number} tick 小節の頭からのティック
   */
  function xOf(tick) {
    return PAD + tick * tickWidth;
  }

  /**
   * 音符を置く中心の座標（マス目の中心に合わせる）
   * @param {{ start: number, triplet: boolean }} n
   */
  function centerOf(n) {
    return xOf(n.start) + (n.triplet ? 2 : 1.5) * tickWidth;
  }

  /**
   * 12ティック（4分音符ぶん）ごとのマス目を作る関数（3連符があれば3マス、なければ4マス）
   * @param {PlacedNote[]} notes その小節の音符
   * @returns {{ x: number, width: number, mark: string, filled: boolean }[]}
   */
  function cellsOf(notes) {
    const result = [];
    for (let slot = 0; slot < meter.barTicks / BEAT; slot++) {
      const start = slot * BEAT;
      const inSlot = notes.filter((n) => n.start >= start && n.start < start + BEAT);
      const count = inSlot.some((n) => n.triplet) ? 3 : 4;

      for (let i = 0; i < count; i++) {
        const tick = start + (i * BEAT) / count;
        const found = inSlot.find((n) => n.start === tick);
        result.push({
          x: xOf(start) + ((i * BEAT) / count) * tickWidth,
          width: (BEAT / count) * tickWidth,
          // 休符は「0」、タイの続きは「ー」、音符は「×」
          mark: found ? (found.rest ? "0" : found.tiedFromPrev ? "ー" : "×") : "",
          filled: found !== undefined && !found.rest && !found.tiedFromPrev,
        });
      }
    }
    return result;
  }

  /**
   * 音符を描く処理を作る関数（Svelteのアタッチメント。内容が変わると描き直される）
   * @param {Bar} bar 描く小節
   * @param {Bar | undefined} previous 1つ前の小節（小節をまたぐタイの受け手）
   */
  function drawScore(bar, previous) {
    /**
     * @param {HTMLDivElement} element
     */
    return (element) => {
      const list = bar.notes;
      const barTicks = meter.barTicks;
      const groupTicks = meter.groupTicks;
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

        // 連桁：同じグループ（beatTicks ごと）の中で、休符で途切れずに続く8分・16分音符をつなぐ
        /** @type {Beam[]} */
        const beams = [];
        /** @type {StaveNote[]} */
        let run = [];
        let runGroup = -1;
        const flush = () => {
          if (run.length > 1) beams.push(new Beam(run));
          run = [];
        };
        list.forEach((n, i) => {
          const group = Math.floor(n.start / groupTicks);
          const beamable = !n.rest && ["8", "16"].includes(n.duration);
          if (!beamable || group !== runGroup) flush();
          if (beamable) {
            run.push(staveNotes[i]);
            runGroup = group;
          }
        });
        flush();

        // 3連符：12ティックの中に3連符の音があれば、その3つをまとめる
        /** @type {Tuplet[]} */
        const tuplets = [];
        for (let slot = 0; slot < barTicks / BEAT; slot++) {
          const idx = list.map((n, i) => i).filter((i) => list[i].triplet && Math.floor(list[i].start / BEAT) === slot);
          if (idx.length > 0) tuplets.push(new Tuplet(idx.map((i) => staveNotes[i])));
        }

        const voice = new Voice({ numBeats: barTicks / BEAT, beatValue: 4 }).setMode(Voice.Mode.SOFT);
        voice.addTickables(staveNotes);
        new Formatter().joinVoices([voice]).format([voice], (WIDTH - PAD * 2) / SCALE);

        // 自動で決まった横の位置を、ティックから計算した位置へずらす
        staveNotes.forEach((staveNote, i) => {
          const tickContext = staveNote.getTickContext();
          const now = (staveNote.getNoteHeadBeginX() + staveNote.getNoteHeadEndX()) / 2;
          tickContext.setX(tickContext.getX() + centerOf(list[i]) / SCALE - now);
        });

        voice.draw(context, stave);
        beams.forEach((beam) => beam.setContext(context).draw());
        tuplets.forEach((tuplet) => tuplet.setContext(context).draw());

        // タイ：同じ小節の中は2つの音符を結ぶ。小節の最後の音から次の小節へは「途中まで」の線を描く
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
        // 前の小節から続いているタイ：この小節の頭の音に、途中からの線を描く
        if (previous?.notes.at(-1)?.tie && list[0]?.tiedFromPrev) {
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
  {#each card.bars as bar, b (b)}
    <div class="bar" style:aspect-ratio="{WIDTH} / {height}">
      <!-- 再生中の拍の目印 -->
      {#if activeBeat >= 0 && activeRow === b}
        <div class="active" style:left="{(xOf(activeBeatInBar * meter.beatTicks) / WIDTH) * 100}%" style:width="{((meter.beatTicks * tickWidth) / WIDTH) * 100}%"></div>
      {/if}

      <!-- 拍の区切りの線 -->
      {#each { length: meter.beats - 1 } as _, k (k)}
        <!-- 読み方の文字に重ならないように、読み方を出すときは線を短くする -->
        <div class="divider" style:left="{(xOf((k + 1) * meter.beatTicks) / WIDTH) * 100}%" style:bottom="{showReading ? (44 / height) * 100 : 8}%"></div>
      {/each}

      <div class="score" style:height="{(SCORE_HEIGHT / height) * 100}%" {@attach drawScore(bar, card.bars[b - 1])}></div>

      <svg viewBox="0 {SCORE_HEIGHT} {WIDTH} {height - SCORE_HEIGHT}" class="below">
        {#if showMarks}
          {#each cellsOf(bar.notes) as cell, i (i)}
            <text x={cell.x + cell.width / 2} y={SCORE_HEIGHT + 24} class={["mark", { tied: cell.mark === "ー" }]}>{cell.mark}</text>
            <rect x={cell.x + 2} y={SCORE_HEIGHT + 36} width={cell.width - 4} height="26" class="cell" />
            {#if cell.filled}
              <circle cx={cell.x + cell.width / 2} cy={SCORE_HEIGHT + 49} r="9" />
            {/if}
          {/each}
        {/if}

        {#if showReading}
          {#each bar.readings as r (r.start)}
            <text x={xOf(r.start + r.ticks / 2)} y={height - 14} class="reading">{r.text}</text>
          {/each}
        {/if}
      </svg>

      <!-- 先読み：消す拍の上に、ふたをかぶせる（端の拍は余白まで隠す） -->
      {#each coversOf(b) as cover (cover.beat)}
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
    font-size: 24px;
    text-anchor: middle;
  }
  .cell {
    fill: none;
    stroke: #444;
    stroke-width: 1.5;
  }
</style>
