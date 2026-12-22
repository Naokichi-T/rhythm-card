// お手本の再生と、タップ練習の進行（Web Audio API）
//
// 「少し先の音を予約する」方式。25ミリ秒ごとに、0.1秒先までの音を予約する。
// 1ティックずつ時間を進めるので、再生中にテンポを変えてもすぐ反映される。

import { BEAT } from "#lib/patterns.js";

/** @import { Card } from "#lib/rhythm.js" */

/** 予約を確認する間隔（ミリ秒） */
const INTERVAL = 25;

/** 何秒先まで予約するか */
const AHEAD = 0.1;

/** タップ練習のときは、早めのタップも判定できるように少し先まで予約する */
const AHEAD_TAP = 0.35;

/**
 * 再生を始める関数
 * @param {object} options
 * @param {Card} options.card 再生するカード（1小節〜4小節。ぐるぐる繰り返す）
 * @param {() => number} options.getTempo 今のテンポ（1拍あたりの速さ）を返す関数
 * @param {() => string} options.getSound "clap"（手拍子）か "long"（伸ばす音）を返す関数
 * @param {() => string} options.getMetronome メトロノーム："off" "head" "24" "beat" "double" を返す関数
 * @param {(beat: number, countIn: boolean, demo: boolean) => void} options.onBeat
 *   拍が来るたびに呼ぶ関数（beat はカードの頭から数えた拍の番号。demo はまねっこのお手本中）
 * @param {boolean} [options.mane] まねっこ：お手本1回と叩く番1回を交互にくり返す
 * @param {boolean} [options.once] くり返さずに鳴らして終わる（聴き当て用）
 * @param {() => void} [options.onEnd] once のとき、鳴り終わったら呼ぶ
 * @param {object} [options.tap] タップ練習のときだけ渡す（お手本は鳴らさない）
 * @param {(bar: number, time: number, seconds: number) => void} options.tap.onBar 叩く番の始まりが決まったら呼ぶ。bar は何周目か、seconds は長さ
 * @param {(bar: number, time: number, duration: number, unit?: string) => void} options.tap.onOnset
 *   叩く音の時刻が決まったら呼ぶ。duration は4分音符以上なら長さ（秒）、短い音は0
 * @param {(bar: number) => void} options.tap.onBarEnd 1周が終わって判定できるようになったら呼ぶ
 */
export function startPlayer({ card, getTempo, getSound, getMetronome, onBeat, tap, mane = false, once = false, onEnd }) {
  // iPadなどで音が出なくなるのを防ぐため、再生のたびに音の仕組みを作り直す
  // audioSession は一部のブラウザ（Safari）だけの機能なので、型のチェックを外して使う
  const session = /** @type {any} */ (navigator).audioSession;
  if (session) session.type = "playback";
  const ctx = new AudioContext();
  ctx.resume();

  const noise = createNoise(ctx);
  const timers = new Set();

  const meter = card.meter;

  // 「2倍」のときの間のクリックの間隔。ふつうは1拍の半分、6/8は8分音符（1拍に3回）
  const subTicks = meter.name === "6/8" ? 6 : meter.beatTicks / 2;

  // マイナスの位置はカウントイン（1小節ぶん）
  let tick = -meter.barTicks;
  let time = ctx.currentTime + 0.1;

  /** 1周の長さ。まねっこは「お手本＋叩く番」で2倍になる */
  const cycle = mane ? card.total * 2 : card.total;
  /** once のとき、最後まで予約し終わったか */
  let finished = false;

  /** 次の0.1秒に入る音を予約する関数 */
  function schedule() {
    while (!finished && time < ctx.currentTime + (tap ? AHEAD_TAP : AHEAD)) {
      // テンポは「1拍あたりの速さ」。4/4なら4分音符、6/8なら付点4分音符
      const secondsPerTick = 60 / getTempo() / meter.beatTicks;

      // 1回だけのときは、カードの最後まで来たら終わる
      if (once && tick >= card.total) {
        finished = true;
        later(time, () => onEnd?.());
        break;
      }

      const countIn = tick < 0;
      const phase = countIn ? tick + meter.barTicks : tick % cycle;
      const demo = mane && !countIn && phase < card.total;
      const position = countIn ? phase : phase % card.total;
      const round = Math.floor(tick / cycle);

      // タップ練習：叩く番の始まりを知らせる。前の周は少し待ってから判定する
      if (tap && !countIn) {
        if (phase === (mane ? card.total : 0)) tap.onBar(round, time, card.total * secondsPerTick);
        if (phase === 0 && round > 0) later(time + 0.3, () => tap.onBarEnd(round - 1));
      }

      const metronome = getMetronome();

      // 「2倍」のときは、拍と拍の間にも低くて小さい音を鳴らす（カウントインも同じ）
      if (metronome === "double" && position % subTicks === 0 && position % meter.beatTicks !== 0) {
        subClick(ctx, time);
      }

      // 拍の頭：カウントインとメトロノームのクリック、画面の目印
      if (position % meter.beatTicks === 0) {
        /** 小節の中で何拍目か（0から） */
        const inBar = (position % meter.barTicks) / meter.beatTicks;
        const audible = countIn || metronome === "beat" || metronome === "double" || (metronome === "head" && inBar === 0) || (metronome === "24" && inBar % 2 === 1);
        if (audible) click(ctx, time, inBar === 0);
        const beat = position / meter.beatTicks;
        later(time, () => onBeat(beat, countIn, demo));
      }

      // カードの音（休符と、タイでつながった続きの音は鳴らさない）
      if (!countIn) {
        for (const n of card.notes) {
          if (n.gstart !== position || n.rest || n.tiedFromPrev) continue;
          // タイでつながった全体の長さ
          const seconds = n.chainTicks * secondsPerTick;
          if (tap && !demo) {
            // 自分の番は鳴らさずに、判定の係に知らせる。長さを判定するのは4分音符以上だけ
            const unit = card.bars[n.bar].keys?.[n.unitIndex];
            tap.onOnset(round, time, n.chainTicks >= BEAT ? seconds : 0, unit);
          } else if (getSound() === "long") tone(ctx, time, seconds);
          else clap(ctx, time, noise);
        }
      }

      tick += 1;
      time += secondsPerTick;
    }
  }

  /**
   * 指定した時刻になったら関数を呼ぶ関数
   * @param {number} at 呼ぶ時刻（秒）
   * @param {() => void} action 呼ぶ関数
   */
  function later(at, action) {
    const timer = setTimeout(
      () => {
        timers.delete(timer);
        action();
      },
      Math.max(0, (at - ctx.currentTime) * 1000),
    );
    timers.add(timer);
  }

  schedule();
  const loop = setInterval(schedule, INTERVAL);

  /**
   * タップした瞬間に「耳に聞こえていた音の時刻」を調べる関数
   * @param {number} stamp タップのイベントの時刻（ミリ秒）
   */
  function heardTime(stamp) {
    const output = ctx.getOutputTimestamp?.();
    if (output?.contextTime && output.performanceTime) {
      return output.contextTime + (stamp - output.performanceTime) / 1000;
    }
    // 調べられないブラウザでは、出力の遅れを引いて計算する
    const delay = ctx.outputLatency || ctx.baseLatency || 0;
    return ctx.currentTime - (performance.now() - stamp) / 1000 - delay;
  }

  /** @type {Map<number | string, { osc: OscillatorNode, gain: GainNode }>} 押している間鳴っている音 */
  const held = new Map();

  /**
   * 押している間、伸びる音を鳴らし始める関数
   * @param {number | string} id どの指（キー）か
   */
  function hold(id) {
    release(id);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.35, ctx.currentTime + 0.01);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 660;
    osc.connect(gain);
    osc.start();
    held.set(id, { osc, gain });
  }

  /**
   * 指を離したときに音を止める関数
   * @param {number | string} id どの指（キー）か
   */
  function release(id) {
    const sound = held.get(id);
    if (!sound) return;
    held.delete(id);

    // すぐ離しても聞こえるように、少しだけ鳴らしてから消す
    const end = ctx.currentTime + 0.06;
    sound.gain.gain.setValueAtTime(0.35, end);
    sound.gain.gain.linearRampToValueAtTime(0, end + 0.03);
    sound.osc.stop(end + 0.04);
  }

  /** 再生を止める関数 */
  function stop() {
    clearInterval(loop);
    timers.forEach(clearTimeout);
    ctx.close();
  }

  return { stop, heardTime, hold, release };
}

/**
 * 手拍子の材料になる、短いザーッという音を作る関数
 * @param {AudioContext} ctx
 */
function createNoise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * 音量が小さくなって消えていくつまみを作る関数
 * @param {AudioContext} ctx
 * @param {number} time 鳴らす時刻（秒）
 * @param {number} volume 音量
 * @param {number} length 消えるまでの時間（秒）
 */
function envelope(ctx, time, volume, length) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + length);
  gain.connect(ctx.destination);
  return gain;
}

/**
 * 手拍子のような短い音を鳴らす関数
 * @param {AudioContext} ctx
 * @param {number} time 鳴らす時刻（秒）
 * @param {AudioBuffer} noise createNoise() で作った音
 */
function clap(ctx, time, noise) {
  const source = ctx.createBufferSource();
  source.buffer = noise;

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1500;

  source.connect(filter).connect(envelope(ctx, time, 1, 0.09));
  source.start(time);
}

/**
 * 音符の長さだけ伸びる音を鳴らす関数
 * @param {AudioContext} ctx
 * @param {number} time 鳴らす時刻（秒）
 * @param {number} seconds 音符の長さ（秒）
 */
function tone(ctx, time, seconds) {
  // 次の音と区別できるように、少しだけ短く切る
  const length = Math.max(0.05, seconds - 0.04);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(0.3, time + 0.01);
  gain.gain.setValueAtTime(0.3, time + length - 0.02);
  gain.gain.linearRampToValueAtTime(0, time + length);
  gain.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.value = 440;
  osc.connect(gain);
  osc.start(time);
  osc.stop(time + length);
}

/**
 * メトロノームのクリックを鳴らす関数（1拍目は高い音）
 * @param {AudioContext} ctx
 * @param {number} time 鳴らす時刻（秒）
 * @param {boolean} first 1拍目かどうか
 */
function click(ctx, time, first) {
  const osc = ctx.createOscillator();
  osc.frequency.value = first ? 2000 : 1300;
  osc.connect(envelope(ctx, time, 0.25, 0.04));
  osc.start(time);
  osc.stop(time + 0.05);
}

/**
 * 拍と拍の間の細かいクリックを鳴らす関数（拍の音より低くて小さい）
 * @param {AudioContext} ctx
 * @param {number} time 鳴らす時刻（秒）
 */
function subClick(ctx, time) {
  const osc = ctx.createOscillator();
  osc.frequency.value = 900;
  osc.connect(envelope(ctx, time, 0.12, 0.03));
  osc.start(time);
  osc.stop(time + 0.04);
}
