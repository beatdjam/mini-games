# ボス（沿岸砲台）

SB-200、SB-2306。M1 の要塞の先（z −235〜−250）にある砲台。主砲2門が海の上の味方の艇を撃っていて、機体には副砲（着弾予告つきの砲撃）と機銃で応じる。主砲を先に倒すほど、弾薬庫に爆薬を仕掛けている間の反撃が弱くなる。弾薬庫は撃っても壊れず、海側の面の爆破点に自機が時間をかけて爆薬を仕掛け、それが爆ぜると出撃が終わる。寄り道の弾薬集積所（`depot`）を壊していると、副砲の砲撃が間遠になる。値はどれも仮。定義は `src/data/battery.ts`・`src/data/charge.ts`（`MAGAZINE_CHARGE_TUNE`）と `src/data/hazards.ts`、動きは `src/logic/battery.ts` と `src/logic/game.ts`（`stepBattery`・`checkShutters`・`stepHazards`・`flyBullet`・`magazinePressure`）、見た目は `src/view/world.ts`・`src/view/blasts.ts` と `src/view/seaFire.ts`。

- シャッター（表 `M1_SHUTTERS`: `ShutterDef` の一覧。`target`・`opensWhen`・省略できる `opensOnFlag`・板の大きさ `w`×`h`×`d`・`gap`。2つ目は要塞の機関砲の板で、旗で開く。「要塞の機関砲」の「起動の前のシャッター」）
  - 守られる目標と、開くきっかけの目標は表で決める。M1 は `magazine` を、`main-gun-1`・`main-gun-2` が両方壊れると開く。守られる目標が地図に無ければシャッターも作らない（`newShutters`）
  - 閉じている間: 機体の弾は弾薬庫の箱で止まり、出来事 `hit`（`target` は弾薬庫の id）を出すが、体力は減らず `destroyed` も出ない（`shuttered`）。弾の止まる順は変わらない
  - 開く: きっかけの目標が全部壊れると `game.shutters` の `open` が true になり、出来事 `shutterOpen`（`target`）を1回だけ出す（`openShutters`）。弾が主砲を壊したフレームで（`destroyed` の直後に）開く。毎フレームの `checkShutters` が、体力を別の道で 0 にした場合も拾う。台本の印 `shutter-open` は cue `shutter` が出す（目標 `hit-magazine` は SB-2306 で `plant-magazine` に替えた）
  - 弾薬庫は開いたあとも弾では壊れない（SB-2306）: `TARGET_CHARGE_ONLY.magazine` が真で、弾も殴りも体力を減らさず、出来事 `hit` の `deflected` が真になる。`hudModel` はロック枠も体力のバーも出さない。壊すのは爆破点 `magazine-charge` の爆薬だけ
  - 見た目: 弾薬庫の前（海側の面から `gap` 離れた所）の板を `THREE.Mesh`（名前 `sb-shutter-<target>`、色 `SHUTTER_COLOR`）で描く。`buildWorld` が `targetGroup` に足し、`syncWorld` が開いたものを隠す。当たりには関わらない（弾が止まるのは弾薬庫の箱）
- 弾薬庫の爆破点と仕掛け（SB-2306）
  - 爆破点は `M1B_HAND.blasts` の `magazine-charge`（x 0・z −242。弾薬庫の海側の面 −245 から 3m 海側）。`BlastPlace` の `holdSec` がこの点だけ `MAGAZINE_CHARGE_TUNE.holdSec`（9 秒）、`keepHold: true`、`fuse` が 3 秒。ほかの点は `CHARGE_TUNE.holdSec`（1.5 秒）で、離すと進みが消える
  - 仕掛けの進み: `logic/blasts.ts` の `stepCharge` が点ごとの `holdSec` まで use を数える。`keepHold` の点は、離す・跳ぶ・届かなくなる・別の点に移ると、進みを `GameModel.plantHolds[id]` に残し、戻って use を押すと続きから数える。置き終えると進みを消して爆薬を置く。進みはチェックポイント・中断に入る
  - 反撃: 進みが 0 より大きくなったフレームから爆薬が爆ぜるまで、`magazinePressure` が区画 `magazine` の湧き続けを強める。間隔は `pressureMul`（0.5）倍で、主砲が1門倒れるごとに `gunRelief`（1.3）倍に戻る（0門 0.5・1門 0.65・2門 0.845）。予算は区画の `budget` に `extraBudget`（10）を足したもの。尽きたら湧かない決まりはそのまま
  - 爆破: 点に `target: 'magazine'` があり、爆ぜたフレームに `damageTarget` が弾薬庫の残り体力以上を与えて必ず 0 にする（シャッターが閉じていても通す）。`win` cue が cutscene `beach-held` と `end` を出し、出撃が終わる
  - 台本と文: 区画 `magazine` が前線になったとき（手前の区画が `stable` になったフレーム）に `front` を台本へ渡し、cue `magazine-front` が目的 `plant-magazine`（「弾薬庫に爆薬を仕掛けろ」）を出す。仕掛けを始めた最初のフレームの `plant` で cue `magazine-planting`（`m1.magazine-planting`）、置き終えた `planted` で cue `magazine-armed`（`m1.magazine-armed`）の無線が出る
  - 見た目: `view/blasts.ts` は仕掛けの進みを点の輪で示す。輪は進みが 0 のとき普通の大きさで、進むほど 0.55 倍まで縮む。`keepHold` の点は離れていても `plantHolds` の進みで縮んだ輪を出す。HUD の use の棒は点の `holdSec` に対する進みを出す
- 副砲の砲撃（`BARRAGES.battery`）
  - 台本の波 `battery` が出ると始まる（`M1_WAVE_BARRAGE`）。届くのは機体が要塞の先の野（z ≤ −135）にいるとき。要塞の中庭や浜では撃たれない
  - 間隔・予告・半径・威力・ずらしは表のとおり。台本の印 `depot-down`（集積所を壊した）が立っている間は、間隔が `slow.mul` = 1.5 倍になる（`wait` を `dt / 1.5` ずつ数えるため、立った瞬間から効く）。乱数の列は `stream('mortar')`
  - 主砲が倒れたあとも続く
- 機銃（`GUN_TUNE`。`BatteryState.guns` に `kind` が `gun` の目標ごとの `GunState`（`id`・`wait`）を持つ）
  - 動き出す: 台本の波 `BATTERY_WAVE`（`battery`）が出ると `BatteryState.on` が true になる（`applyScriptOut`）。それまでは撃たない
  - 撃つ（`stepGun`）: 壊れていない主砲が、`wait` を `dt` ずつ減らし、0 になったとき、箱の中心から機体の足元までの水平距離が `range` 以内で、射線が物と、ほかの壊れていない目標に遮られないなら、1発撃って `wait` を `interval` に戻す。弾は主砲の箱の海側の面から `muzzleGap` 先の、箱の高さの `muzzle` 倍の所から、機体の胸へ向け、`spread` 度の範囲で散らして出る。最初の1発は動き出してから `interval` 後。乱数の列は `stream('battery')`
  - 弾: 型 `BatteryBullet`（`gun` に主砲の id）。速さ `bulletSpeed`、威力 `damage`、飛ぶ距離 `range`。扱いは敵の弾と同じ（機体・物・壊れていない目標・地面で止まり、機体に当たると装甲が減って `damaged` を出す）
- 主砲が海を撃つ見た目（`src/view/seaFire.ts`。当たりなし。ゲームの時計 `game.time` から決める）
  - 壊れていない主砲ごとに、`SEA_FIRE_PERIOD` ごとに箱の海側の面の砲口で閃光（`SEA_FLASH_COLOR`）を `FLASH_TIME` 出し、海の方（+z）へ曳光の線（`SEA_TRACER_COLOR`）を `TRACER_TIME` 走らせる。2門目の拍は `SEA_FIRE_OFFSET` ずらす。倒れた主砲は何も出さない。1門目が倒れて無線 `m1.gun1-down` が出ると、海を撃つのが片方止まる
  - 閃光の `Mesh`（名前 `sb-sea-flash`）と線の `Line`（名前 `sb-sea-tracer`）を主砲ごとに1つずつ作り、`buildSeaFire` が組み、`removeSeaFire` が片付ける（`clearPlay` から）
- チェックポイント: `shutters` と `battery` はコピーに入る（「本体のチェックポイントとやり直し」）。cp3 は波 `battery` を出した直後に取るので、戻すと機銃は動いたままで待ちはコピーの値、シャッターは閉じ、主砲は元の体力、副砲の砲撃は続く。落ちる前の予告 `shells` と飛んでいる弾は持ち越さない
- HUD: 弾薬庫は弾でも殴りでも壊れないので、`hudModel` はロック枠も体力のバーも出さない（`TARGET_CHARGE_ONLY.magazine`。SB-2306）。爆破点の use の棒は、ニアの点の `holdSec`（弾薬庫は 9 秒）に対する進みを出し、離れて残した進みも戻ったときに続きから見える。旗で開くシャッター（起動の前の要塞の機関砲。SB-2051）は別で、閉じている間は `enemy` と `lock` を null にする

| 名前                               | 値                  | 単位・意味                                                   |
| ---------------------------------- | ------------------- | ------------------------------------------------------------ |
| `MAGAZINE_CHARGE_TUNE.holdSec`     | 9                   | s。弾薬庫の点で use を押し続ける長さ（仮）                   |
| `MAGAZINE_CHARGE_TUNE.fuse`        | 3                   | s。仕掛けてから爆ぜるまで（仮）                              |
| `MAGAZINE_CHARGE_TUNE.pressureMul` | 0.5                 | 仕掛けている間の区画 `magazine` の湧き続けの間隔の倍率（仮） |
| `MAGAZINE_CHARGE_TUNE.gunRelief`   | 1.3                 | 主砲1門が倒れるごとに間隔へ掛ける倍率（仮）                  |
| `MAGAZINE_CHARGE_TUNE.extraBudget` | 10                  | 仕掛けている間に区画 `magazine` が余分に出せる敵の数（仮）   |
| `magazine-charge` の位置           | (0, −242)           | 弾薬庫の海側の面から 3m 海側の爆破点（m）                    |
| `GUN_TUNE.range`                   | 90                  | m。機体がこの水平距離以内なら撃つ。弾の飛ぶ距離でもある      |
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

テスト: 純粋な関数は `test/unit/battery.test.ts`・`test/unit/hazards.test.ts`、仕掛けの長さと残る進みは `test/unit/blasts.test.ts`、ゲームの中の動き（シャッター・波・集積所・弾薬庫の爆破・湧き続けの強まり・ボットでのクリア・チェックポイント・同じ seed で同じ出来事）は `test/integration/boss.test.ts` と `test/integration/battery.test.ts`、描画は `test/e2e/battery.test.ts`。

