# 歩兵ドロイド

## 進行

進行は `logic/battle.ts`（three も DOM も読まない）。`BattleState` は歩兵ドロイド `crowd` と次の砲撃までの秒 `shellT`。

`newBattle(rng, bounds, tune, holdZ = null, nests = [])` が `crowd.holdZ` と `crowd.nests`（機銃座の場所）を入れる。
`stepBattle(state, rng, dt, tune, at, held = false, infantry = null, walls = [])` が歩兵ドロイドを進め（`stepCrowd(crowd, rng, dt, tune, held, at.z, walls)`）、`shellT` が 0 になったら砲撃を1発落とす（`at` は機体の位置）。

砲撃の場所は `at` から `shellNear`〜`shellFar` m の輪の中で、引く乱数は距離、角度の順。

揺れは `shellShake * 10 / max(10, 距離)`。最初の1発は `shellEvery` の半分の秒、あとは `shellEvery` ごと。歩兵ドロイドは同時に `MAX_SOLDIERS` まで。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `FX_TUNE.shellEvery` | 10 | 秒。砲撃の間隔 |
| `FX_TUNE.shellNear` | 17 | m。着弾する輪の内側 |
| `FX_TUNE.shellFar` | 70 | m。輪の外側 |
| `FX_TUNE.shellShake` | 0.14 | m。10m 離れた着弾が足す揺れ |
| `MAX_SOLDIERS` | 1200 | 体。同時に出す歩兵ドロイドの上限 |

## 歩兵ドロイドの追い付き（SB-2044）

待ち線を離れて歩くドロイドは、機体より海側へ `allyCatchGap` 以上遅れると `catchUp` in src/logic/crowd.ts が `allySpeed` に1〜`allyCatchMul` の倍率を掛ける。倍率は `allyCatchGap` の2倍の遅れで最大。機体の前や横なら1。

機体の z は `stepBattle` の `at` から `stepCrowd` へ渡り、`Crowd.leaderZ` に残る。新しい波（`spawnWave`）は、機体が海の縁から `allySpawnBehind` 以上進んだあとは、海の縁ではなく機体の `allySpawnBehind` 後ろから出す。浜と線1のうちは海の縁。

`BATTLE_TUNE` の3つの値が `PLAY_BATTLE_TUNE` に入り、`#view-squad` の調整パネルで触れる。

## 歩兵ドロイドの分隊（SB-1610）

本体の波は `BATTLE_TUNE.allies` 体で、そのうち `squads` 隊 × `squad` 体が分隊として来る。

`spawnWave` は分隊ごとに `crowd.nests` の機銃座を先頭から順に1つ選び、その x のまわり `SQUAD_NEST_SPREAD` に寄せて海側から出す。隊のドロイドは `SQUAD_GAP_X`・`SQUAD_GAP_Z` の楔（横3・後ろ2）に置く。残りの10体は幅いっぱいに散らばる。

分隊のうち `squadFallShare` の体は `fallAt` にその機銃座の場所を持ち、`stepCrowd` が `squadFallRadius` に入った所で倒す（`alive = false`・`fallen++`・`fell` に足す）。本体の `BATTLE_TUNE.squadFallShare` は 0 なので台本で倒れる兵はいない（`#view-fx` の `FX_TUNE` も 0）。分隊は機銃座へ歩き、機銃座の射撃が体力を削って倒す（「歩兵の体力と敵の射撃」）。

`squads` か `squad` が 0 なら分隊を作らず、すべてが幅いっぱいに散らばる。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `SQUAD_NEST_SPREAD` | 3 | m。分隊を機銃座の x のまわりに寄せる幅 |

## 着弾の近くの歩兵（SB-1610）

砲撃が落ちたフレーム、`stepBattle` が `shellFallRadius` の中の生きている歩兵ドロイドに `shellFallShare` の確率で当たりを付け、`fell` に足す。乱数は砲撃の距離・角度の後に引くので、着弾の場所を動かさない。

本体では当たりが体力を削り（`INFANTRY_TUNE.shellDamage`、陣取った・待ち線で待つ兵は `shellDamageProne`）、0 で倒れる（純粋な `hurtNear` in src/logic/crowd.ts。`stepBattle` には `INFANTRY_TUNE` を渡し、倒れた兵は `shellFell` で返す）。`stepBattleLayer` は、機体を狙う迫撃砲・地雷の爆発（`shellLand`・`mineBlast` の出来事）でも `hurtNear` を呼び、その近くの歩兵の体力を同じ値で削る。

`#view-fx` は `INFANTRY_TUNE` を渡さず、`fallNear` の即死のまま（`BATTLE_TUNE.squads`・`BATTLE_TUNE.squad`・`BATTLE_TUNE.squadFallShare`・`BATTLE_TUNE.squadFallRadius`・`BATTLE_TUNE.shellFallRadius`・`BATTLE_TUNE.shellFallShare` がすべて 0 なので、分隊も着弾の倒れも起きない）。

## 待ち線と区画（SB-2020）

本体の歩兵ドロイドの待ち線は、戦線の区画で決まる（「区画」の `M1_SECTORS`）。前線の区画（手前から見て最初の `stable` でない区画）がまだ `idle` の間は、歩兵の待ち線がその区画へ少しずつ前へ出る。

深さは `SectorsState.sweptZ` に区画ごとに持つ。自機の `behind` 海側まで、区画の中に生きて起きている敵がいればいちばん海側の敵の `gap` 海側で止まる（敵のいない区画では自機の海側まで）。陸側へは進むだけで戻さず、区画の `holdZ` より陸側へは出ない。

次の前線の区画はその海側の端（要塞の壁に掛かる区画は壁の海側の面）から始める。

区画を掃討したフレームに `Crowd.holdZ` がその区画の値へ動き（ただしその値が、まだ開いていない防御線より内陸なら、`line + lineMargin` の海側で待つ。`sectorHold` が台本の爆破 `script.blasts` と `map.blasts` の `line` から決める）、`holdT` が 0 に戻る。爆破で線が開くと待ち線が区画の値へ動き、待っていた歩兵が穴から流れ込む。

`holdZ` では区画が確保されるまで待つ（`sectorHold` の `held`。`magazine` が確保されると偽になり、奥へ歩く）。`Crowd.holdZ` は待つ z（null なら待たない）。

`stepCrowd` の `held` が真で `holdZ` が null でないとき、生きている歩兵ドロイドの z は `holdZ` より小さくならず（`lineZ` の判定より前に戻すので `through` を増やさない）、新しい波も出さない（待つ間に `MAX_SOLDIERS` へ近づかないため）。

待つ間は `allyDeathRate` の抽選をせず、待ち線に着いたドロイドは `waited` を立てて、`held` が偽になった後もその抽選で倒れない（敵の射撃・着弾・分隊の機銃では倒れる）。本体の `BATTLE_TUNE.allyDeathRate` は 0 なので、歩いている間もこの抽選では倒れない（`#view-fx` は `FX_TUNE` の 0.1 のまま）。

待ち線で待つ間に減るのは、実際の砲撃・地雷・爆発・敵の射撃に巻き込まれたときだけ（`hurtNear` と機銃。本体の `PLAY_BATTLE_TUNE` の `holdLossRate`・`holdLossRamp`・`holdLossMax` は 0 なので、待つだけでは倒れない。この仕組みは `#view-fx` 用に `FX_TUNE` に残る）。

上陸の開幕の「浜で味方が倒れる」演出（艇・沈没のカットシーン・波の中の倒れ方）は台本のカットシーン側で、この待ち線の損耗とは別に残る。

待っているドロイドはその場で横揺れも歩きもせず、向きは陸（yaw 0）にする。`held` が偽で、待っていないドロイドは `lineZ` まで歩き、本体では `allyDeathRate` 0 なので抽選では倒れない。`spawnWave` は `lineZ` だけを毎回設定し、`holdZ` は変えない。

`stepBattleLayer` in src/logic/game.ts が `stepSectors` を回し、`sectorHold` の待ち線と `held` を `stepBattle(game.battle, stream('crowd'), dt, game.battleTune, game.mech, hold.held, INFANTRY_TUNE, walls)` へ渡す（`walls` は「要塞の壁と門」。広場では渡さない）。

待つ間も、生きている歩兵が0人になったら `refill` 体の波を予備兵力から `spawnCrowd` で出す（海の縁、または自機の `allySpawnBehind` 後ろ。足りなければ残りだけ、0 なら出さない。`holdT` は 0 に戻す）。

予備兵力が 0 の間は、それとは別に `trickleSec` ごとに1体が海側から歩いて上がってくる。

区画はチェックポイント・中断に入り、復帰のときは `sectorHold` の待ち線で群れを作り直す。`#view-fx` は `buildBattle` に `holdZ` を渡さず（null）、`held` も渡さないので待たない。

## 確保した区画に陣取る（SB-2262）

区画を確保したフレームに、その区画の待ち線に着いた歩兵（`arrivedSoldiers`。すでに持ち場にいる兵は除く）それぞれへ持ち場 `Soldier.post` を割り当てる。点は純粋な `sectorPosts` in src/logic/sectors.ts が選ぶ。

区画の中の遮蔽物（`rects` のブロック・ハリネズミ・低い壁・残骸などと、`props` のクレーター）の海側（敵は陸側から来るので、遮蔽物の陰になる側）の面から `POST_COVER_GAP` 海側の点を x の順に区画の幅へ均して優先する。足りない分は区画の待ち線にマップの幅いっぱい（左右 `POST_EDGE` 内側）へ等間隔に並べる。

要塞の中の区画（`yard`・`plug`）は `postRange` を持ち、どちらの点もその中に収める（壁の外の点には海側の門から歩いて着けない）。点は区画とマップの z の範囲（海へ出ない）に収め、ブロックなどの `rects` から `POST_CLEAR` 以上離れた所だけを使う（待ち線上の点が塞がっていれば x にずらす）。兵と点はどちらも x の順に組み、歩く兵が交差しない。

兵は `stepCrowd` が `BATTLE_TUNE.allySpeed` でその点へ歩き、着くと止まって向きを陸（yaw 0）にし、`view/battle` は待ち線と同じしゃがみ（`ready`）で描く。

次の区画を掃討したフレームに `releasePosts` が持ち場の歩兵の `SECTOR_TUNE.postStayShare` を残し、残りを待ち線へ進ませる。`arrivedSoldiers` は持ち場の兵も着いた兵として数えるので、援護射撃は持ち場の兵も使う。

確保の判定（`sectorSecured`）は前の区画に残った持ち場の兵を数えず、待ち線へ歩く兵（`post` が null）だけで、その区画の `need` 体が待ち線に着いたかを見る（割合ではなく決まった数。歩く兵がいなければそのまま確保）。

`releasePosts` は少なくとも1体を進ませる。歩兵は中断に保存しないので `SUSPEND_VERSION`（src/logic/suspend.ts）は上げない。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `POST_COVER_GAP` | 1.5 | m。遮蔽物の海側の面から持ち場を離す距離 |
| `POST_EDGE` | 3 | m。マップの左右の端から内側 |
| `POST_CLEAR` | 0.8 | m。`rects` から持ち場を離す距離 |
