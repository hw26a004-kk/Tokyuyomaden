import React, { useEffect, useRef, useState } from 'react';
import { GameConfig, Enemy, GameEffect, DamagePopup, EnemyType } from '../types';
import { AudioSynth } from '../utils/audio';
import { RefreshCw, ArrowRight, Zap, Trophy, Flame } from 'lucide-react';

interface GameCanvasProps {
  config: GameConfig;
  onGameStatus: (status: 'playing' | 'cleared' | 'gameover') => void;
  onProgress?: (text: string) => void;
  onTutorialStep?: (step: number) => void; // チュートリアル進行検知用
}

export default function GameCanvas({ config, onGameStatus, onProgress, onTutorialStep }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // ステート。親UIにプレイヤーの値を共有するための簡略化ステート
  const [playerHp, setPlayerHp] = useState(100);
  const [playerMaxHp] = useState(100);
  const [playerGauge, setPlayerGauge] = useState(0);
  const [activeBoss, setActiveBoss] = useState<Enemy | null>(null);
  const [waveText, setWaveText] = useState('ステージ開始');
  const [isTutorialCompleted, setIsTutorialCompleted] = useState(false);
  const [tutorialTaskIdx, setTutorialTaskIdx] = useState(0);

  // ゲームステート参照用（Refに貯めてループ内から高速・一貫アクセスできるようにする）
  const stateRef = useRef({
    player: {
      x: 150,
      y: 350,
      width: 40,
      height: 60,
      vx: 0,
      vy: 0,
      hp: 100,
      maxHp: 100,
      gauge: 30, // 必殺ゲージ (0-100)
      dir: 1 as (1 | -1),
      classType: config.classType,
      state: 'idle' as 'idle' | 'walk' | 'attack' | 'skill' | 'ultimate' | 'dodge' | 'hit' | 'dead',
      stateTimer: 0,
      dodgeCooldown: 0,
      skillCooldown: 0,
      comboStep: 0,
      comboResetTimer: 0,
      invincibleTimer: 0,
      color: config.classType === 'samurai' ? '#f43f5e' : '#3b82f6', // サブテーマ：武士は桜／赤、狩人は青・矢
    },
    enemies: [] as Enemy[],
    effects: [] as GameEffect[],
    popups: [] as DamagePopup[],
    keys: {} as { [key: string]: boolean },
    stage: config.currentStage,
    wave: 1, // 1: 雑魚戦ウェーブ, 2: ボス戦
    waveTimer: 120, // 登場演出タイマー
    waveSpawned: false,
    gameOverTriggered: false,
    victoryTriggered: false,
    tutorialStep: 0, // 指南所ステップ用: 0:移動, 1:回避, 2:通常攻撃, 3:スキル, 4:必殺
    dimensions: { width: 800, height: 450 },
    frameCount: 0,
  });

  // 指南所のタスク
  const tutorialTasks = [
    { text: '十字キー（← → ↑ ↓）を押して移動せよ', check: 'move' },
    { text: 'Shift キー を押して回避（高速ステップ）せよ', check: 'dodge' },
    { text: 'Z キー を押して通常コンボを出せ（3回ヒット）', check: 'attack' },
    { text: 'X キー を押して強力なスキル攻撃を当てよ', check: 'skill' },
    { text: '敵に通常/スキルを当ててゲージを溜め、C キー で必殺奥義を放て！', check: 'ultimate' },
  ];

  // キーボードイベントの登録
  useEffect(() => {
    // プレイヤーの初期化（config変更時）
    stateRef.current.player.classType = config.classType;
    stateRef.current.player.color = config.classType === 'samurai' ? '#f43f5e' : '#3b82f6';
    stateRef.current.player.hp = 100;
    stateRef.current.player.gauge = config.mode === 'tutorial' ? 50 : 20; // チュートリアルは溜まりやすく
    stateRef.current.stage = config.currentStage;
    stateRef.current.wave = 1;
    stateRef.current.waveSpawned = false;
    stateRef.current.enemies = [];
    stateRef.current.effects = [];
    stateRef.current.popups = [];
    stateRef.current.gameOverTriggered = false;
    stateRef.current.victoryTriggered = false;
    
    if (config.mode === 'tutorial') {
      stateRef.current.tutorialStep = 0;
      setTutorialTaskIdx(0);
      setIsTutorialCompleted(false);
    }

    const s = stateRef.current;
    
    // BGM自動切替
    if (config.mode === 'tutorial') {
      AudioSynth.playBGM('ambient');
    } else {
      AudioSynth.playBGM('battle');
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      let key = e.key.toUpperCase();
      if (e.key === 'Shift') key = 'SHIFT';
      if (e.key === 'ArrowUp') key = 'ARROWUP';
      if (e.key === 'ArrowDown') key = 'ARROWDOWN';
      if (e.key === 'ArrowLeft') key = 'ARROWLEFT';
      if (e.key === 'ArrowRight') key = 'ARROWRIGHT';

      s.keys[key] = true;

      // Z, X, C, Shift は押し下げ瞬間のトリガー
      if (key === 'Z' && s.player.state !== 'dead' && s.player.state !== 'ultimate') {
        triggerPlayerAttack();
      }
      if (key === 'X' && s.player.state !== 'dead' && s.player.state !== 'ultimate') {
        triggerPlayerSkill();
      }
      if (key === 'C' && s.player.state !== 'dead') {
        triggerPlayerUltimate();
      }
      if (key === 'SHIFT' && s.player.state !== 'dead' && s.player.state !== 'ultimate') {
        triggerPlayerDodge();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      let key = e.key.toUpperCase();
      if (e.key === 'Shift') key = 'SHIFT';
      if (e.key === 'ArrowUp') key = 'ARROWUP';
      if (e.key === 'ArrowDown') key = 'ARROWDOWN';
      if (e.key === 'ArrowLeft') key = 'ARROWLEFT';
      if (e.key === 'ArrowRight') key = 'ARROWRIGHT';
      s.keys[key] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      AudioSynth.stopBGM();
    };
  }, [config.classType, config.currentStage, config.mode]);

  // モーション処理トリガー用ヘルパー関数
  const triggerPlayerDodge = () => {
    const p = stateRef.current.player;
    if (p.dodgeCooldown > 0 || p.state === 'dodge') return;
    
    AudioSynth.playSE('dash');
    p.state = 'dodge';
    p.stateTimer = 22; // 回避距離を長くするために時間を22フレームに延長
    p.dodgeCooldown = 32; // クールダウンを少し短縮してさらに軽快に
    p.invincibleTimer = 22; // 回避時間延長に伴い無敵時間も22フレームに延長
    
    // 回避方向へ圧倒的に鋭く長距離ダッシュ
    p.vx = p.dir * 24;

    // チュートリアルチェック
    if (config.mode === 'tutorial' && stateRef.current.tutorialStep === 1) {
      advanceTutorial();
    }
  };

  const triggerPlayerAttack = () => {
    const p = stateRef.current.player;
    if (p.state === 'dodge') return;

    p.state = 'attack';
    p.stateTimer = 15; // 15フレームの攻撃モーション
    p.comboResetTimer = 45; // 45フレーム以内に次を打てばコンボ

    AudioSynth.playSE(p.classType === 'samurai' ? 'slash' : 'shoot');

    // 向きをキーに合わせて修正
    if (stateRef.current.keys['ARROWLEFT']) p.dir = -1;
    if (stateRef.current.keys['ARROWRIGHT']) p.dir = 1;

    if (p.classType === 'samurai') {
      // 斬撃
      p.comboStep = (p.comboStep % 3) + 1; // 1 -> 2 -> 3
      // 前方に短く踏み込む
      p.vx = p.dir * 4;

      // 斬撃エフェクト生成
      const slashId = 'slash-' + Date.now() + Math.random();
      stateRef.current.effects.push({
        id: slashId,
        type: 'slash',
        x: p.x + p.dir * 45,
        y: p.y + p.height / 2,
        vx: 0,
        vy: 0,
        life: 10,
        maxLife: 10,
        size: 35 + p.comboStep * 5,
        color: p.comboStep === 3 ? '#ff3366' : '#fda4af',
        angle: p.dir === 1 ? -0.2 : Math.PI + 0.2,
        damage: 8 + p.comboStep * 4,
        fromPlayer: true,
      });
    } else {
      // 射撃（魔力矢 2点発射、少し時間差）
      p.comboStep = (p.comboStep % 2) + 1;
      
      // 矢を発射
      stateRef.current.effects.push({
        id: 'arrow-' + Date.now(),
        type: 'arrow',
        x: p.x + p.dir * 25,
        y: p.y + p.height / 3 + (p.comboStep === 1 ? -5 : 5),
        vx: p.dir * 10,
        vy: 0,
        life: 60,
        maxLife: 60,
        size: 14,
        color: '#60a5fa',
        damage: 10,
        fromPlayer: true,
      });
    }

    // チュートリアル進行判定
    if (config.mode === 'tutorial' && stateRef.current.tutorialStep === 2) {
      advanceTutorial();
    }
  };

  const triggerPlayerSkill = () => {
    const p = stateRef.current.player;
    if (p.skillCooldown > 0 || p.state === 'dodge') return;

    p.state = 'skill';
    p.stateTimer = 25; // 強めの長い硬直
    p.skillCooldown = 150; // スキルクールダウン（5秒：30fpsで150フレーム想定。今回はスムーズ動作のため1秒60fps基準なら約2.5秒）

    AudioSynth.playSE('slash');

    if (p.classType === 'samurai') {
      // 武士「居合・一閃」: 高速突進 & 敵全員に大ダメージ
      const startX = p.x;
      p.vx = p.dir * 20; // 恐るべき速さで突進
      p.invincibleTimer = 18; // 突進中は半ば無敵

      // 軌道に複数の居合線エフェクト
      stateRef.current.effects.push({
        id: 'iai-' + Date.now(),
        type: 'slash',
        x: p.x + p.dir * 120,
        y: p.y + p.height / 2,
        vx: 0,
        vy: 0,
        life: 15,
        maxLife: 15,
        size: 45,
        color: '#ff0055',
        angle: p.dir === 1 ? 0 : Math.PI,
        damage: 28, // 刀の一撃
        fromPlayer: true,
      });
      AudioSynth.playSE('impact');
    } else {
      // 狩人「五月雨撃ち」: 前方扇状5方向
      const angles = [-0.3, -0.15, 0, 0.15, 0.3];
      angles.forEach((angle, idx) => {
        stateRef.current.effects.push({
          id: `samidare-${idx}-${Date.now()}`,
          type: 'arrow',
          x: p.x + p.dir * 20,
          y: p.y + p.height / 2,
          vx: Math.cos(angle) * 9 * p.dir,
          vy: Math.sin(angle) * 7,
          life: 50,
          maxLife: 50,
          size: 12,
          color: '#cbd5e1',
          angle: angle + (p.dir === 1 ? 0 : Math.PI),
          damage: 12,
          fromPlayer: true,
        });
      });
      AudioSynth.playSE('shoot');
    }

    if (config.mode === 'tutorial' && stateRef.current.tutorialStep === 3) {
      advanceTutorial();
    }
  };

  const triggerPlayerUltimate = () => {
    const p = stateRef.current.player;
    if (p.gauge < 100) return;

    p.gauge = 0;
    p.state = 'ultimate';
    p.stateTimer = 90; // 長い演出
    p.invincibleTimer = 90; // 演出中は完全無敵

    AudioSynth.playSE('ultimate_charge');

    setTimeout(() => {
      AudioSynth.playSE('ultimate_fire');

      // 生存中の敵リストをリアルタイムに取得
      const activeEnemies = stateRef.current.enemies.filter(e => e.hp > 0);

      if (p.classType === 'samurai') {
        // 十斬乱れ桜: 画面全体に高速多段桜の斬撃（生存中の敵に完璧な追尾集中攻撃）
        for (let i = 0; i < 18; i++) {
          setTimeout(() => {
            let rangeX, rangeY;
            if (activeEnemies.length > 0) {
              // 敵が生きている場合は、その中からランダム選択してピンポイントを斬りまくる
              const targetEnemy = activeEnemies[Math.floor(Math.random() * activeEnemies.length)];
              rangeX = targetEnemy.x + targetEnemy.width / 2 + (Math.random() - 0.5) * 80;
              rangeY = targetEnemy.y + targetEnemy.height / 2 + (Math.random() - 0.5) * 80;
            } else {
              // 敵がいない場合は画面全体にランダム
              rangeX = 100 + Math.random() * 600;
              rangeY = 150 + Math.random() * 250;
            }

            stateRef.current.effects.push({
              id: `ult-samurai-${i}-${Date.now()}`,
              type: 'slash',
              x: rangeX,
              y: rangeY,
              vx: 0,
              vy: 0,
              life: 12,
              maxLife: 12,
              size: 60 + Math.random() * 25, // やや巨大化して当たりやすく
              color: '#f43f5e',
              angle: Math.random() * Math.PI * 2,
              damage: 7, // 多段ヒットでしっかり敵を薙ぎ払う
              fromPlayer: true,
            });
            // 桜花びら効果
            stateRef.current.effects.push({
              id: `sakura-${i}-${Date.now()}`,
              type: 'bloom',
              x: rangeX,
              y: rangeY,
              vx: (Math.random() - 0.5) * 4,
              vy: 1 + Math.random() * 3,
              life: 40,
              maxLife: 40,
              size: 8,
              color: '#fbcfe8',
            });
            AudioSynth.playSE('slash');
          }, i * 35);
        }
      } else {
        // 十矢破魔矢: 極大の光矢が中央を貫く → 敵に自動誘導し、位置を合わせて発射（必中仕様）
        let targetY = p.y + p.height / 2;
        let targetX = p.x + p.dir * 300;
        let launchX = p.x + p.dir * 40;
        let shootDir = p.dir;

        if (activeEnemies.length > 0) {
          // 最も近い敵を正確にサーチ
          let closestEnemy = activeEnemies[0];
          let minDist = Math.abs(activeEnemies[0].x - p.x);
          for (const e of activeEnemies) {
            const dist = Math.abs(e.x - p.x);
            if (dist < minDist) {
              minDist = dist;
              closestEnemy = e;
            }
          }
          // 敵のいるほうに自動で振り返る（親切設計）
          shootDir = closestEnemy.x > p.x ? 1 : -1;
          p.dir = shootDir; // プレイヤーの向きも瞬時に補正

          targetY = closestEnemy.y + closestEnemy.height / 2;
          targetX = closestEnemy.x + closestEnemy.width / 2;
          launchX = p.x + shootDir * 40;
        }

        stateRef.current.effects.push({
          id: 'arrow-ult-' + Date.now(),
          type: 'arrow_burst',
          x: launchX,
          y: targetY,
          vx: shootDir * 14, // 弾速を大幅に上げて一撃必殺のスピード感に
          vy: 0,
          life: 45,
          maxLife: 45,
          size: 100, // 超極大化して縦方向の当たり判定を極限まで強化！
          color: '#3b82f6',
          damage: 130, // ダメージも上方修正
          fromPlayer: true,
        });

        // 矢の後ろに爆発爆炎を大量に散らす（敵の足下にピンポイント大爆発）
        setTimeout(() => {
          for (let i = 0; i < 12; i++) {
            const burnX = (activeEnemies.length > 0)
              ? targetX + (Math.random() - 0.5) * 160
              : p.x + shootDir * 250 + (Math.random() - 0.5) * 200;
            const burnY = (activeEnemies.length > 0)
              ? targetY + (Math.random() - 0.5) * 120
              : p.y + (Math.random() - 0.5) * 100;

            stateRef.current.effects.push({
              id: `arrow-fire-${i}-${Date.now()}`,
              type: 'bloom',
              x: burnX,
              y: burnY,
              vx: 0,
              vy: -1.5,
              life: 35,
              maxLife: 35,
              size: 45, // 爆発をより大きく
              color: '#f97316',
            });
          }
        }, 150);
      }

      if (config.mode === 'tutorial' && stateRef.current.tutorialStep === 4) {
        advanceTutorial();
      }
    }, 800);
  };

  // チュートリアルステップを進める
  const advanceTutorial = () => {
    stateRef.current.tutorialStep += 1;
    setTutorialTaskIdx(stateRef.current.tutorialStep);
    if (onTutorialStep) onTutorialStep(stateRef.current.tutorialStep);

    if (stateRef.current.tutorialStep >= tutorialTasks.length) {
      setIsTutorialCompleted(true);
    } else if (stateRef.current.tutorialStep === 4) {
      // 必殺技発動のためにゲージを100に充填する
      stateRef.current.player.gauge = 100;
    }
  };

  // 敵の出現（雑魚戦、ボス戦）
  const spawnMobs = () => {
    const s = stateRef.current;
    s.waveSpawned = true;

    if (config.mode === 'tutorial') {
      // 指南所：攻撃・回避テスト用。怯まない、攻撃してこないこけし型の木偶(骸骨)を生成
      s.enemies = [
        {
          id: 'deku-1',
          type: 'skeleton',
          name: '木偶こけし (練習用の的)',
          x: 550,
          y: 350,
          width: 40,
          height: 60,
          vx: 0,
          vy: 0,
          hp: 99999, // 死なない
          maxHp: 99999,
          stunGauge: 0,
          isStunned: false,
          stunTimer: 0,
          attackCooldown: 99999,
          dir: -1,
          state: 'idle',
          stateTimer: 0,
          isBoss: false,
        }
      ];
      setWaveText('');
      return;
    }

    // 本編
    if (s.wave === 1) {
      // ステージに応じた雑魚3種（骸骨、提灯、唐傘）
      setWaveText(`第 ${s.stage} ステージ: 妖怪掃討戦`);
      if (s.stage === 1) {
        s.enemies = [
          createEnemy('skeleton', 600, 350),
          createEnemy('umbrella', 700, 350),
          createEnemy('lantern', 500, 200),
        ];
      } else if (s.stage === 2) {
        s.enemies = [
          createEnemy('skeleton', 650, 350),
          createEnemy('umbrella', 500, 350),
          createEnemy('umbrella', 750, 350),
          createEnemy('lantern', 600, 200),
        ];
      } else {
        // ステージ3：極限
        s.enemies = [
          createEnemy('skeleton', 500, 350),
          createEnemy('skeleton', 700, 350),
          createEnemy('lantern', 450, 200),
          createEnemy('lantern', 650, 250),
          createEnemy('umbrella', 600, 350),
        ];
      }
    } else if (s.wave === 2) {
      // 各ステージのボス
      if (s.stage === 1) {
        setWaveText('第一の怪: 赤鬼（現る！）');
        s.enemies = [createEnemy('boss_akaoni', 600, 330)];
        AudioSynth.playSE('impact');
      } else if (s.stage === 2) {
        setWaveText('第二の怪: 天狗（見参！）');
        s.enemies = [createEnemy('boss_tengu', 600, 300)];
        AudioSynth.playSE('impact');
      } else {
        // 最終ボス：閻魔
        setWaveText('最終決戦: 閻魔大王（冥界の主）');
        s.enemies = [createEnemy('boss_enma', 620, 280)];
        AudioSynth.playBGM('enma'); // 最終ボス専用不気味・重低音BGM!!
      }
    }
  };

  const createEnemy = (type: EnemyType, x: number, y: number): Enemy => {
    let hp = 40;
    let name = '骸骨武者';
    let w = 40, h = 60;
    let isBoss = false;

    if (type === 'lantern') {
      hp = 30;
      name = '提灯お化け';
      w = 36;
      h = 44;
    } else if (type === 'umbrella') {
      hp = 35;
      name = '唐傘小僧';
      w = 34;
      h = 56;
    } else if (type === 'boss_akaoni') {
      hp = 250;
      name = '赤鬼';
      w = 70;
      h = 100;
      isBoss = true;
    } else if (type === 'boss_tengu') {
      hp = 340;
      name = '天狗';
      w = 60;
      h = 90;
      isBoss = true;
    } else if (type === 'boss_enma') {
      hp = 500;
      name = '閻魔';
      w = 80;
      h = 120;
      isBoss = true;
    }

    return {
      id: type + '-' + Math.random(),
      type,
      name,
      x,
      y,
      width: w,
      height: h,
      vx: 0,
      vy: 0,
      hp,
      maxHp: hp,
      stunGauge: 0,
      isStunned: false,
      stunTimer: 0,
      attackCooldown: 60 + Math.random() * 60,
      dir: -1,
      state: 'idle',
      stateTimer: 0,
      isBoss,
      shadowY: y + h,
    };
  };

  // ゲームエンジンメインループ
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const gameLoop = () => {
      const s = stateRef.current;
      s.frameCount++;

      // 1. アップデート処理
      updateGame();

      // 2. 描画処理
      drawGame(ctx);

      animId = requestAnimationFrame(gameLoop);
    };

    // リサイズハンドラと初回のアス比固定
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const aspect = 800 / 450;
      let w = container.clientWidth;
      let h = w / aspect;
      
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
    };

    window.addEventListener('resize', handleResize);
    setTimeout(handleResize, 100);

    animId = requestAnimationFrame(gameLoop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [config.classType, config.currentStage, config.mode]);

  // アップデートロジック
  const updateGame = () => {
    const s = stateRef.current;
    const p = s.player;

    if (p.state === 'dead') return;

    // --- プレイヤーの移動 & 重力摩擦 ---
    if (p.state !== 'ultimate') {
      let speed = p.classType === 'samurai' ? 4 : 4.5;
      
      if (p.state === 'dodge') {
        // 回避中：キーボード入力による移動速度のリセット・上書きを防止し、遠くまで気持ちよく滑らせる
        p.vx *= 0.92; // 0.75より細かく減速しないことで、より長距離スライド
        p.vy *= 0.92;
      } else {
        if (s.keys['ARROWLEFT']) {
          p.vx = -speed;
          p.dir = -1;
          if (p.state === 'idle') p.state = 'walk';
          if (config.mode === 'tutorial' && s.tutorialStep === 0) advanceTutorial();
        } else if (s.keys['ARROWRIGHT']) {
          p.vx = speed;
          p.dir = 1;
          if (p.state === 'idle') p.state = 'walk';
          if (config.mode === 'tutorial' && s.tutorialStep === 0) advanceTutorial();
        } else {
          p.vx *= 0.75; // 減衰
          if (p.state === 'walk') p.state = 'idle';
        }

        if (s.keys['ARROWUP']) {
          p.vy = -speed * 0.8;
          if (config.mode === 'tutorial' && s.tutorialStep === 0) advanceTutorial();
        } else if (s.keys['ARROWDOWN']) {
          p.vy = speed * 0.8;
          if (config.mode === 'tutorial' && s.tutorialStep === 0) advanceTutorial();
        } else {
          p.vy *= 0.75;
        }
      }
    }

    // 移動範囲制限 (800x450の想定)
    p.x += p.vx;
    p.y += p.vy;
    
    // 戦闘エリア奥行き制限 (地面付近: y: 220〜390 の間を歩ける擬似3D構造)
    p.x = Math.max(20, Math.min(s.dimensions.width - p.width - 20, p.x));
    p.y = Math.max(220, Math.min(s.dimensions.height - p.height - 20, p.y));

    // タイマー減算
    if (p.stateTimer > 0) {
      p.stateTimer--;
      if (p.stateTimer === 0) {
        p.state = 'idle';
      }
    }
    if (p.dodgeCooldown > 0) p.dodgeCooldown--;
    if (p.skillCooldown > 0) p.skillCooldown--;
    if (p.invincibleTimer > 0) p.invincibleTimer--;
    if (p.comboResetTimer > 0) {
      p.comboResetTimer--;
      if (p.comboResetTimer === 0) p.comboStep = 0;
    }

    // プレイヤーHP・ゲージ情報をReact UIに安全同期
    if (s.frameCount % 5 === 0) {
      setPlayerHp(p.hp);
      setPlayerGauge(p.gauge);
    }

    // --- ウェーブ進行管理 ---
    if (!s.waveSpawned) {
      spawnMobs();
    }

    // 指南所のこけしが時々ゲージ増やす
    if (config.mode === 'tutorial' && p.gauge < 100 && s.tutorialStep === 4 && s.frameCount % 120 === 0) {
      p.gauge = 100;
    }

    // 敵が全滅した場合の処理
    const activeEnemies = s.enemies.filter(e => e.hp > 0);
    if (config.mode === 'campaign' && activeEnemies.length === 0 && !s.victoryTriggered && !s.gameOverTriggered) {
      if (s.wave === 1) {
        // 次はボスウェーブ
        s.wave = 2;
        s.waveSpawned = false;
        p.hp = Math.min(100, p.hp + 40); // ボス前に少し回復
        stateRef.current.effects.push({
          id: 'teleport-' + Date.now(),
          type: 'bloom',
          x: p.x + p.width/2,
          y: p.y + p.height/2,
          vx: 0, vy: -2,
          life: 30, maxLife: 30, size: 40, color: '#10b981',
        });
        AudioSynth.playSE('ultimate_charge');
      } else {
        // ステージクリア！
        s.victoryTriggered = true;
        onGameStatus('cleared');
      }
    }

    // ボスUI連動
    const boss = s.enemies.find(e => e.isBoss && e.hp > 0);
    if (boss) {
      if (!activeBoss || activeBoss.id !== boss.id || s.frameCount % 10 === 0) {
        setActiveBoss({ ...boss });
      }
    } else if (activeBoss) {
      setActiveBoss(null);
    }

    // --- 敵 (モンスター) AI & 動作 ---
    s.enemies.forEach(e => {
      if (e.hp <= 0) return;

      // 1. 怯みタイマー
      if (e.isStunned) {
        e.stunTimer--;
        e.vx = 0;
        e.vy = 0;
        if (e.stunTimer <= 0) {
          e.isStunned = false;
          e.stunGauge = 0;
          e.state = 'idle';
        }
        return; // 怯み中は攻撃も移動もできず完全無防備！
      }

      // 2. 基本移動AI（プレイヤーを追跡）
      // 指南所は攻撃しない
      if (config.mode === 'tutorial') return;

      const pdx = (p.x + p.width / 2) - (e.x + e.width / 2);
      const pdy = (p.y + p.height / 2) - (e.y + e.height / 2);
      const dist = Math.sqrt(pdx * pdx + pdy * pdy);

      e.dir = pdx > 0 ? 1 : -1;

      if (e.type === 'skeleton') {
        // 近接接近
        if (dist > 50) {
          e.vx = Math.sign(pdx) * 1.5;
          e.vy = Math.sign(pdy) * 1.0;
          e.state = 'walk';
        } else {
          e.vx = 0;
          e.vy = 0;
          e.state = 'idle';
          // 攻撃
          if (e.attackCooldown > 0) e.attackCooldown--;
          else {
            e.attackCooldown = 80 + Math.random() * 40;
            e.state = 'attack';
            e.stateTimer = 16;
            AudioSynth.playSE('slash');
            // プレイヤーに攻撃当たり判定
            if (p.invincibleTimer <= 0 && dist < 65) {
              damagePlayer(6);
            }
          }
        }
      } else if (e.type === 'lantern') {
        // 浮遊キープ 150～200px離れる
        if (dist > 200) {
          e.vx = Math.sign(pdx) * 2.0;
        } else if (dist < 120) {
          e.vx = -Math.sign(pdx) * 2.0;
        } else {
          e.vx = 0;
        }

        // ふわふわ上下移動
        e.vy = Math.sin(s.frameCount * 0.05) * 0.6 + Math.sign(pdy) * 0.5;

        // 怪火弾射撃
        if (e.attackCooldown > 0) e.attackCooldown--;
        else {
          e.attackCooldown = 110 + Math.random() * 50;
          AudioSynth.playSE('shoot');
          // 怪火弾エフェクト(敵の弾)を発射
          const angle = Math.atan2(pdy, pdx);
          s.effects.push({
            id: 'ghostfire-' + Date.now() + Math.random(),
            type: 'ghost',
            x: e.x + e.width / 2,
            y: e.y + e.height / 2,
            vx: Math.cos(angle) * 3.5,
            vy: Math.sin(angle) * 3.5,
            life: 120,
            maxLife: 120,
            size: 15,
            color: '#10b981', // 緑の怪火
            fromPlayer: false,
            damage: 8,
          });
        }
      } else if (e.type === 'umbrella') {
        // 唐傘小僧: ピョンピョン跳ねる
        if (e.state === 'jump') {
          e.x += e.vx;
          e.y += e.vy;
          e.vy += 0.4; // 重力擬似

          // 地面(影)に到達したらジャンプ終了
          if (e.y >= e.shadowY! - e.height) {
            e.y = e.shadowY! - e.height;
            e.state = 'idle';
            e.vx = 0;
            e.vy = 0;
            e.attackCooldown = 40 + Math.random() * 40;
          }
        } else {
          // 移動待機
          if (e.attackCooldown > 0) e.attackCooldown--;
          else {
            // 普通のピョン移動 OR 時々大ジャンプ攻撃
            const isMegaJump = Math.random() < 0.35 && dist < 300;
            if (isMegaJump) {
              e.state = 'jump';
              e.shadowY = p.y + p.height - Math.random() * 20; // プレイヤーの足元を狙う
              const jdistX = p.x - e.x;
              const jdistY = e.shadowY - e.y;
              e.vy = -11; // 打ち上げ
              e.vx = jdistX / (22); // 約22フレームで到達
              AudioSynth.playSE('dash');
            } else {
              // 通常の小ジャンプ接近
              e.state = 'jump';
              e.shadowY = e.y + e.height;
              e.vy = -6;
              e.vx = Math.sign(pdx) * 2.5;
            }
          }
        }

        // 大ジャンプ下降時にプレイヤーと衝突判定
        if (e.state === 'jump' && e.vy > 3 && Math.abs(e.x - p.x) < 35 && Math.abs(e.y + e.height - (p.y + p.height)) < 25) {
          if (p.invincibleTimer <= 0) {
            damagePlayer(10);
            e.state = 'idle';
            e.vx = 0;
            e.vy = 0;
          }
        }
      }

      // --- 1面ボス：赤鬼 (Akaoni) AI ---
      else if (e.type === 'boss_akaoni') {
        if (dist > 75) {
          e.vx = Math.sign(pdx) * 1.1;
          e.vy = Math.sign(pdy) * 0.8;
          e.state = 'walk';
        } else {
          e.vx = 0;
          e.vy = 0;
          e.state = 'idle';
        }

        if (e.attackCooldown > 0) {
          e.attackCooldown--;
        } else {
          // なぎ払い or 叩きつけ
          e.attackCooldown = 110 + Math.random() * 80;
          const isSmash = Math.random() < 0.5;
          e.state = 'attack';
          e.stateTimer = 40;

          if (isSmash) {
            // 叩きつけ：金棒を縦に下ろす。地面衝撃波が発生
            setTimeout(() => {
              if (e.hp <= 0 || e.isStunned) return; // 倒されたか怯まされたらキャンセル！
              AudioSynth.playSE('impact');
              // 衝撃波エフェクトが地面を直進
              s.effects.push({
                id: 'smash-' + Date.now(),
                type: 'impact_radial',
                x: e.x + e.width / 2 + e.dir * 80,
                y: e.y + e.height - 10,
                vx: e.dir * 5,
                vy: 0,
                life: 30,
                maxLife: 30,
                size: 25,
                color: '#ef4444',
                damage: 15,
                fromPlayer: false,
              });
            }, 600);
          } else {
            // なぎ払い：横なぎ
            setTimeout(() => {
              if (e.hp <= 0 || e.isStunned) return;
              AudioSynth.playSE('slash');
              s.effects.push({
                id: 'sweep-' + Date.now(),
                type: 'slash',
                x: e.x + e.width / 2 + e.dir * 45,
                y: e.y + e.height / 2,
                vx: 0,
                vy: 0,
                life: 15,
                maxLife: 15,
                size: 60,
                color: '#f97316',
                angle: e.dir === 1 ? -0.1 : Math.PI + 0.1,
                damage: 12,
                fromPlayer: false,
              });
            }, 500);
          }
        }
      }

      // --- 2面ボス：天狗 (Tengu) AI ---
      else if (e.type === 'boss_tengu') {
        // 機動力。ふわふわ移動
        if (dist > 180) {
          e.vx = Math.sign(pdx) * 1.8;
          e.vy = Math.sign(pdy) * 1.2;
          e.state = 'walk';
        } else if (dist < 100) {
          e.vx = -Math.sign(pdx) * 1.5;
          e.state = 'walk';
        } else {
          e.vx = 0;
          e.vy = 0;
          e.state = 'idle';
        }

        if (e.attackCooldown > 0) e.attackCooldown--;
        else {
          // 「風の刃」 or 「竜巻（ゆっくり追跡）」
          e.attackCooldown = 120 + Math.random() * 60;
          const isTornado = Math.random() < 0.45;
          e.state = 'attack';
          e.stateTimer = 45;

          if (isTornado) {
            AudioSynth.playSE('ultimate_charge');
            setTimeout(() => {
              if (e.hp <= 0 || e.isStunned) return;
              AudioSynth.playSE('impact');
              // 竜巻エフェクト（ゆっくりプレイヤーを追従する風の柱）
              s.effects.push({
                id: 'tornado-' + Date.now(),
                type: 'tornado',
                x: e.x + e.dir * 50,
                y: e.y + e.height - 30,
                vx: e.dir * 2.2,
                vy: 0,
                life: 180, // 長続き
                maxLife: 180,
                size: 40,
                color: '#e2e8f0',
                damage: 14,
                fromPlayer: false,
              });
            }, 800);
          } else {
            // 風の刃：3方向に扇状に放つ
            setTimeout(() => {
              if (e.hp <= 0 || e.isStunned) return;
              AudioSynth.playSE('shoot');
              const fAngles = [-0.25, 0, 0.25];
              fAngles.forEach((fAngle, fIdx) => {
                s.effects.push({
                  id: `windblade-${fIdx}-${Date.now()}`,
                  type: 'ghost', // 風刃もGhost
                  x: e.x + e.width / 2,
                  y: e.y + e.height / 3 * 2,
                  vx: Math.cos(fAngle) * 6 * e.dir,
                  vy: Math.sin(fAngle) * 4,
                  life: 80,
                  maxLife: 80,
                  size: 20,
                  color: '#94a3b8',
                  damage: 10,
                  fromPlayer: false,
                });
              });
            }, 600);
          }
        }
      }

      // --- 3面最終ボス：閻魔 (Enma) AI ---
      else if (e.type === 'boss_enma') {
        // 悠々と歩く。閻魔はほぼ動かずどっしり構える
        if (dist > 250) {
          e.vx = Math.sign(pdx) * 0.8;
          e.vy = Math.sign(pdy) * 0.6;
        } else {
          e.vx = 0;
          e.vy = 0;
        }

        if (e.attackCooldown > 0) e.attackCooldown--;
        else {
          // 「亡者の召喚」 or 「地獄の業火」
          e.attackCooldown = 150 + Math.random() * 80;
          const isFire = Math.random() < 0.6;
          e.state = 'attack';
          e.stateTimer = 50;

          if (isFire) {
            // 地獄の業火: プレイヤーの位置付近に炎サークルを予約
            const targetX = p.x + p.width / 2;
            const targetY = p.y + p.height - 10;
            AudioSynth.playSE('ultimate_charge');

            // 予告サークル投入
            s.effects.push({
              id: 'fire-prep-' + Date.now(),
              type: 'fire_circle',
              x: targetX,
              y: targetY,
              vx: 0, vy: 0,
              life: 50, // 50フレーム後に爆発
              maxLife: 50,
              size: 70,
              color: 'rgba(239, 68, 68, 0.4)',
              fromPlayer: false,
            });

            setTimeout(() => {
              if (e.hp <= 0 || e.isStunned) return;
              AudioSynth.playSE('impact');
              // 激しい炎ピラー（柱）を打ち上げ！
              s.effects.push({
                id: 'fire-pillar-' + Date.now(),
                type: 'fire_pillar',
                x: targetX,
                y: targetY - 140, // 縦長い
                vx: 0, vy: 0,
                life: 40,
                maxLife: 40,
                size: 75,
                color: '#ff3300',
                damage: 22, // 特大ダメージ！
                fromPlayer: false,
              });
            }, 50 * 1000 / 60); // 予告サークル寿命と同期
          } else {
            // 亡者の召喚: プレイヤーをゆっくりと追跡する小さな亡者を3体地底から召喚
            AudioSynth.playSE('stun');
            setTimeout(() => {
              if (e.hp <= 0 || e.isStunned) return;
              for (let i = 0; i < 3; i++) {
                s.effects.push({
                  id: `ghost-${i}-${Date.now()}`,
                  type: 'ghost',
                  x: e.x + e.dir * (40 + i * 40),
                  y: s.dimensions.height - 50 - Math.random() * 120,
                  vx: -e.dir * (1 + Math.random() * 1.5),
                  vy: (Math.random() - 0.5) * 1.5,
                  life: 180, // 3秒間這う
                  maxLife: 180,
                  size: 22,
                  color: 'rgba(168, 85, 247, 0.7)', // 禍々しいパープル
                  damage: 7,
                  fromPlayer: false,
                });
              }
            }, 600);
          }
        }
      }

      // 地位移動反映
      e.x += e.vx;
      e.y += e.vy;

      // エリア制限
      e.x = Math.max(10, Math.min(s.dimensions.width - e.width - 10, e.x));
      e.y = Math.max(220, Math.min(s.dimensions.height - e.height - 10, e.y));
    });

    // --- エフェクト & 弾丸の挙動と判定処理 ---
    s.effects.forEach((ef, idx) => {
      ef.life--;
      ef.x += ef.vx;
      ef.y += ef.vy;

      // 弾丸などの進行に伴う「当たり判定」

      if (ef.fromPlayer) {
        // プレイヤーの攻撃が敵にヒットするか
        s.enemies.forEach(e => {
          if (e.hp <= 0) return;

          // 矩形交差（大雑把な円盤 or AABB）
          const collides = ef.type === 'slash' 
            ? Math.abs(ef.x - (e.x + e.width / 2)) < ef.size + e.width / 2 && Math.abs(ef.y - (e.y + e.height / 2)) < ef.size / 2 + e.height / 2
            : Math.abs(ef.x - (e.x + e.width / 2)) < ef.size / 2 + e.width / 2 && Math.abs(ef.y - (e.y + e.height / 2)) < ef.size / 2 + e.height / 2;

          if (collides && ef.damage && ef.damage > 0) {
            // すでにヒットした弾丸は、貫通しないものは弾消し
            const dmg = ef.damage;
            ef.damage = 0; // 1度きり判定

            e.hp = Math.max(0, e.hp - dmg);
            
            // 怯み蓄積！強攻撃XやC奥義、またはコンボヒット
            let stunAccum = 5;
            if (ef.type === 'slash' && p.classType === 'samurai' && p.state === 'skill') stunAccum = 40; // 居合一閃
            else if (ef.type === 'arrow' && p.state === 'skill') stunAccum = 20; // 五月雨
            else if (p.state === 'ultimate') stunAccum = 15; // 桜舞いや光矢
            
            e.stunGauge = Math.min(100, e.stunGauge + stunAccum);
            
            // 怯み限界突破
            if (e.stunGauge >= 100 && !e.isStunned) {
              e.isStunned = true;
              e.stunTimer = e.isBoss ? 100 : 150; // 通常雑魚は2.5秒、ボスは少し短く
              e.state = 'stunned';
              AudioSynth.playSE('stun');
              s.popups.push({
                id: 'pop-stun-' + Date.now() + Math.random(),
                text: '怯み！',
                x: e.x + e.width / 2 - 15,
                y: e.y - 40,
                life: 35,
                maxLife: 35,
                color: '#fbbf24', // 黄色
              });
            }

            // ダメージポップアップ
            s.popups.push({
              id: 'pop-' + Date.now() + Math.random(),
              text: `${dmg}${p.state === 'ultimate' ? '奥義' : ''}`,
              x: e.x + Math.random() * 20,
              y: e.y + Math.random() * 10 - 15,
              life: 30,
              maxLife: 30,
              color: p.state === 'ultimate' ? '#fbbf24' : '#ffffff',
            });

            AudioSynth.playSE('hit');

            // 必殺ゲージを溜まりやすくする：攻撃ヒットによる蓄積を実装
            const isSkill = p.state === 'skill';
            const hitGain = isSkill ? 18 : 6;
            p.gauge = Math.min(100, p.gauge + hitGain);

            // 敵が死んだときの処理
            if (e.hp <= 0) {
              e.vx = 0;
              e.vy = 0;
              // 死亡エフェクト
              AudioSynth.playSE('impact');
              // 必殺ゲージ大幅増加（さらに溜まりやすく補正）
              p.gauge = Math.min(100, p.gauge + (e.isBoss ? 85 : 45));
            } else {
              // 少しノックバック
              e.x += p.dir * (ef.type === 'slash' && p.state === 'skill' ? 35 : 12);
            }

            // 矢は消滅
            if (ef.type === 'arrow') {
              ef.life = 0;
              // 矢の消滅粉塵
              s.effects.push({
                id: 'dust-' + Date.now(),
                type: 'dust',
                x: ef.x,
                y: ef.y,
                vx: 0,
                vy: 0,
                life: 6,
                maxLife: 6,
                size: 8,
                color: '#93c5fd',
              });
            }
          }
        });
      } else {
        // 敵の弾丸/竜巻/這う亡者などの攻撃がプレイヤーにヒットするか
        if (p.invincibleTimer <= 0 && ef.damage && ef.damage > 0) {
          const collides = Math.abs(ef.x - (p.x + p.width / 2)) < ef.size + p.width / 2 && Math.abs(ef.y - (p.y + p.height / 2)) < ef.size / 2 + p.height / 2;
          if (collides) {
            damagePlayer(ef.damage);
            ef.damage = 0; // 1度のみ

            if (ef.type === 'ghost') {
              ef.life = 0; // 亡者は消える
            }
          }
        }
      }
    });

    // 死んだエフェクトの掃除
    s.effects = s.effects.filter(ef => ef.life > 0);

    // ポップアップのアップデート
    s.popups.forEach(pop => {
      pop.life--;
      pop.y -= 1.0; // 上昇
    });
    s.popups = s.popups.filter(p => p.life > 0);
  };

  // プレイヤーがダメージを受ける
  const damagePlayer = (dmg: number) => {
    const s = stateRef.current;
    const p = s.player;
    if (p.state === 'dead' || p.invincibleTimer > 0) return;

    p.hp = Math.max(0, p.hp - dmg);
    p.state = 'hit';
    p.stateTimer = 12;
    p.invincibleTimer = 35; // 被ダメージ後の無敵時間
    p.vx = -p.dir * 4; // のけぞり

    AudioSynth.playSE('hit');

    // ダメージテキスト
    s.popups.push({
      id: 'pop-player-dmg-' + Date.now(),
      text: `${dmg}`,
      x: p.x + p.width / 2 + (Math.random() - 0.5) * 15,
      y: p.y - 15,
      life: 30,
      maxLife: 30,
      color: '#ef4444', // 赤
    });

    if (p.hp <= 0) {
      p.state = 'dead';
      p.vx = 0;
      p.vy = 0;
      s.gameOverTriggered = true;
      AudioSynth.playSE('impact');
      onGameStatus('gameover');
    }
  };

  // 描画ロジック
  const drawGame = (ctx: CanvasRenderingContext2D) => {
    const s = stateRef.current;
    const p = s.player;

    ctx.clearRect(0, 0, s.dimensions.width, s.dimensions.height);

    // --- A. 背景の描画 (和風の筆書き調) ---
    // 空・和。ステージごとに色を変える
    let bgGrad = ctx.createLinearGradient(0, 0, 0, s.dimensions.height);
    if (s.stage === 1) {
      bgGrad.addColorStop(0, '#0f172a'); // 1面：夜の藍色
      bgGrad.addColorStop(1, '#1e1b4b');
    } else if (s.stage === 2) {
      bgGrad.addColorStop(0, '#111827'); // 2面：怪しげな紫の月夜
      bgGrad.addColorStop(1, '#3b0764');
    } else {
      bgGrad.addColorStop(0, '#1a0505'); // 3面：燃える地獄の暗赤
      bgGrad.addColorStop(1, '#020617');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, s.dimensions.width, s.dimensions.height);

    // 地面の描画（畳 or 地獄の岩肌、擬似3Dの奥行き境界線）
    ctx.fillStyle = s.stage === 3 ? '#1e0c0c' : '#14141d';
    ctx.fillRect(0, 220, s.dimensions.width, s.dimensions.height - 220);

    // 仕切り線（畳のへり / 和風の帯）
    ctx.strokeStyle = s.stage === 3 ? '#991b1b' : '#312e81';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 220);
    ctx.lineTo(s.dimensions.width, 220);
    ctx.stroke();

    // 畳の格子線(和室の奥行き表現)
    ctx.strokeStyle = s.stage === 3 ? '#3f1a1a' : '#1e1b4b';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(s.dimensions.width / 7 * i, 220);
      ctx.lineTo(s.dimensions.width / 9 * (i + 1), s.dimensions.height);
      ctx.stroke();
    }

    // 和風情背景オブジェクト（鳥居と提灯などのドロー）
    if (s.stage === 1) {
      // 大きな赤い鳥居
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 12;
      ctx.beginPath();
      // 左の柱
      ctx.moveTo(150, 240); ctx.lineTo(150, 100);
      // 右の柱
      ctx.moveTo(250, 240); ctx.lineTo(250, 100);
      // 上の貫
      ctx.moveTo(120, 115); ctx.lineTo(280, 115);
      // 上の笠木
      ctx.moveTo(110, 100); ctx.lineTo(290, 100);
      ctx.stroke();
    } else if (s.stage === 2) {
      // 妖しげな満月
      ctx.fillStyle = 'rgba(251, 146, 60, 0.2)';
      ctx.beginPath();
      ctx.arc(650, 90, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffedd5';
      ctx.beginPath();
      ctx.arc(650, 90, 44, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.stage === 3) {
      // 地獄の柱・棘
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(100, 220); ctx.lineTo(120, 140); ctx.lineTo(140, 220);
      ctx.moveTo(400, 220); ctx.lineTo(430, 110); ctx.lineTo(460, 220);
      ctx.fill();
    }

    // --- B. 敵キャラクター影（擬似3D用足裏の楕円） ---
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    s.enemies.forEach(e => {
      if (e.hp <= 0) return;
      ctx.beginPath();
      ctx.ellipse(e.x + e.width / 2, e.y + e.height - 4, e.width * 0.6, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // プレイヤーの影
    ctx.beginPath();
    ctx.ellipse(p.x + p.width / 2, p.y + p.height - 4, p.width * 0.6, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- C. 所有するデコレーション・エフェクト（床面系：炎サークル） ---
    s.effects.forEach(ef => {
      if (ef.type === 'fire_circle') {
        ctx.fillStyle = ef.color;
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y, ef.size, ef.size * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    });

    // --- D. プレイヤーの描画 ---
    ctx.save();
    if (p.invincibleTimer > 0 && Math.floor(s.frameCount / 3) % 2 === 0) {
      ctx.globalAlpha = 0.4; // 被弾後の点滅
    }
    
    // 桜や光を帯びる奥義中のオーラ
    if (p.state === 'ultimate') {
      ctx.shadowColor = p.classType === 'samurai' ? '#ff0033' : '#3b82f6';
      ctx.shadowBlur = 15;
    }

    // プレイヤーの体（和風の着物とハチマキ・袴柄をドロー）
    // 武士：赤い羽織、狩人：青の狩衣
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.width, p.height);

    // 頭
    ctx.fillStyle = '#fed7aa'; // 肌色
    ctx.beginPath();
    ctx.arc(p.x + p.width / 2, p.y + 15, 13, 0, Math.PI * 2);
    ctx.fill();

    // 髪・ハチマキ
    ctx.fillStyle = '#1e293b'; // 黒髪
    ctx.fillRect(p.x + p.width / 2 - 13, p.y + 2, 26, 8);
    // ハチマキの結び紐
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.x + (p.dir === 1 ? -4 : p.width), p.y + 8, 8, 4);

    // 刀または弓を構える
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    if (p.classType === 'samurai') {
      // 刀を背中か手元に
      ctx.beginPath();
      if (p.state === 'attack') {
        ctx.moveTo(p.x + p.width / 2, p.y + p.height / 2);
        ctx.lineTo(p.x + p.width / 2 + p.dir * 40, p.y + p.height / 2 - 10);
      } else {
        ctx.moveTo(p.x + (p.dir === 1 ? -4 : p.width + 4), p.y + p.height - 20);
        ctx.lineTo(p.x + (p.dir === 1 ? -12 : p.width + 12), p.y + p.height - 40);
      }
      ctx.stroke();
    } else {
      // 弓のドロー
      ctx.strokeStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(p.x + p.width / 2 + p.dir * 12, p.y + p.height / 2, 22, -Math.PI / 3, Math.PI / 3, p.dir === -1);
      ctx.stroke();
    }

    ctx.restore();

    // --- E. 敵キャラクターの描画 ---
    s.enemies.forEach(e => {
      if (e.hp <= 0) {
        // 死亡演出（赤鬼は死んでも派手）
        ctx.fillStyle = 'rgba(255, 0, 0, 0.4)';
        ctx.fillRect(e.x, e.y, e.width, e.height);
        return;
      }

      ctx.save();
      // 怯み状態のときは白く点滅
      if (e.isStunned && Math.floor(s.frameCount / 4) % 2 === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(e.x, e.y, e.width, e.height);
      } else {
        // 各種敵のグラフィック
        if (e.type === 'skeleton') {
          // 骸骨武者: 白の骨肌と錆びた陣笠
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(e.x, e.y, e.width, e.height);
          // 目 (赤く光る)
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(e.x + (e.dir === 1 ? e.width - 15 : 10), e.y + 12, 4, 4);
          ctx.fillRect(e.x + (e.dir === 1 ? e.width - 25 : 20), e.y + 12, 4, 4);
          // 錆びた兜・笠
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.moveTo(e.x - 5, e.y + 5);
          ctx.lineTo(e.x + e.width + 5, e.y + 5);
          ctx.lineTo(e.x + e.width / 2, e.y - 12);
          ctx.closePath();
          ctx.fill();
        } else if (e.type === 'lantern') {
          // 提灯お化け: オレンジ／赤の提灯に一本の大きな舌
          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.arc(e.x + e.width / 2, e.y + e.height / 2, e.width / 2, 0, Math.PI * 2);
          ctx.fill();
          // 一本目
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(e.x + e.width / 2, e.y + e.height / 3 + 2, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#000000';
          ctx.beginPath();
          ctx.arc(e.x + e.width / 2 + e.dir * 2, e.y + e.height / 3 + 2, 4, 0, Math.PI * 2);
          ctx.fill();
          // 舌
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(e.x + e.width / 2 - 4, e.y + e.height / 2 + 5, 8, 14);
        } else if (e.type === 'umbrella') {
          // 唐傘小僧: 青／紫の唐傘に、一本足と大きな目
          ctx.fillStyle = '#4f46e5';
          ctx.beginPath();
          ctx.moveTo(e.x + e.width / 2, e.y + 5);
          ctx.lineTo(e.x, e.y + e.height / 3 * 2);
          ctx.lineTo(e.x + e.width, e.y + e.height / 3 * 2);
          ctx.closePath();
          ctx.fill();
          // 一本足
          ctx.fillStyle = '#fed7aa';
          ctx.fillRect(e.x + e.width / 2 - 3, e.y + e.height / 3 * 2, 6, e.height / 3);
          // 目
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(e.x + e.width / 2, e.y + e.height / 3 + 2, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ea580c';
          ctx.beginPath();
          ctx.arc(e.x + e.width / 2, e.y + e.height / 3 + 2, 3, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.type === 'boss_akaoni') {
          // 赤鬼: 赤い巨体に巻き毛、牙、大きな金棒
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(e.x, e.y, e.width, e.height);
          // トラ柄のふんどし/袴
          ctx.fillStyle = '#eab308';
          ctx.fillRect(e.x, e.y + e.height - 30, e.width, 30);
          ctx.fillStyle = '#000000';
          for (let i = 0; i < 5; i++) {
            ctx.fillRect(e.x + i * 15, e.y + e.height - 30, 4, 30);
          }
          // 頭。ツノ
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.moveTo(e.x + e.width / 2 - 10, e.y);
          ctx.lineTo(e.x + e.width / 2, e.y - 18);
          ctx.lineTo(e.x + e.width / 2 + 10, e.y);
          ctx.fill();
          // 金棒
          ctx.fillStyle = '#475569';
          ctx.fillRect(e.x + (e.dir === 1 ? e.width : -14), e.y + 20, 14, e.height - 20);
        } else if (e.type === 'boss_tengu') {
          // 天狗: 真っ赤な天狗面と黒い翼、そして団扇
          ctx.fillStyle = '#b91c1c';
          ctx.fillRect(e.x, e.y, e.width, e.height);
          // 鼻（天狗特有の長い鼻）
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(e.x + (e.dir === 1 ? e.width : -16), e.y + 25, 16, 12);
          // 黒い翼
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(e.x + (e.dir === 1 ? -22 : e.width), e.y + 10, 22, e.height - 40);
          // 大団扇
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.arc(e.x + (e.dir === 1 ? e.width + 10 : -10), e.y + e.height / 2, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#78350f';
          ctx.fillRect(e.x + (e.dir === 1 ? e.width + 8 : -12), e.y + e.height / 2, 4, 30);
        } else if (e.type === 'boss_enma') {
          // 閻魔大王: 赤いお顔、豪華な金・黒の王冠と威厳ある笏（しゃく）
          ctx.fillStyle = '#991b1b'; // 重厚な閻魔赤
          ctx.fillRect(e.x, e.y, e.width, e.height);
          // 閻魔の冠（「閻」または黒・金の王冠）
          ctx.fillStyle = '#eab308'; // 金
          ctx.fillRect(e.x + 10, e.y - 20, e.width - 20, 20);
          ctx.fillStyle = '#000000';
          ctx.fillRect(e.x + 20, e.y - 15, e.width - 40, 10);
          // 豪華な金襴の袍
          ctx.fillStyle = '#111827';
          ctx.fillRect(e.x + 5, e.y + 35, e.width - 10, e.height - 35);
          ctx.strokeStyle = '#eab308';
          ctx.strokeRect(e.x + 10, e.y + 40, e.width - 20, e.height - 45);
          // 威厳ある笏（しゃく）
          ctx.fillStyle = '#ffedd5';
          ctx.fillRect(e.x + (e.dir === 1 ? e.width - 12 : 4), e.y + 40, 10, 45);
        }
      }

      // 怯み時（のけぞり時）のピヨピヨ（星・気絶エフェクトを頭上にドロー）
      if (e.isStunned) {
        ctx.fillStyle = '#fbbf24';
        const starCount = 3;
        for (let i = 0; i < starCount; i++) {
          const starAngle = (s.frameCount * 0.15) + (i * Math.PI * 2 / starCount);
          const starX = e.x + e.width / 2 + Math.cos(starAngle) * 22;
          const starY = e.y - 12 + Math.sin(starAngle) * 6;
          ctx.beginPath();
          ctx.arc(starX, starY, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      // --- 敵の頭上ライフバー (仕様書「雑魚敵の体力」) ---
      if (!e.isBoss) {
        const barW = e.width * 1.0;
        const barH = 5;
        const bx = e.x;
        const by = e.y - 10;

        // 背景灰色
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx, by, barW, barH);
        // 赤/オレンジライフ
        ctx.fillStyle = e.isStunned ? '#fbbf24' : '#ef4444'; 
        const lifeRatio = e.hp / e.maxHp;
        ctx.fillRect(bx, by, barW * lifeRatio, barH);
      }
    });

    // --- F. 空中系デコレーション・エフェクトの描画 ---
    s.effects.forEach(ef => {
      if (ef.type === 'slash') {
        const grad = ctx.createRadialGradient(ef.x, ef.y, 2, ef.x, ef.y, ef.size);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.3, ef.color);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'bloom') {
        // 桜／爆発、円形の拡散粒子
        // フェードアウト
        const alpha = ef.life / ef.maxLife;
        ctx.fillStyle = ef.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      } else if (ef.type === 'arrow') {
        // 狩人の矢：尾を引く光り
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        ctx.lineTo(ef.x - ef.vx * 1.5, ef.y - ef.vy * 1.5);
        ctx.stroke();
      } else if (ef.type === 'arrow_burst') {
        // 極大の光矢奥義
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(ef.x - ef.size / 2, ef.y - 12, ef.size, 24);
        ctx.beginPath();
        ctx.arc(ef.x + ef.size / 2, ef.y, 28, 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'tornado') {
        // 天狗の竜巻：渦巻き状の風
        const prog = ef.life / ef.maxLife;
        ctx.fillStyle = 'rgba(241, 245, 249, 0.75)';
        for (let i = 0; i < 4; i++) {
          const sizeOffset = Math.sin((s.frameCount * 0.2) + i) * 12;
          ctx.beginPath();
          ctx.ellipse(ef.x, ef.y - i * 36, ef.size + sizeOffset, 15, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (ef.type === 'fire_pillar') {
        // 閻魔の地獄の業火柱
        const age = ef.maxLife - ef.life;
        const growY = Math.min(1.0, age / 12) * 160;
        ctx.fillStyle = ef.color;
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y + 140, ef.size * 1.0, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillRect(ef.x - ef.size, ef.y + 140 - growY, ef.size * 2, growY);
        // 上の炎の波
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y + 140 - growY, ef.size * 1.2, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'ghost') {
        // 這う亡者、または提灯怪火
        const prog = s.frameCount * 0.15;
        const wiggleX = Math.sin(prog) * 8;
        ctx.fillStyle = ef.color;
        ctx.beginPath();
        ctx.arc(ef.x + wiggleX, ef.y, ef.size, 0, Math.PI * 2);
        ctx.fill();
        // ぼんやりオーラ
        ctx.fillStyle = 'rgba(168, 85, 247, 0.25)';
        ctx.beginPath();
        ctx.arc(ef.x + wiggleX, ef.y, ef.size * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (ef.type === 'impact_radial') {
        // 赤鬼の叩きつけ衝撃波
        const age = ef.maxLife - ef.life;
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(ef.x, ef.y, ef.size + age * 2, (ef.size + age * 2) * 0.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // --- G. ダメージなどのポップアップテキストの描画 ---
    ctx.font = 'bold 16px "JetBrains Mono", sans-serif';
    s.popups.forEach(pop => {
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    });

    // --- H. ステージタイトル・演出等のゲーム内オーバーレイ ---
    if (s.waveTimer > 0) {
      s.waveTimer--;
      if (s.waveTimer > 30) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillRect(0, 160, s.dimensions.width, 90);
        
        ctx.fillStyle = '#ff3300';
        ctx.font = 'bold 26px "Space Grotesk", sans-serif text-center';
        ctx.textAlign = 'center';
        ctx.fillText(waveText, s.dimensions.width / 2, 210);
        ctx.textAlign = 'left'; // リセット
      }
    }
  };

  return (
    <div id="canvas-wrapper" className="flex flex-col gap-4">
      
      {/* 操作チュートリアルのお役立ちガイド（指南所中のみ表示） */}
      {config.mode === 'tutorial' && (
        <div className="bg-indigo-950 border border-indigo-800 p-4 rounded-xl flex flex-col gap-2 shadow-inner">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-widest text-indigo-400 font-bold">指南所の試練（チュートリアル）</span>
            <span className="text-xs text-slate-300 font-bold">{tutorialTaskIdx + 1} / {tutorialTasks.length}</span>
          </div>
          <div className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <div className="bg-indigo-700 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs">
              {tutorialTaskIdx + 1}
            </div>
            <span>{tutorialTasks[tutorialTaskIdx]?.text}</span>
          </div>

          {isTutorialCompleted && (
            <div className="mt-2 p-3 bg-emerald-950/70 border border-emerald-800 rounded-lg text-emerald-300 flex items-center justify-between">
              <span className="text-xs font-bold flex items-center gap-1.5">
                <Trophy className="h-4 w-4" />
                <span>指南書の全ての奥義・技能を体得したぞ！</span>
              </span>
            </div>
          )}
        </div>
      )}

      {/* ゲーム本体 */}
      <div 
        ref={containerRef} 
        id="canvas-container" 
        className="w-full relative rounded-2xl border-2 border-slate-800 bg-slate-950 shadow-2xl overflow-hidden aspect-[16/9]"
      >
        <canvas 
          ref={canvasRef} 
          width={800} 
          height={450} 
          className="block mx-auto max-w-full h-auto bg-slate-950"
        />

        {/* 奥義発動中の完全無敵＆超クールな墨絵エフェクトオーバーレイ */}
        {stateRef.current.player.state === 'ultimate' && (
          <div className="absolute inset-0 bg-red-950/15 pointer-events-none animate-pulse flex items-center justify-center border-4 border-red-500/20">
            <div className="text-center">
              <div className="text-4xl font-extrabold text-amber-400 tracking-widest drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)] px-5 py-2.5 bg-slate-950/80 border border-amber-500/40 rounded-lg transform scale-110 transition duration-300">
                {config.classType === 'samurai' ? '奥義・千斬乱れ桜' : '奥義・一矢破麻矢'}
              </div>
              <div className="text-xs text-white/80 font-bold tracking-widest mt-2">発動中：完全無敵</div>
            </div>
          </div>
        )}
      </div>

      {/* HUD プレイヤー情報 (仕様書「プレイヤーの体力および必殺ゲージ」基づく) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center bg-slate-900 border border-slate-800 p-4 rounded-xl">
        <div className="md:col-span-4 flex items-center gap-3">
          <div className="bg-red-950/80 border border-red-800 px-3 py-1.5 rounded-lg flex flex-col">
            <span className="text-[10px] text-red-400 font-mono tracking-widest uppercase font-bold">武人名</span>
            <span className="font-bold text-slate-100 text-sm flex items-center gap-1.5">
              <span>{config.playerName}</span>
              <span className="text-xs text-slate-400 font-normal border border-slate-700 px-1.5 py-0.5 rounded">
                {config.classType === 'samurai' ? '武士' : '狩人'}
              </span>
            </span>
          </div>
        </div>

        <div className="md:col-span-5 flex flex-col gap-2">
          {/* 体力バー */}
          <div className="flex items-center gap-3 w-full">
            <span className="text-xs text-emerald-400 font-bold font-mono w-4">HP</span>
            <div className="flex-1 h-4 bg-slate-950 rounded-full border border-slate-800 p-0.5 overflow-hidden">
              <div 
                className="bg-emerald-500 h-full rounded-full transition-all duration-200" 
                style={{ width: `${playerHp}%` }}
              />
            </div>
            <span className="text-xs font-mono font-bold text-emerald-400 w-12 text-right">{playerHp} / {playerMaxHp}</span>
          </div>

          {/* 必殺ゲージ */}
          <div className="flex items-center gap-3 w-full">
            <span className="text-xs text-amber-400 font-bold font-mono w-4">奥義</span>
            <div className="flex-1 h-3.5 bg-slate-950 rounded-full border border-slate-800 p-0.5 overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-150 ${playerGauge >= 100 ? 'bg-amber-400 animate-pulse' : 'bg-amber-500'}`} 
                style={{ width: `${playerGauge}%` }}
              />
            </div>
            <span className="text-xs font-mono font-bold text-amber-400 w-12 text-right">{playerGauge}%</span>
          </div>
        </div>

        {/* Cキー発動シグナル発動可能 */}
        <div className="md:col-span-3 flex justify-end">
          {playerGauge >= 100 ? (
            <div className="animate-bounce bg-amber-500 border border-amber-300 text-slate-950 text-xs font-extrabold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-lg shadow-amber-500/20">
              <Zap className="h-4 w-4 fill-slate-950" />
              <span>Cキィ発動可能！</span>
            </div>
          ) : (
            <span className="text-xs text-slate-500 font-bold">Z・X攻撃でゲージ蓄積可能</span>
          )}
        </div>
      </div>

      {/* ボス体力バーオーバーレイ (仕様書「ボス妖怪の体力」基づく) */}
      {activeBoss && (
        <div className="bg-slate-950/95 border-2 border-red-950 p-4 rounded-xl shadow-xl space-y-2 animate-fade-in">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <span className="text-red-400 font-bold flex items-center gap-1">
              <Flame className="h-4 w-4 text-red-500" />
              <span>第一強敵: {activeBoss.name}</span>
            </span>
            <span className="font-mono text-red-300">{activeBoss.hp} / {activeBoss.maxHp}</span>
          </div>

          <div className="w-full h-5 bg-slate-900 border border-red-950 p-0.5 rounded overflow-hidden">
            <div 
              className="bg-gradient-to-r from-red-600 via-orange-500 to-red-700 h-full rounded shadow-inner transition-all duration-150"
              style={{ width: `${(activeBoss.hp / activeBoss.maxHp) * 100}%` }}
            />
          </div>
        </div>
      )}

    </div>
  );
}
