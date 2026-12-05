# 区画（SB-2210）

区画は `M1_SECTORS` in src/data/sectors.ts の11区画で、手前から次の値を持つ。判定は `src/logic/sectors.ts` の純粋な関数で、`stepSectors` は毎フレーム、手前から見て最初の `stable` でない区画だけを見る。

| `id` | 海側の縁 `seaZ` | 陸側の縁 `landZ` | 待ち線 `holdZ` | 確保に要る人数 `need` | 反撃の敵の数 `counter` | 湧き続けの予算 `budget` | `goals` ほか |
| ---- | --- | --- | --- | --- | --- | --- | ---------- |
| `beach` | 170 | 129 | 132 | 6 | 9 | 24 | — |
| `line1` | 129 | 62 | 80 | 6 | 12 | 36 | — |
| `line2` | 62 | -11 | 30 | 6 | 18 | 48 | — |
| `pillboxes` | -11 | -40 | -6 | 6 | 24 | 60 | トーチカ `pillbox` |
| `cband` | -40 | -55 | -47 | 8 | 12 | 42 | `spawn`（海側の壁の上） |
| `gate` | -55 | -70 | -60 | 8 | 18 | 36 | `spawn`（海側の壁の上）、要塞の機関砲 `fortressGun` |
| `yard` | -70 | -100 | -85 | 8 | 0 | 18 | `spawn`（中庭）、`postRange`、`trickleOnEntry`、旗3つ |
| `plug` | -100 | -125 | -96 | 8 | 0 | 0 | `postRange`、`wardenDown` |
| `field1` | -125 | -175 | -150 | 10 | 18 | 54 | — |
| `field2` | -175 | -225 | -200 | 10 | 24 | 60 | — |
| `magazine` | -225 | -255 | -232 | 10 | 0 | 36 | 主砲2門 `gun` |

`goals` の意味は次のとおり。`pillboxes` はトーチカ `pillbox`、`gate` は要塞の機関砲 `fortressGun`。

`yard` は旗 `yard-1-clear`・`yard-2-clear`・`yard-3-clear` の3つ（中庭の3波。波の間に敵が0になっても、3つ立つまで掃討にしない。2波目は陸側の門で出るので、帯の敵だけでは見えない）。

`plug` は `wardenDown`（Warden が湧く前も、倒すまでも掃討にしない）。`magazine` は主砲2門 `gun`（弾薬庫そのもの `magazine` は入れない。壊すとミッションが終わる）。

`cband`・`field1`・`field2` と手前の4区画は `goals` を持たず、敵だけで掃討を決める。湧き続けの予算の合計は 414体、反撃の合計は 135体（別の数）。

`pillboxes` の待ち線は、トーチカの箱 z -19〜-11 の海側 5m。旗の名前は `PILLBOXES_DOWN_FLAG` in src/data/missions/m1.ts（`PILLBOXES_FLAG` と同じ）。

### 掃討

掃討（`idle` → `advancing`）は、自機の z が `seaZ - enterDepth` 以下で、z が `landZ` から `seaZ + seaMargin` までの生きている敵が0のとき（`y` のある矩形を持つ区画は、その壁の上にいる敵、とそこから飛び降りて空中にいる敵も数える。壁の上は `landZ` より海側に外れるため）、そのうえ区画の `goals` が全部倒れていること。

`goals` は任意の並びで、`{ kind: 'target', target: TargetKind }` はその種類の目標が1つでも `hp > 0`、`{ kind: 'flag', name }` は旗がまだ立っていない、`{ kind: 'wardenDown' }` は `script.wardenDown` が偽のとき立っている。目標の見方は `src/logic/sectors.ts` の `goalsStanding(sector, { targets, flags, wardenDown })` に1か所でまとめ、`sectorClear` と湧き続けの `scriptedFoeIn` が使う。

### 確保

確保（`advancing` → `secured`）は、待ち線へ歩く兵（`post` が null）のうち、z が `holdZ + arriveBand` 以下のものがその区画の `need` 体以上になったとき（割合ではなく決まった数なので、歩兵が減ると確保に要る人数は減らない）。生きている兵が0人では確保しない（`SECTOR_TUNE.refill` が予備兵力から次の波を出す）。

確保のフレームで着いた兵の数 `arrived` を記録し、着いた兵に持ち場を割り当て（「確保した区画に陣取る」）、すぐに `counter` へ移って `counterLeft` をその区画の `counter` にし、`sectorSecured` と `sectorCounter` を出す（`secured` は通るだけの段階）。

### 反撃

反撃（`counter`）の間は `counterEvery` ごとに1体ずつ `sectorSpawn` を出す。

`spawn`（矩形の並び）を持つ区画（`cband`・`gate`）は、i 番目（0から）の反撃を `zones[i % zones.length]` の矩形に割り当て、その矩形の奥行きの中央に、x は同じ矩形に当たる n 体で `minX`〜`maxX` を n 等分した中央に出す（どちらも海側の壁の上の左 x -33〜-9・右 x 29〜33・細い x 8〜10 の3つの矩形で、`cband` の4体と `gate` の6体を順に割り当てる）。

`spawn` の無い区画は、z が `landZ - counterBack` 内陸、x が `-counterSpread`〜`+counterSpread` に両端を含めて等間隔の点（`counter` が1なら x 0）。その点が地面の矩形 `rects` に `ENEMIES[counterKind].radius` 以内まで重なるなら、重からなくなるまで x を 2m ずつずらし（`spawn` の区画は矩形の x の範囲を出ない）、10回ずらしても重なるときは、`spawn` の区画は矩形の中の別の深さを同じように試し、それでも駄目なら最後に試した点に出す（反撃は必ず出る）。

ただし `y` のある矩形（海側の壁の上）の点は、その壁の上に立つのが目的なので地面の矩形の判定をせず、`y` も一緒に返す。

その点の `z` が `自機の z - SPAWN_AHEAD_TUNE.minAhead` より海側なら（湧き位置の矩形を持つ区画は、自機がその点より陸側に出たときだけ）、`spawn` を持たず `landZ` を `自機の z - minAhead` にした区画として `counterPoint` で出し直し、自機の前の帯に出す。

帯の点（移した点も）が要塞の壁を挟んで自機の反対側か要塞の両脇に来たら、自機の側の壁の手前（自機が中庭にいるときは、自機の前で中庭の幅の内）（`sideEdge`。壁の面から `SPAWN_AHEAD_TUNE.wallClear`）に出し直す（`wallSide`・`sideEdge` in src/logic/fortressSide.ts。壁の向こうに出た敵は壁を抜けられず溜まるため）。

`game.ts` が `counter-<区画 id>-<n>` の敵を `newEnemy` で作り（高さ `y`、壁の上なら `perchT = WALL_SPAWN_TUNE.perchSec`）、`awake` にして `enemies` と区画の `counterIds` に足す。

出し終わって `counterIds` の敵が全部 `hp <= 0` になったら `stable` にし、`arrived` が `weakArrived` 未満なら弱い支配 `weak` を立てて `sectorStable` を出す。次の区画は手前が `stable` になってから判定する。

### 待ち線

`sectorHold` は最後に `advancing` 以上になった区画の `holdZ` を返し、どれも無ければ `startHoldZ`（波打ち際）。手前から見て最初の `stable` でない区画が `idle` の間は、その区画へ歩兵の待ち線を前へ出す（`SectorsState.sweptZ` に区画ごとの掃討の深さを持つ）。

毎フレームの候補は、自機の z ＋ `SWEEP_TUNE.behind` 海側と、その区画の中の生きて起きている敵のいちばん海側の z ＋ `SWEEP_TUNE.gap` 海側のうち海側のほう（敵がいなければ自機の海側）で、候補が今の `sweptZ` より陸側ならそこまで進める（戻さない）。待ち線はその `sweptZ` と今の待ち線の陸側のほうだが、区画の `holdZ` より陸側へは出さない。

次の前線の区画の `sweptZ` はその海側の端から始め、要塞の壁に掛かる区画（`yard` 以降）は壁の海側の面 ＋ `SWEEP_TUNE.wallGap` から始める。その z が、まだ爆破を覚えていない防御線（`map.blasts` の `line`。同じ線のどれか1点が `script.blasts` にあれば開いている）の `line + SECTOR_TUNE.lineMargin` より内陸なら、その線の手前まで戻す。

確保の判定は区画の `holdZ` で見るので、線を開けるまで待っている間は確保にならない。

### 確保の知らせと演出

`sectorCleared` の無線は出さず（掃討は見出しとゲージが伝える）、待ち線が閉じた線に止められているときは `m1.sector-line-closed` で爆破を促す。

`held` は `magazine` が `secured` 以上になるまで真（`pillboxes` を確保しても、最後の `magazine` まで待ち線は解けない）。`counter` が 0 の区画（`yard`・`plug`・`magazine`。台本の波が反撃の代わり）は、確保のフレームの次にすぐ `stable` になり、確保の無線は `m1.sector-secured` になる（`sectorCounter` の event は無線を積まない）。

`sectorCleared`・`sectorSecured`・`sectorCounter`・`sectorSpawn`・`sectorStable` は `game.events` の出来事になるが、無線は、反撃がある区画なら `m1.sector-secured-counter`（「{sector}を確保。反撃が来るぞ！」）、無ければ `m1.sector-secured`（「{sector}を確保」）の1本と、弱い支配の `m1.sector-weak` だけを出し、掃討と安定は出さない。

`newGame` の `sectors: false`（広場）は区画を回さず、待ち線を `startHoldZ`・`held` を真のままにする。`yard` は `trickleOnEntry` を持ち、`idle` の間は自機が `seaZ - enterDepth` より陸側に入るまで湧き続けを出さない（罠の前に中庭を敵で埋めない）。

確保の瞬間は、無線（`m1.sector-secured` か `m1.sector-secured-counter`）に重ねて、ペイオフと同じ場所・同じ `PAYOFF_TUNE.headlineSec` の見出しに「区画確保」と区画の名前（`sector.<id>`）を出し、その下に小さく、区画が前線になってから確保までの時間（`frontAt` から `securedAt` まで、`0:42` の形）を出す。

前線になった時刻は、出撃時は `beach`、それ以外は手前の区画を確保したフレーム（湧き続けの `frontSector` が次の区画へ移る時と同じ。`applySecure` が書く）。

確保したフレームは `SECURE_TUNE.slowSec`・`SECURE_TUNE.slowScale` の弱いスローを入れ（残っているスローのほうが強い、つまり `scale` が `slowScale` より小さいときは置き換えない）、`SECURE_TUNE.calmSec` の間は戦線の湧き続けを止める（`stepTrickle` の `paused` に `game.secureCalmT > 0` を足す）。戦線ゲージでは確保した区画の帯を `SECURE_TUNE.flashSec` の間光らせる（`SectorFill.flash`）。

同じフレームに台本のペイオフがあるときは、スロー・凪・見出しとも強いペイオフだけを残し（確保の時にペイオフの見出しが出ていたときも、確保の見出しは出さない）、確保は区画の記録とゲージの光だけにする。

確保したフレームに自機の装甲を `SECURE_TUNE.armor`（仮）戻し、`MECH_TUNE.armor` を超えない。確保の時刻 `securedAt`・前線の時刻 `frontAt` は `SectorsState` に、湧き続けの休み `secureCalmT` は `GameModel` に入るので、中断の `SUSPEND_VERSION`（src/logic/suspend.ts）を上げる。

値は `SECTOR_TUNE`（src/data/sectors.ts）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `startHoldZ` | 160 | m。出撃時の待ち線（波打ち際） |
| `lineMargin` | 6 | m。閉じた防御線の手前で待つ余白 |
| `enterDepth` | 6 | m。区画に入ったと見る、海側の縁からの深さ |
| `seaMargin` | 10 | m。区画の海側の縁より海側で数える敵の範囲 |
| `arriveBand` | 8 | m。待ち線に着いたと見る距離 |
| `surge` | 12 | 体。掃討で予備兵力から足す増援（`PAYOFF_TUNE.surgeAllies` と同じ値） |
| `refill` | 12 | 体。全滅したときに予備兵力から出す補充 |
| `counterEvery` | 0.55 | 秒。反撃の敵を1体ずつ出す間隔 |
| `counterBack` | 12 | m。`spawn` の無い区画で、反撃の敵が `landZ` から内陸へ出る距離 |
| `counterSpread` | 60 | m。`spawn` の無い区画で、反撃の x の広がりの半分 |
| `weakArrived` | 8 | 体。これ未満の着いた兵で安定したら弱い支配 |
| `counterKind` | `grunt` | 反撃の敵の種類 |
| `postStayShare` | 0.5 | 割合。掃討で待ち線が動くとき、持ち場に残る歩兵 |

掃討の増援は、自機が先に進んでいれば海の縁ではなく自機の `BATTLE_TUNE.allySpawnBehind` 後ろに出る。

値は `SWEEP_TUNE`（src/data/sectors.ts。すべて仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `behind` | 10 | m。自機の少し海側まで待ち線を出す |
| `gap` | 18 | m。いちばん海側の生きている敵の少し海側で止める |
| `wallGap` | 0.6 | m。要塞の海側の壁に掛かる区画で、壁の海側の面から止める余白 |

前線の区画が `idle` の間、歩兵の待ち線はこの深さまで自機について行く。待ち線が要塞の海側の壁の厚みの中（壁の海側の面 ＋ `wallGap` から、陸側の面 − `wallGap` まで）に落ちるときは、門の口に立たないよう壁の海側の面で待ち、自機が壁の向こうへ十分進んでから通す。

値は `SECURE_TUNE`（src/data/sectors.ts。すべて仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `slowSec` | 0.15 | 秒。確保の瞬間の弱いスローの長さ |
| `slowScale` | 0.5 | 割合。その間の時間の進み |
| `calmSec` | 3 | 秒。戦線の湧き続けを止める長さ |
| `flashSec` | 0.8 | 秒。戦線ゲージで確保した区画の帯を光らせる長さ |
| `armor` | 30 | 装甲。確保したフレームに戻す量（`MECH_TUNE.armor` まで） |

見出しの長さはペイオフと同じ `PAYOFF_TUNE.headlineSec` を使う。
