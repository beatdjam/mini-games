# 9. ENDLESS の記録・周回・縛り

TITAN を倒したあとも遊び続けられるように、周を重ねる・縛りを付けて挑む・その記録を残す、の3つがある。数値は仮で、sim と遊んだ感想で合わせる。

## 記録

- **形**: 「周と縛りの組」ごとに1行（`EndlessRecord` in src/data/types.ts、`records.endless`）。ふつうの周は「周・縛りなし」、挑戦は「強さ・縛り」の行になる
- **行の鍵**: 周（`save.loop`、1始まり。挑戦中は `challenge.strength`）と、縛り（`restrictionKey` in src/core/progress.ts）
  - 縛りの鍵は、縛りなしが `'none'`、「武器1種だけ」が `weapon:<武器の id>`（例 `weapon:shotgun`）、ほかはその id
  - 今の行は `currentEndlessRecord` が返す（無ければ作る）
- **1行に持つもの**

| 名前 | 意味 |
|---|---|
| `best` | その行で着いたいちばん深い所（`save.best` と同じ単位: `stage + 1`） |
| `sec` | 潜行の時間の合計（秒）。拠点にいた時間は入れない |
| `titanSec` | TITAN を初めて倒したときの、`sec` ＋ その潜行の `run.time`（秒）。まだなら `null`。上書きしない |
| `kills` | 撃破数の合計 |
| `dives` | 終わった潜行の数（帰還・倒れた・放棄のどれでも1つ） |
| `deaths` | 倒れた潜行の数（放棄は入れない） |
| `partial` | 記録を入れる前から遊んでいたセーブの行なら `true` |
| `titan` | その行で TITAN を倒したか（`partial` の行でも `true` になる） |

- **書き足す所**: どちらも ENDLESS だけ。ARCADE の潜行では書かず、`resetArcadeProgress` も行を消さない
  - 潜行が終わったとき（`endRun`。ボス練習は除く）: `recordEndlessRun` が `sec`・`kills`・`dives`・`deaths`・`best` を更新する
  - TITAN を倒したとき（`bossDown` in src/actors/bosses/common.ts）: `recordEndlessTitan` が `titan` を真にし、`titanSec` を入れる（`null` で `partial` でないときだけ）
- **古いセーブ**（`loadSaveFrom` in src/core/save.ts）
  - 入れ物が無ければ、周 1・`'none'` の行を1つ作る。遊んだことのあるセーブ（`runs > 0`）なら `partial: true` で、`best` は今の `save.best`、ほかは 0
  - `titan` の無い行は、周 1 なら `records.cleared`、それ以外は `false` で埋める
- **見せ方**: 拠点の「記録」のカード（`data-go="records"`）から開くページ（`endlessRecordsHTML` in src/screens/base.ts）
  - 周の番号の小さい順に、周と縛り・最深・TITAN まで・撃破数・潜った回数・倒れた回数を並べる。まだの所は「—」
  - 周と縛りの表示は「1周目・縛りなし」（英語は `Loop 1 · No restriction`）。武器の挑戦は「武器1種だけ（{武器名}）」と書く
  - `partial` の行の下に「時間・撃破数・回数は、記録を始めてから数える」と出す

## 周回

- **何のため**: TITAN を倒したあと、レベル・武器・ビット・記録はそのままで、D1 から遊び直せるようにする。2周目からは D1 から今の強さに合う手ごたえで始まり、D25 でまた TITAN に挑む
- **周の番号**: `SaveData.loop`（1始まり）

### 周の強さ

深度 `tier`（0始まり）が、敵・ドロップ・ビットの式で何深度ぶんに当たるかを、`scaledDepth` in src/core/rules.ts が返す。`progressOf`・`supplyRarity`・`readinessScore` がこれを使う（ボスの体力も `progressOf` を通して付いてくる）。

- **ARCADE**: `tier * depthScale()`
- **ENDLESS**: 周 `L` は、挑戦中は `challenge.strength`、そうでなければ `save.loop`（`strengthLoop`）。`LOOP_TUNE.cap` で頭打ちにする
  - ボスエリアの深度を `END = BOSS_AREA_START_TIER` として、始めと終わりの値を決める
    - 1周目: `start = 0`、`end = END * depthScale()`
    - 2周目から: `start = LOOP_TUNE.start + LOOP_TUNE.shift * (L - 2)`、`end = LOOP_TUNE.end + LOOP_TUNE.shift * (L - 2)`
  - `tier <= END`: `start + (end - start) * tier / END`（1周目は `tier * 2`）
  - `tier > END`: `end + (tier - END) * depthScale() * LOOP_TUNE.pastEnd`
    - TITAN の先の伸びを半分（1深度で体力が約1.25倍）にするのは、全部の伸びのままだと、1周目の D26 が抜けられない壁になるため

`LOOP_TUNE` in src/data/progress.ts:

| 名前 | 値 | 意味 |
|---|---|---|
| `start` | 38 | 2周目の D1 の強さ（1周目の D20 と同じ） |
| `end` | 58 | 2周目の D25 の強さ（`pastEnd` が無いときの、1周目の D30 と同じ） |
| `pastEnd` | 0.5 | ボスエリアより深い所の、1深度ぶんの伸びの割合 |
| `shift` | 10 | 周ごとに奥へずらす量（5深度ぶん） |
| `cap` | 5 | 6周目からは5周目と同じ強さ |
| `bonus` | 0.1 | クリアした周1つごとのボーナス |

### 出撃の補給の回数

- `supplyPicks` in src/core/rules.ts が決め、拠点の出撃地点の表示も同じ数を使う
  - ARCADE: 飛ばした深度の数
  - ENDLESS: `round(scaledDepth(tier) / depthScale())`（同じ強さの1周目の深度の数）。1周目の D25 までは飛ばした深度の数と同じで、2周目の D1 は19回
- 2周目から D1 でも補給を出すのは、チップ0枚では1周目の D20 相当の敵を倒せないため
- 出撃地点の目安（`readinessScore`）が数えるのは、このうち先頭4回までで、それより深い所は頭打ちになる。ゲームは全部渡す（`pickStartChips` in src/flow/run.ts）

### 周のボーナス

- クリアした周 `n` だけ、潜り始めの最大HPと与ダメージの倍率に `LOOP_TUNE.bonus * n` を足す（`loopsCleared` in src/core/rules.ts。周の番号が `LOOP_TUNE.cap` 以下で、縛り `'none'` の行だけ数える）
- 倍率は `1 + 周のボーナス + 縛りのボーナス`（足し算）。`startMaxHp`・`startDmgMul` が掛けるので、プレイヤーの作成と出撃地点の目安の両方に効く。最大HP は掛けてから丸める

### 次の周へ

- **出る所**: 拠点の `#btnNextLoop`。ENDLESS で、今の周をクリアしていて、中断中の潜行も挑戦も無いときだけ（`nextLoopShown` in src/screens/base.ts）
- **操作**: 1回押すと見出しが「もう一度押すと {n}周目へ」に変わり、2回目で `startNextLoop` in src/core/progress.ts を呼んで保存する。ほかを押すか拠点を描き直すと元に戻る
- **戻すもの**: `loop` を1増やし、`shortcut`・`startTier`・`records.bossArea`・`suspend` を `defaultSave()` の値に戻す。ほかは全部残す
- **モードの札**（`#modeTag`）: 2周目から「ENDLESS · {n}周目」（英語は `ENDLESS · LOOP {n}`）

## 縛り

- **何のため**: 周をクリアしたあと、縛りを1つ付けて D1 から挑めるようにする。強さはクリアした周から選ぶ。縛りと強さの組をクリアするたびに、永続のボーナスがもらえる

### 縛りの種類

`RESTRICTIONS` in src/data/progress.ts。ボーナスは、強さ `L` でクリアしたときに「値 × L」が入る。`ready` が偽の縛りは、選ぶ画面に出さない（今は全部真）。

| id | 名前 | ボーナス | 効き目 |
|---|---|---|---|
| `weapon` | 武器1種だけ | その武器の与ダメ 0.04（`weaponDmg`） | 装備も拾う武器も、選んだ1種だけ |
| `kit` | 回復を絞る | 最大HP 0.02 | 回復キットは、出撃時とボスの報酬だけ |
| `pick` | チップを選べない | 拾うビット 0.03 | チップの候補が1枚だけ |
| `hurt` | 被ダメージ2倍 | 与ダメ 0.03・最大HP 0.03 | 受けるダメージに `RESTRICTION_TUNE.hurtMul`（2）を掛ける |
| `fail` | 倒れたら失敗 | 与ダメ 0.05・最大HP 0.05 | 倒れるか放棄すると挑戦が終わる |

- **`weapon`**
  - 拾った武器を失って1つ目の枠が空いたら、選んだ種類の基本武器が入る（ふだんはハンドガン）
  - 出撃装備は、選んだ種類の基本武器1本で始まる。拠点では、ほかの種類を押せない見た目にし、`equipWeapon` もほかの種類は付けない
  - 潜行中は `pickDrop` in src/core/rules.ts がその種類だけを返す。乱数は同じように振る
- **`kit`**
  - 出撃時は `TUNE.kitStart` だけ（レベルの `up.kit` は足さない）。強化ターミナルに回復キットのレベルを並べない
  - 撃破のドロップ・部屋の制圧の報酬・補給後のロックダウンの報酬では、回復キットを出さない
  - 吸収コードと、広間に戻ったときの全回復は変わらない
- **`pick`**: どの経路のチップでも同じ（`openPerk` in src/screens/perk.ts）
- **`fail`**: `endRun` in src/flow/run.ts が、挑戦の行に記録してから `endChallenge` を呼ぶ。節目への戻りは通らない。結果の画面に「挑戦は失敗。本線の周に戻った」を出す。帰還なら挑戦は続く

### 始める・やめる

どれも src/core/progress.ts。

- **始められる条件**（`canStartChallenge`）: ENDLESS で、挑戦中でなく、中断中の潜行が無く、クリアした周がある
- **選べる強さ**（`challengeStrengthMax`）: 1 から、縛りなしでクリアしたいちばん大きい周まで（`LOOP_TUNE.cap` で頭打ち）
- **始める**（`startChallenge`）
  - 本線の `shortcut`・`startTier`・`records.bossArea`・`suspend`・`loadout` を `challenge.main` に写す
  - `loadout` 以外を `defaultSave()` の値に戻す。`weapon` の挑戦では、武器の id を `challenge.weapon` に残し、出撃装備をその基本武器だけにする
  - `weapon` の挑戦で選べるのは、解放済みの武器だけ（ハンドガンは常に選べる）
- **やめる**（`endChallenge`）: 中断中の潜行が無いときだけ
  - 本線の `shortcut`・`startTier`・`records.bossArea`・`suspend` を戻す
  - `weapon` の挑戦では、持ち帰った武器を倉庫へ入れてから（一杯なら安いものから売る）、出撃装備も本線のものに戻す。ほかの挑戦では、出撃装備は今のまま

### 縛りのボーナス

- `restrictionBonus` in src/core/rules.ts が、縛りが `'none'` でなく `titan` が真で、周が `LOOP_TUNE.cap` 以下の行の「値 × 周」を足す。挑戦中かどうかに関係なく効く。ARCADE では効かない
- 与ダメと最大HP: 潜り始めの倍率に足す（上の「周のボーナス」）
- 拾うビット: `collectBit` in src/flow/update.ts が `1 + ボーナス` を掛ける
- 武器ごとの与ダメ: `shotDamage` in src/actors/weapons.ts が `1 + その武器のボーナス` を掛ける。全体の与ダメには入れない

### 拠点の画面

- **挑戦のボタン**（`#btnChallenge`、`renderChallenge` in src/screens/base.ts）: 「次の周へ」と「記録」の間に置く
  - 始められるとき: 「縛りで挑む」。押すと選ぶ画面を開く
  - 挑戦中: 「挑戦をやめる」。1回目で「もう一度押すと本線に戻る」に変わり、2回目でやめる。中断中の潜行があるときは押せず、「中断中の潜行があるとやめられない」と出す
  - それ以外は隠す
- **選ぶ画面**（`#dlgChallenge`、src/screens/challenge.ts）: 縛り（名前・説明・ボーナス）と強さを選ぶ。「武器1種だけ」を選ぶと、解放済みの武器も選ぶ
  - 「挑む」で始めて保存する。「閉じる」と Esc は何もせず閉じる
- **モードの札**: 「ENDLESS · 縛り: {縛り}（{L}周目の強さ）」。`weapon` の挑戦は、縛りの名前に武器名も入る
- **実績の表**（記録のページ。`restrictionRecordsHTML`）: 記録の表の下に「縛りの実績」を出す
  - 縦に `RESTRICTIONS` の全部、横に強さ 1〜`LOOP_TUNE.cap`。クリアした組は「✓」、まだなら「—」
  - いちばん右に、その縛りでもらったボーナスの合計
  - 「武器1種だけ」は、武器ごと（`WEAPON_ORDER` の5種）の行に分ける
