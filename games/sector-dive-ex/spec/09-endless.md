# 9. ENDLESS の記録・周回・縛り

## ENDLESS の記録

- **何のため**: ENDLESS で TITAN を倒したあとも遊び続けられるよう、記録を「周と縛りの組ごとに1行」で持つ。周は「ENDLESS の周回」、縛りは「ENDLESS の縛り」で、ふつうの周は「周・縛りなし」の行、挑戦は「強さ・縛り」の行になる
- **行の鍵**: 周（`save.loop`、1始まりの数。挑戦中は `challenge.strength`）と縛り（文字列。縛りなしは `'none'`、挑戦中は `challenge.restriction`）。今の行は `currentEndlessRecord` in src/core/progress.ts がその組で返す（無ければ作る）
- **1行に持つもの**（`EndlessRecord` in src/data/types.ts、`records.endless`）
  - `best`: その行で着いたいちばん深い所（`save.best` と同じ単位: `stage + 1`）
  - `sec`: その行の潜行の時間の合計（秒）。潜行が終わるたびに `run.time` を足す。拠点にいた時間は入れない
  - `titanSec`: その行で TITAN を初めて倒したときの、`sec` ＋ その潜行の `run.time`（秒）。まだなら `null`。一度入ったら上書きしない
  - `kills`: その行の撃破数の合計（潜行が終わるたびに `run.kills` を足す）
  - `dives`: 終わった潜行の数（帰還・倒れた・放棄のどれでも1つ）
  - `deaths`: 倒れた潜行の数（`RunEnd` が `'dead'` のときだけ。放棄は入れない）
  - `partial`: 記録を入れる前から遊んでいたセーブの行なら `true`
  - `titan`: その行で TITAN を倒したか（周をクリアしたか。`partial` の行でも `true` になる）
- **書き足す所**
  - `endRun`（ENDLESS で、ボス練習でないとき）: `recordEndlessRun` が `sec`・`kills`・`dives`・`deaths`・`best` を更新する
  - ENDLESS で TITAN を倒したとき（`bossDown` in src/actors/bosses/common.ts の ARCADE でない分岐）: `recordEndlessTitan` が `titan` を `true` にし、`titanSec` を入れる（`null` で `partial` でないときだけ）
- **古いセーブ**: セーブの版は上げない。`loadSaveFrom` in src/core/save.ts で入れ物が無ければ、周 1・`'none'` の行を1つ作る。保存されていたセーブ（`raw` がある）で `runs > 0` なら、その行は `partial: true`、`best` は今の `save.best`、ほかは 0（`titanSec` は `null`）。まっさらなセーブは `partial: false` の行を1つ持つ。`partial` の行は TITAN までの時間を入れない。`loop` の無い古いセーブは `loop: 1` にし、`titan` の無い行は周 1 なら `records.cleared`、それ以外は `false` で埋める
- **見せ方**: ENDLESS の拠点だけ。`#sideCards` の「記録」のカード（`data-go="records"`）と `.tabs` の「記録」から、ペイン `data-pane="records"` を開く（ARCADE ではカードもタブも隠す。新しい見た目の拠点は、レベルと同じくタブを出さず、ホームのカードから開く）。行は周の番号の小さい順に並べる。行ごとに「周と縛り」「最深」「TITAN まで」「撃破数」「潜った回数」「倒れた回数」を並べる。周と縛りの表示は「1周目・縛りなし」（英語は `Loop 1 · No restriction`）。最深は `stageLabel(best - 1)`（0 なら「—」）、TITAN までは `clockText`（`null` なら「—」）。`partial` の行には、行の下に「時間・撃破数・回数は、記録を始めてから数えています」と出す
- ARCADE の記録（`records.bestTime` と `save.best`）は今までどおりで、ARCADE の潜行では行を書き足さない。`resetArcadeProgress` も行を消さない

## ENDLESS の周回

- **何のため**: ENDLESS で TITAN を倒したあと、レベル・武器・ビット・記録はそのままで、出撃地点とボスエリアをはじめに戻して D1 から遊び直せるようにする。2周目からは D1 から今の強さに合う手ごたえで始まり、D25 でまた TITAN に挑む
- **周の番号**: `SaveData.loop`（1始まり）。`defaultSave` は 1、古いセーブは読み込みで 1 にそろえる（`loadSaveFrom` in src/core/save.ts。セーブの版は上げない）
- **周の強さ（ENDLESS だけ）**: 深度 `tier`（0始まり）が、敵・ドロップ・ビットの式で何深度ぶんに当たるかを `scaledDepth` in src/core/rules.ts が返す。`progressOf` の深度の部分、`supplyRarity`、`readinessScore` がこれを使う（チップの効く回数は変えない。ボスの体力も `progressOf` を通して付いてくる）
  - ARCADE: `tier * depthScale()`
  - ENDLESS: 周（挑戦中は `challenge.strength`、そうでなければ `save.loop`。`strengthLoop` in src/core/rules.ts）を `L = min(周, LOOP_TUNE.cap)`、ボスエリアの深度を `END = BOSS_AREA_START_TIER`（24）とし、1周目は `start = 0`・`end = END * depthScale()`（48）、2周目からは `start(L) = LOOP_TUNE.start + LOOP_TUNE.shift * (L - 2)`、`end(L) = LOOP_TUNE.end + LOOP_TUNE.shift * (L - 2)` として
    - `tier <= END`: `start(L) + (end(L) - start(L)) * tier / END`（1周目は `tier * 2` のまま）
    - `tier > END`: `end(L) + (tier - END) * depthScale() * LOOP_TUNE.pastEnd`。TITAN の先はどの周も伸びが半分（1深度で体力が約1.25倍）。全部の伸びのままだと、1周目の D26（ふつうの敵は D24 の次で2深度ぶん伸びる）が、ロックダウンの部屋を抜けられない壁だった（遊んだ感想、2026-11-07）
  - **出撃の補給の回数**（`supplyPicks` in src/core/rules.ts）: ARCADE は飛ばした深度の数のまま。ENDLESS は `round(scaledDepth(tier) / depthScale())`（同じ強さの1周目の深度の数）。1周目の D25 までは飛ばした深度の数と同じ。2周目の D1 は19回ぶんの補給をもらって出る（前は0回で、チップ0枚のまま1周目の D20 相当の敵と戦うことになり、遊んで1体も倒せなかった。2026-11-07）。出撃地点の目安（`readinessScore` の `supplyGain`）が数えるのはこのうち先頭4回（D5 ぶん）までで、それより深い所は頭打ちになる。ゲームが渡す補給（`pickStartChips` in src/flow/run.ts）は今までどおり全部で、拠点の出撃地点の表示も同じ数を使う
  - `LOOP_TUNE` in src/data/progress.ts（仮の値。sim と遊んだ感想で合わせる）: `start: 38`（2周目の D1 = 1周目の D20）、`end: 58`（2周目の D25。`pastEnd` の前の1周目の D30 の値）、`pastEnd: 0.5`、`shift: 10`（周ごとに5深度ぶん奥へ）、`cap: 5`（6周目からは5周目と同じ強さ）、`bonus: 0.1`（下のボーナス）
- **周のボーナス（ENDLESS だけ）**: クリアした周 `n`（縛り `'none'` の行で `titan: true` のもの。周の番号が `LOOP_TUNE.cap` 以下の行だけ数える）だけ、潜り始めの最大HPと与ダメージの倍率に `1 + LOOP_TUNE.bonus * n` を掛ける。`startMaxHp`・`startDmgMul` in src/core/rules.ts が掛けるので、プレイヤーの作成（src/actors/player.ts）と出撃地点の目安（`readinessScore`）の両方に効く。`startMaxHp` は掛けてから丸める。ARCADE では掛けない
- **次の周へ（ENDLESS の拠点）**: ENDLESS で今の周をクリアしていて（上の `titan`）、中断中の潜行が無い（`save.suspend` が `null`）ときに、`#sideCards` の記録のカードの前に `pagecard` のボタン `#btnNextLoop` を出す。見出しは「次の周へ」、小さい字で「{n}周目へ。出撃地点とボスエリアがはじめに戻る」（n は次の周）。1回押すと見出しが「もう一度押すと {n}周目へ」に変わり、ほかを押すか拠点を描き直すと元に戻る（強化ターミナルの「全部売る」と同じ）。2回目で `startNextLoop` in src/core/progress.ts を呼んで保存し、拠点を描き直す
  - `startNextLoop` が戻すもの: `save.loop += 1`、`save.shortcut`・`save.startTier`・`save.records.bossArea`・`save.suspend` を `defaultSave()` の値に戻す（`resetArcadeProgress` と同じやり方）
  - 残すもの: `bits`・`up`（レベル）・`loadout`・`stash`・`peak`・`unlocked`・`best`・`runs`・`bossKills`・`bossSeen`・`records.cleared`・`records.endless`・`settings`。新しい周の記録の行は、`currentEndlessRecord` が初めて呼ばれたときに作る
  - モードの札（`#modeTag`）: ENDLESS で `save.loop >= 2` なら「ENDLESS · {n}周目」（英語は `ENDLESS · LOOP {n}`）。1周目は「ENDLESS」

## ENDLESS の縛り

- **何のため**: 周をクリアしたあと、縛りを1つ付けて D1 から挑めるようにする。強さはもうクリアした周から選ぶ。挑戦のあいだ本線の周の進み具合（出撃地点・ボスエリア・中断・出撃装備）は取っておき、やめると元に戻る。縛りと強さの組をクリアするたびに、永続のボーナスがもらえる
- **データ**（`RESTRICTIONS` in src/data/progress.ts。仮の値。sim と遊んだ感想で合わせる）: `{ id, dmg?, hp?, bits?, weaponDmg?, ready, name }`（`Restriction` in src/data/types.ts）。`dmg`・`hp`・`bits`・`weaponDmg` は強さ L でクリアしたときの1回ぶん（値 × L）、`ready` が偽の縛りは選ぶ画面に出さない
  - `weapon`（武器1種だけ）: その武器の与ダメ 0.04（`weaponDmg`）。`ready: true`
  - `kit`（回復を絞る）: 最大HP 0.02。`ready: true`
  - `pick`（チップを選べない）: 拾うビット 0.03。`ready: true`
  - `hurt`（被ダメージ2倍）: 与ダメ 0.03 と 最大HP 0.03。`ready: true`
  - `fail`（倒れたら失敗）: 与ダメ 0.05 と 最大HP 0.05（最後の砦なので一番厚い）。`ready: true`
  - 被ダメージの倍率は `RESTRICTION_TUNE.hurtMul`（2）
- **始める・やめる**（`core/progress.ts`）
  - `challengeStrengthMax()`: 縛り `'none'` で `titan: true` の行のいちばん大きい周と `LOOP_TUNE.cap` の小さいほう（クリアした周が無ければ 0）
  - `canStartChallenge()`: ENDLESS で、挑戦中でなく、`save.suspend` が `null` で、`challengeStrengthMax() >= 1`
  - `startChallenge(restriction, strength, weapon?)`: `canStartChallenge()` が真で、`strength` が 1〜`challengeStrengthMax()` の整数、縛りが `ready` のときだけ始める。本線の `shortcut`・`startTier`・`records.bossArea`・`suspend`・`loadout` を `challenge.main` に写してから、`defaultSave()` の値に戻す（`startNextLoop` と同じやり方）。`weapon` の縛りでは、`weapon` が `WEAPON_ORDER` にあって解放済み（`save.unlocked[id]`、ピストルは常に）のときだけ始まり、`challenge.weapon` にその id を残し、出撃装備を `[basicW(weapon), null]` にする。`loop`・`bits`・`up`・`stash`・`peak`・`unlocked`・記録・設定は変えない
  - `endChallenge()`: 挑戦中で `save.suspend` が `null` のときだけ。`weapon` の縛りでは、今の出撃装備のうち基本武器でないもの（挑戦で拾って持ち帰った武器）を `storeWeapons(challenge.main.loadout, それら)` で倉庫へ入れて（倉庫が一杯なら今の決まりどおり安いものから売る）、出撃装備を `main.loadout` に戻す。`main` の4つを書き戻して `challenge = null`
  - 挑戦中は「次の周へ」を出さない（`renderNextLoop` の条件に `!save.challenge`）
- **強さと記録**
  - `strengthLoop()` in src/core/rules.ts は、挑戦中なら `challenge.strength`、そうでなければ `save.loop`。`scaledDepth` はこれを使う（強さ 1 は1周目と同じ式）
  - `restrictionKey(challenge)` in src/core/progress.ts の鍵は、`weapon` の挑戦が `weapon:<武器の id>`（例 `weapon:shotgun`）、ほかの挑戦がその id、挑戦中でなければ `'none'`。`currentEndlessRecord` は (`challenge.strength`, この鍵)、そうでなければ (`save.loop`, `'none'`) の行を使う。`loopCleared`・`loopsCleared` は今までどおり `'none'` の行だけを見る（挑戦の行は周のクリアに数えない）
- **効き目（挑戦中だけ）**
  - `hurt`: `damagePlayer` の受けるダメージに `RESTRICTION_TUNE.hurtMul` を掛ける（src/actors/combat.ts）
  - `pick`: チップの候補を1枚だけにする（`openPerk` in src/screens/perk.ts。部屋・ボス前の補給・レベル・持ち込み・出撃の補給のどの経路でも同じ）
  - `weapon`: 出撃装備は選んだ種類の基本武器1本だけ。拠点で出撃装備に付けられるのもその種類だけで、基本武器の一覧と倉庫のほかの種類は押せない見た目にし、`equipWeapon` もほかの種類は付けない。潜行中は `pickDrop` がその種類だけを返す（`setDropOnly` と同じく乱数は今までどおり振る）。部屋・ボス・ロックダウン・武器の箱のドロップはこれで決まる
  - `fail`: 倒れた（または放棄した）潜行で、挑戦を終えて本線に戻す（`endRun` in src/flow/run.ts が `endChallenge` を呼ぶ。`endRun` の頭で中断は消えているので、そのまま戻せる）。その潜行は先に挑戦の行に入る（`recordEndlessRun`）。節目への戻り（`fallBackToMilestone`）は通らず、結果の画面の行に「挑戦は失敗。本線の周に戻った」を出す。帰還はふつうどおりで、挑戦は続く。挑み直すと D1 から
  - `kit`: 出撃時の回復キットは `TUNE.kitStart`（1）だけ（レベルの `up.kit` は足さない）。撃破のドロップ・部屋の制圧の報酬・補給後のロックダウンの報酬では回復キットを出さない（部屋のビットとロックダウンの武器はそのまま）。ボスの報酬の回復キットは今までどおり出す。強化ターミナルには回復キットのレベルを並べない。吸収コードと広間に戻ったときの全回復は触らない
- **ボーナス（ENDLESS だけ。挑戦中かどうかに関係なく効く）**: `restrictionBonus()` in src/core/rules.ts が、縛りが `'none'` でなく `titan: true` で周が `LOOP_TUNE.cap` 以下の行それぞれの、縛りの値 × 周を足して、与ダメ・最大HP・ビットに加えて武器ごとの与ダメ（`weaponDmg: Record<武器の id, number>`）を返す。`weapon:<id>` の行の `weaponDmg` × 周はその武器に足す。`shotDamage`（src/actors/weapons.ts）が `(1 + その武器のボーナス)` を掛ける（`weaponStats` も `shotDamage` を通るので表示と撃った弾が同じ）。全体の与ダメ（`startBonus('dmg')`）には入れない。引数に縛りの id を渡すとその縛りぶんだけを返す。潜り始めの最大HPと与ダメージの倍率は `1 + 周のボーナス + 縛りのボーナス`（足し算。`startMaxHp`・`startDmgMul`）。拾ったビットには `(1 + ビットのボーナス)` を掛ける（`collectBit` in src/flow/update.ts）。ARCADE では掛けない
- **拠点（ENDLESS だけ）**: `#sideCards` の「次の周へ」の後ろ、記録のカードの前に `pagecard` のボタン `#btnChallenge` を出す（`renderChallenge` in src/screens/base.ts）
  - 挑戦中でなく `canStartChallenge()` が真: 見出し「縛りで挑む」、小さい字「縛りを1つ付けて D1 から。本線の周は取っておく」。押すと `#dlgChallenge` を開く
  - 挑戦中: 見出し「挑戦をやめる」、小さい字「{縛り}・{L}周目の強さ。本線の周に戻る」。1回目で見出しが「もう一度押すと本線に戻る」に変わり、2回目で `endChallenge`。`save.suspend` があるときは押せず、小さい字は「中断中の潜行があるとやめられない」
  - それ以外は隠す
  - 縛りを選ぶ画面（`#dlgChallenge`、src/screens/challenge.ts）: `#dlgMode` と同じ作りのダイアログ。縛りのボタン（`ready` のものだけ。名前とボーナスの中身）、強さのボタン（1〜`challengeStrengthMax()`、「{L}周目の強さ」、初めは 1）。「武器1種だけ」を選ぶとその下に武器のボタン（解放済みの種類だけ、`WEAPON_ORDER` の順、初めは選んだ縛りの1つ目）を出し、1つ選ぶ。ボーナスの書き方は「その武器の与ダメ +4% × 周」。「挑む」で `startChallenge` を呼んで保存し、閉じて拠点を描き直す。「閉じる」と Esc は何もせず閉じる
  - モードの札（`#modeTag`）: 挑戦中は「ENDLESS · 縛り: {縛り}（{L}周目の強さ）」。`weapon` の挑戦中は「ENDLESS · 縛り: 武器1種だけ（{武器名}）（{L}周目の強さ）」（英語は `ENDLESS · {縛り} ({武器名}) (LOOP {L})`）
- **記録の表（記録のページ）**: 周と縛りの行は、`weapon:<id>` の行を「{L}周目・武器1種だけ（{武器名}）」と書く
- **実績の表（記録のページ）**: 今の行の表のあとに見出し「縛りの実績」で、縦に `RESTRICTIONS` の4つ全部（`ready: false` も出す）、横に強さ 1〜`LOOP_TUNE.cap`。その組の行が `titan: true` なら「✓」、そうでなければ「—」。いちばん右にその縛りでもらったボーナスの合計（例「与ダメ +6%」。まだなら「—」）。「武器1種だけ」は武器ごと（`WEAPON_ORDER` の5種）の行に分け、行の名前は「武器1種だけ（{武器名}）」、ボーナスは「{武器名}の与ダメ +8%」の形にする。ほかの3つの縛りは今までどおり1行ずつ
