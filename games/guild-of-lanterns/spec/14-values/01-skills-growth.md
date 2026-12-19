熟練の値は `MASTERY_TUNE` in `src/data/tune.ts`。すべて仮。段は `capPerLeague` で決まり、点の値と試合ごとの伸びはダンジョンで使うために残す。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `MASTERY_TUNE.thresholds` | 0 / 4 / 10 / 18 / 28 | 点; 段1〜5が始まる点 |
| `MASTERY_TUNE.winGain` | 4 | 点; 開いた試合に勝ったときの伸び |
| `MASTERY_TUNE.loseGain` | 1 | 点; 負けか引き分けのときの伸び |
| `MASTERY_TUNE.replayGain` | 1 | 点; 勝ち直しの試合で上がる伸び |
| `MASTERY_TUNE.benchShare` | 0.5 | 倍; 制覇で控えがもらう、`winGain` に対する割合 |
| `MASTERY_TUNE.capPerLeague` | 1 | 段; 制覇したリーグ1つで上がる段の上限 |
| `MASTERY_TUNE.slotRanks` | 3 / 5 | 段; 作戦の枠が1つ増える段 |
| `MASTERY_TUNE.statPerRank` | 0.03 | 倍; 段が1つ上がるごとに足す HP と攻撃の割合 |

範囲攻撃の値は `AOE_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `AOE_TUNE.total` | 2.1 | 倍; 範囲攻撃のダメージの総量（普通の攻撃に対する倍率） |
| `AOE_TUNE.minShare` | 0.3 | 倍; 範囲攻撃で敵1体が受けるダメージの下限 |
| `AOE_TUNE.maxShare` | 0.8 | 倍; 範囲攻撃で敵1体が受けるダメージの上限 |
| `AOE_TUNE.mpCost` | 15 | 範囲攻撃の MP |
| `AOE_TUNE.gaugeCost` | 1.5 | 倍; 範囲攻撃のあと、次の行動までのゲージ |

剣士の技の値は `TAUNT_TUNE`・`TRIP_TUNE`・`ASSAULT_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `TAUNT_TUNE.sec` | 4 | s; 挑発が敵の狙いを引きつける時間 |
| `TRIP_TUNE.spiritCost` | 6 | 足払いの気力 |
| `TRIP_TUNE.gaugeLoss` | 15 | 足払いが奪う行動ゲージ |
| `TRIP_TUNE.castDelaySec` | 0.6 | s; 足払いが詠唱・溜めの終わりを遅らせる量 |
| `ASSAULT_TUNE.spiritCost` | 6 | 突撃の気力 |
| `ASSAULT_TUNE.gaugePenalty` | 6 | 突撃のあと、行動ゲージが戻る量 |

弓使いの技の値は `INTERRUPT_TUNE`・`SLOW_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `INTERRUPT_TUNE.spiritCost` | 5 | 牽制射撃の気力 |
| `SLOW_TUNE.spiritCost` | 6 | 足止めの矢の気力 |
| `SLOW_TUNE.shotMul` | 0.7 | 足止めの矢の、普通の攻撃に対する倍率 |
| `SLOW_TUNE.sec` | 3 | s; 足止めの矢が敵のゲージの溜まりを遅くする時間 |
| `SLOW_TUNE.gaugeMul` | 0.7 | 倍; 遅くなっている間の、敵の行動ゲージの溜まり |

僧侶の技の値は `CLERIC_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `CLERIC_TUNE.healMpCost` | 7 | 回復の MP |
| `CLERIC_TUNE.healRatio` | 0.28 | 回復が与える、相手の最大 HP に対する割合 |
| `CLERIC_TUNE.wardMpCost` | 6 | 守りの祈りの MP |
| `CLERIC_TUNE.wardSec` | 5 | s; 守りの祈りがダメージを減らす時間 |
| `CLERIC_TUNE.wardTakenMul` | 0.6 | 守りの祈りを受けた味方が受けるダメージの倍率 |
| `CLERIC_TUNE.purifyMpCost` | 8 | 浄化の光の MP |
| `CLERIC_TUNE.purifyMul` | 1.5 | 浄化の光の、普通の攻撃に対する倍率 |

属性の相性の倍率は `ELEMENT_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ELEMENT_TUNE.strongMul` | 1.6 | 強い属性で攻撃したときの倍率 |
| `ELEMENT_TUNE.weakMul` | 0.7 | 弱い属性で攻撃したときの倍率 |
| `ELEMENT_TUNE.attackMul` | 1 | 属性の攻撃の、普通の魔法攻撃に対する倍率 |

会心の値は `CRIT_TUNE` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `CRIT_TUNE.chance` | 0.1 | 攻撃が会心になる割合 |
| `CRIT_TUNE.mul` | 2 | 会心のダメージの倍率 |

行の距離は `ROW_REACH` in `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ROW_REACH.frontFront` | 1 | 前列から相手の前列までの距離 |
| `ROW_REACH.frontBack` | 2 | 前列から相手の後列までの距離 |
| `ROW_REACH.backFront` | 2 | 後列から相手の前列までの距離 |
| `ROW_REACH.backBack` | 3 | 後列から相手の後列までの距離 |

職業の普通の攻撃の届く距離と、前列にいるときのダメージの倍率は `CLASS_TUNE` in `src/data/tune.ts`。すべて仮。

| 職業 | `reach` | `frontPenalty` |
| --- | --- | --- |
| 剣士 `swordsman` | 1 | 1 |
| 弓使い `archer` | 3 | 0.7 |
| 魔法使い `mage` | 3 | 1 |
| 僧侶 `cleric` | 3 | 1 |

レベルの伸びは `CLASS_TUNE` in `src/data/tune.ts`。1レベルあたりに足す値。すべて仮。

| 職業 | HP | 攻撃 | 防御 | 速さ | MP | 気力 |
| --- | --- | --- | --- | --- | --- | --- |
| 剣士 `swordsman` | 11 | 2 | 0.6 | 0.05 | 0 | 2 |
| 弓使い `archer` | 8 | 1.9 | 0.4 | 0.05 | 0 | 1.5 |
| 魔法使い `mage` | 7 | 2.4 | 0.3 | 0.05 | 2 | 0 |
| 僧侶 `cleric` | 7 | 1.8 | 0.3 | 0.05 | 2 | 0 |

育成の値は `GROWTH_TUNE` in `src/data/growth.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `GROWTH_TUNE.expBase` | 20 | 経験; 次のレベルまでの経験の基準 |
| `GROWTH_TUNE.expPower` | 1.5 | べき; 次のレベルまでの経験に掛けるレベルの指数 |
| `GROWTH_TUNE.maxLevel` | 30 | レベル; 経験から出せる最も高いレベル |
| `GROWTH_TUNE.guildLevelCap` | 5 / 10 / 15 / 20 / 30 | レベル; 制覇したリーグの数ごとのギルドの上限 |

伸び方は `GROWTH_PACE` in `src/data/growth.ts`。すべて仮。

| 伸び方 | `first` | `after` | `turnAt` |
| --- | --- | --- | --- |
| 早熟 `early` | 1.4 | 0.6 | 10 |
| 普通 `normal` | 1 | 1 | 10 |
| 大器晩成 `late` | 0.6 | 1.4 | 10 |

`first`・`after` は、レベルごとに足す職業の伸びの倍率。`turnAt` は `first` を使う最後のレベル。

伸び方の最深の差は `GROWTH_DEEP` in `src/data/growth.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `GROWTH_DEEP.early` | -10 | %; 早熟が最深のレベルに掛ける能力の割合 |
| `GROWTH_DEEP.normal` | 0 | %; 普通が最深のレベルに掛ける能力の割合 |
| `GROWTH_DEEP.late` | 10 | %; 大器晩成が最深のレベルに掛ける能力の割合 |

仲間ごとの伸び方と個人の成長の上限は `GuildMember.growthKind`・`GuildMember.growthCap`。くじの値は `MEMBER_GROWTH_POOL` in `src/data/memberPool.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `MEMBER_GROWTH_POOL.kinds` | 早熟 / 普通 / 大器晩成 | 伸び方; くじが引く伸び方の一覧 |
| `MEMBER_GROWTH_POOL.capMin` | 18 | レベル; 個人の成長の上限の最も低い値 |
| `MEMBER_GROWTH_POOL.capMax` | 33 | レベル; 個人の成長の上限の最も高い値 |
| `MEMBER_GROWTH_POOL.aptitude.stats` | HP / 攻撃 / 防御 / 速さ | 能力; 素質が選ぶ項目の一覧 |
| `MEMBER_GROWTH_POOL.aptitude.minStats` | 1 | 項目; 素質を持つ項目の最も少ない数 |
| `MEMBER_GROWTH_POOL.aptitude.maxStats` | 2 | 項目; 素質を持つ項目の最も多い数 |
| `MEMBER_GROWTH_POOL.aptitude.minPct` | -10 | %; 素質の割合の最も低い値 |
| `MEMBER_GROWTH_POOL.aptitude.maxPct` | 10 | %; 素質の割合の最も高い値 |
| `MEMBER_GROWTH_POOL.aptitude.stepPct` | 5 | %; 素質の割合の刻み幅 |

敵の値の伸びは `ENEMY_GROWTH` in `src/data/growth.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ENEMY_GROWTH.tableLevel` | 3 | レベル; `ENEMIES` の表の値のレベル |
| `ENEMY_GROWTH.hp` | 0.19 | 倍; 1レベルごとに足す、表の HP に対する割合 |
| `ENEMY_GROWTH.atk` | 0.13 | 倍; 1レベルごとに足す、表の攻撃に対する割合 |
| `ENEMY_GROWTH.def` | 0.05 | 倍; 1レベルごとに足す、表の防御に対する割合 |
| `ENEMY_GROWTH.speed` | 0.005 | 倍; 1レベルごとに足す、表の速さに対する割合 |

闘技場の敵のレベルは `ARENA_ENEMY_LEVELS` in `src/data/growth.ts`。すべて仮。

| リーグ | `start` | `step` | `max` |
| --- | --- | --- | --- |
| 見習いリーグ `novice` | 3 | 1 | 5 |
| 群れと強風のリーグ `horde` | 8 | 1 | 10 |
| 墓所と嵐のリーグ `crypt` | 14 | 0 | 14 |
| 深部のリーグ `deep` | 13 | 1.7 | 18 |

試合ごとの敵のレベルの上書きは `ARENA_MATCH_ENEMY_LEVELS` in `src/data/growth.ts`。すべて仮。

| 試合 `id` | 敵のレベル |
| --- | ---: |
| `cryptDeep` | 17 |
| `last` | 19 |
| `wornDown` | 17 |
| `flood` | 20 |
