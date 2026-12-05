# 4. 乱数

- 乱数は `src/logic/rng.ts` の1つの口からだけ引く。ほかで `Math.random` を呼ばない
- `rng()`: 全体の乱数。`seed(n)` で種を入れると、同じ種からは同じ並びになる
- `stream(name)`: 要素ごとの専用の乱数列。`field`・`fcs`・`map`・`craters`・`battle`（戦場の層の見た目: 煙・曳光弾・飛行機・砲弾穴）・`crowd`（戦場の層の歩兵ドロイドの波と砲撃の予定。ゲームの `step` が回す）・`shots`（機体の弾の散らし）・`enemies`（敵の弾の散らし）・`emplacements`（機銃座の掃射の散らし）・`mortar`（迫撃砲の狙いのずれ）・`battery`（砲台の機銃の散らし）・`pillboxes`（トーチカの弾の散らし）・`allyFx`（味方機と敵の曳光の散らし）・`trickle`（湧き続けの敵の場所。SB-2230）・`support`（歩兵の援護射撃で撃つ兵の選び。SB-2240）・`allyFire`（味方機の撃つ待ちの始まり。SB-2301）・`allyHit`（敵の弾を味方機へ向けるかの抽選。SB-2302）がある。種を入れると、種と `STREAM_SALT[name]` を混ぜた種から始まる
- 種を入れていないときは、どれも `Math.random` から引く

