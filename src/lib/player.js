// お手本の再生（Web Audio API）
//
// 「少し先の音を予約する」方式。25ミリ秒ごとに、0.1秒先までの音を予約する。
// 1ティックずつ時間を進めるので、再生中にテンポを変えてもすぐ反映される。

import { BAR, BEAT } from "#lib/patterns.js";

/** @import { PlacedNote } from "#lib/patterns.js" */

/** 予約を確認する間隔（ミリ秒） */
const INTERVAL = 25;

/** 何秒先まで予約するか */
const AHEAD = 0.1;

/**
 * 再生を始める関数
 * @param {object} options
 * @param {PlacedNote[]} options.notes toNotes() で作った音符の配列
 * @param {() => number} options.getTempo 今のテンポを返す関数
 * @param {() => string} options.getSound "clap"（手拍子）か "long"（伸ばす音）を返す関数
 * @param {() => boolean} options.getMetronome メトロノームを鳴らすかを返す関数
 * @param {(beat: number, countIn: boolean) => void} options.onBeat 拍が来るたびに呼ぶ関数
 * @returns {() => void} 再生を止める関数
 */
export function startPlayer({ notes, getTempo, getSound, getMetronome, onBeat }) {
  // iPadなどで音が出なくなるのを防ぐため、再生のたびに音の仕組みを作り直す
  // audioSession は一部のブラウザ（Safari）だけの機能なので、型のチェックを外して使う
  const session = /** @type {any} */ (navigator).audioSession;
  if (session) session.type = "playback";
  const ctx = new AudioContext();
  ctx.resume();

  const noise = createNoise(ctx);
  const timers = new Set();

  // マイナスの位置はカウントイン（1小節ぶん）
  let tick = -BAR;
  let time = ctx.currentTime + 0.1;

  /** 次の0.1秒に入る音を予約する関数 */
  function schedule() {
    while (time < ctx.currentTime + AHEAD) {
      const secondsPerTick = 60 / getTempo() / BEAT;
      const countIn = tick < 0;
      const position = countIn ? tick + BAR : tick % BAR;

      // 拍の頭：カウントインとメトロノームのクリック、画面の目印
      if (position % BEAT === 0) {
        if (countIn || getMetronome()) click(ctx, time, position === 0);
        notify(position / BEAT, countIn, time);
      }

      // お手本の音（休符は鳴らさない）
      if (!countIn) {
        for (const n of notes) {
          if (n.start !== position || n.rest) continue;
          if (getSound() === "long") tone(ctx, time, n.ticks * secondsPerTick);
          else clap(ctx, time, noise);
        }
      }

      tick += 1;
      time += secondsPerTick;
    }
  }

  /**
   * 音が鳴る時刻に合わせて、画面に拍を知らせる関数
   * @param {number} beat 何拍目か（0から）
   * @param {boolean} countIn カウントイン中かどうか
   * @param {number} at 音が鳴る時刻（秒）
   */
  function notify(beat, countIn, at) {
    const timer = setTimeout(
      () => {
        timers.delete(timer);
        onBeat(beat, countIn);
      },
      Math.max(0, (at - ctx.currentTime) * 1000),
    );
    timers.add(timer);
  }

  schedule();
  const loop = setInterval(schedule, INTERVAL);

  /** 再生を止める関数 */
  return function stop() {
    clearInterval(loop);
    timers.forEach(clearTimeout);
    ctx.close();
  };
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
