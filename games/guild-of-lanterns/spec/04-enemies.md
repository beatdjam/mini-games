## 4. 敵の性質

- 敵の種類は `ENEMIES` in `src/data/enemies.ts`。性質（`traits`）は、ガンビットの条件が探す目印になる。
  - 飛ぶ `flying`: 空中にいる間は近接が届かない。ときどき降りてくる。
  - 回復役 `healer`: ほかの敵が傷つくと、攻撃の代わりにその敵を回復する。回復する割合は `BATTLE_TUNE.healRatio`、回復を始める残り HP の割合は `BATTLE_TUNE.healerHpRatio`。
  - 硬い `tough`: 物理攻撃のダメージが `BATTLE_TUNE.toughPhysicalMul` 倍になる。魔法攻撃のダメージは `BATTLE_TUNE.toughMagicMul` 倍になる。
- 敵の行動には時間のかかるものがある。行動ゲージが溜まったあと、`BATTLE_TUNE.castSec` か `BATTLE_TUNE.chargeSec` だけ詠唱・溜めをしてから効く。定義は `enemyAct`・`resolveCast` in `src/logic/battle.ts`。
  - 祈祷師の回復は詠唱あり。
  - 大男の重い一撃は溜めあり。狙いは溜め始めに決まり、着弾のときにその大男を挑発した剣士がいればその剣士へ向く。ダメージは `BATTLE_TUNE.bruteHeavyMul` 倍。
  - 森の主の重い一撃は溜めあり。行動 `BATTLE_TUNE.forestLordChargeEvery` 回ごとに撃ち、狙いは溜め始めに決まり、着弾のときにその主を挑発した剣士がいればその剣士へ向く。ダメージは `BATTLE_TUNE.forestLordHeavyMul` 倍。
  - 森の主は HP が最大の `BATTLE_TUNE.forestLordSummonHpRatio` の割合を切ると1度だけ、取り巻きの狼を `BATTLE_TUNE.forestLordSummonWolves` 体、敵の空いた席に呼ぶ。狼は前列の空きを先に使い、前列が埋まっていれば後列に置く。
  - 嵐の範囲攻撃は詠唱あり。生きている味方すべてに `BATTLE_TUNE.stormAreaMul` 倍のダメージを与える。
  - 狙撃手は、後列にいる生きている味方のうち HP の割合が最も低い1人を狙う。後列に誰もいなければ、前列にいる生きている味方から同じ選び方で1人を狙う。挑発されていれば挑発した剣士を狙う。
  - 詠唱と溜めの間も行動ゲージは溜まる。止められるとゲージは空に戻る。
- 物理攻撃のダメージは、攻撃側の攻撃に `BATTLE_TUNE.physicalAtkMul` を掛け、相手の防御に `BATTLE_TUNE.physicalDefMul` を掛けて引く。
- 魔法攻撃のダメージは、攻撃側の攻撃に `BATTLE_TUNE.magicAtkMul` を掛け、相手の防御に `BATTLE_TUNE.magicDefMul` を掛けて引く。
- どちらのダメージも `BATTLE_TUNE.damageVarianceMin`〜`damageVarianceMax` の幅で振れ、最低 1 になる。
- 敵の届く距離は `ENEMIES.<kind>.reach` で、行の距離より遠い相手には届かない。
- 敵の属性は `ENEMIES.<kind>.element`。相性は3章。
- 敵の値は `ENEMY_GROWTH.tableLevel` のレベルの値として `ENEMIES` の表に置く。レベルが1つ上がるごとに、表の値に `ENEMY_GROWTH` の割合を足す。計算は `enemyStats` in `src/logic/growth.ts`。

| 敵 | 性質 | 属性 | 攻撃 | 届く距離 | HP | 攻撃 | 防御 | 速さ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 兵 `grunt` | なし | 土 | 近接 | 1 | 82 | 18 | 5 | 9 |
| 狼 `wolf` | なし | 風 | 近接 | 1 | 50 | 14 | 3 | 13 |
| 鳥 `harpy` | 飛ぶ | 風 | 近接 | 2 | 70 | 17 | 4 | 12 |
| 祈祷師 `shaman` | 回復役 | 火 | 魔法 | 3 | 75 | 12 | 4 | 8 |
| ゴーレム `golem` | 硬い | 土 | 近接 | 1 | 215 | 27 | 12 | 6 |
| 大男 `brute` | 硬い | 土 | 近接 | 1 | 290 | 34 | 9 | 7 |
| アンデッド `undead` | なし | 闇 | 近接 | 1 | 95 | 19 | 5 | 9 |
| 嵐 `storm` | 飛ぶ | 風 | 近接 | 2 | 160 | 21 | 16 | 10 |
| 亡霊 `revenant` | なし | 闇 | 近接 | 1 | 230 | 28 | 16 | 8 |
| 狙撃手 `sniper` | なし | 風 | 遠距離 | 3 | 58 | 25 | 4 | 11 |
| 森の主 `forestLord` | なし | 土 | 近接 | 1 | 795 | 24 | 9 | 7 |
