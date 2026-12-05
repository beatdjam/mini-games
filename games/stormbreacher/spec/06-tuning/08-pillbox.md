# トーチカ

トーチカは B トーチカ線の的で、近づくと撃ってくる。射程の中で銃眼から機体への線が通ると、予兆のあとに数発撃ち、間を空ける。値はどれも仮。定義は `src/data/pillbox.ts` の `PILLBOX_TUNE`、動きは `src/logic/pillbox.ts` と `src/logic/game.ts` の `stepPillboxes`、見た目は `src/view/play.ts` の予兆の光。

| 名前           | 値  | 単位・意味                                                                      |
| -------------- | --- | ------------------------------------------------------------------------------- |
| `range`        | 110 | m。箱の中心から機体の足元までの水平距離がこれ以内なら撃つ。弾の飛ぶ距離でもある |
| `firstWait`    | 0.8 | s。射程に入って射線が通ってから、最初の予兆までの待ち                           |
| `warn`         | 0.8 | s。撃つ前の予兆の長さ                                                           |
| `burst`        | 3   | 1回の攻撃で撃つ数                                                               |
| `shotInterval` | 0.2 | s。連射の中の1発から次まで                                                      |
| `interval`     | 3.2 | s。連射が終わってから次の予兆まで                                               |
| `damage`       | 4   | 1発が減らす機体の装甲                                                           |
| `bulletSpeed`  | 180 | m/s。弾の速さ                                                                   |
| `spread`       | 3   | 度。狙いからのずれ                                                              |
| `muzzle`       | 0.5 | 撃つ高さ。箱の高さに対する割合                                                  |
| `muzzleGap`    | 0.5 | m。箱の外へ出た所からさらに前へ出る距離                                         |
| `suppressSec`  | 4   | s。弾が当たったトーチカの銃眼が黙る長さ（SB-2015。体力は減らない）              |

装甲は `src/data/pillbox.ts` の `PILLBOX_ARMOR`（仮）で決まる。角度は地面の上で、弾が来た側から見た正面との角。SB-2015 から弾は体力を減らさないので、この倍率は正面に当たった火花の見た目だけに残る。

| 名前       | 値   | 単位・意味                                                           |
| ---------- | ---- | -------------------------------------------------------------------- |
| `frontMul` | 0.25 | 正面に当たったと見るときの倍率（SB-2015 からは火花の判定だけに使う） |
| `sideMul`  | 1    | 横・後ろに当たったと見るときの倍率                                   |
| `frontArc` | 45   | 度。正面とみなす角の半分。来た側が正面の向きとの角でこれ以内なら正面 |

壊れたときの沈み方は `PILLBOX_BREAK`（仮）で決まる。

| 名前   | 値  | 単位・意味                          |
| ------ | --- | ----------------------------------- |
| `sec`  | 2.5 | s。爆発から、沈み切って傾き切るまで |
| `sink` | 1.6 | m。最後に砂へ沈む深さ               |
| `lean` | 0.2 | rad。最後に陸側（-z）へ傾く角       |

- 撃つ条件（`stepPillbox`）: 生きている（`hp > 0`）トーチカの箱の中心から機体の足元までの水平距離が `range` 以内で、銃眼から機体の胸（`mech.y + MECH_TUNE.chestHeight`）への線が、物の箱（`game.propBoxes`）・ほかの壊れていない目標の箱・自分の箱に遮られないこと。自分の箱も遮る物に数えるので、真横・後ろに回ると撃てない。銃眼は `pillboxMuzzle` が返す、箱の正面（`pillboxFront`。`{ x: sin yaw, z: cos yaw }`）の外へ `muzzleGap` 出た所、高さ `box.maxY × muzzle`
- 流れ: 射線が通る間だけ `wait` を数え、0 になったフレームに予兆を `warn` 秒出して出来事 `pillboxWarn`（`target`・銃眼の `x` `y` `z`）を残す。予兆が終わると `burst` 発を `shotInterval` ごとに撃ち、最後の1発のあと `interval` 待つ。連射の途中で射線が通らなくなったら、その連射をやめて `interval` 待つ。弾は `PillboxBullet`（`pillbox` に撃ったトーチカの id、`left` は `range`）で、機体・物・壊れていない目標・地面で止まる（敵の弾と同じ）
- 制圧（SB-2015）: 機体の弾がトーチカに当たると、体力は 0 も減らず、`suppressPillbox` が `suppress` を `suppressSec` にし、その場で予兆と連射を止める（`warn`・`shots`・`shotWait` を 0、`wait` を `interval`）。`stepPillbox` は `suppress` の残りを数える間、何も見ず・予兆も撃ちもせずに返す。残りが 0 になると、`interval` 待ってからまた予兆を出す。同じ間に当てると `suppress` は長いほうを残す。弾では壊れず、爆破点の爆薬だけが壊す
- 乱数: 散らしは `stream('pillboxes')` から引く（`spreadDir`）
- 装甲（`pillboxDamageMul` in `src/logic/pillbox.ts`）: 弾の水平の向き `(dx, dz)` の逆（トーチカから撃った側へ向かう向き）と `pillboxFront` の正面との角を出す。角が `frontArc` 以内なら `frontMul`、そうでなければ `sideMul`。水平の長さが 0 のときは `sideMul`。`flyBullet` はこの倍率を `hit.deflected`（正面に当たった火花を出すか）にだけ使い、体力は減らさない。どこに当たっても `suppressPillbox` を呼ぶ
- 爆破点（SB-1540）: トーチカ2基の横と後ろに1点ずつ、計4点を `map.blasts` に置く（`line` は null、`target` に壊すトーチカの id）。F を長押しして仕掛け、離れて導火線が切れると、爆薬が `PILLBOX_BLAST.damage` をそのトーチカに与える。値は `TARGET_HP.pillbox` より大きいので1回で壊れ、爆薬は装甲の外にあるので `PILLBOX_ARMOR` の倍率は掛けない。SB-2015 からトーチカを壊せるのはこの爆薬だけで、機関砲も重い砲も壊さない。定義は `PILLBOX_BLAST` in src/data/pillbox.ts、点は `M1B_HAND.blasts` in src/data/maps/m1b-hand.ts、与え方は `damageTarget` in src/logic/game.ts
- 壊れた見た目（SB-1550）: 体力が 0 になったトーチカは、`PILLBOX_BREAK.sec` 秒かけて砂へ `sink` m 沈み、陸側（-z）へ `lean` rad 傾く（`mesh.position.y` と `mesh.rotation.x`。`rotation.y` の yaw はそのまま）。高さは `WRECK_SCALE_Y`（0.35）まで下がって色は `WRECK_COLOR` になり、なめらかに出入りする（`k = t²(3-2t)`）。沈みの経過は `World.breaks`（目標 id → 壊れてからの秒）に view だけが持ち、`GameModel`・中断・チェックポイントには入れない（`SUSPEND_VERSION` を上げない）。壊れた瞬間は出来事 `destroyed` を見た `drawPlay` が `World.breaks` に 0 を入れ、最初のフレームから沈み始める。チェックポイントや中断から戻した、すでに壊れているトーチカは `World.breaks` に id が無いので、最初から沈み切った姿で描く。爆発・黒煙・揺れは演出の鎖の `blast('large', ...)` と `planSounds` が出すものをそのまま使い、音は足さない。2基目が沈むと台本の `cp1` が無線 `m1.pillboxes-down` と旗 `pillboxes-down` を出す（8章）。定義は `PILLBOX_BREAK` in src/data/pillbox.ts、描き方は `syncWorld` in src/view/world.ts、出来事の受けは `drawPlay` in src/view/play.ts、トーチカ以外の目標はその場で低く暗くする
- カットシーンの間: `stepPillboxes` は何も数えず、予兆も撃ちもしない（`stepHazards`・`stepAllies` と同じ）
- 見た目: `src/view/play.ts` が予兆の光を `THREE.InstancedMesh` 1つ（名前 `sb-pillbox-warn`、最大 8、加算合成、`depthWrite: false`、色 `PILLBOX_WARN_COLOR`）で、目標の group に足して描く。毎フレーム `game.pillboxes` の `warn` から、`warn` が 0 より大きいトーチカの銃眼に光を出す（出来事 `pillboxWarn` は使わない）。壊れた（`hp` 0）トーチカは描かない。残り時間に合わせて少し縮め、0 で消える。`MAX_PILLBOX_WARNS`（8）を超えた分は描かない。大きさと縮み方は `play.ts` 頭の `const`
- 制圧の見た目（SB-2015）: `suppress` が 0 より大きいトーチカの銃眼に、灰色の煙の球を `THREE.InstancedMesh` 1つ（名前 `sb-pillbox-smoke`、最大 8、半透明、`depthWrite: false`、色 `PILLBOX_SMOKE_COLOR`）で描く。予兆の光は `suppress` の間 0 なので出ない（銃口の光が止まる）。残りの時間に合わせて少し縮める。数と大きさの `const` は `play.ts` 頭
- 弾かれた見た目: `hit.deflected` が true の当たりは、砂ぼこりの代わりに `PILLBOX_DEFLECT_COLOR` の小さく明るい火花を `burst` で当たった位置（`event.x`・`event.y`・`event.z`）に出す。数・速さ・寿命・重力は `play.ts` 頭の `const`。false の当たりは `spawnDust`
- 保存: `pillboxes` は `GameModel` の項目としてチェックポイントと中断に入る。`suppress` もその項目なので一緒に入る。チェックポイントから戻すと `wait` はコピーのまま、`warn`・`shots`・`shotWait`・`suppress` は 0 に戻る（飛んでいる弾は消えるので、途中の予兆と連射、制圧も切れる）。`retryFromCheckpoint` in `src/logic/game.ts`
- テスト: `test/unit/pillbox.test.ts`（射程・射線・自分の箱・予兆と連射の間隔・銃眼が箱の外・同じ種で同じ弾）と `test/integration/pillbox.test.ts`（物の後ろでは出ず、射線が通ると `pillboxWarn` の `warn` 秒後に `PillboxBullet` が出る。弾は体力を減らさず `suppressSec` の間だけ黙り、そのあとまた予兆を出す。カットシーンの間は止まる）、`test/integration/game.test.ts`（弾はトーチカを壊さず制圧だけ。正面と横のどちらでも同じ）、`test/integration/pillboxBlast.test.ts`（横の爆破点で仕掛けて爆破すると体力が 0 になり、同じフレームに `destroyed` が1回と台本への `destroyed` が出る。壊れたトーチカの点は `nearBlast` が返さない）、`test/e2e/pillboxBreak.test.ts`（爆薬で壊れた直後はまだ沈んでおらず、`PILLBOX_BREAK.sec` の後に沈み切って傾き切る。戻したトーチカは沈み直さない。2基目で無線 `m1.pillboxes-down`・旗 `pillboxes-down`・`checkpoint cp1`）

