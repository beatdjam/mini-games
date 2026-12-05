# ボス（沿岸砲台）

M1 の要塞の先（z −235〜−250）にある砲台。主砲2門が海の上の味方の艇を撃っていて、機体には副砲（着弾予告つきの砲撃）と機銃で応じる。主砲2門を倒し、区画 `magazine` が前線になると弾薬庫の扉が開き、歩兵が同時に2人まで中へ入って爆薬を仕掛け、海側へ戻る。仕掛けた数が一定に届くと導火線が燃え、尽きると弾薬庫が吹き飛んで出撃が終わる。寄り道の弾薬集積所（`depot`）を壊していると、副砲の砲撃が間遠になる。値はどれも仮。

定義は `src/data/battery.ts`（`MAGAZINE_ASSAULT_TUNE`）と `src/data/hazards.ts`、動きは `src/logic/battery.ts`・`src/logic/crowd.ts`（`stepCrowd`）と `src/logic/game.ts`（`stepBattery`・`checkShutters`・`stepHazards`・`stepAssaultFuse`・`flyBullet`・`assaultPressure`・`beginAssault`）、見た目は `src/view/world.ts`・`src/view/blasts.ts` と `src/view/seaFire.ts`。

## シャッター（SB-200）

- `M1_SHUTTERS` は `ShutterDef` の一覧で、`target`・`opensWhen`・省略できる `opensOnFlag`・省略できる `opensOnFront`・板の大きさ `w`×`h`×`d`・`gap` を持つ。2つ目は要塞の機関砲の板で、旗で開く（「要塞の機関砲」の「起動の前のシャッター」）。
- 守られる目標と、開くきっかけの目標は表で決める。M1 は `magazine` を、`main-gun-1`・`main-gun-2` が両方壊れ、かつ `opensOnFront` の区画 `magazine` が前線（手前の区画がすべて `stable`）になったときに開く。守られる目標が地図に無ければシャッターも作らない（`newShutters`）。
- 閉じている間: 機体の弾は弾薬庫の箱で止まり、出来事 `hit`（`target` は弾薬庫の id）を出すが、体力は減らず `destroyed` も出ない（`shuttered`）。弾の止まる順は、ほかの物に当たるときと同じ。
- 開く: きっかけの目標が全部壊れ、前線の条件も満たすと `game.shutters` の `open` が true になり、出来事 `shutterOpen`（`target`）を1回だけ出す（`openShutters`）。区画を回さない出撃では前線の条件は無い。
- 毎フレームの `checkShutters` が、体力を別の道で 0 にした場合も拾う。前線を待つシャッターは、扉を開かせた最後の目標の `destroyed` を、扉が開いたフレームに台本へ渡す。区画が前線になったフレームにも `checkShutters` が走り、そのフレームに扉が開く。
- 台本の印 `shutter-open` は cue `shutter` が出す（目的 `cover-assault` と無線 `m1.assault-go` も同じ cue）。
- 弾薬庫は開いたあとも弾では壊れない: `TARGET_CHARGE_ONLY.magazine` が真で、弾も殴りも体力を減らさず、出来事 `hit` の `deflected` が真になる。`hudModel` はロック枠も体力のバーも出さない。壊れるのは歩兵の仕掛けた爆薬の導火線が尽きたときだけ。
- 見た目: 弾薬庫の前（海側の面から `gap` 離れた所）の板を `THREE.Mesh`（名前 `sb-shutter-<target>`、色 `SHUTTER_COLOR`）で描く。`buildWorld` が `targetGroup` に足し、`syncWorld` が開いたものを隠す。当たりには関わらない（弾が止まるのは弾薬庫の箱）。

## 弾薬庫の突入（SB-2312）

- 扉: 主砲2門が壊れ、区画 `magazine` が前線になると板が開き、`game.assault.active` が true になって突入が始まる。生きている歩兵は持ち場と待ち線を離れ、扉の前の点（`MAGAZINE_ASSAULT_TUNE.doorX`・`doorZ`）へ `runMul` 倍の速さで走る。
- 仕掛け: `enterRange` まで近づいた歩兵は群れから離れて中に入り、`plantSec` の間 `game.assault.inside` に残る。中にいる歩兵が `insideMax` に達している間は、ほかの歩兵は `enterRange` の `waitGap` 外側で待ち、1人出ると次が入る。中にいる間は敵の弾に当たらない。
- 戻り: `plantSec` が尽きると `game.assault.planted` が1増え、その歩兵は扉から海側の点（`doorZ` から `exitBack`）へ走って戻り、着くと元の持ち場へ向かう。1人が仕掛けるのは1つ。まだ入っていない歩兵がいなくなり、仕掛けが `need` に足りないときは、戻ってきた歩兵がもう一度入る（歩兵が減っても、1人でも残れば最後まで仕掛け終わるため）。
- 導火線: 仕掛けた数が `need` に届くと、それ以上は中に入らない。`fuseSec` の導火線が始まり、中や扉から `blastRadius` 以内にいる歩兵は海側へ走る。導火線が尽きると `damageTarget` が弾薬庫の体力を0にし、扉から `blastRadius` 以内に残った歩兵は倒れる。cue `win` が cutscene `beach-held` と `end` を出し、出撃が終わる。
- 守り: 突入から導火線が尽きるまで、`assaultPressure` が区画 `magazine` の湧き続けの間隔を `intervalMul` 倍にし、予算に `extraBudget` を足す。敵の弾は `infantryFire` の振り分けどおり歩兵を狙う。
- 補充: 歩兵が全滅すると、`SECTOR_TUNE.refill` の補充が海側から来て突入を続ける。中に歩兵がいる間は補充しない。予備兵力が尽きていれば細い補充が1人ずつ来る。
- 台本と文: 扉が開いたフレームに cue `shutter` が目的 `cover-assault` と無線 `m1.assault-go` を出す。仕掛けた数が `need` の半分に届いたフレームに台本へ `assaultHalf` を渡し、cue `assault-half` が無線 `m1.assault-half` を出す。導火線が始まったフレームに `assaultFuse` を渡し、cue `assault-clear` が無線 `m1.assault-clear` を出す。
- HUD: 目的の行は `obj.cover-assault` に「仕掛け 4/10」の形で仕掛けた数を足す。導火線の間は `obj.assault-clear` に切り替え、「離脱まで 0:05」のように残り秒を出す。
- 見た目: 歩兵は中に入る間だけ群れから消え、戻るときは扉から海側へ走る姿を群れとして描く。

## 副砲の砲撃（`BARRAGES.battery`）

- 台本の波 `battery` が出ると始まる（`M1_WAVE_BARRAGE`）。届くのは機体が要塞の先の野（z ≤ −135）にいるとき。要塞の中庭や浜では撃たれない。
- 間隔・予告・半径・威力・ずらしは表のとおり。台本の印 `depot-down`（集積所を壊した）が立っている間は、間隔が `slow.mul` = 1.5 倍になる（`wait` を `dt / 1.5` ずつ数えるため、立った瞬間から効く）。乱数の列は `stream('mortar')`。
- 主砲が倒れたあとも続く。

## 機銃（`GUN_TUNE`）

`BatteryState.guns` に `kind` が `gun` の目標ごとの `GunState`（`id`・`wait`）を持つ。

- 動き出す: 台本の波 `BATTERY_WAVE`（`battery`）が出ると `BatteryState.on` が true になる（`applyScriptOut`）。それまでは撃たない。
- 撃つ（`stepGun`）: 壊れていない主砲が、`wait` を `dt` ずつ減らし、0 になったとき、箱の中心から機体の足元までの水平距離が `range` 以内で、射線が物と、ほかの壊れていない目標に遮られないなら、1発撃って `wait` を `interval` に戻す。
- 弾は主砲の箱の海側の面から `muzzleGap` 先の、箱の高さの `muzzle` 倍の所から、機体の胸へ向け、`spread` 度の範囲で散らして出る。最初の1発は動き出してから `interval` 後。乱数の列は `stream('battery')`。
- 弾: 型 `BatteryBullet`（`gun` に主砲の id）。速さ `bulletSpeed`、威力 `damage`、飛ぶ距離 `range`。扱いは敵の弾と同じ（機体・物・壊れていない目標・地面で止まり、機体に当たると装甲が減って `damaged` を出す）。

## 主砲が海を撃つ見た目

`src/view/seaFire.ts`。当たりなし。ゲームの時計 `game.time` から決める。

- 壊れていない主砲ごとに、`SEA_FIRE_PERIOD` ごとに箱の海側の面の砲口で閃光（`SEA_FLASH_COLOR`）を `FLASH_TIME` 出し、海の方（+z）へ曳光の線（`SEA_TRACER_COLOR`）を `TRACER_TIME` 走らせる。2門目の拍は `SEA_FIRE_OFFSET` ずらす。
- 倒れた主砲は何も出さない。1門目が倒れて無線 `m1.gun1-down` が出ると、海を撃つのが片方止まる。
- 閃光の `Mesh`（名前 `sb-sea-flash`）と線の `Line`（名前 `sb-sea-tracer`）を主砲ごとに1つずつ作り、`buildSeaFire` が組み、`removeSeaFire` が片付ける（`clearPlay` から）。

## チェックポイント

`shutters` と `battery` はコピーに入る（「本体のチェックポイントとやり直し」）。

- cp3 は波 `battery` を出した直後に取るので、戻すと機銃は動いたままで待ちはコピーの値、シャッターは閉じ、主砲は元の体力、副砲の砲撃は続く。落ちる前の予告 `shells` と飛んでいる弾は持ち越さない。

## HUD

- 弾薬庫は弾でも殴りでも壊れないので、`hudModel` はロック枠も体力のバーも出さない（`TARGET_CHARGE_ONLY.magazine`）。
- 爆破点の use の棒は、近くの点の `holdSec`（`CHARGE_TUNE.holdSec`）に対する進みを出す。
- 旗で開くシャッター（起動の前の要塞の機関砲）は別で、閉じている間は `enemy` と `lock` を null にする。

| 名前                                   | 値             | 単位・意味                                                   |
| -------------------------------------- | -------------- | ------------------------------------------------------------ |
| `MAGAZINE_ASSAULT_TUNE.need`           | 10             | 人。弾薬庫の導火線を点けるのに仕掛ける爆薬の数（仮）         |
| `MAGAZINE_ASSAULT_TUNE.runMul`         | 1.4            | 倍。突入と戻りの歩兵の歩く速さに掛ける（仮）                 |
| `MAGAZINE_ASSAULT_TUNE.enterRange`     | 2              | m。扉の点からこの距離まで来た歩兵が中に入る（仮）            |
| `MAGAZINE_ASSAULT_TUNE.insideMax`      | 2              | 人。同時に中にいる歩兵の数（仮）                             |
| `MAGAZINE_ASSAULT_TUNE.waitGap`        | 0.8            | m。中がいっぱいのとき、ほかの歩兵が `enterRange` の外側で待つ距離（仮） |
| `MAGAZINE_ASSAULT_TUNE.plantSec`       | 3              | s。中に入った歩兵が爆薬を1つ仕掛けるまで（仮）               |
| `MAGAZINE_ASSAULT_TUNE.exitBack`       | 25             | m。仕掛けた歩兵が扉から海側へ戻る距離（仮）                 |
| `MAGAZINE_ASSAULT_TUNE.fuseSec`        | 6              | s。仕掛けが揃ってから弾薬庫が吹き飛ぶまで（仮）              |
| `MAGAZINE_ASSAULT_TUNE.blastRadius`    | 12             | m。吹き飛ぶときに倒れる、扉からの距離（仮）                  |
| `MAGAZINE_ASSAULT_TUNE.intervalMul`    | 0.5            | 倍。突入から導火線が尽きるまでの区画 `magazine` の湧き続けの間隔（仮） |
| `MAGAZINE_ASSAULT_TUNE.extraBudget`    | 10             | 体。突入から導火線が尽きるまでに区画 `magazine` が余分に出せる敵の数（仮） |
| `MAGAZINE_ASSAULT_TUNE.doorX` / `doorZ` | 0 / −244       | m。弾薬庫の海側の面（z −245）のすぐ前の扉の点（仮）         |
| `GUN_TUNE.range`                       | 90             | m。機体がこの水平距離以内なら撃つ。弾の飛ぶ距離でもある      |
| `GUN_TUNE.interval`                | 1.2                 | s。1発から次まで                                             |
| `GUN_TUNE.damage`                  | 3                   | 当たったときに減る装甲                                       |
| `GUN_TUNE.bulletSpeed`             | 200                 | m/s                                                          |
| `GUN_TUNE.spread`                  | 4                   | 度。狙いからのずれ                                           |
| `GUN_TUNE.muzzle`                  | 0.7                 | 撃つ高さ。主砲の箱の高さに対する割合                         |
| `GUN_TUNE.muzzleGap`               | 0.3                 | m。主砲の箱の海側の面から弾が出る所まで                      |
| `BARRAGES.battery.interval`        | 3                   | s。予告から次の予告まで                                      |
| `BARRAGES.battery.warn`            | 2                   | s。予告から着弾まで                                          |
| `BARRAGES.battery.radius`          | 6                   | m。爆発の半径                                                |
| `BARRAGES.battery.damage`          | 30                  | 当たったときに減る装甲                                       |
| `BARRAGES.battery.aimJitter`       | 8                   | m。狙いのずれの最大                                          |
| `BARRAGES.battery.minZ` / `maxZ`   | −Infinity / −135    | m。届くのは z が −135 以下の間（要塞の先の野）               |
| `BARRAGES.battery.slow`            | `depot-down` / 1.5  | 印が立っている間の間隔の倍率                                 |
| `M1_SHUTTERS[0]`                   | 10×8×1.5、`gap` 0.5 | m。弾薬庫の板の幅・高さ・厚さと、箱の面からの離れ            |
| `SEA_FIRE_PERIOD`                  | 3.2                 | s。主砲が海を撃つ間隔（`src/view/seaFire.ts`）               |
| `SEA_FIRE_OFFSET`                  | 1.3                 | s。2門目の拍のずれ                                           |
| `FLASH_TIME` / `TRACER_TIME`       | 0.15 / 0.9          | s。閃光と曳光の線が出ている間                                |
| `TRACER_SPEED` / `TRACER_LENGTH`   | 220 / 25            | m/s と m。線の頭の速さと長さ                                 |
