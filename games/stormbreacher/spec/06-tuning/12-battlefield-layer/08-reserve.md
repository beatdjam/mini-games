# 予備兵力（SB-2320）

出撃の初めに `RESERVE_TUNE.start` 人を持つ。区画の掃討の増援 `SECTOR_TUNE.surge` 体と、全滅したときの `refill` 体は、この予備から出す（足りなければ残りだけ、0 なら出さない。`spendReserve` in src/logic/game.ts）。

区画を確保するたびに `perSecure` 人を予備へ足す（`addReserve`）。


確保待ちの区画で、待ち線へ歩く兵が `need` に足りず（1体以上は生きている）予備が残っているときは、足りない数を予備から出す（全滅の `refill` も予備 0 の細い補充も届かない隙間を埋める）。

予備が 0 の間は `RESERVE_TUNE.trickleSec` ごとに1体の歩兵が海側から歩いて上がってくる（`spawnCrowd` で1体。区画の待ち線が解けるまで。予備が戻ると止まる）。

予備は `GameModel.reserve`、尽きたあとの細い補充までの待ちは `GameModel.reserveT` に持ち、中断に保存するので `SUSPEND_VERSION`（src/logic/suspend.ts）を上げる。予備が 0 になったら無線 `m1.reserve-empty`（ja「予備兵力が尽きた！」／en「No reserves left!」、重さ `high`）を一度だけ出し、プレイの記録に終わりの予備の数と尽きた時刻を残す（`PlayLog.reserve`・`reserveEmptyAt`）。修理はしない。

値は `RESERVE_TUNE`（src/data/tune.ts。すべて仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `start` | 30 | 人。出撃の初めに持つ予備兵力 |
| `perSecure` | 4 | 人。区画を確保するたびに足す予備 |
| `trickleSec` | 10 | 秒。予備が 0 の間、1体ずつ歩いて上がる間隔 |
