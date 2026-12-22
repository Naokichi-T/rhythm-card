// アプリの設定（どの画面からも使う）と、端末（localStorage）への保存

const KEY = "rhythm-card:settings";

/** 最初の値（保存がないときと、［設定を初期状態に戻す］で使う） */
const DEFAULTS = {
  // ── 最初の画面 ──
  /** 練習の種類："normal"（叩く・聴く）、"mane"（まねっこ）、"quiz"（聴き当て） */
  kind: "normal",
  /** レベル（0から） */
  level: 0,
  /** 出題の順番："easy"（やさしい順）、"random"（ランダム）、"auto"（自動生成） */
  order: "easy",
  /** 1回に練習する小節の数（1か2） */
  bars: 1,
  /** タイありのカードを出すか */
  tie: false,
  /** 苦手な型を多めに出すか（自動生成と聴き当て） */
  weakOn: false,

  // ── 音と画面 ──
  /** テンポ（1拍あたりの速さ。4/4なら4分音符、6/8なら付点4分音符） */
  tempo: 60,
  /** お手本の音："clap"（手拍子）か "long"（伸ばす音） */
  sound: "clap",
  /**
   * メトロノーム："off"（なし）、"head"（小節の頭だけ）、"24"（2拍目と4拍目）、"beat"（拍）、"double"（2倍）
   * カウントインは、どれを選んでも鳴る
   */
  metronome: "beat",
  /** ×印とマス目を出すか */
  showMarks: true,
  /** 読み方を出すか */
  showReading: true,

  // ── 叩く練習 ──
  /** 4分音符以上は、押している長さも判定するか */
  judgeLength: true,
  /** タップしたときに音を鳴らすか */
  tapSound: true,
  /** まねっこのとき、楽譜を見せるか */
  maneShow: true,
  /** 先読み：叩いている間、今の拍まで楽譜を消すか */
  readAhead: false,
};

/** 決まった値しか入らない設定の、選べる値の一覧 */
/** @type {Partial<Record<keyof typeof DEFAULTS, (string | number)[]>>} */
const CHOICES = {
  kind: ["normal", "mane", "quiz"],
  level: [0, 1, 2, 3, 4],
  order: ["easy", "random", "auto"],
  bars: [1, 2],
  sound: ["clap", "long"],
  metronome: ["off", "head", "24", "beat", "double"],
};

export const settings = $state({ ...DEFAULTS });

/**
 * 保存されていた値が、その設定に使える値かを調べる関数
 * @param {keyof typeof DEFAULTS} key 設定の名前
 * @param {any} value 保存されていた値
 */
function isValid(key, value) {
  if (typeof value !== typeof DEFAULTS[key]) return false;
  if (key === "tempo") return value >= 40 && value <= 160;
  return CHOICES[key]?.includes(value) ?? true;
}

/** 保存した設定を読み込む関数（おかしな値は使わず、最初の値のままにする） */
export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    for (const key of /** @type {(keyof typeof DEFAULTS)[]} */ (Object.keys(DEFAULTS))) {
      if (isValid(key, saved?.[key])) Object.assign(settings, { [key]: saved[key] });
    }
  } catch {
    // 読み込めないときは、最初の値を使う
  }
}

/** 今の設定を保存する関数 */
export function saveSettings() {
  // 全部の設定を読んで文字列にする（$effect の中で呼ぶと、どれが変わっても保存し直される）
  const text = JSON.stringify(settings);
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // 保存できないブラウザでは、今回だけ使う
  }
}

/** 設定を全部、最初の値に戻す関数 */
export function resetSettings() {
  Object.assign(settings, DEFAULTS);
}
