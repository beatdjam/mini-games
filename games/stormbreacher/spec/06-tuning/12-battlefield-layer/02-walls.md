# 要塞の壁と門（SB-2284）

本体の歩兵は要塞の壁を素通りしない。`stepBattle` の最後の引数 `walls`（`readonly GroundRect[]`、既定は空）に `game.rects` から選んだ壁を渡し、`stepCrowd(crowd, rng, dt, tune, held, leaderZ, walls)` が歩くときに見る。

壁にするのは要塞の箱の物だけ（`kind` が `fortWall` の物の矩形。`crowdWalls` in src/logic/game.ts が `game.rects` と `game.propRefs` を突き合わせて選ぶ）で、中庭の遮蔽・ハリネズミ・防波堤・防波堤の坂は壁にしない（陣取る兵は `standable` が避けるだけ）。

歩兵は壁の矩形に `CROWD_WALL_TUNE.wallRadius` 以内に入れない（入る移動は移動前の位置へ戻し、x か z の片方だけで滑り、どちらも駄目ならそのフレームは動かない）。

進む先（待ち線か持ち場）が壁より陸側で、まだ壁の海側にいる兵は、`CROWD_GATES`（海の門。x 0、`FORTRESS_TUNE.seaGate` 幅）の手前（海側の面から `gateMargin` 海側）へ x を寄せてから門をまっすぐ通り、そのあと本来の待ち線・持ち場へ向かう。門より海側で歩く先も海側なら、そのまま歩く。

陣取る兵（`post`）も同じ経路と守りを使う。

陸の門は戸が `collapse` で爆破まで閉じているので `CROWD_GATES` に入れない。爆破で戸・陸側の壁・左右の壁が `game.rects` から消えてから、その場所を通れる（海側の壁は残る）。壁の矩形は毎フレーム `game.rects` から選び直すので、爆破で消えた壁は次のフレームから無い。

壁が空（広場 `sectors: false` と `#view-fx`。どちらも `stepBattle` に `walls` を渡さない）なら、動きも乱数の順も変わらない。

`Soldier` に項目は足さず、歩兵は中断に保存しないので `SUSPEND_VERSION`（src/logic/suspend.ts）も上げない。値は `CROWD_WALL_TUNE`（仮）、門は `CROWD_GATES`（どちらも src/data/fortress.ts）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `FORTRESS_TUNE.seaGate` | 12 | m。海の門の幅 |
| `CROWD_WALL_TUNE.wallRadius` | 0.6 | m。歩兵が壁の矩形に入らない距離 |
| `gateMargin` | 2 | m。門の手前まで x を寄せる距離 |
