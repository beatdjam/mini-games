# 8. ARCADE の潜行

係数はどれも `MODE_TUNE.arcade` in src/data/progress.ts にある。

## 流れ

- **目標**: 1回の潜行で、D1〜D8 の8セクターを1深度ずつ回り、次の D9 のボスエリア（8つのボス部屋）と TITAN を倒すとクリア。1回 45分前後を目安にする
  - セクターの数は `sectorsBeforeBossArea`（8）。ボスエリアは 0始まりの tier 8
- **出発**: いつも D1（tier 0）。`save.startTier` は見ない（`startRun` in src/flow/run.ts）
  - 出発の前に、前の潜行の進み具合をまっさらにする（下の「終わったとき」と同じ）
- **ルート**: 潜るたびに8セクターの順番が混ざる（`newRoute`）
- **各深度のボス**: そのセクターのボス部屋の割り当てのボスに固定する（`arcadeBossOf` in src/core/bossArea.ts、`ensureBuilding` in src/flow/run.ts）。8セクターと8体のボスは1対1
- **ボスのあと**: どの深度でも、前進のゲートと強化ターミナルを出す。帰還のゲートは、ボスエリアの広間も含めて出さない（`putBossGates` in src/flow/bossGates.ts、`startStage` in src/flow/run.ts）
  - 途中でやめるのは、一時停止の「中断」と「放棄」だけ
  - 倒したときの案内は「撃破」だけ（`boss.arcadeNext`）
- **ターミナルの振り先**: 回復キットは出さない（`hiddenUpgrades`）
  - 潜行が終わるとレベルが消えるので、キット1個をレベル1枠で買うだけになるため
- **ボスエリア**: 出発のときに D9 に置き、ボス部屋は全部未撃破にする（`settleArcadeBossArea` in src/core/progress.ts）
- **クリア**: TITAN を倒すと、その場で潜行を終えて結果の画面を出す（`endRun('clear')`）。結果の札は `CLEARED`（`RUN_END` in src/core/rules.ts）

## 強さ

| 名前 | 値 | 意味 |
|---|---|---|
| `depthScale` | 2.5 | 1深度が、敵・ドロップの式で何深度ぶんに当たるか（ENDLESS は 2） |
| `bitScale` | 1.7 | 拾ったビットの倍率（ENDLESS と同じ） |
| `bossHp.sector` | 1.5 | 各セクターのボス（D1〜8）の体力の倍率 |
| `bossHp.room` | 0.6 | ボスエリアの部屋のボスの体力の倍率（ENDLESS は 0.2） |
| `bossHp.titan` | 2 | TITAN の体力の倍率 |

- 体力の倍率は `bossHpMul` in src/actors/bosses/common.ts が掛ける。体力だけで、落とすビットは変えない
- `bossHp.sector` を上げてあるのは、ボスのたびにターミナルでレベルを買うので、ENDLESS と同じ体力では次のボスがすぐ倒れるため
- `bossHp.room` と `bossHp.titan` を ENDLESS より上げてあるのは、ENDLESS の値が D25 の火力を見込んだもので、ARCADE では D8 のボスより柔らかくなるため
- sim の climber（シード1〜8）で決めた。今の値で、部屋は1室 7〜52秒、TITAN はクリアした回で 54〜78秒、クリアは8本中3本
- チップが1枚で2回ぶん効くのは ENDLESS と同じ（`DEPTH_SCALE`）

## 終わったとき

- 死亡・放棄・クリアのどれでも、潜行の進み具合をまっさらに戻す（`resetArcadeProgress` in src/core/progress.ts）
  - 戻す: `bits`・`up`（レベル）・`loadout`（基本武器）・`stash`・`shortcut`・`startTier`・`peak`・`records.bossArea`・`suspend`
  - 残す: `unlocked`（武器の解放）・`bossSeen`・`bossKills`・`runs`・`best`・`settings` と、`records` のほかの記録
- 帰還が無いので、ENDLESS の `fallBackToMilestone` と `storeWeapons` は通らない
- 結果の画面に、ビット・持ち帰った武器の行は出さない（`RUN_RESULT_ROWS` in src/screens/result.ts）

## コンティニュー

- **出る所**: 死んだときだけ、結果の画面に「コンティニュー」を出す（`#btnContinue`、`endRun` in src/flow/run.ts、`continueRun` in src/flow/suspend.ts）。放棄・クリア・ボス練習では出さない
- **戻る所**: 死んだ階の頭（その階に入ったときのチェックポイント。そのあと強化ターミナルでレベルを買っていれば、最後に買ったとき）。ボスエリアの部屋も1つの階なので、死んだ部屋の頭から。倒した部屋は倒したまま
- **戻す値**: 死んだときに、チェックポイントの中身と、`resetArcadeProgress` が消す値を `save.continueFrom` に取っておき、押したときに戻す（`saveContinueFrom` in src/flow/checkpoint.ts、`restoreContinue` in src/core/progress.ts）
  - 戻すのは `bits`・`up`・`loadout`・`stash`・`shortcut`・`startTier`・`peak`・`records.bossArea`
  - `continueFrom` を消すのは、次の潜行の出発・拠点へ戻る・クリア・放棄
- **時間**: 死ぬまでにかかった時間から続ける
- **回数**: 制限しない。`RunState.continues` が、押すたびに1増える
- **建物**: `setBuilding(null)` してから `resumeRun()` で再開する。死んだ建物が残っていると作り直されないため

## 時間と記録

- **時間**: `RunState.time` が、遊んでいる間だけ毎フレーム増える（`updatePlayer` in src/flow/update.ts）。一時停止の間と中断していた間は数えず、再開するとチェックポイントの値から続く
- **記録**: クリアすると `records.cleared` を真にし、速ければ記録を更新する（`recordBestTime` in src/core/progress.ts）
  - コンティニューなし: `records.bestTime`（秒）
  - コンティニューあり: `records.bestTimeContinued` と、そのときの回数 `records.bestTimeContinuedCount`
- **結果の画面**: かかった時間と、コンティニュー回数（0回なら出さない）を出す。記録を更新したら「新記録」（コンティニューありなら「新記録（コンティニューあり）」）を出す

## 拠点

`renderBase` in src/screens/base.ts が、ENDLESS だけの欄を隠し、記録を出す。

- **出撃**: 出撃地点の選び方（`#tiersHead`・`#tiers`・`#depthPath`）を隠す。出撃の下の一行は D1 から出ることを出す
- **倉庫**: `#stash` と `#stashHead` を隠す
- **レベル**: 強化のタブを隠す。最後に開いたタブが `up` か `records` なら出撃を開く
- **記録**: `#levelCard` を RECORD のカードにする。押しても開かない
  - ノーコンティニューのいちばん速い時間（まだなら「未クリア」）、コンティニューありのいちばん速い時間とその回数、最高到達を出す
  - 何の時間かが先に読めるように、ラベル「ノーコンティニュー」を時間の上に置く
- **武器の解放**: 解放していない武器のカードは値段を出さず、押しても買えない（「潜行で拾うと解放」）
  - 潜行で武器を拾うと、その種類を解放する（`unlockFoundWeapon` in src/core/progress.ts。初めてのときだけトースト）。ENDLESS はビットで買う
