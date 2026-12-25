潜行の値は `DIVE_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DIVE_TUNE.restHp` | 0.15 | 階の間で、生きている味方が最大 HP に対して取り戻す割合 |
| `DIVE_TUNE.restMp` | 0.2 | 階の間で、生きている味方が最大 MP に対して取り戻す割合 |
| `DIVE_TUNE.restSpirit` | 0.2 | 階の間で、生きている味方が最大の気力に対して取り戻す割合 |
| `DIVE_TUNE.expPerFloor` | 10 | 抜けた1階あたりの経験値（試作の潜行） |
| `DIVE_TUNE.moneyPerFloor` | 10 | お金; 抜けた1階あたりの `GuildProgress.money` |
| `DIVE_TUNE.materialsPerFloor` | 2 | 素材; 抜けた1階あたりの `GuildProgress.materials` |
| `DIVE_TUNE.defaultRetreatFloor` | 5 | 引き返す条件の「n階を突破した」が最初に選ぶ階（最後の階の1つ手前まで） |
| `DIVE_TUNE.defaultRetreatHpPct` | 50 | %; 引き返す条件の「味方の合計 HP」が最初に選ぶ割合 |
| `DIVE_TUNE.defaultRetreatAnyHpPct` | 50 | %; 引き返す条件の「誰か1人の HP」が最初に選ぶ割合 |
| `DIVE_TUNE.defaultRetreatMpPct` | 30 | %; 引き返す条件の「魔法使いの MP」が最初に選ぶ割合 |
| `DIVE_TUNE.retreatAnyHpPctSteps` | 30・50・70 | %; 引き返す条件の「誰か1人の HP」で選べる割合 |
| `DIVE_TUNE.carryCapacity` | 60 | 容量; 潜行の持ち帰りの上限（お金＋素材×`DIVE_TUNE.carryMaterialWeight`） |
| `DIVE_TUNE.carryMaterialWeight` | 3 | 容量; 素材1つが占める重み |
| `DIVE_TUNE.defaultRetreatCarryPct` | 100 | %; 引き返す条件の「持ち帰りが容量」が最初に選ぶ割合 |
| `DIVE_TUNE.retreatCarryPctSteps` | 50・80・100 | %; 引き返す条件の「持ち帰りが容量」で選べる割合 |

ギルドの潜行の経験は `DIVE_EXP_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DIVE_EXP_TUNE.floorExp` | 10 / 12 / 14 / 16 / 18 / 22 / 26 / 30 / 35 / 40 | 経験; 1階から順に、抜けたその階が1人に払う量（ダンジョンのレベル1あたり） |
| `DIVE_EXP_TUNE.lowLevelGap` | 5 | レベル; ダンジョンのレベルよりこれだけ上の仲間は経験を減らす |
| `DIVE_EXP_TUNE.lowLevelMul` | 0.5 | 倍; その仲間の経験に掛ける割合 |

ダンジョンの荒れの値は `DUNGEON_WEAR_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DUNGEON_WEAR_TUNE.max` | 20 | 荒れ; ダンジョンが持てる荒れの上限 |
| `DUNGEON_WEAR_TUNE.risePerFloor` | 1 | 荒れ; そのダンジョンの潜行が抜けた1階あたりに上がる分 |
| `DUNGEON_WEAR_TUNE.fallPerOther` | 1 | 荒れ; ほかのダンジョンの潜行が1回終わるたびに下がる分 |
| `DUNGEON_WEAR_TUNE.fallPerMatch` | 2 | 荒れ; 試合が1回終わるたびに下がる分 |
| `DUNGEON_WEAR_TUNE.minRewardPct` | 50 | %; 荒れが上限のときに残るお金と素材の割合 |
| `DUNGEON_WEAR_TUNE.quietBelow` | 5 | 荒れ; これより下は「静か」 |
| `DUNGEON_WEAR_TUNE.roughBelow` | 13 | 荒れ; これより下（`quietBelow` 以上）は「荒れ気味」、以上は「荒れている」 |

遭難の値は `WIPE_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `WIPE_TUNE.lostAfter` | 5 | 回; 遭難した仲間がロストするまでに、ほかの潜行か試合が終わってよい回数 |
| `WIPE_TUNE.reviveMaterials` | 10 | 素材; 倒れた仲間1人を蘇生する費用 |
| `WIPE_TUNE.safeAtOnce` | 0.8 | 割合; 遭難した直後に助けたときに無事に戻る仲間の割合 |
| `WIPE_TUNE.safeDropPerWait` | 0.175 | 割合; 遭難してから終わった潜行か試合1回につき下がる無事の割合 |
| `WIPE_TUNE.restAfter` | 3 | 回; 倒れた仲間が自然に戻るまでに終わってよい潜行か試合の回数 |
| `WIPE_TUNE.rescueSeed` | 1 | 種; 最初の救助の無事と倒れを決める種 |

連盟の救援の値は `LEAGUE_RESCUE_TUNE` in `src/data/dive.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `LEAGUE_RESCUE_TUNE.moneyPerMemberLevel` | 2 | お金; 遭難した仲間1人と、その仲間が待っていたダンジョンのレベル1つあたりの代金 |

ボスの値は `BOSSES` in `src/data/bosses.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BOSSES.forestLord.enemy` | `forestLord` | 森の主の敵の種類 |
| `BOSSES.forestLord.encounter` | `lord` | 森の主が待つ遭遇 |
| `BOSSES.forestLord.first.money` | 60 | お金; 初めて倒したときに足す額 |
| `BOSSES.forestLord.first.materials` | 20 | 素材; 初めて倒したときに足す数 |
| `BOSSES.forestLord.repeat.money` | 12 | お金; 2回目以降に倒したときに足す額 |
| `BOSSES.forestLord.repeat.materials` | 4 | 素材; 2回目以降に倒したときに足す数 |

仲間・スカウト・救助・施設・始めのお金・組の数の値は `GUILD_TUNE`・`SCOUT_TUNE`・`RESCUE_TUNE`・`FACILITY_TUNE`・`START_TUNE`・`PARTY_GROUP_TUNE` in `src/data/guild.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `GUILD_TUNE.rosterCap` | 8 | 人; 宿舎を建てる前の仲間の上限 |
| `PARTY_GROUP_TUNE.base` | 2 | 組; 作戦室を建てる前に持てる組の数 |
| `SCOUT_TUNE.candidates` | 3 | 人; 受付が持つスカウトの候補の数 |
| `SCOUT_TUNE.seed` | 1 | 種; 最初の候補の組 |
| `SCOUT_TUNE.minLevel` | 1 | レベル; 候補の今のレベルの下限 |
| `SCOUT_TUNE.levelBelowGuildCap` | 1 | レベル; 候補の今のレベルをギルドの上限より下に置く幅 |
| `SCOUT_TUNE.mageElements` | 2 | 属性; スカウトの魔法使いが使える属性の数 |
| `SCOUT_TUNE.freeBelow` | 3 | 人; 引退していない仲間がこれより少なく、誰も雇えないときに一番安い候補が無料になる。解雇と引退はこの人数を残す |
| `SCOUT_TUNE.price.base` | 20 | お金; スカウトの値段の基準 |
| `SCOUT_TUNE.price.perLevel` | 4 | お金; 候補の今のレベル1あたりに足す値段 |
| `SCOUT_TUNE.price.perGrowth` | 1 | お金; 伸びしろ1レベルあたりに足す値段 |
| `SCOUT_TUNE.price.perAptitude` | 1 | お金; 素質の合計1ポイントあたりに足す値段 |
| `RESCUE_TUNE.base` | 3 | お金; 救助の依頼の基準の値段 |
| `RESCUE_TUNE.perDungeonLevel` | 2 | お金; ダンジョンのレベル1つあたりに足す値段 |
| `RESCUE_TUNE.perFloor` | 1 | お金; 遭難した階1つあたりに足す値段 |
| `RESCUE_TUNE.perMember` | 3 | お金; 遭難した仲間1人あたりに足す値段 |
| `START_TUNE.money` | 30 | お金; 新しいギルドが持つお金 |
| `FACILITY_TUNE.barracks.placesPerStage` | 2 | 人; 宿舎の段階ごとに増える仲間の上限 |
| `FACILITY_TUNE.warRoom.placesPerStage` | 1 | 組; 作戦室の段階ごとに増える組の数 |
| `FACILITY_TUNE.training.placesPerStage` | 1 | 人; 訓練所の段階ごとに増える教師の数 |

施設の段階ごとの値段は `FACILITY_TUNE.<施設>.costs` in `src/data/guild.ts`。すべて仮。

| 施設 | 段階1 | 段階2 | 段階3 |
| --- | --- | --- | --- |
| 宿舎 `barracks` | お金 30・素材 10 | お金 60・素材 20 | お金 100・素材 40 |
| 作戦室 `warRoom` | お金 30・素材 10 | お金 60・素材 20 | お金 100・素材 40 |
| 訓練所 `training` | お金 24・素材 8 | お金 48・素材 16 | お金 80・素材 30 |

見習いの値は `APPRENTICE_TUNE` in `src/data/guild.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `APPRENTICE_TUNE.expBase` | 10 | 経験; 潜行か試合が1回終わるたびに入る経験 |
| `APPRENTICE_TUNE.expPerTeacherLevel` | 1 | 経験; 教師のレベル1あたりに足す経験 |

教師の継承の値は `INHERITANCE_TUNE` in `src/data/guild.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `INHERITANCE_TUNE.kinds` | 能力 / 技 / 条件 | 種類; 教師が弟子に渡せるもの |
| `INHERITANCE_TUNE.ability.pctOfCap` | 10 | %; 教師の個人の上限のうち、能力の割合として渡す分 |
| `INHERITANCE_TUNE.ability.generationMul` | 0.5 | 倍; 1つ後の世代に渡す能力の割合に掛ける値 |
| `INHERITANCE_TUNE.ability.stats` | HP / 攻撃 / 防御 / 速さ | 能力; 継承した能力が掛かる項目 |
| `INHERITANCE_TUNE.roundsPerStage` | 5 | 回; 潜行か試合をこなすたびに1つ数え、1区切りに要る回数 |
| `INHERITANCE_TUNE.stages` | 3 | 区切り; 継承が完了する区切りの数 |
| `INHERITANCE_TUNE.teacherApprentices` | 2 | 人; 教師1人が通算で教えられる弟子の数 |
| `INHERITANCE_TUNE.apprenticeInheritances` | 2 | 回; 弟子1人が受けられる継承の数 |
| `INHERITANCE_TUNE.capBoost.from` | 1 | レベル; 第1世代の教師が弟子の個人の上限を上げる最小の幅 |
| `INHERITANCE_TUNE.capBoost.to` | 3 | レベル; 弟子の個人の上限を上げる最大の幅 |
| `INHERITANCE_TUNE.capBoost.max` | 33 | レベル; 継承で上げられる個人の成長の上限の最も高い値 |

装備の値は `EQUIPMENT_TUNE`・`EQUIPMENT_ITEMS` in `src/data/equipment.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `EQUIPMENT_TUNE.arenaCapPct` | 30 | %; 装備が1つの能力に足せる上乗せの上限 |

効果は品の `effect.kind` と `effect.mul` で決まる。効果の種ごとに、`flyingAim` は弓使いの飛ぶ敵への倍率に掛け、`fastCast` は魔法使いと僧侶の行動ゲージの速さに掛け、`longTaunt` は挑発の秒数に掛け、`strongGuard` は守っているときに受けるダメージの倍率を割る。

| 効果 `kind` | 働く技 | 意味 |
| --- | --- | --- |
| `flyingAim` | 弓使いの飛ぶ敵への物理攻撃 | 飛ぶ敵への倍率を上げる |
| `fastCast` | 魔法使いと僧侶の行動ゲージ | 行動ゲージの溜まりを速くする |
| `longTaunt` | 剣士の挑発 | 挑発の秒数を延ばす |
| `strongGuard` | 守っているときの被ダメージ | 守っているときに受けるダメージを減らす |

| 品 `id` | 枠 | 使える職業 | 上乗せ（%） | 効果 | 値段 | 店に並ぶ上限 |
| --- | --- | --- | --- | --- | ---: | ---: |
| `ironSword` | 武器 | 剣士 | 攻撃 7 | — | 30 | 5 |
| `huntingBow` | 武器 | 弓使い | 攻撃 5・速さ 3 | — | 28 | 5 |
| `apprenticeStaff` | 武器 | 魔法使い | 攻撃 8・防御 -2 | — | 30 | 5 |
| `leatherArmor` | 防具 | 全員 | HP 5・防御 3 | — | 32 | 5 |
| `clothRobe` | 防具 | 全員 | HP 4・速さ 3 | — | 24 | 5 |
| `woodenCharm` | 装身具 | 全員 | HP 4・速さ 2 | — | 20 | 5 |
| `fighterBand` | 装身具 | 全員 | 攻撃 5・防御 -2 | — | 36 | 5 |
| `steelSword` | 武器 | 剣士 | 攻撃 10・防御 2・速さ -2 | — | 90 | 15 |
| `yewBow` | 武器 | 弓使い | 攻撃 9・速さ 5 | — | 80 | 15 |
| `prayerStaff` | 武器 | 僧侶 | 攻撃 8・HP 5 | — | 84 | 15 |
| `chainMail` | 防具 | 全員 | HP 8・防御 8・速さ -3 | — | 100 | 15 |
| `travelingCloak` | 防具 | 全員 | 防御 4・速さ 7 | — | 76 | 15 |
| `swiftAnklet` | 装身具 | 全員 | 速さ 8・防御 -3 | — | 70 | 15 |
| `guardianRing` | 装身具 | 全員 | HP 8・防御 6・攻撃 -2 | — | 110 | 15 |
| `knightBlade` | 武器 | 剣士 | 攻撃 18・防御 -4 | — | 220 | 30 |
| `sageStaff` | 武器 | 魔法使い | 攻撃 15・速さ 5・HP -5 | — | 210 | 30 |
| `highPriestStaff` | 武器 | 僧侶 | 攻撃 8・HP 9・防御 4 | — | 200 | 30 |
| `plateArmor` | 防具 | 全員 | HP 10・防御 14・速さ -5 | — | 240 | 30 |
| `mysticRobe` | 防具 | 全員 | HP 12・防御 5・速さ 4 | — | 190 | 30 |
| `heroMedallion` | 装身具 | 全員 | 攻撃 14・HP 6・速さ -4 | — | 230 | 30 |
| `windCharm` | 装身具 | 全員 | 速さ 15・攻撃 14・防御 -6 | — | 180 | 30 |
| `galeBow` | 武器 | 弓使い | 攻撃 4・速さ 2 | `flyingAim` ×1.25 | 120 | 15 |
| `chantCharm` | 装身具 | 全員 | 速さ 4 | `fastCast` ×1.15 | 106 | 15 |
| `tauntCharm` | 装身具 | 全員 | HP 4・防御 2 | `longTaunt` ×1.25 | 166 | 15 |
| `guardPlate` | 防具 | 全員 | HP 4・防御 4 | `strongGuard` ×1.25 | 150 | 15 |
| `eagleBow` | 武器 | 弓使い | 攻撃 8・速さ 4 | `flyingAim` ×1.5 | 300 | 30 |
| `starCharm` | 装身具 | 全員 | 速さ 7 | `fastCast` ×1.25 | 270 | 30 |
| `warCryCharm` | 装身具 | 全員 | HP 6・防御 3 | `longTaunt` ×1.5 | 346 | 30 |
| `aegisPlate` | 防具 | 全員 | HP 5・防御 8 | `strongGuard` ×1.5 | 360 | 30 |
