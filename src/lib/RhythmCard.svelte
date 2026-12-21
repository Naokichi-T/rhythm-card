<!--
	1小節ぶんのリズムカードを描く部品
	五線は描かず、音符だけを表示する。下に×印・マス目・読み方を並べる。
	横の位置はすべて「ティック」から計算するので、音符と×印の位置がそろう。
-->
<script>
  import { Beam, Dot, Formatter, Renderer, Stave, StaveNote, Tuplet, Voice } from "vexflow";
  import { BAR, BEAT } from "#lib/patterns.js";
  import { toNotes, toReadings } from "#lib/rhythm.js";

  let { units, showMarks = true, showReading = true, activeBeat = -1 } = $props();

  /** 1拍の横幅 */
  const BEAT_WIDTH = 160;
  /** 左右の余白 */
  const PAD = 16;
  const WIDTH = BEAT_WIDTH * 4 + PAD * 2;
  const SCORE_HEIGHT = 130;
  /** 音符を拡大する倍率 */
  const SCALE = 1.6;

  const notes = $derived(toNotes(units));
  const readings = $derived(toReadings(units));
  const height = $derived(SCORE_HEIGHT + (showMarks ? 70 : 0) + (showReading ? 40 : 0));

  /**
   * ティックの位置を横の座標に直す関数
   * @param {number} tick
   */
  function xOf(tick) {
    return PAD + (tick / BEAT) * BEAT_WIDTH;
  }

  /**
   * 音符を置く中心の座標（マス目の中心に合わせる）
   * @param {{ start: number, triplet: boolean }} n
   */
  function centerOf(n) {
    return xOf(n.start) + BEAT_WIDTH / (n.triplet ? 6 : 8);
  }

  /**
   * 拍の中のマス目を作る関数（3連符の拍は3マス、それ以外は4マス）
   * @param {number} beat 何拍目か（0から）
   */
  function cellsOf(beat) {
    const start = beat * BEAT;
    const inBeat = notes.filter((n) => n.start >= start && n.start < start + BEAT);
    const count = inBeat.some((n) => n.triplet) ? 3 : 4;

    return Array.from({ length: count }, (_, i) => {
      const tick = start + (i * BEAT) / count;
      const found = inBeat.find((n) => n.start === tick);
      return {
        x: PAD + beat * BEAT_WIDTH + (i * BEAT_WIDTH) / count,
        width: BEAT_WIDTH / count,
        mark: found ? (found.rest ? "0" : "×") : "",
        filled: found !== undefined && !found.rest,
      };
    });
  }

  /**
   * 音符を描く処理（Svelteのアタッチメント。内容が変わると描き直される）
   * @param {HTMLDivElement} element
   */
  function drawScore(element) {
    const list = notes;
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

      // 連桁と3連符は、拍ごとにまとめる
      const beams = [];
      const tuplets = [];
      for (let beat = 0; beat < BAR / BEAT; beat++) {
        const group = staveNotes.filter((_, i) => Math.floor(list[i].start / BEAT) === beat);
        const indexes = group.map((s) => staveNotes.indexOf(s));
        const beamable = group.filter((_, i) => !list[indexes[i]].rest && ["8", "16"].includes(list[indexes[i]].duration));
        if (indexes.some((i) => list[i].triplet)) tuplets.push(new Tuplet(group));
        if (beamable.length > 1) beams.push(new Beam(beamable));
      }

      const voice = new Voice({ numBeats: 4, beatValue: 4 }).setMode(Voice.Mode.SOFT);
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
    });

    return () => (cancelled = true);
  }
</script>

<div class="card" style:aspect-ratio="{WIDTH} / {height}">
  <!-- 再生中の拍の目印 -->
  {#if activeBeat >= 0}
    <div class="active" style:left="{(xOf(activeBeat * BEAT) / WIDTH) * 100}%" style:width="{(BEAT_WIDTH / WIDTH) * 100}%"></div>
  {/if}

  <!-- 拍の区切りの線 -->
  {#each [1, 2, 3] as beat (beat)}
    <!-- 読み方の文字に重ならないように、読み方を出すときは線を短くする -->
    <div class="divider" style:left="{(xOf(beat * BEAT) / WIDTH) * 100}%" style:bottom="{showReading ? (44 / height) * 100 : 8}%"></div>
  {/each}

  <div class="score" style:height="{(SCORE_HEIGHT / height) * 100}%" {@attach drawScore}></div>

  <svg viewBox="0 {SCORE_HEIGHT} {WIDTH} {height - SCORE_HEIGHT}" class="below">
    {#if showMarks}
      {#each [0, 1, 2, 3] as beat (beat)}
        {#each cellsOf(beat) as cell, i (i)}
          <text x={cell.x + cell.width / 2} y={SCORE_HEIGHT + 24} class="mark">{cell.mark}</text>
          <rect x={cell.x + 2} y={SCORE_HEIGHT + 36} width={cell.width - 4} height="26" class="cell" />
          {#if cell.filled}
            <circle cx={cell.x + cell.width / 2} cy={SCORE_HEIGHT + 49} r="9" />
          {/if}
        {/each}
      {/each}
    {/if}

    {#if showReading}
      {#each readings as r (r.start)}
        <text x={xOf(r.start + r.ticks / 2)} y={height - 14} class="reading">{r.text}</text>
      {/each}
    {/if}
  </svg>
</div>

<style>
  .card {
    position: relative;
    width: 100%;
    background: #fff;
    border-radius: 16px;
    box-shadow: 0 2px 12px rgba(0, 0, 0, 0.15);
    overflow: hidden;
  }
  .active {
    position: absolute;
    top: 0;
    bottom: 0;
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
