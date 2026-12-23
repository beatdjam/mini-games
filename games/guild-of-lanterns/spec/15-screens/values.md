### 画面の値

`VIEW_TUNE` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `VIEW_TUNE.speeds` | 1・2・4 | 倍; 再生の速さ |
| `VIEW_TUNE.batchRuns` | 100 | 回; 「100回」と「試し撃ち」で回す数 |
| `VIEW_TUNE.batchWinRateHighPct` | 70 | %; 試し撃ちの勝率がこれ以上なら高い方の1行を出す |
| `VIEW_TUNE.batchWinRateLowPct` | 20 | %; 試し撃ちの勝率がこれ未満なら低い方の1行を出す |
| `VIEW_TUNE.hpPctSteps` | 25・30・50・75 | %; HP と MP（気力）の条件で選べる段階 |
| `VIEW_TUNE.attackSec` | 0.22 | s; 撃つ線か弾の長さ |
| `VIEW_TUNE.floatSec` | 0.7 | s; ダメージと回復の数字が浮かんで消えるまで |
| `VIEW_TUNE.downSlowSec` | 0.45 | s; 誰かが倒れたフレームに足す待ち |
| `VIEW_TUNE.ruleFlashSec` | 0.9 | s; 当たったルールの行と、戦う画面で動いた作戦のチップが光っている時間 |
| `VIEW_TUNE.betweenSec` | 1.1 | s; 階と階の間で、抜けた階と引き返す条件の評価を出しておく時間 |
| `VIEW_TUNE.pushSec` | 0.4 | s; 押し出されたキャラが前列へ動く時間 |
| `VIEW_TUNE.pushDist` | 56 | px; 押し出しの動きが始まる、前列より後ろの位置 |
| `VIEW_TUNE.pushMarkSec` | 0.8 | s; 押し出しの短い印が出ている時間 |
| `VIEW_TUNE.deadRuleOpacity` | 0.45 | 倍; 一度も読まれない行の薄さ |
| `VIEW_TUNE.deadRuleColor` | `#8aa0b3` | 一度も読まれない行に添える文の色 |
| `VIEW_TUNE.zeroHitColor` | `#ff9a8a` | 直近の戦闘で0回だった行の回数の色 |
| `VIEW_TUNE.missColor` | `#d8b36a` | 技を撃ったが対象がいなかった回数の色 |
| `VIEW_TUNE.statusMarkColor` | `#ffcf6a` | カードの状態の印と、効いた瞬間に浮かべる言葉の色 |
| `VIEW_TUNE.slowGaugeColor` | `#b58cff` | 足止め中の敵の行動ゲージの色 |
| `VIEW_TUNE.tauntLineColor` | `#ff9a8a` | 挑発中の剣士へ引く線の色 |
| `VIEW_TUNE.tauntLineOpacity` | 0.35 | 倍; その線の薄さ |
| `VIEW_TUNE.effectMarkSec` | 0.8 | s; 効いた瞬間の言葉が浮かんで消えるまで |
| `VIEW_TUNE.reachColor` | `#54c8ff` | 届く敵の枠の色 |
| `VIEW_TUNE.outReachColor` | `#33475b` | 届かない敵の枠の色 |
| `VIEW_TUNE.outReachOpacity` | 0.45 | 倍; 届かない敵の薄さ |
| `VIEW_TUNE.airReachColor` | `#ff9a8a` | 近接が飛ぶ敵に届かないときの「×」の色 |
| `VIEW_TUNE.memberEmblemColor` | `#e8c98f` | 確かめの並びの味方の駒と札に出す職業の紋章の色 |
| `VIEW_TUNE.critColor` | `#ffd25a` | 会心の数字と「会心」の札の色 |
| `VIEW_TUNE.weakColor` | `#9aa7b3` | いまひとつの数字と札の色 |
| `VIEW_TUNE.interruptColor` | `#7fd8ff` | 中断の火花と「中断！」の色 |
| `VIEW_TUNE.ruleDragLift` | 4 | px; ドラッグ中の行を持ち上げる高さ |
| `VIEW_TUNE.ruleDropLine` | 2 | px; 落とす位置の線の太さ |
| `VIEW_TUNE.ruleDropColor` | `#ffc46b` | 落とす位置の線の色 |
| `VIEW_TUNE.ruleDragShadow` | `0 8px 18px rgba(4,7,16,0.55)` | ドラッグ中の行の影 |
| `VIEW_TUNE.ruleDragThreshold` | 3 | px; 線を出し始めるまでに動かす距離 |
| `VIEW_TUNE.ruleAutoNoteSec` | 3 | s; 条件に合わせて行動が替わったときに、その行へ1行を出している時間 |
| `VIEW_TUNE.lossSceneLeadSec` | 1.5 | s; 負けた理由の場面を見るとき、その時刻より何秒前から再生するか |

`LAYOUT_MIN_SCALE`・`PORTRAIT_MIN_SCALE`・`PORTRAIT_MAX_WIDTH` in `src/ui/layout.ts`、`HOLD_HINT_MS` in `src/ui/longPressHints.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `LAYOUT_MIN_SCALE` | 0.75 | 倍; 横長の画面で縮める下限 |
| `PORTRAIT_MIN_SCALE` | 0.5 | 倍; 縦持ちの画面で縮める下限 |
| `PORTRAIT_MAX_WIDTH` | 600 | px; 縦持ちとみなす幅の上限 |
| `HOLD_HINT_MS` | 500 | ms; 長押しで説明の吹き出しを出すまで |

`MUSIC_TUNE` in `src/data/music.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `MUSIC_TUNE.resultDuck` | 0.55 | 倍; 結果の枠を開いている間の曲の音量 |
| `MUSIC_TUNE.humanGain` | 0.1 | 倍; 音ごとの音量の揺れ（±10%） |
| `MUSIC_TUNE.humanTime` | 0.005 | s; 音ごとの開始の揺れ（±5ms） |

`JINGLE_MS` in `src/data/music.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `JINGLE_MS.win` | 1200 | ms; 勝利のジングルの長さと、曲を下げている時間 |
| `JINGLE_MS.lose` | 1400 | ms; 敗北のジングルの長さと、曲を下げている時間 |
| `JINGLE_MS.conquest` | 2000 | ms; 制覇と全リーグのクリアのジングルの長さ |

`BATTLE_TUNE` in `src/data/music.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BATTLE_TUNE.bpm` | 112 | BPM; 戦闘と強い試合のテンポ |
| `BATTLE_TUNE.padCut` | 900 | Hz; パッドのローパスの基準値 |
| `BATTLE_TUNE.padPeak` | 0.026 | 強い試合のパッドの音量 |
| `BATTLE_TUNE.padAttack` | 0.6 | s; パッドの立ち上がり |
| `BATTLE_TUNE.melodyCut` | 3400 | Hz; 旋律のローパスの基準値 |
| `BATTLE_TUNE.melodyPeak` | 0.17 | 旋律の音量 |
| `BATTLE_TUNE.melodySend` | 0.16 | 旋律のリバーブの送り |
| `BATTLE_TUNE.bassCut` | 360 | Hz; ベースのローパス |
| `BATTLE_TUNE.bassPeak` | 0.13 | ベースの音量 |
| `BATTLE_TUNE.strongPeakMul` | 1.2 | 倍; 強い試合の全体の音量 |

`FIELD_COLORS` in `src/data/music.ts`。すべて仮。値は戦場ごとの倍率か送り。

| 戦場 | `send` | `padFmMul` | `padCutMul` | `pluckCutMul` | `drumGain` | `bell` |
| --- | --- | --- | --- | --- | --- | --- |
| 演武場 `yard` | 0.18 | 1 | 1 | 1 | 1 | 0 |
| 森 `forest` | 0.22 | 0.5 | 0.9 | 1 | 1 | 0 |
| 風の台地 `highland` | 0.2 | 1 | 1 | 1.15 | 1 | 0 |
| 地下墓地 `crypt` | 0.45 | 1 | 0.65 | 0.9 | 0.7 | 0 |
| 嵐の荒地 `storm` | 0.25 | 1 | 1 | 1 | 1.15 | 0 |
| 洞窟の湖 `cave` | 0.5 | 1 | 1 | 1 | 1 | 1 |

`SFX_UI` in `src/data/sfx.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SFX_UI.button.hz` | 660 | Hz; ボタン |
| `SFX_UI.tab.hz` | 520 | Hz; タブ |
| `SFX_UI.chip.hz` | 780 | Hz; チップを選ぶ |
| `SFX_UI.row.from` / `SFX_UI.row.to` | 520 / 780 | Hz; 行を入れ替えるときのスライド |
| `SFX_UI.disabled.hz` | 180 | Hz; 押せない操作 |
| `SFX_UI.disabled.lowpass` | 900 | Hz; 押せない音のローパス |
| `SFX_UI.button.dur` ほか | 0.04〜0.07 | s; 音の長さ |
| `SFX_UI.button.tau` ほか | 0.015〜0.03 | s; 減衰の時定数 |
| `SFX_UI.button.peak` ほか | 0.12 | 倍; 画面の音の音量 |

`SFX_ACCENT` in `src/data/sfx.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SFX_ACCENT.lowHz` | 90 | Hz; 弱点・会心で足す低いサイン |
| `SFX_ACCENT.lowTau` | 0.08 | s; その減衰の時定数 |
| `SFX_ACCENT.lowPeak` | 0.35 | 倍; その音量 |
| `SFX_ACCENT.peakMul` | 1.3 | 倍; 当たった音の全体の音量 |
| `SFX_ACCENT.durMul` | 1.5 | 倍; 当たった音の全体の長さ |

`SOUND_ROOM` in `src/data/sfx.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SOUND_ROOM.seconds` | 1.6 | s; 合成するインパルスの長さ |
| `SOUND_ROOM.decay` | 2.6 | 指数; インパルスが減る速さ（大きいほど速い） |
| `SOUND_ROOM.damping` | 6000 | Hz; リバーブの戻りに掛けるローパス |
| `SOUND_ROOM.wet` | 0.32 | 倍; リバーブの戻りの音量 |
| `SOUND_ROOM.musicSend` | 0.22 | 倍; 曲からリバーブへ送る量 |

`GL_MUSIC_STYLES` in `src/data/music.ts`。すべて仮。`root` は MIDI の音の番号。全曲 `scale` は `dorian`、和音の巡りは `THEME_PROG`。

| 曲 | bpm | root | 旋律 | パッド | ベース | 打楽器・環境音 |
| --- | --- | --- | --- | --- | --- | --- |
| `gl.guild` | 80 | 50 | 爪弾く音（バッファ方式）、3.2kHz、8小節の主題、やや左 | FM、900Hz、アタック 0.4s、0.7s 先行 | サイン0.7＋三角0.3、300Hz、小節頭と3拍目 | なし |
| `gl.build` | 72 | 50 | 笛（サインとビブラート）、2.2kHz、主題を間引き | なし | サイン、280Hz、根音 | なし |
| `gl.fieldYard` | 112 | 50 | 爪弾く音、3.4kHz、主題を8分に刻む | 三角波2声、850Hz | サイン、360Hz、8分 | 同期のキック、ノイズ、8分ハイハット |
| `gl.fieldForest` | 100 | 50 | 爪弾く音、2.6kHz、F と A の断片 | 三角波2声、700Hz | サイン、260Hz、根音 | 1小節1回のキック、風 |
| `gl.fieldHighland` | 118 | 50 | 笛、2.4kHz、主題を8分に刻む | 三角波2声、1kHz | サイン、340Hz、同期 | キック、ノイズ、8分ハイハット |
| `gl.fieldCrypt` | 104 | 50 | 爪弾く音、2.2kHz、主題を1オクターブ下で刻む | 三角波2声、520Hz | サイン、240Hz、根音 | まばらなキック、金属、低いドローン |
| `gl.fieldStorm` | 120 | 50 | 笛、2.8kHz、主題を8分に刻む | 三角波2声、900Hz | サイン、420Hz、8分 | 同期のキック、オフのノイズ、忙しいハイハット、強い風 |
| `gl.fieldCave` | 100 | 50 | 爪弾く音、2kHz、主題を1オクターブ下で刻む | 三角波2声、600Hz | サイン、240Hz、根音 | 1小節1回のキック、水滴、低いドローン |

`STAGE_VIEW` in `src/data/view.ts`。すべて仮。px の値は 1280×800 の画面を基準にし、`stageMetrics(w, h)` in `src/ui/layout.ts` が画面の大きさから出す。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `STAGE_VIEW.horizonY` | 0.62 | 倍; 舞台の高さのうち、地面が始まる位置 |
| `STAGE_VIEW.frontY` | 0.78 | 倍; 前列が立つ地面の位置 |
| `STAGE_VIEW.backY` | 0.44 | 倍; 後列が立つ地面の位置 |
| `STAGE_VIEW.frontMargin` | 64 | px; 前列の左右に空ける幅 |
| `STAGE_VIEW.backMargin` | 96 | px; 後列の左右に空ける幅 |
| `STAGE_VIEW.frontHeight` | 128 | px; 前列の体の高さの上限 |
| `STAGE_VIEW.backHeight` | 96 | px; 後列の体の高さの上限 |
| `STAGE_VIEW.spacingFill` | 0.78 | 倍; 体が使ってよい、等間隔に対する幅 |
| `STAGE_VIEW.backShift` | 0.5 | 倍; 後列の敵を、前列の敵の横へずらす幅（前列の体の間隔に対して） |
| `STAGE_VIEW.flyLift` | 0.42 | 倍; 飛ぶ敵が地面から浮く高さ（体の高さに対して） |
| `STAGE_VIEW.flyMoveSec` | 0.18 | s; 飛ぶ敵が浮くか降りるのに掛ける時間 |
| `STAGE_VIEW.flyShadowWidth` | 0.5 | 倍; 飛ぶ敵の足元の影の幅（体の高さに対して） |
| `STAGE_VIEW.flyShadowHeight` | 0.13 | 倍; 飛ぶ敵の足元の影の高さ（体の高さに対して） |
| `STAGE_VIEW.plateGap` | 5 | px; 地面と名札の間 |
| `STAGE_VIEW.plateHeight` | 44 | px; 名札の高さ（縦持ちでも縮めない） |
| `STAGE_VIEW.plateBossHeight` | 50 | px; 主の名札の高さ（縦持ちでも縮めない） |
| `STAGE_VIEW.plateBossExtraWidth` | 24 | px; 主の名札の幅に足す幅 |
| `STAGE_VIEW.plateBossRadius` | 0 | px; 主の名札の角の丸み |
| `STAGE_VIEW.plateMinWidth` | 120 | px; 名札の最小の幅 |
| `STAGE_VIEW.plateMaxWidth` | 196 | px; 名札の最大の幅 |
| `STAGE_VIEW.plateSideGap` | 4 | px; 同じ列の名札どうしの間 |
| `STAGE_VIEW.plateAboveGap` | 5 | px; 絵の上側に出した名札と、絵の上端の間 |
| `STAGE_VIEW.plateArtHeadRatio` | 0.5 | 倍; 前列の敵の絵の上から、後列の名札がかかってはいけない高さまでの割合 |
| `STAGE_VIEW.platePad` | 6 | px; 名札の内側の余白 |
| `STAGE_VIEW.plateNameSize` | 13 | px; 敵の名前 |
| `STAGE_VIEW.plateTagSize` | 10 | px; 属性と性質の印 |
| `STAGE_VIEW.plateHpSize` | 11 | px; HP の数字 |
| `STAGE_VIEW.plateHpHeight` | 6 | px; HP の帯の高さ |
| `STAGE_VIEW.plateGaugeHeight` | 3 | px; 行動ゲージの帯の高さ |
| `STAGE_VIEW.plateFill` | `rgba(30,42,82,0.94)` | 色; 名札の地。文字と地のコントラストを 4.5:1 以上にする |
| `STAGE_VIEW.plateName` | `#fffdf5` | 色; 名札の名前と HP の数字 |
| `STAGE_VIEW.plateTag` | `#dfe7fb` | 色; 名札の HP の見出しと性質の印の地 |
| `STAGE_VIEW.downedPlate` | `rgba(48,57,88,0.92)` | 色; 倒れた敵の名札の地 |
| `STAGE_VIEW.plateDownedName` | `#cdd5ea` | 色; 倒れた敵の名札の文字 |
| `STAGE_VIEW.plateDownedBar` | `#7a84a4` | 色; 倒れた敵の HP の帯 |
| `STAGE_VIEW.sparkSec` | 0.34 | s; 当たりの火花が広がって消えるまで |
| `STAGE_VIEW.sinkSec` | 0.45 | s; 倒れた敵が沈んで消えるまで |
| `STAGE_VIEW.sinkDrop` | 26 | px; 倒れた敵が沈む距離 |
| `STAGE_VIEW.shakeSec` | 0.24 | s; 会心か弱点で舞台が揺れる時間 |
| `STAGE_VIEW.shakeAmp` | 5 | px; その揺れの大きさ |
| `STAGE_VIEW.backdropFilm` | `rgba(8,12,24,0.14)` | 仮; 背景の画像の上にかける薄い膜 |

`STAGE_VIEW` の色（名札・HP・ゲージ・詠唱の輪・火花）も同じ表にあり、すべて仮。

`BOARD_VIEW` in `src/data/view.ts`。すべて仮。px の値は 1280×800 の画面を基準にし、`boardMetrics(w, h)` in `src/ui/layout.ts` が画面の大きさから出す。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BOARD_VIEW.pad` | 12 | px; 盤面の外側に空ける幅 |
| `BOARD_VIEW.gutter` | 46 | px; 左右の見出しを置く幅 |
| `BOARD_VIEW.gapX` | 10 | px; 列と列の間 |
| `BOARD_VIEW.gapY` | 8 | px; 同じ側の段と段の間 |
| `BOARD_VIEW.middleGap` | 22 | px; 相手のマスと味方のマスの間 |
| `BOARD_VIEW.tokenCenterRatio` | 0.38 | 倍; マスの高さのうち、駒の中心を置く位置 |
| `BOARD_VIEW.tokenRadiusRatio` | 0.36 | 倍; マスの高さに対する駒の半径 |
| `BOARD_VIEW.tokenWidthRatio` | 0.22 | 倍; マスの幅に対する駒の半径 |
| `BOARD_VIEW.tokenMaxRadius` | 34 | px; 駒の半径の上限 |
| `BOARD_VIEW.nameSize` | 12 | px; 駒の名前 |
| `BOARD_VIEW.nameHpGap` | 9 | px; 名前の基準線から HP の帯の上辺までの間 |
| `BOARD_VIEW.seatSize` | 10 | px; 席の番号 |
| `BOARD_VIEW.markSize` | 10 | px; 属性と性質の印 |
| `BOARD_VIEW.countSize` | 11 | px; 相手の数 |
| `BOARD_VIEW.sideSize` | 11 | px; 敵・味方の見出し |
| `BOARD_VIEW.hpBarHeight` | 5 | px; HP の帯の高さ |
| `BOARD_VIEW.hpBarBottom` | 3 | px; HP の帯とマスの下辺の間 |
| `BOARD_VIEW.hpBarPad` | 18 | px; HP の帯の左右に空ける幅 |
| `BOARD_VIEW.hpLowRatio` | 0.3 | 倍; HP の帯が赤になる割合 |
| `BOARD_VIEW.selectedRing` | 3 | px; 選んだ駒の輪の太さ |
| `BOARD_VIEW.selectedGap` | 4 | px; 駒と選んだ輪の間 |
| `BOARD_VIEW.arrowWidth` | 3 | px; 届く範囲の矢印の太さ |
| `BOARD_VIEW.arrowHead` | 12 | px; 矢印の先の大きさ |
| `BOARD_VIEW.arrowGap` | 7 | px; 矢印と駒の間 |
| `BOARD_VIEW.dimAlpha` | 0.32 | 倍; 届かない駒の薄さ |
| `BOARD_VIEW.airAlpha` | 0.8 | 倍; 近接が飛ぶ敵に届かないときの薄さ |
| `BOARD_VIEW.airMarkScale` | 1.4 | 倍; 駒の半径に対する「×」の大きさ |
| `BOARD_VIEW.airMarkWidth` | 4 | px; 「×」の線の太さ |
| `BOARD_VIEW.emptyDash` | 5 | px; 空いた席の点線の刻み |

`BOARD_VIEW` の色（盤面・マス・駒・HP・矢印・印）も同じ表にあり、すべて仮。

`BATTLE_BACKDROPS` in `src/data/view.ts`。すべて仮。背景の画像を読み終える前と読めないときに描く、代わりの色。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `BATTLE_BACKDROPS.yard.shape` | `wall` | 訓練場の奥（石の闘技場の壁） |
| `BATTLE_BACKDROPS.forest.shape` | `forest` | 森の奥（木） |
| `BATTLE_BACKDROPS.highland.shape` | `highland` | 風の高原の奥（雲と崖） |
| `BATTLE_BACKDROPS.crypt.shape` | `crypt` | 地下墓所の奥（木と墓石） |
| `BATTLE_BACKDROPS.storm.shape` | `storm` | 嵐の荒野の奥（稲光） |
| `BATTLE_BACKDROPS.cave.shape` | `cave` | 洞窟の奥（岩と地底湖） |
| `BATTLE_BACKDROPS.<id>.skyTop`・`skyMid`・`ground` | 色 | 空と地面の縦のグラデーション |
| `BATTLE_BACKDROPS.<id>.far`・`farOpacity` | 色・倍 | 奥のシルエットの色と薄さ |
| `BATTLE_BACKDROPS.<id>.fog`・`fogOpacity` | 色・倍 | 地面の境目の霧 |
| `BATTLE_BACKDROPS.<id>.light`・`lightOpacity` | 色・倍 | 下からの灯りの色と強さ |
| `BATTLE_BACKDROPS.<id>.detail`・`detailOpacity` | 色・倍 | 雲・稲光・地底湖の色と強さ |

戦場の割り当ては `BATTLE_MATCH_BACKDROPS`・`BATTLE_LEAGUE_BACKDROPS`・`BATTLE_ENCOUNTER_BACKDROPS` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `BATTLE_MATCH_BACKDROPS.yard`・`healers` | `yard` | 訓練場の試合 |
| `BATTLE_MATCH_BACKDROPS.sky`・`gale` | `highland` | 高原の試合 |
| `BATTLE_MATCH_BACKDROPS.swarm`・`horde`・`wall` | `forest` | 森の試合 |
| `BATTLE_MATCH_BACKDROPS.crypt`・`cryptDeep` | `crypt` | 墓所の試合 |
| `BATTLE_MATCH_BACKDROPS.stormDeep` | `storm` | 嵐の試合 |
| `BATTLE_MATCH_BACKDROPS.mixedDeep`・`last`・`wornDown`・`wingWall`・`flood` | `cave` | 洞窟の試合 |
| `BATTLE_LEAGUE_BACKDROPS.novice` | `yard` | 見習いリーグの既定 |
| `BATTLE_LEAGUE_BACKDROPS.horde` | `forest` | 群れのリーグの既定 |
| `BATTLE_LEAGUE_BACKDROPS.crypt` | `crypt` | 墓所のリーグの既定 |
| `BATTLE_LEAGUE_BACKDROPS.deep` | `cave` | 深部のリーグの既定 |
| `BATTLE_ENCOUNTER_BACKDROPS.field`・`guard` | `yard` | 1戦の訓練場の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.sky`・`gale` | `highland` | 1戦の高原の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.pack`・`mixed` | `forest` | 1戦の森の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.crypt` | `crypt` | 1戦の墓所の遭遇 |
| `BATTLE_ENCOUNTER_BACKDROPS.brute`・`ambush` | `cave` | 1戦の洞窟の遭遇 |

属性の色は `ELEMENT_VIEW.colors` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `ELEMENT_VIEW.colors.fire` | `#ff8a5a` | 火の印・弾・技の名前・早見表の色 |
| `ELEMENT_VIEW.colors.water` | `#5ec8e6` | 水の色 |
| `ELEMENT_VIEW.colors.wind` | `#7ee0a8` | 風の色 |
| `ELEMENT_VIEW.colors.earth` | `#d8b36a` | 土の色 |
| `ELEMENT_VIEW.colors.light` | `#ffe27a` | 光の色 |
| `ELEMENT_VIEW.colors.dark` | `#b58cff` | 闇の色 |

エフェクトの低い解像度の層とドットの字形は `PIXEL_FX_VIEW` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `PIXEL_FX_VIEW.lowResDivisor` | 4 | 倍; エフェクトの層の解像度を画面の何分の1にするか |
| `PIXEL_FX_VIEW.glyphGap` | 1 | ドット; 字形どうしの間隔 |
| `PIXEL_FX_VIEW.outlineDots` | 1 | ドット; 字形の暗い縁取りの太さ |
| `PIXEL_FX_VIEW.wordScales.tag`・`mark`・`interrupt`・`push` | 2・3・4・2 | px; ラテン文字の短い語をドットで描くときの1ドットの大きさ |
| `PIXEL_FX_VIEW.ink` | `#160f12` | 字形・火花・弾の暗い縁と影 |
| `PIXEL_FX_VIEW.damage` | `#f6e3b4` | ふつうのダメージと回復の数字の色 |
| `PIXEL_FX_VIEW.crit` | `#ffd25a` | 会心の数字の色 |
| `PIXEL_FX_VIEW.weak` | `#9aa7b3` | いまひとつの数字の色 |
| `PIXEL_FX_VIEW.ranged` | `#d6e2ee` | 遠距離の弾と線の色 |
| `PIXEL_FX_VIEW.magic` | `#b58cff` | 属性の無い魔法の弾の色 |
| `PIXEL_FX_VIEW.heal` | `#7ee08a` | 回復の線の色 |
| `PIXEL_FX_VIEW.slash` | `#fff2cf` | 斬撃の線の色 |
| `PIXEL_FX_VIEW.cast` | `#ff9f43` | 詠唱の線の色 |
| `PIXEL_FX_VIEW.charge` | `#ff8a5a` | 溜めの線の色 |
| `PIXEL_FX_VIEW.taunt` | `#ff9a8a` | 挑発の線の色 |
| `PIXEL_FX_VIEW.spark` | `#7ae08a` | 当たりの星の既定の色 |
| `PIXEL_FX_VIEW.core` | `#fffbe8` | 火花と弾のいちばん明るい段の色 |
| `PIXEL_FX_VIEW.lightMix` | 0.45 | 倍; 明るい段を core へ寄せる割合 |
| `PIXEL_FX_VIEW.darkMix` | 0.5 | 倍; 暗い段を ink へ寄せる割合 |
