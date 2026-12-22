// 練習画面の設定（練習画面と「自分で作る」画面で共有する）

export const settings = $state({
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
  /** 4分音符以上は、押している長さも判定するか */
  judgeLength: true,
  /** タップしたときに音を鳴らすか */
  tapSound: true,
  /** まねっこのとき、楽譜を見せるか */
  maneShow: true,
  /** 先読み：叩いている間、今の拍まで楽譜を消すか */
  readAhead: false,
});
