# 要塞の機関砲

SB-1830。要塞の海側の壁の上に機関砲が1基あり、海側の門の前の開けた所を掃射する。同時に海の艇を撃っていて、壁の上からは閃光と線が海へ走る（艇の mesh は作らない）。目標は `fortress-gun`（種類 `fortressGun`）で、壊すと掃射が止まる。値はどれも仮で、`#view-fortress` の調整パネルで決める。定義は `src/data/fortress.ts` の `FORTRESS_GUN_TUNE`、動きは `src/logic/fortress.ts` の `stepFortressGun` と `src/logic/game.ts` の `stepFortressGunNest`、見た目は `src/view/fortGunModel.ts`（砲台）・`src/view/shutterModel.ts` と `src/view/world.ts`（シャッター）・`src/view/fortWallModel.ts`（壁。「物と目標の見た目」の `fortWall`）と `src/view/seaFire.ts`。

| 名前          | 値   | 単位・意味                                                                |
| ------------- | ---- | ------------------------------------------------------------------------- |
| `range`       | 160  | m。弾の出る所から機体がこの水平距離以内なら掃射する。弾の飛ぶ距離でもある |
| `damage`      | 4    | 1発が減らす機体の装甲                                                     |
| `shots`       | 8    | 1回の掃射で撃つ数                                                         |
| `arcDeg`      | 60   | 度。機体への向きを `-arcDeg/2` から `+arcDeg/2` まで回す扇                |
| `interval`    | 0.12 | s。掃射の中の1発から次まで                                                |
| `rest`        | 2.5  | s。掃射が終わってから次まで                                               |
| `spread`      | 2    | 度。1発ごとの狙いのずれ                                                   |
| `bulletSpeed` | 200  | m/s。弾の速さ                                                             |
| `muzzle`      | 0.7  | 撃つ高さ。目標の箱の上端に対する割合                                      |
| `muzzleGap`   | 0.3  | m。目標の箱の海側の面から弾が出る所まで                                   |

シャッターの値は `FORTRESS_SHUTTER_TUNE`（`src/data/fortress.ts`。`#view-fortress` の調整パネルの2つ目の表）。

| 名前                      | 値      | 単位・意味                                                                                                    |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------------------------- |
| `openSec`                 | 0.9     | s。シャッターが巻き上がり、砲がせり出す秒数。最初の掃射は起動から `rest`（2.5 s）後なので、開き切ってから撃つ |
| `sink`                    | 7       | m。閉じている間、砲が壁の中へ沈む深さ（壁の高さ 12m の中）                                                    |
| `TARGET_SIZE.fortressGun` | 16×10×6 | m。幅・高さ・奥行き。奥行きは壁の厚みと同じで、箱は壁の足元の中に収まる                                       |
| `TARGET_HP.fortressGun`   | 300     | 体力（機関砲30発・砲5発。仮）                                                                                 |

- 置き場所: 目標は `TargetPlace.y` を持ち、箱の下端を地面から `y` m 上げる。`fortress-gun` は海側の壁の上（`FORTRESS_TUNE.wallH` = 12m）に載る。`targetBox` は `minY = y`・`maxY = y + TARGET_SIZE[place.kind].h` を返し、`buildTargets` は `mesh.position.y = y` に置く。`mapBlockers` は `y` を知らないが、箱の足元（z −74〜−68・x 12〜28）は `fortWall` の四角の内側なので、地面に見えない壁を足さない
- 撃つ（`stepFortressGun`）: `wait` を `dt` ずつ減らし、0 になったとき、弾の出る所（下記）から機体の足元までの水平距離が `range` 以内で、箱の中心・箱の上端の `muzzle` 倍の高さ・箱の海側の面から `muzzleGap` 先（弾の出る所）から機体の胸への線が、物の箱とほかの壊れていない目標の箱に遮られないなら、1発撃つ。弾の出る所は固定値を持たず、箱から決める。最初の掃射は `rest` 後。この関数は起動の条件を持たず、旗は `stepFortressGunNest` が見る（下の「起動の条件」）
- 掃射: 機体への水平の向きを、その発の掃射の中の位置で `-arcDeg/2` から `+arcDeg/2` まで等分に回し（`index` 0 が左端、`shots - 1` が右端。1発なら回さない）、`spread` の散らしを重ねる。1発ごとに機体の今の位置を狙い直す。1発のあと `wait` を `interval` にし、最後の1発のあと `rest` に戻す。掃射の途中で線が通らなくなったら、その掃射をやめて `rest` 待つ。乱数は `stream('battery')` から引く
- 起動の条件（SB-2045）: 台本の旗 `fortress-gun-awake` が立つまで、機関砲は撃たない（`stepFortressGunNest` が旗を見る。待ち `wait` も進めないので、起動から `rest` 秒後が最初の掃射）。旗は cue `fortress-gun-wake`（`enter fortress-approach`、`when` なし）が立てる。トーチカの区画を戦っている間は、射程 160m の中で線が通っても撃たれない。`fortress-approach` は問いのあとに `rearm` されるが、旗を立てるだけなので何度入っても同じ。起動の前に壊された機関砲は、旗が立っても撃たない（目標が倒れているので動かない）。旗は台本の状態 `flags` に入るので、チェックポイント・中断・retry で保たれる（保存の形は変わらず `SUSPEND_VERSION` はそのまま）
- 起動の前のシャッター（SB-2051）: 機関砲の前に装甲の板があり、旗が立つまで閉じている。これはボスの弾薬庫と同じ仕組みの `M1_SHUTTERS` の2つ目（`target` は `fortress-gun`、`opensWhen` は空、`opensOnFlag` は `FORTRESS_GUN_FLAG`、板は 16×10×1・`gap` 0.05）で、開く条件が目標でなく旗。`openShutters` は旗が立った次のフレームの `checkShutters` で開け、出来事 `shutterOpen` を1回出す
  - 閉じている間: 弾は目標の箱で止まるが体力は減らず（`damageTarget` の `shuttered`）、爆薬や拳も同じ。出来事 `hit` の `deflected` は true で、板の前面（箱の海側の面から `gap + d` の所）に火花を出す（トーチカの正面の弾きと同じ見せ方）。ソフトロックの候補にも円の中にも入れず（`fcsTargets` の `lockable`、`armoured`）、体力のバーもロック枠も出さない（`hudModel`）。目標は生きているので、狙いの線の止まりや陰になる相手の壁には数える。ボスのシャッター（旗で開かない）は `armoured` にならず、ロック枠も体力も今までどおり出る
  - 海を撃つ演出（`seaFire`）は閉じている間は止める。閉じた板の前から海を撃つと変なため。旗が立つと、シャッターが開いた次のフレームから続く
  - 見た目: 板は `THREE.Mesh`（`sb-shutter-fortress-gun`、壁の上に載る）。閉じている間、砲は `FORTRESS_SHUTTER_TUNE.sink` だけ壁の中へ沈む。開くと `openSec` 秒かけて、板が上の縁を止めたまま下から巻き上がり（`scale.y` が 1 から 0）、砲が元の高さまでせり出す（なめらかな往復、`syncWorld` の `rollShutter`）。巻き上がりの進みは板の `userData.open` に持つ。チェックポイント・中断で戻ったときに最初から開いている板は、巻き上げずに開いた形から始める。壊れた砲は動かさない
  - 起動の知らせ: 旗を立てる cue `fortress-gun-wake` が、無線 `m1.fortress-gun-wake`（「要塞の機関砲が出てくるぞ！」）を1回出す。開き切るまでの `openSec` と、最初の掃射までの `rest` が、予兆の間になる
  - 保存: シャッターの状態は `game.shutters` と台本の旗で決まり、中断・チェックポイントのコピーに入る（`shutters` は元から保存の対象）。シャッターの無い古い保存（機関砲の板より前）を読むときは、`restoreSuspend` が足りないシャッターを足し、旗が立っていれば開けておく（`SUSPEND_VERSION` はそのまま）
- 弾: 型 `FortressBullet`（`fort` に撃った目標の id）。速さ `bulletSpeed`、威力 `damage`、飛ぶ距離 `range`。扱いは敵の弾と同じ（機体・物・壊れていない目標・地面で止まり、機体に当たると装甲が減って `damaged` を出す）。`isHostileBullet` に入るので、敵の弾の線（`src/view/play.ts`）と敵の射撃の音（`src/view/sound.ts`）にそのまま乗る
- 主砲との違い: `newBattery` は `kind === 'gun'` の目標だけを `battery.guns` にする。`fortressGun` は入らず、主砲の機銃の値と動きは変えない
- 海を撃つ拍: `buildSeaFire` は `battery.guns` の後ろに `fortressGun` の目標を1つ足し、その箱から（主砲は `GUN_TUNE`、機関砲は `FORTRESS_GUN_TUNE` の）`muzzle`・`muzzleGap` の所に閃光（`sb-sea-flash`）と海へ向かう線（`sb-sea-tracer`）を出す。倒れた目標は何も出さない。艇の mesh は作らない（`camera.far` 260 の外で、要塞の前から海は見えない）。沈む艇の画は L7 の出現カットシーンで見せる
- 壁の上の波 `fortress-drop`: `fortress-gate` の cue が `spawn fortress-drop` を出し、`M1_WAVE_ENEMY['fortress-drop'] = ['assault', 'grunt', 'assault']` の3体が、海側の壁の上（`M1_WAVE_DROP['fortress-drop'] = FORTRESS_TUNE.wallH` = 12m）から海側へ降りる。場所は x −20・8・32、z −70 で、門（x −6〜6）と目標の箱（x 12〜28）を避ける。落ち方は `seawall-drop` と同じ `fall` で、海（+z）へ跳ねながら壁の海側に着地する
- テスト: 純粋な関数は `test/unit/fortress.test.ts`（`rest` 後の開始・`interval`・扇・射線が切れたら止まる・弾の出る所・同じ seed）、ゲームの中は `test/integration/fortressGun.test.ts`（開けた所では装甲が減り、遮蔽の陰では減らない・壊すと止まる・壁の上の波が降りて着地する・旗の前は撃っても体力が減らず火花が弾かれて照準も寄らない・旗のあとは当たって壊れる・中断とチェックポイントでシャッターが旗と合う）、`test/unit/battery.test.ts` の旗で開くシャッター、`test/integration/hud.test.ts` の目標の数、`test/e2e/battery.test.ts` の海を撃つ拍、`test/e2e/props.test.ts` の目標の高さとシャッター（閉じた沈み・巻き上がり・開いた高さ）。絵は `shots/fortress-gun-shutter.shots.ts`・`shots/fortress-detail.shots.ts`（SB-2052。壁・砲台・シャッターを前後で撮る）。形の寸法と三角形の数は `test/unit/fortModel.test.ts`

