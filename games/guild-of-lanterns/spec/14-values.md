## 14. 値

定義場所は `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BATTLE_TUNE.dt` | 0.1 | s; 1刻みの時間 |
| `BATTLE_TUNE.maxSec` | 90 | s; 戦闘の上限。過ぎたら引き分け |
| `BATTLE_TUNE.gaugeMax` | 30 | 行動ゲージの満タン |
| `BATTLE_TUNE.gaugePerSpeed` | 1 | 速さ1あたり、1秒に溜まるゲージ |
| `BATTLE_TUNE.physicalAtkMul` | 1 | 物理攻撃の攻撃側の倍率 |
| `BATTLE_TUNE.physicalDefMul` | 1 | 物理攻撃の防御側の倍率 |
| `BATTLE_TUNE.magicAtkMul` | 1.2 | 魔法攻撃の攻撃側の倍率 |
| `BATTLE_TUNE.magicDefMul` | 0.5 | 魔法攻撃の防御側の倍率 |
| `BATTLE_TUNE.toughPhysicalMul` | 0.65 | 硬い敵が受ける物理攻撃の倍率 |
| `BATTLE_TUNE.toughMagicMul` | 1.2 | 硬い敵が受ける魔法攻撃の倍率 |
| `BATTLE_TUNE.archerFlyingMul` | 1.8 | 弓使いが飛ぶ敵に与える物理攻撃の倍率 |
| `BATTLE_TUNE.guardTakenMul` | 0.4 | 守っている間に受けるダメージの倍率 |
| `BATTLE_TUNE.healerHpRatio` | 0.5 | 回復役が回復を始める、相手の残り HP の割合 |
| `BATTLE_TUNE.healRatio` | 0.18 | 回復役が与える、相手の最大 HP に対する割合 |
| `BATTLE_TUNE.flyingAirSec` | 3 | s; 飛ぶ敵が空中にいる時間 |
| `BATTLE_TUNE.flyingLandSec` | 0.8 | s; 飛ぶ敵が降りている時間 |
| `BATTLE_TUNE.damageVarianceMin` | 0.85 | ダメージの振れの下限 |
| `BATTLE_TUNE.damageVarianceMax` | 1.15 | ダメージの振れの上限 |
| `BATTLE_TUNE.tauntSpiritCost` | 7 | 挑発の気力 |
| `BATTLE_TUNE.heavyBlowSpiritCost` | 7 | 強打の気力 |
| `BATTLE_TUNE.heavyBlowMul` | 2.2 | 強打の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.heavyBlowGaugePenalty` | 6 | 強打のあと、行動ゲージが戻る量 |
| `BATTLE_TUNE.aimedShotSpiritCost` | 6 | 狙い撃ちの気力 |
| `BATTLE_TUNE.aimedShotMul` | 1.5 | 狙い撃ちの、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.aimedShotToughMul` | 1.5 | 狙い撃ちの、硬い敵に足す倍率 |
| `BATTLE_TUNE.aimedShotGaugePenalty` | 6 | 狙い撃ちのあと、行動ゲージが戻る量 |
| `BATTLE_TUNE.doubleShotSpiritCost` | 5 | 連射の気力 |
| `BATTLE_TUNE.doubleShotMul` | 0.75 | 連射の、1回あたりの倍率 |
| `BATTLE_TUNE.elementMpCost` | 8 | 属性の攻撃の MP |
| `BATTLE_TUNE.mendMpCost` | 6 | 小回復の MP |
| `BATTLE_TUNE.mendHealRatio` | 0.16 | 小回復が与える、相手の最大 HP に対する割合 |
| `BATTLE_TUNE.castSec` | 1.6 | s; 詠唱の長さ |
| `BATTLE_TUNE.chargeSec` | 1.4 | s; 溜めの長さ |
| `BATTLE_TUNE.bruteHeavyMul` | 1.7 | 大男の溜めた一撃の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.forestLordHeavyMul` | 1.9 | 森の主の溜めた一撃の、普通の攻撃に対する倍率 |
| `BATTLE_TUNE.forestLordChargeEvery` | 3 | 回; 森の主が重い一撃を放つ間隔（行動回数） |
| `BATTLE_TUNE.forestLordSummonHpRatio` | 0.5 | 割合; 森の主が狼を呼ぶ、残り HP が最大を下回る割合 |
| `BATTLE_TUNE.forestLordSummonWolves` | 2 | 体; 森の主が呼ぶ狼の数 |
| `BATTLE_TUNE.stormAreaMul` | 0.55 | 嵐の範囲攻撃が、味方1人に与えるダメージの倍率 |
| `GAMBIT_TUNE.slots` | 3 | 1人が持てるルールの数 |
| `GAMBIT_TUNE.lowSelfHpPct` | 30 | %; 自分の HP が低いと見る割合 |
| `GAMBIT_TUNE.lowAllyHpPct` | 30 | %; 味方の HP が低いと見る割合 |
