// 練習画面の設定（練習画面と「自分で作る」画面で共有する）

export const settings = $state({
  /** テンポ（1拍あたりの速さ。4/4なら4分音符、6/8なら付点4分音符） */
  tempo: 60,
  /** お手本の音："clap"（手拍子）か "long"（伸ばす音） */
  sound: "clap",
  /**
   * メトロノーム："off"（なし）、"beat"（拍）、"double"（2倍）
   * 「叩く」のときは "off" でも拍を鳴らす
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
});
