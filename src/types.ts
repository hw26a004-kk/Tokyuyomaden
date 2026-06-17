export type ClassType = 'samurai' | 'ranger';

export interface GameConfig {
  playerName: string;
  classType: ClassType;
  mode: 'tutorial' | 'campaign';
  currentStage: number; // 1: 赤鬼, 2: 天狗, 3: 閻魔
}

export type EnemyType = 'skeleton' | 'lantern' | 'umbrella' | 'boss_akaoni' | 'boss_tengu' | 'boss_enma';

export interface Enemy {
  id: string;
  type: EnemyType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  stunGauge: number;     // 怯み蓄積 (max: 100)
  isStunned: boolean;    // 怯み状態か
  stunTimer: number;     // 怯み残りフレーム
  attackCooldown: number;
  dir: 1 | -1;          // 向き
  state: 'idle' | 'walk' | 'attack' | 'jump' | 'stunned' | 'dying';
  stateTimer: number;
  isBoss: boolean;
  shadowY?: number;       // 唐傘小僧の影用
  jumpProg?: number;
}

export type EffectType = 'slash' | 'bloom' | 'arrow' | 'arrow_burst' | 'dust' | 'stun_particle' | 'tornado' | 'fire_circle' | 'fire_pillar' | 'ghost' | 'impact_radial';

export interface GameEffect {
  id: string;
  type: EffectType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;          // 残り生存フレーム
  maxLife: number;
  size: number;
  color: string;
  damage?: number;       // 与える/受けるダメージ
  fromPlayer?: boolean;  // 誰の攻撃か
  angle?: number;
  alpha?: number;
}

export interface DamagePopup {
  id: string;
  text: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}
