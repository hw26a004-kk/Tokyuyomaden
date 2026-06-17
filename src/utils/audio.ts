// Web Audio API を活用した和風ゲームサウンド＆エフェクト合成器

class GameSoundSystem {
  private ctx: AudioContext | null = null;
  private masterVolume: GainNode | null = null;
  private bgmVolume: GainNode | null = null;
  private seVolume: GainNode | null = null;
  private currentBgmType: 'ambient' | 'battle' | 'enma' | null = null;
  private isMuted: boolean = false;
  private bgmTimer: any = null;
  private stepCount: number = 0;

  constructor() {
    // ユーザーの初期インタラクション後に初期化される
  }

  private initCtx() {
    if (this.ctx) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioContextClass();
      
      this.masterVolume = this.ctx.createGain();
      this.masterVolume.gain.value = 0.8;
      this.masterVolume.connect(this.ctx.destination);

      this.bgmVolume = this.ctx.createGain();
      this.bgmVolume.gain.value = 0.55; // BGM音量バランスを上げて迫力を強化

      this.seVolume = this.ctx.createGain();
      this.seVolume.gain.value = 0.8;
      this.seVolume.connect(this.masterVolume);
    } catch (e) {
      console.warn("Web Audio API is not supported in this browser.", e);
    }
  }

  setMute(mute: boolean) {
    this.isMuted = mute;
    if (this.masterVolume && this.ctx) {
      this.masterVolume.gain.setValueAtTime(mute ? 0 : 0.8, this.ctx.currentTime);
    }
  }

  getIsMuted() {
    return this.isMuted;
  }

  // --- SE (効果音) のリアルタイム合成 ---
  playSE(type: 'slash' | 'shoot' | 'impact' | 'dash' | 'hit' | 'ultimate_charge' | 'ultimate_fire' | 'stun') {
    this.initCtx();
    if (!this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const now = this.ctx.currentTime;

    switch (type) {
      case 'slash': {
        // 鋭い風斬り音 + 金属音 (武士の刀)
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(800, now);
        osc1.frequency.exponentialRampToValueAtTime(100, now + 0.15);

        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(1200, now);
        osc2.frequency.exponentialRampToValueAtTime(300, now + 0.1);

        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.seVolume!);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.2);
        osc2.stop(now + 0.2);
        break;
      }
      case 'shoot': {
        // 弦が弾ける音 + 風切り音 (狩人の弓)
        const osc = this.ctx.createOscillator();
        const noise = this.ctx.createBufferSource();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        // ノイズ生成 (風切り用)
        const bufferSize = this.ctx.sampleRate * 0.1;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        noise.buffer = buffer;

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1000, now);
        filter.frequency.exponentialRampToValueAtTime(300, now + 0.1);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(80, now + 0.08);

        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

        osc.connect(gain);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.seVolume!);

        osc.start(now);
        noise.start(now);
        osc.stop(now + 0.15);
        noise.stop(now + 0.15);
        break;
      }
      case 'impact': {
        // ドゴォッという大きな衝撃音 (ボス攻撃やスキルヒット、爆発)
        const osc = this.ctx.createOscillator();
        const noise = this.ctx.createBufferSource();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        const bufferSize = this.ctx.sampleRate * 0.4;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        noise.buffer = buffer;

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(400, now);
        filter.frequency.exponentialRampToValueAtTime(20, now + 0.35);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(35, now + 0.3);

        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);

        osc.connect(gain);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.seVolume!);

        osc.start(now);
        noise.start(now);
        osc.stop(now + 0.4);
        noise.stop(now + 0.4);
        break;
      }
      case 'dash': {
        // ヒュッという回避/突進音
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.12);

        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

        osc.connect(gain);
        gain.connect(this.seVolume!);

        osc.start(now);
        osc.stop(now + 0.15);
        break;
      }
      case 'hit': {
        // パシッ、ベシッという被弾（プレイヤー、ボス）
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(600, now);
        osc.frequency.exponentialRampToValueAtTime(100, now + 0.08);

        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

        osc.connect(gain);
        gain.connect(this.seVolume!);

        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
      case 'ultimate_charge': {
        // シュウウゥゥン…必殺ゲージ上昇・奥義発動前チャージ
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(100, now);
        osc.frequency.exponentialRampToValueAtTime(1200, now + 0.8);

        gain.gain.setValueAtTime(0.01, now);
        gain.gain.exponentialRampToValueAtTime(0.4, now + 0.8);

        osc.connect(gain);
        gain.connect(this.seVolume!);

        osc.start(now);
        osc.stop(now + 0.8);
        break;
      }
      case 'ultimate_fire': {
        // ドゥーーン！！ゴォォォー！ (奥義爆発)
        this.playSE('impact');
        setTimeout(() => this.playSE('impact'), 150);
        setTimeout(() => this.playSE('impact'), 300);
        break;
      }
      case 'stun': {
        // ピキィィン！　という高めの硬直・怯み音
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(1800, now);
        osc.frequency.setValueAtTime(1400, now + 0.05);
        osc.frequency.setValueAtTime(1600, now + 0.1);

        gain.gain.setValueAtTime(0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

        osc.connect(gain);
        gain.connect(this.seVolume!);

        osc.start(now);
        osc.stop(now + 0.3);
        break;
      }
    }
  }

  // --- BGM (BGMの和風リアルタイム自動生成) ---
  playBGM(type: 'ambient' | 'battle' | 'enma') {
    this.initCtx();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    if (this.currentBgmType === type) return; // 既に同じBGMを再生中なら何もしない
    this.stopBGM();

    this.currentBgmType = type;
    this.stepCount = 0;

    const mSec = type === 'battle' ? 230 : type === 'enma' ? 260 : 380; // テンポ調整
    this.bgmTimer = setInterval(() => {
      if (this.isMuted) return;
      this.generateBgmStep(type);
    }, mSec);
  }

  stopBGM() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.currentBgmType = null;
  }

  // 和の五音音階 (ヨナ抜き音階 / 陰旋法 など)
  // 琴・三味線のシミュレート音 (壮大な多重シンフォニック仕様)
  private playPluckTone(freq: number, duration: number, isShamisen: boolean = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const playSingleNode = (f: number, volFactor: number, type: OscillatorType) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(f, now);

      gain.gain.setValueAtTime(0.12 * volFactor, now);
      if (isShamisen) {
        // 三味線らしい速い減衰
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.45);
      } else {
        // 琴のような長い響き
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration * 1.6);
      }

      // フィルタで和音色に補正
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isShamisen ? 2200 : 1250, now);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.bgmVolume!);

      osc.start(now);
      osc.stop(now + duration * 2.2);
    };

    // 1. メイン旋律
    playSingleNode(freq, 1.0, isShamisen ? 'sawtooth' : 'triangle');

    // 2. 劇的な低音増強 (オクターブ下のチェロ・重々しい胴鳴り)
    playSingleNode(freq * 0.5, 0.7, 'triangle');

    // 3. 上方倍音共鳴 (臨場感あふれるお琴の残響や三味線の高域共鳴)
    if (!isShamisen) {
      // 琴は5度上で荘厳にハープのような余韻を
      playSingleNode(freq * 1.5, 0.45, 'sine');
    } else {
      // 三味線はジャカジャーンと高オクターブ
      playSingleNode(freq * 2.0, 0.35, 'sawtooth');
    }
  }

  // 和太鼓の生成 (さらに大迫力で立体的なドン！という大太鼓と締太鼓・皮鳴りのアンサンブル)
  private playTaikoBoom(isMain: boolean) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // A: 腹に響く大太鼓の超低域
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isMain ? 100 : 75, now);
    osc.frequency.exponentialRampToValueAtTime(isMain ? 44 : 35, now + 0.18);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);

    gain.gain.setValueAtTime(isMain ? 0.38 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isMain ? 0.45 : 0.35));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmVolume!);

    osc.start(now);
    osc.stop(now + 0.5);

    // B: 締太鼓アタックの硬質なパシッという革の炸裂音
    const attackSource = this.ctx.createOscillator();
    const attackGain = this.ctx.createGain();
    const attackFilter = this.ctx.createBiquadFilter();

    attackSource.type = 'triangle';
    attackSource.frequency.setValueAtTime(260, now);
    attackSource.frequency.exponentialRampToValueAtTime(80, now + 0.08);

    attackFilter.type = 'bandpass';
    attackFilter.frequency.setValueAtTime(180, now);

    attackGain.gain.setValueAtTime(isMain ? 0.25 : 0.12, now);
    attackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    attackSource.connect(attackFilter);
    attackFilter.connect(attackGain);
    attackGain.connect(this.bgmVolume!);

    attackSource.start(now);
    attackSource.stop(now + 0.2);

    // C: 乾いた空気の炸裂ノイズ（太鼓の瞬間アタック感を極限化）
    const noise = this.ctx.createBufferSource();
    const noiseGain = this.ctx.createGain();
    const noiseFilter = this.ctx.createBiquadFilter();

    const bufferSize = this.ctx.sampleRate * 0.04;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noise.buffer = buffer;

    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(320, now);

    noiseGain.gain.setValueAtTime(isMain ? 0.15 : 0.05, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.bgmVolume!);

    noise.start(now);
    noise.stop(now + 0.05);
  }

  // 尺八(風フレーバー) (息吹き気流感とビブラートの情熱的な広がりを付加)
  private playShakuhachiTone(freq: number, duration: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // A: 尺八コア歌口音
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sawtooth'; // より和楽器らしい情緒あふれる奇数倍音のためにsawtoothを使用
    osc.frequency.setValueAtTime(freq, now);

    // LFOビブラート
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 5.5; // 5.5Hzの日本的な情緒ある揺らし
    lfoGain.gain.value = 6;

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 1.8, now);

    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.18); // 優しく立ち上がる
    gain.gain.setValueAtTime(0.09, now + duration - 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmVolume!);

    // B: 尺八の息漏れ（竹の隙間を吹くリアルな気流ノイズ）
    const noise = this.ctx.createBufferSource();
    const noiseGain = this.ctx.createGain();
    const noiseFilter = this.ctx.createBiquadFilter();

    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    noise.buffer = buffer;

    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(freq * 2.2, now);
    noiseFilter.Q.setValueAtTime(10, now);

    noiseGain.gain.setValueAtTime(0, now);
    noiseGain.gain.linearRampToValueAtTime(0.04, now + 0.1);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.bgmVolume!);

    lfo.start(now);
    osc.start(now);
    noise.start(now);

    lfo.stop(now + duration + 0.2);
    osc.stop(now + duration + 0.2);
    noise.stop(now + duration + 0.2);
  }

  // ステップBGM構築
  private generateBgmStep(type: 'ambient' | 'battle' | 'enma') {
    this.stepCount++;
    const step = this.stepCount % 16;

    // 和のヨナ抜き短音階 (A, B, C, E, F)
    const scale = [220, 246.94, 261.63, 329.63, 349.23, 440, 493.88, 523.25, 659.25, 698.46];

    if (type === 'ambient') {
      // 1. 静か・雅なおごそかお琴BGM
      // 主に2小節に1回、しっとりと琴を鳴らす
      if (step === 0) this.playPluckTone(scale[5], 1.2, false); // A4
      if (step === 4) this.playPluckTone(scale[3], 0.8, false); // E4
      if (step === 8) this.playPluckTone(scale[4], 1.0, false); // F4
      if (step === 10) this.playPluckTone(scale[2], 0.6, false); // C4
      if (step === 12) this.playPluckTone(scale[6], 1.0, false); // B4

      // もやもやとした尺八風が裏で時折鳴る
      if (step === 2) {
        this.playShakuhachiTone(scale[2], 1.5);
      }
    } else if (type === 'battle') {
      // 2. 緊迫戦闘BGM (和太鼓ドコドコ!! 激しい三味線!!)
      // 和太鼓リズム
      const taikoPattern = [1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0];
      if (taikoPattern[step] === 1) {
        this.playTaikoBoom(step % 4 === 0);
      }

      // 激しい三味線のリフレイン
      // ドコドコと対抗
      if (step % 2 === 0) {
        const melodies = [scale[2], scale[0], scale[3], scale[2], scale[4], scale[3], scale[5], scale[4]];
        const pickIdx = step / 2;
        this.playPluckTone(melodies[pickIdx % melodies.length], 0.2, true);
      }
    } else if (type === 'enma') {
      // 3. 閻魔最終ボス戦 (尺八 × 地獄業火ヘヴィ重低音)
      // ヘヴィな3連符感の和太鼓、あるいは重い一撃
      if (step === 0 || step === 6 || step === 12) {
        this.playTaikoBoom(true);
        // 重々しい業火を連想させるノイジーな超低音
        this.playPluckTone(55, 0.4, true); // 超低音 A1
      }
      if (step === 3 || step === 9 || step === 14) {
        this.playTaikoBoom(false);
      }

      // 不気味におどろおどろしくピッチベンドされる尺八
      if (step === 1) this.playShakuhachiTone(scale[1], 1.0);  // B3
      if (step === 5) this.playShakuhachiTone(scale[4], 1.2);  // F4
      if (step === 8) this.playShakuhachiTone(scale[0], 0.8);  // A3
      if (step === 11) this.playShakuhachiTone(scale[5] * 0.98, 1.4); // A4 (少し狂ったピッチ)
    }
  }
}

export const AudioSynth = new GameSoundSystem();
