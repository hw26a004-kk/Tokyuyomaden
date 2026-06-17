import React, { useState, useEffect } from 'react';
// @ts-ignore
import specText from '../siyou.md?raw';
import GameCanvas from './components/GameCanvas';
import { GameConfig } from './types';
import { AudioSynth } from './utils/audio';
import { 
  Sword, 
  Sparkles, 
  Play, 
  HelpCircle, 
  Volume2, 
  VolumeX, 
  Info, 
  ChevronRight, 
  RotateCcw, 
  CornerDownLeft, 
  FileText, 
  Award,
  BookOpen,
  ArrowRight,
  Trophy
} from 'lucide-react';

// 和風マークダウンパーサー (左側のタブで仕様書をそのまま読める構造を維持)
function parseMarkdown(text: string) {
  const lines = text.split('\n');
  return lines.map((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('# ')) {
      return (
        <h1 id={`heading-1-${index}`} key={index} className="text-2xl font-extrabold text-[#f43f5e] border-b-2 border-red-950 pb-3 mb-6 mt-8 font-sans tracking-tight">
          {trimmed.slice(2)}
        </h1>
      );
    }
    if (trimmed.startsWith('## ')) {
      return (
        <h2 id={`heading-2-${index}`} key={index} className="text-lg font-bold text-slate-100 border-b border-slate-800 pb-2 mb-4 mt-8 font-sans tracking-tight flex items-center gap-2">
          <span className="w-1.5 h-5 bg-red-600 rounded-full inline-block"></span>
          {trimmed.slice(3)}
        </h2>
      );
    }
    if (trimmed.startsWith('### ')) {
      return (
        <h3 id={`heading-3-${index}`} key={index} className="text-base font-semibold text-red-400 mb-3 mt-5 font-sans">
          {trimmed.slice(4)}
        </h3>
      );
    }
    if (trimmed === '---') {
      return <hr id={`hr-${index}`} key={index} className="my-8 border-slate-800" />;
    }
    if (trimmed.startsWith('- ')) {
      const strContent = trimmed.slice(2);
      const boldRegex = /\*\*(.*?)\*\*/g;
      const parts = [];
      let lastIndex = 0;
      let match;
      
      while ((match = boldRegex.exec(strContent)) !== null) {
        if (match.index > lastIndex) {
          parts.push(strContent.substring(lastIndex, match.index));
        }
        parts.push(<strong key={match.index} className="font-bold text-amber-400 bg-slate-900 px-1 py-0.5 rounded">{match[1]}</strong>);
        lastIndex = boldRegex.lastIndex;
      }
      if (lastIndex < strContent.length) {
        parts.push(strContent.substring(lastIndex));
      }
      
      return (
        <li id={`li-${index}`} key={index} className="ml-6 list-disc text-slate-300 mb-2 leading-relaxed text-sm">
          {parts.length > 0 ? parts : strContent}
        </li>
      );
    }
    if (trimmed === '') {
      return <div id={`empty-${index}`} key={index} className="h-2" />;
    }
    
    const boldRegex = /\*\*(.*?)\*\*/g;
    const parts = [];
    let lastIndex = 0;
    let match;
    
    while ((match = boldRegex.exec(trimmed)) !== null) {
      if (match.index > lastIndex) {
        parts.push(trimmed.substring(lastIndex, match.index));
      }
      parts.push(<strong key={match.index} className="font-bold text-amber-400 bg-slate-900 px-1 py-0.5 rounded">{match[1]}</strong>);
      lastIndex = boldRegex.lastIndex;
    }
    if (lastIndex < trimmed.length) {
      parts.push(trimmed.substring(lastIndex));
    }

    return (
      <p id={`p-${index}`} key={index} className="text-slate-300 mb-4 leading-relaxed text-sm">
        {parts.length > 0 ? parts : trimmed}
      </p>
    );
  });
}

type GameView = 'character_select' | 'makimono_tutorial' | 'playing' | 'stage_cleared' | 'gameover' | 'all_cleared';

export default function App() {
  // ゲームの設定状態
  const [playerName, setPlayerName] = useState('相棒丸');
  const [classType, setClassType] = useState<'samurai' | 'ranger'>('samurai');
  const [gameMode, setGameMode] = useState<'tutorial' | 'campaign'>('campaign');
  const [currentStage, setCurrentStage] = useState(1);
  
  // 画面遷移状態
  const [currentView, setCurrentView] = useState<GameView>('character_select');
  
  // 各種表示制御ステート
  const [showHudGuide, setShowHudGuide] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [activeTab, setActiveTab] = useState<'game' | 'spec'>('game'); // モバイル用／PC用：ゲーム画面か仕様書タブ

  // チュートリアルの現在動作（指南所時のログ）
  const [tutorialTaskIdx, setTutorialTaskIdx] = useState(0);

  // 初回ロードで静かなお琴BGMをスタート
  useEffect(() => {
    // 最初のクリックまで再生できないため、インタラクション後に開始
  }, []);

  const handleMuteToggle = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    AudioSynth.setMute(nextMute);
  };

  // キャラ選択を完了し、「操作一覧幕（巻物）」を表示
  const handleCharacterSelected = () => {
    AudioSynth.playSE('ultimate_charge');
    setCurrentView('makimono_tutorial');
    // 探索用のお琴BGMに切り替え
    AudioSynth.playBGM('ambient');
  };

  // 巻物の「いざ尋常に勝負」をクリックして戦闘開始へ
  const handleStartFight = () => {
    AudioSynth.playSE('ultimate_fire');
    setCurrentView('playing');
    setShowHudGuide(false); // バトルが始まったら操作説明を非表示にする
    if (gameMode === 'tutorial') {
      AudioSynth.playBGM('ambient'); // 指南所は静かなお琴のまま
    } else {
      AudioSynth.playBGM('battle'); // 本編は和太鼓激しい戦闘曲！
    }
  };

  // Canvasエンジンのステータス変化を受け取る
  const handleGameStatusChange = (status: 'playing' | 'cleared' | 'gameover') => {
    if (status === 'cleared') {
      if (gameMode === 'tutorial') {
        // チュートリアル完了
        AudioSynth.playSE('ultimate_fire');
        // 自動的に本編に進むか何かしらのアクション
      } else {
        // 本編ステージクリア
        AudioSynth.playSE('stun');
        if (currentStage < 3) {
          setCurrentView('stage_cleared');
        } else {
          setCurrentView('all_cleared');
          AudioSynth.playBGM('ambient');
        }
      }
    } else if (status === 'gameover') {
      AudioSynth.playSE('impact');
      setCurrentView('gameover');
      AudioSynth.stopBGM();
    }
  };

  // 次のステージへ進む
  const handleNextStage = () => {
    AudioSynth.playSE('ultimate_charge');
    const nextStage = currentStage + 1;
    setCurrentStage(nextStage);
    setCurrentView('playing');
    setShowHudGuide(false); // バトルが始まったら操作説明を非表示にする
    AudioSynth.playBGM('battle');
  };

  // 最初（キャラ選択）に戻る 
  const handleRestartAll = () => {
    AudioSynth.playSE('dash');
    setCurrentStage(1);
    setCurrentView('character_select');
    setShowHudGuide(true); // メインメニューに戻る際はガイド初期状態をリセット
    AudioSynth.stopBGM();
  };

  // 同じステージをもう一度チャレンジ
  const handleRetryStage = () => {
    AudioSynth.playSE('ultimate_charge');
    setCurrentView('playing');
    setShowHudGuide(false); // バトルが始まったら操作説明を非表示にする
    AudioSynth.playBGM('battle');
  };

  return (
    <div id="app-root" className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col selection:bg-red-900 selection:text-red-200">
      
      {/* 1. ヘッダー */}
      <header id="main-header" className="bg-slate-900/90 border-b border-slate-800 py-4 px-6 sticky top-0 z-50 shadow-lg backdrop-blur-md">
        <div id="header-container" className="max-w-7xl mx-auto flex items-center justify-between">
          
          <div id="logo-section" className="flex items-center gap-3">
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75 animate-bounce"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
            </span>
            <div className="flex flex-col">
              <h1 className="font-extrabold text-slate-100 tracking-tight flex items-center gap-2 text-md sm:text-lg">
                <Sword className="h-5 w-5 text-red-500 animate-spin-slow" />
                <span className="font-display">刀弓妖魔伝</span>
                <span className="text-[10px] bg-red-950/70 border border-red-800 text-red-400 px-2 py-0.5 rounded font-mono font-normal">武人合議</span>
              </h1>
            </div>
          </div>

          {/* 右サポーター (BGMミュート・仕様書切替等) */}
          <div className="flex items-center gap-2.5">
            {/* 音声コントロール */}
            <button
              onClick={handleMuteToggle}
              className={`p-2 rounded-lg border text-xs transition-all flex items-center gap-1.5 font-bold ${
                isMuted 
                  ? 'bg-red-950/40 border-red-900 text-red-400 hover:border-red-700' 
                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-600'
              }`}
              title={isMuted ? '音量を戻す' : '消音にする'}
            >
              {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
              <span className="hidden sm:inline">{isMuted ? '消音中' : '和風奏音'}</span>
            </button>

            {/* 常時操作ガイドHUD表示切り替え */}
            {currentView === 'playing' && (
              <button
                onClick={() => setShowHudGuide(!showHudGuide)}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition flex items-center gap-1.5 ${
                  showHudGuide 
                    ? 'bg-amber-950/40 border-amber-900 text-amber-400' 
                    : 'bg-slate-800 border-slate-700 text-slate-400'
                }`}
              >
                <HelpCircle className="h-4 w-4" />
                <span>操作ガイド HUD: {showHudGuide ? '開' : '閉'}</span>
              </button>
            )}
            
            {/* PC/SP両対応用：表示タブ切り替え */}
            <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800">
              <button
                onClick={() => setActiveTab('game')}
                className={`px-3 py-1 text-xs font-bold rounded-md transition ${activeTab === 'game' ? 'bg-red-800 text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                合戦場 (Game)
              </button>
              <button
                onClick={() => setActiveTab('spec')}
                className={`px-3 py-1 text-xs font-bold rounded-md transition flex items-center gap-1.5 ${activeTab === 'spec' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <FileText className="h-3 w-3" />
                <span>仕様書 (Specs)</span>
              </button>
            </div>

          </div>

        </div>
      </header>

      {/* 2. メイングリッドエリア */}
      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* 左側 / 右側タブ切り替え（PCは常時２カラム、スマホはTab制御） */}
        
        {/* ゲーム合戦場（12カラム、もしくはPCで仕様書と二分割） */}
        <div className={`lg:col-span-7 flex flex-col gap-6 ${activeTab === 'game' ? 'block' : 'hidden lg:block'}`}>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 relative overflow-hidden min-h-[500px] flex flex-col justify-center">
            
            {/* バックグラウンド装飾桜 */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-red-950/10 rounded-full blur-3xl pointer-events-none" />

            {/* --- 表示ビュー A: キャラクター・武器選択画面 --- */}
            {currentView === 'character_select' && (
              <div className="space-y-8 py-4 animate-fade-in">
                
                <div className="text-center space-y-2">
                  <div className="text-xs font-mono uppercase tracking-widest text-red-500 font-bold">WAFU ACTION PROT</div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-100 flex items-center justify-center gap-2">
                    <Sword className="h-6 w-6 text-red-500" />
                    <span>刀弓妖魔伝</span>
                  </h2>
                  <p className="text-slate-400 text-sm max-w-md mx-auto">
                    相棒、いざ不気味で美しい和風妖魔の戦いへ。武人名を入力し、お前の身分（クラス）を選択してくれ。
                  </p>
                </div>

                <div className="bg-slate-950 p-6 rounded-xl border border-slate-800 max-w-md mx-auto space-y-6 shadow-inner">
                  
                  {/* 武人名の入力 */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 bg-red-500 rounded-full"></span>
                      <span>武士・狩人の名前（任意に決定・入力可能）:</span>
                    </label>
                    <input
                      type="text"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-4 py-3 text-slate-100 focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 font-semibold font-sans"
                      placeholder="相棒丸"
                      value={playerName}
                      maxLength={10}
                      onChange={(e) => setPlayerName(e.target.value || '相棒丸')}
                    />
                  </div>

                  {/* 武器（戦闘スタイル）選択 */}
                  <div className="space-y-3">
                    <label className="text-xs font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 bg-red-500 rounded-full"></span>
                      <span>武器と戦闘スタイルを選択:</span>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* 武士 */}
                      <button
                        onClick={() => setClassType('samurai')}
                        className={`p-4 rounded-lg border text-left transition-all ${
                          classType === 'samurai'
                            ? 'bg-red-950/50 border-red-600 shadow-lg shadow-red-950/50 text-slate-100'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-bold text-sm mb-1 text-slate-100">
                          <Sword className="h-4 w-4 text-red-500" />
                          <span>武士 (刀スタイル)</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          近接コンボで敵の不意を突き、懐に入り込み、スキル「居合・一閃」で一刀両断する。
                        </p>
                      </button>

                      {/* 狩人 */}
                      <button
                        onClick={() => setClassType('ranger')}
                        className={`p-4 rounded-lg border text-left transition-all ${
                          classType === 'ranger'
                            ? 'bg-blue-950/50 border-blue-600 shadow-lg shadow-blue-950/50 text-slate-100'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-bold text-sm mb-1 text-slate-100">
                          <Sparkles className="h-4 w-4 text-blue-400" />
                          <span>狩人 (弓スタイル)</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          遠距離から狙いすまして射撃。スキル「五月雨撃ち」で追いすがる敵を吹き飛ばす。
                        </p>
                      </button>

                    </div>
                  </div>

                  {/* ゲームの進行モード選択 */}
                  <div className="space-y-3 pt-2">
                    <label className="text-xs font-bold text-slate-400 tracking-wider flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 bg-red-500 rounded-full"></span>
                      <span>いざ、いずれの修練へ挑むか:</span>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => setGameMode('campaign')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                          gameMode === 'campaign'
                            ? 'bg-slate-900 border-yellow-600 text-yellow-400'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <Sword className="h-3.5 w-3.5" />
                        <span>鬼神討伐 (本編)</span>
                      </button>

                      <button
                        onClick={() => setGameMode('tutorial')}
                        className={`py-2.5 px-3 rounded-lg border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                          gameMode === 'tutorial'
                            ? 'bg-slate-900 border-indigo-600 text-indigo-400'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>指南所 (練習)</span>
                      </button>
                    </div>
                  </div>

                </div>

                <div className="text-center">
                  <button
                    onClick={handleCharacterSelected}
                    className="bg-red-600 hover:bg-red-500 text-white font-extrabold px-8 py-3.5 rounded-lg shadow-lg shadow-red-900/30 transition duration-200 transform hover:scale-[1.03] text-sm tracking-widest inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>いざ、設定完了</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

              </div>
            )}

            {/* --- 表示ビュー B: 操作方法の一覧幕（和風巻物調デザイン） --- */}
            {currentView === 'makimono_tutorial' && (
              <div className="py-4 animate-fade-in max-w-xl mx-auto w-full">
                
                {/* 巻物デザインフレーム */}
                <div className="bg-[#f5ebd5] border-y-[14px] border-amber-900 border-x-4 border-amber-950 p-6 sm:p-10 rounded-lg shadow-2xl relative text-amber-950 overflow-hidden font-serif">
                  
                  {/* 背景の和のぼかしテクスチャ */}
                  <div className="absolute inset-0 bg-radial from-transparent to-[#e6d6b8] opacity-50 pointer-events-none" />

                  {/* 巻物のひも等装飾 */}
                  <div className="absolute top-2 right-2 text-amber-800 opacity-20 text-[10px] font-mono select-none">巻物第壱巻</div>

                  <div className="text-center space-y-2 relative border-b-2 border-dashed border-amber-800 pb-5 mb-5 md:mb-6">
                    <h3 className="text-xl sm:text-2xl font-extrabold tracking-widest border-amber-700">【操作一覧指南之幕】</h3>
                    <p className="text-xs text-amber-900 leading-relaxed font-sans">
                      戦が始まる前に、妖魔との戦いにおける基本の型（キー割り当て）を頭に叩き込むのじゃ！
                    </p>
                  </div>

                  <div className="space-y-4 font-sans text-amber-950 relative">
                    
                    {/* キー配置スタック */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      
                      <div className="bg-amber-950/5 border border-amber-900/20 p-3 rounded-lg flex items-start gap-3">
                        <div className="bg-amber-900 text-amber-100 rounded px-1.5 py-0.5 text-xs font-mono font-extrabold">移動</div>
                        <div className="text-xs">
                          <p className="font-bold text-[13px] text-amber-900">十字キー (← / → / ↑ / ↓)</p>
                          <p className="text-amber-800 text-[11px] leading-tight mt-1">
                            武武人を縦横無尽に移動・方向転換させる。
                          </p>
                        </div>
                      </div>

                      <div className="bg-amber-950/5 border border-amber-900/20 p-3 rounded-lg flex items-start gap-3">
                        <div className="bg-amber-900 text-amber-100 rounded px-1.5 py-0.5 text-xs font-mono font-extrabold">回避</div>
                        <div className="text-xs">
                          <p className="font-bold text-[13px] text-amber-900">Shift キー</p>
                          <p className="text-amber-800 text-[11px] leading-tight mt-1">
                            素早くステップしてかわす。【一瞬の完全無敵】状態となる！
                          </p>
                        </div>
                      </div>

                      <div className="bg-amber-950/5 border border-amber-900/20 p-3 rounded-lg flex items-start gap-3">
                        <div className="bg-[#fbf7ee] border-2 border-red-800/20 p-3 rounded-lg flex items-start gap-3 col-span-1 md:col-span-2 shadow-sm">
                          <div className="bg-red-900 text-red-100 rounded px-1.5 py-1 text-xs font-mono font-extrabold">Z</div>
                          <div className="text-xs">
                            <p className="font-bold text-[13px] text-red-900">通常攻撃（コンボ）</p>
                            <p className="text-amber-800 text-[11px] leading-tight mt-1">
                              {classType === 'samurai' 
                                ? '【刀】鋭い袈裟斬りから一文字に繋ぐ3段階の華麗な刃コンボ！' 
                                : '【弓】魔力矢を正確無比に放ち遠距離を征する（同時に2点射）'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="bg-amber-950/5 border border-amber-900/20 p-3 rounded-lg flex items-start gap-3">
                        <div className="bg-amber-900 text-amber-100 rounded px-1.5 py-0.5 text-xs font-mono font-extrabold">X</div>
                        <div className="text-xs">
                          <p className="font-bold text-[13px] text-amber-900">技能（スキル攻撃）</p>
                          <p className="text-amber-800 text-[11px] leading-tight mt-1">
                            {classType === 'samurai' 
                              ? '【居合・一閃】前方一列を高速一閃！(怯み効果あり・クールダウン有)' 
                              : '【五月雨撃ち】5方向扇状矢射撃で接近を弾く (吹き飛ばし)'}
                          </p>
                        </div>
                      </div>

                      <div className="bg-amber-950/5 border border-amber-900/20 p-3 rounded-lg flex items-start gap-3">
                        <div className="bg-amber-900 text-amber-100 rounded px-1.5 py-0.5 text-xs font-mono font-extrabold">C</div>
                        <div className="text-xs">
                          <p className="font-bold text-[13px] text-amber-900">必殺奥義</p>
                          <p className="text-amber-800 text-[11px] leading-tight mt-1">
                            【完全無敵】ゲージ満（100%）で解放。
                            {classType === 'samurai' 
                              ? '櫻華烈斬が画面を覆う乱舞' 
                              : '大魔矢大爆発'}。
                          </p>
                        </div>
                      </div>

                    </div>

                    <div className="bg-amber-900/10 border border-amber-900/20 p-3 rounded-lg text-[11px] text-amber-900 leading-relaxed font-sans">
                      <strong className="text-red-800 font-bold">★ 怯みシステム (Stun)</strong><br />
                      技能攻撃（X）やコンボを叩き込み敵の怯みゲージを100%にすると、敵がのけぞって白く明滅する。この「怯み状態」の間は完全に動きが止まり、無防備になるぞ。
                    </div>

                  </div>

                  <div className="mt-8 text-center border-t border-amber-800/20 pt-6 relative">
                    <button
                      onClick={handleStartFight}
                      className="bg-amber-950 text-amber-100 hover:bg-amber-900 font-extrabold px-10 py-4 rounded-md shadow-xl transition-all hover:scale-[1.03] text-sm tracking-widest inline-flex items-center gap-2 cursor-pointer border border-amber-800"
                    >
                      <Play className="h-4 w-4 fill-amber-100" />
                      <span>いざ、尋常に勝負！（合戦開始）</span>
                    </button>
                    <div className="text-[10px] text-amber-800 mt-2 font-mono">
                      （キーボードのいずれかを押してもいざ勝負へ進めます）
                    </div>
                  </div>

                </div>

              </div>
            )}

            {/* --- 表示ビュー C: 実際の戦闘シーン（Canvasマウント） --- */}
            {currentView === 'playing' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="bg-red-950 text-red-400 px-2.5 py-1 border border-red-900 rounded font-bold font-mono">
                      {gameMode === 'campaign' ? `現在ステージ: ${currentStage}` : '指南所 (練習)'}
                    </span>
                    <span className="text-slate-400 font-bold">
                      操作: [←/→/↑/↓]移動、[Shift]回避、[Z]コンボ、[X]特殊、[C]奥義
                    </span>
                  </div>
                  <button
                    onClick={handleRestartAll}
                    className="text-xs text-red-400 hover:text-red-300 underline font-extrabold"
                  >
                    対戦中止（戻る）
                  </button>
                </div>

                {/* キャンバスゲームコアコンポーネント */}
                <GameCanvas
                  config={{
                    playerName,
                    classType,
                    mode: gameMode,
                    currentStage,
                  }}
                  onGameStatus={handleGameStatusChange}
                  onTutorialStep={(step) => setTutorialTaskIdx(step)}
                />

              </div>
            )}

            {/* --- 表示ビュー D: ステージクリア画面 --- */}
            {currentView === 'stage_cleared' && (
              <div className="text-center space-y-6 py-12 animate-bounce-short">
                <div className="inline-flex p-4 bg-emerald-950/50 rounded-full border border-emerald-800 text-emerald-400 mb-2">
                  <Award className="h-12 w-12" />
                </div>
                
                <h3 className="text-2xl sm:text-3xl font-extrabold text-emerald-400 font-sans tracking-widest">
                  妖怪見事、退散也！
                </h3>
                
                <p className="text-slate-300 text-sm max-w-sm mx-auto leading-relaxed">
                  流石だな、相棒！第一弾の強敵（妖怪）を見事に成敗したぞ。
                  プレイヤー：<strong>{playerName}</strong> （職業：{classType === 'samurai' ? '武士' : '狩人'}）
                </p>

                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 max-w-xs mx-auto text-left text-xs space-y-1.5">
                  <div className="text-slate-400 font-bold border-b border-slate-800 pb-1.5 mb-1.5">★ 討伐戦果</div>
                  <div>・討伐完了：ステージ {currentStage}</div>
                  <div>・次の強敵：{currentStage === 1 ? '第二ステージボス「天狗」' : '最終決戦「閻魔大王」'}</div>
                </div>

                <div className="pt-4 flex items-center justify-center gap-3">
                  <button
                    onClick={handleRestartAll}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold px-4 py-3 rounded-lg border border-slate-700 transition"
                  >
                    身分・職業の再選定
                  </button>
                  <button
                    onClick={handleNextStage}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold px-6 py-3 rounded-lg shadow-lg shadow-emerald-950/20 flex items-center gap-1.5 transition"
                  >
                    <span>次ステージへ進む</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* --- 表示ビュー E: ゲームオーバー画面 --- */}
            {currentView === 'gameover' && (
              <div className="text-center space-y-6 py-12 animate-fade-in">
                <div className="inline-flex p-4 bg-red-950/50 rounded-full border border-red-800 text-red-500 mb-2">
                  <Info className="h-12 w-12 animate-pulse" />
                </div>
                
                <h3 className="text-2xl sm:text-3xl font-extrabold text-red-500 tracking-widest font-sans">
                  力尽き果てたり…
                </h3>
                
                <p className="text-slate-300 text-sm max-w-sm mx-auto">
                  無念也、相棒…。妖怪の強力な呪縛により魂が力尽きてしまった。
                  しかしまだ終わりではない、もう一度合戦場に臨んでくれ！
                </p>

                <div className="pt-4 flex items-center justify-center gap-3">
                  <button
                    onClick={handleRestartAll}
                    className="bg-slate-800 hover:bg-slate-700 hover:text-white text-slate-300 text-xs font-bold px-4 py-3 rounded-lg border border-slate-700 transition"
                  >
                    合戦設定（開始）へ戻る
                  </button>
                  <button
                    onClick={handleRetryStage}
                    className="bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold px-6 py-3 rounded-lg shadow-lg shadow-red-900/40 flex items-center gap-1.5 transition"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>この戦地でもう一度勝負</span>
                  </button>
                </div>
              </div>
            )}

            {/* --- 表示ビュー F: 完全クリア画面 --- */}
            {currentView === 'all_cleared' && (
              <div className="text-center space-y-6 py-12 animate-pulse-slow">
                <div className="inline-flex p-5 bg-yellow-950/50 rounded-full border border-yellow-800 text-yellow-400 shadow-xl shadow-yellow-950/50">
                  <Trophy className="h-14 w-14 fill-yellow-400" />
                </div>
                
                <h3 className="text-3xl sm:text-4xl font-extrabold bg-gradient-to-r from-yellow-400 via-amber-300 to-yellow-500 bg-clip-text text-transparent font-sans tracking-widest">
                  天下泰平・妖怪大調伏！
                </h3>
                
                <p className="text-slate-200 text-sm max-w-md mx-auto leading-relaxed">
                  見事だ、相棒丸！地獄より這いずる「骸骨武者」「提灯」「唐傘」、そして第一怪の「赤鬼」、第二怪の「天狗」、最大邪悪の「閻魔大王」を全て誅滅したぞ！
                  世界に再び平和が訪れた。お前こそが真の伝説の武人也！
                </p>

                <div className="bg-slate-950 border border-yellow-900/50 p-4 rounded-2xl max-w-sm mx-auto text-xs text-left space-y-2">
                  <div className="text-amber-400 font-bold border-b border-slate-800 pb-1.5 mb-1.5">★ 最終合議調伏勲章</div>
                  <div>・戦国偉大武人：<strong>{playerName}</strong></div>
                  <div>・選択武器：【{classType === 'samurai' ? '刀・武士' : '弓・狩人'}】お琴と太鼓のシンフォニー</div>
                  <div className="text-[11px] text-slate-500">※仕様書に書かれている全ての敵・怯み・音響設計を満たして成敗完了。</div>
                </div>

                <div className="pt-4">
                  <button
                    onClick={handleRestartAll}
                    className="bg-yellow-600 hover:bg-yellow-500 text-slate-950 text-xs font-extrabold px-8 py-3.5 rounded-xl shadow-lg shadow-yellow-900/20 transform hover:scale-[1.03] transition"
                  >
                    最初からプレイ（天下無双）
                  </button>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* 右側：仕様書セクション（仕様書をシームレスに見ながらテストするためのカラム） */}
        <div className={`lg:col-span-5 flex flex-col gap-6 ${activeTab === 'spec' ? 'block' : 'hidden lg:block'}`}>
          <div className="bg-slate-950 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col">
            
            <div className="bg-gradient-to-r from-red-950 to-slate-950 p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono text-red-400 font-semibold mb-0.5">CURRENT SPECIFICATION</p>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-red-500" />
                  <span>仕様書原案 (siyou.md)</span>
                </h3>
              </div>
              <span className="text-[10px] bg-slate-900 border border-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">
                和風同期
              </span>
            </div>

            {/* 仕様書のマークダウンをパースして表示 */}
            <div className="p-5 sm:p-6 overflow-y-auto max-h-[580px] custom-scrollbar text-slate-300 prose prose-invert select-text">
              {parseMarkdown(specText)}
            </div>

          </div>
        </div>

      </main>

      {/* 3. ゲーム画面での常時操作ガイドHUD表示窓 (仕様書「常時操作ガイド（HUD）」に基づく) */}
      {currentView === 'playing' && showHudGuide && (
        <div id="constant-control-guide" className="fixed bottom-6 right-6 max-w-xs bg-slate-950/95 border-2 border-red-900/50 p-4 rounded-xl shadow-2xl z-40 text-slate-300 text-xs space-y-2 animate-fade-in backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-slate-850 pb-1.5">
            <span className="font-bold text-slate-200 text-[11px] uppercase tracking-wider font-mono">
              基本操作の割り当て（常時）
            </span>
            <button 
              onClick={() => setShowHudGuide(false)}
              className="text-slate-500 hover:text-slate-300 text-[10px] font-bold"
            >
              [非表示]
            </button>
          </div>
          <div className="space-y-1 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-400 font-semibold font-sans">移動</span>
              <kbd className="bg-slate-900 border border-slate-800 px-1 py-0.5 rounded font-bold font-mono">← / → / ↑ / ↓</kbd>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-semibold">回避 (一瞬無敵)</span>
              <kbd className="bg-slate-900 border border-slate-800 px-1 py-0.5 rounded font-bold font-mono">Shift</kbd>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-semibold">
                通常攻撃 ({classType === 'samurai' ? '近接' : '遠遠'})
              </span>
              <kbd className="bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded font-bold font-mono">Z</kbd>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400 font-semibold">
                スキル ({classType === 'samurai' ? '居合' : '五月雨'})
              </span>
              <kbd className="bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded font-bold font-mono">X</kbd>
            </div>
            <div className="flex justify-between text-yellow-400 font-bold">
              <span>必殺・奥義 (完全無敵)</span>
              <kbd className="bg-slate-900 border border-yellow-700 px-1.5 py-0.5 rounded font-bold font-mono">C</kbd>
            </div>
          </div>
          <p className="text-[10px] text-slate-500 leading-tight">
            ※設定ボタンでいつでも非表示に切り替え可能です。
          </p>
        </div>
      )}

      {/* 4. フッター */}
      <footer id="main-footer" className="bg-slate-950 border-t border-slate-900 py-6 text-center text-xs text-slate-400 mt-auto">
        <div id="footer-text">
          Designed with 👺 for 相棒
        </div>
      </footer>

    </div>
  );
}
