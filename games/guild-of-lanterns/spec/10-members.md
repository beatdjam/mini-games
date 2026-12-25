## 10. 仲間と気質

- ギルドの仲間は、8つの枠（`ROSTER_ORDER`）と、スカウトで来る人。枠は職業・列・魔法使いの属性・熟練の技を持ち、人は顔・髪の色・名前・気質・伸び方・伸びしろ・素質・キャラの条件を、ギルドの種からくじで決める。定義は `ROSTER` in `src/data/roster.ts`、くじの表は `FACE_POOL`・`NAME_POOL`・`MEMBER_CONDITION_POOL`・`MEMBER_GROWTH_POOL` in `src/data/memberPool.ts`、くじは `guildMembers`・`drawLook` in `src/logic/guild/memberPool.ts`。
  - 同じ種と同じ、名前に使った一覧・顔に使った一覧なら、同じ人を引く。種は `GuildProgress.guildSeed` に保存する。
  - 最初は剣士2人・弓使い1人・魔法使い1人の4人。リーグの制覇で4人来る。来る時と職業・列は枠が決める。
  - 顔は職業ごとの表から引き、見た目の性別と年を持つ。顔ごとの色の候補は元の色と3色で、元の色は `ORIGINAL_FACE_COLOR`。色はファイル名の顔 id の後ろに色の名前を付ける。色違いの絵が無い組み合わせは元の色の絵を使う。仲間は `GuildMember.face`・`GuildMember.faceColor` に保存する。
  - 名前は職業と見た目に合う候補から引く。同じギルドに同じ名前は2人出さない。
  - 前列・後列は枠の列から始め、戦う前に席を選べる。
  - 出るのは `partySeats` 人まで。誰を出すかは組む前の選択になる。
  - 最初に出るのは3人で、剣士・弓使い・魔法使いが1人ずつ。残る1人は闘技場の組に入らない。
  - 闘技場の組と潜る組は別に選び、片方を変えても他方は変わらない。闘技場の組は闘技場の組む画面で、潜る組は出発の画面で仲間のチップから選ぶ（12章・15章）。
  - 出せる人数は `PARTY_TUNE.seats` から始まり、見習いリーグの制覇で1人増える。
- 気質は `TEMPERAMENTS` in `src/data/roster.ts`。使える作戦と使えない作戦を表で持つ。
  - 慎重は守りの行動と、HP・詠唱を見る相手の選び方を使える。攻めの一部を使えない。
  - 勇敢は攻めの技を使える。守りの一部を使えない。
  - 作戦の枠は「作戦の一覧の枠 + 気質の差 + 熟練の段の差」で決める。`memberSlotsFor`。熟練は段3と段5で1つずつ増える。
- 気質で使えない作戦は、その仲間の組む欄に出さない。保存に残っていても落とす。`normalizeMemberRules` in `src/logic/arena.ts`。
- 魔法使いの仲間は、枠が使える属性を持つ。`MAGE_ELEMENTS` in `src/data/roster.ts`。
  - 使えない属性の行動と、その属性を指す `enemyWeakTo` は、その仲間の組む欄に出さない。保存に残っていても落とす。`memberActions`・`memberRuleAllowed` in `src/logic/arena.ts`。
  - 魔法使い以外の職業と、確かめの道具の固定の並びは、属性で行動を制限しない。
- ルールは仲間ごとに持つ。誰かを出し直しても、その人の組んだルールは残る。

| 気質 | 作戦の枠の差 | 使えない行動 |
| --- | --- | --- |
| 慎重 `cautious` | +1 | 突撃 `assault`・強打 `heavyBlow` |
| 勇敢 `brave` | 0 | かばう `coverFront`・後列へ下がる `moveBack` |

| 枠 `id` | 職業 | 列 | 来る時 |
| --- | --- | --- | --- |
| `swordsman-1` | 剣士 | 前列 | 最初から |
| `swordsman-2` | 剣士 | 前列 | 最初から |
| `archer-1` | 弓使い | 後列 | 最初から |
| `mage-1` | 魔法使い | 後列 | 最初から |
| `cleric-1` | 僧侶 | 後列 | 見習いリーグの制覇 |
| `archer-2` | 弓使い | 後列 | 群れと強風のリーグの制覇 |
| `mage-2` | 魔法使い | 後列 | 墓所と嵐のリーグの制覇 |
| `swordsman-3` | 剣士 | 前列 | 深部のリーグの制覇 |

- 仲間が使える条件は、全員共通・職業・キャラの3段。定義は `COMMON_CONDITIONS`・`CLASS_CONDITIONS` in `src/data/roster.ts`、キャラの条件の候補は `MEMBER_CONDITION_POOL` in `src/data/memberPool.ts`。
  - 全員共通は `nearestEnemy`・`selfHpBelow`・`alwaysSelf`・`backRowEnemy`。
  - キャラの条件は、その職業の候補から1つをくじで決め、仲間が保存する（`GuildMember.condition`）。
  - 行動に合う条件だけを組む欄に出す。`memberConditions` in `src/logic/arena.ts`。

| 職業 | 最初から持つ条件 |
| --- | --- |
| 剣士 `swordsman` | `enemyTargetingSelf`・`enemyTargetingAlly` |
| 弓使い `archer` | `flyingEnemy`・`healerEnemy`・`castingEnemy` |
| 魔法使い `mage` | `enemyCountAtLeast`・`enemyWeakTo`・`toughEnemy` |
| 僧侶 `cleric` | `allyHpBelow`・`frontAlly` |

| 職業 | キャラの条件の候補 |
| --- | --- |
| 剣士 `swordsman` | `lowestHpEnemy`・`frontAlly`・`toughEnemy` |
| 弓使い `archer` | `lowestHpEnemy`・`enemyTargetingAlly` |
| 魔法使い `mage` | `frontAlly`・`lowestHpEnemy` |
| 僧侶 `cleric` | `enemyTargetingAlly` |

| 枠 `id` | 使える属性 |
| --- | --- |
| `mage-1` | 火・水 |
| `mage-2` | 風・土・光 |

### 育成

- 仲間は経験から出るレベルを持つ。経験はダンジョンでだけ入り、闘技場では入らない（12章）。定義は `experienceForLevel`・`levelForExperience` in `src/logic/growth.ts`。
  - 次のレベルまでの経験は `GROWTH_TUNE.expBase` × レベルの `GROWTH_TUNE.expPower` 乗を四捨五入した値。
  - 経験は `GuildProgress.memberExp` に仲間ごとに貯める（11章）。
- ギルドの上限のレベルは、制覇したリーグの数で `GROWTH_TUNE.guildLevelCap` から決める。仲間のレベルはこの上限までしか上がらない。
  - 最初の仲間は、`GROWTH_TUNE.guildLevelCap` の最初のレベルに当たる経験から始める。
  - リーグの制覇で加わる仲間は、その制覇の前の上限のレベルに当たる経験を持って加わる。
  - 上限に届いた仲間には経験がそれ以上入らない。入らなかった分は捨てる。`clampExperience` in `src/logic/growth.ts`。
- 仲間ごとに伸び方と個人の成長の上限を持つ。仲間は `GuildMember.growthKind`・`GuildMember.growthCap` に保存し、くじの値は `MEMBER_GROWTH_POOL` in `src/data/memberPool.ts`、伸び方の割合は `GROWTH_PACE` in `src/data/growth.ts`。
  - 早熟は `turnAt` のレベルまで伸びが大きく、そのあとは小さい。大器晩成はその逆で、普通はどのレベルも同じ割合。
  - 伸び方は2章の職業の伸びを各レベルに配る割合になる。`turnAt` より深いレベルでは、早熟と大器晩成の伸びは普通の伸びに近づく。
  - 最深のレベルでは `GROWTH_DEEP` の割合が能力に掛かる。大器晩成は `GROWTH_DEEP.late` だけ高く、早熟は `GROWTH_DEEP.early` だけ低く、普通は `GROWTH_DEEP.normal` のまま。
  - 個人の成長の上限は `MEMBER_GROWTH_POOL.capMin`〜`capMax` から引く。この上限は `GROWTH_TUNE.maxLevel` より大きくてもよく、レベルはギルドの上限で止まる。この上限に届くと引退でき、最深のレベルより高い上限は最深のレベルに届いたものとして扱う（下の「仲間・解雇・引退・スカウト」）。
- 仲間ごとに素質（能力のかたより）を持つ。仲間は `GuildMember.aptitude` に保存し、くじの値は `MEMBER_GROWTH_POOL.aptitude` in `src/data/memberPool.ts`。
  - 素質は HP・攻撃・防御・速さのうち `minStats`〜`maxStats` 項目に、`minPct`〜`maxPct` の間の `stepPct` 刻みで0でない割合を持つ。残りの項目は0になる。
  - 素質はギルドの種から引く列を1つ足して決める。顔・名前・気質・伸び方・上限・条件を引く列の順は変えない。
  - 8つの枠（`ROSTER`）の素質はくじではなく枠が決め、全項目を0にする。
- 仲間ごとに教師から受けた継承を持つ。仲間は `GuildMember.inheritance` に能力・技・条件のうち受けたものを保存し、種類ごとに教師の名前の鍵を `GuildMember.inheritance.from` に持つ。
  - 能力の継承は HP・攻撃・防御・速さに掛かる割合で、素質とは別に持つ。
  - 技の継承は、本来の熟練の段より前にその技を使えるようにする。`memberMasteryActions` in `src/data/roster.ts`。
  - 条件の継承は、キャラの条件とは別に使える条件を1つ足す。`memberConditionKinds` in `src/data/roster.ts`。
- 闘技場と潜行の戦闘は、仲間それぞれのレベルと伸び方、素質、継承した能力で値を出す。定義は `memberStats` in `src/logic/memberStats.ts`。
  - 伸び方の最深の差は能力全体に掛かり、素質と継承した能力は HP・攻撃・防御・速さに掛かる。素質と継承した能力は MP・気力には掛からない。
  - 装備の上乗せの上限は装備だけに掛け、継承した能力は上限に数えずに別に掛ける。
  - 仲間の詳細の画面の能力の表も、その仲間のレベルと伸び方、素質、継承した能力で出す（11章）。
  - 敵のレベルは、闘技場が7章、潜行が12章。

### 熟練

- 仲間の熟練の段は、制覇したリーグの数だけで決まる。試合に出ても点では変わらない。計算は `masteryRankCap` in `src/logic/mastery.ts`。
  - 段は「制覇したリーグの数 × `MASTERY_TUNE.capPerLeague` + 1」。全員が同じ段になる。
- 段でその仲間だけの技を覚える。表は `MASTERY_STEPS` in `src/data/roster.ts`。
  - 表の技も、職業・気質・使える属性に合うものだけを置く。
  - スカウトは、同じ職業の始めの枠の表（`CLASS_MASTERY_STEPS`）を持つ。
  - 前の保存で表が無いスカウトには、読むときに職業の表を入れる。
  - 継承した技は、その仲間の熟練の段に関わらず使える。
- 段が1つ上がるごとに HP と攻撃が `MASTERY_TUNE.statPerRank` だけ伸びる。戦闘へは `BattleOptions.masteryRanks` で渡す。
- 段の技・作戦の枠の増え・能力値の上がりは、制覇の結果として返し、制覇の報酬に1行ずつ出す（11章）。返す形は `MasteryUnlock` in `src/logic/arena.ts`。
  - 技は `newMasteryActions` が、段の前後で増えた分だけを返す。
- 熟練の段は画面に出さない。
- 点のしきい値と試合ごとの伸び（`MASTERY_TUNE.thresholds`・`winGain`・`loseGain`・`replayGain`・`benchShare`）は、ダンジョンで使うために残す。闘技場は読まない。

| 枠 `id` | 段1 | 段2 | 段3 | 段4 |
| --- | --- | --- | --- | --- |
| `swordsman-1` | 強打 | 足払い | 突撃 | 挑発 |
| `swordsman-2` | かばう | 足払い | 挑発 | — |
| `swordsman-3` | 突撃 | 足払い | 強打 | 挑発 |
| `archer-1` | 狙い撃ち | 連射 | 牽制射撃 | 足止めの矢 |
| `archer-2` | 足止めの矢 | 狙い撃ち | 牽制射撃 | 連射 |
| `mage-1` | 火の攻撃 | 水の攻撃 | 範囲攻撃 | 小回復 |
| `mage-2` | 風の攻撃 | 土の攻撃 | 光の攻撃 | 範囲攻撃 |
| `cleric-1` | 回復・守りの祈り | 浄化の光 | — | — |

### 装備と店

- 装備は武器・防具・装身具の3枠で、仲間1人は枠ごとに1つ付けられる。定義は `EQUIPMENT_ITEMS`・`EQUIPMENT_TUNE` in `src/data/equipment.ts`、仕組みは `buyItem`・`sellItem`・`equipItem`・`unequipItem`・`memberEquipmentBonus`・`memberEquipmentEffects`・`shopStock` in `src/logic/guild/equipment.ts`。
  - 品は id・名前・絵の参照・枠・武器だけ使える職業・能力の上乗せ（HP・攻撃・防御・速さの%）・効果・値段・店に並ぶギルドの上限を持つ。上乗せには長所と短所のある品を混ぜる。
  - 効果は `flyingAim`・`fastCast`・`longTaunt`・`strongGuard` の4種で、効果のある品は能力の上乗せを小さくする。`flyingAim` は弓使いが飛ぶ敵を攻撃するときの倍率、`fastCast` は魔法使いと僧侶の行動ゲージの速さ、`longTaunt` は挑発の時間、`strongGuard` は守っているときに受けるダメージに掛かる。値は14章。
  - 品の絵は `assets/items/<picture>.png` の48×48の透過 png で、ぼかさずに縮めて出す。絵の参照が無い品は枠の記号を出す。予備の絵は `assets/items/spare-<n>.png` に置く。
  - 武器は剣士の剣・弓使いの弓・魔法使いの杖・僧侶の錫杖で、使える職業を武器だけに限る。防具と装身具はどの職業も使える。
  - 店の品ぞろえは `shopStock` が、品の `shopCap` が今のギルドの上限のレベル以下になった品を並べる。
  - 買うと値段をお金から払い、品を倉庫に1つ入れる。売ると倉庫の品を1つ消し、値段の半額をお金に足す。装備中の品は売れないので、先に外す。
  - ギルドの倉庫は `GuildProgress.warehouse` に品の id を1つ1つ持ち、同じ品も複数持てる。
  - 仲間ごとの装備は `GuildProgress.equipment` に枠ごとの品の id を持つ。付けられるのは倉庫にある品だけで、1つの品は1人だけが使う。同じ枠に付け替えると前の品は倉庫へ戻り、外すと倉庫へ戻る。潜行中の仲間の装備は、帰るまで付け替えも外しもできない。
  - 武器を使えない職業の仲間には付けられない。仲間が解雇・ロストすると、付けていた品は倉庫へ戻る。
- 装備の上乗せは `memberStats` で HP・攻撃・防御・速さに足し、MP・気力には足さない。装備の上乗せの合計は能力ごとに `EQUIPMENT_TUNE.arenaCapPct` で止め、闘技場と潜行の両方で同じ上限を掛ける。定義は `memberStats` in `src/logic/memberStats.ts`。
  - 装備の上限は装備の上乗せだけに掛け、伸び方の最深の差と素質は上限に数えずに別に掛ける。
  - 戦闘へは `BattleOptions.equipment` で各枠の上乗せを渡し、`BattleOptions.effects` で各枠の効果の倍率を渡す。闘技場は `startArenaBattle`、潜行は `startGuildDiveBattle` が渡す。
  - 効果の倍率は `memberEquipmentEffects` が、その仲間が付けている品だけから効果の種ごとにまとめる。
  - 潜行が各階で持つ最大 HP・MP・気力は、装備込みの `memberStats` から出し、戦闘の最大値と一致させる。

### 仲間・解雇・引退・スカウト

- ギルドが持てる仲間の数は `GUILD_TUNE.rosterCap` と宿舎の段階で決まる（下の「施設・教師・見習い」）。上限に達したらスカウトは雇えない。制覇で来る仲間は上限を超えてよい。定義は `rosterCap`・`hireScout` in `src/logic/guild/roster.ts` と `finishArenaMatch` in `src/logic/guild/arenaBattle.ts`。
- 仲間は誰でも解雇できる。定義は `dismissMember` in `src/logic/guild/roster.ts`。
  - 仲間の最後の1人、潜行中の仲間、遭難中の仲間、闘技場の組が空になる解雇、出せる最後の1人、引退していない仲間が `SCOUT_TUNE.freeBelow` 人を下回る解雇は断る。
  - 出せる最後の1人は、潜行中の組が無く、ほかの仲間が全員、遭難・倒れ・引退のときの残りの1人。いなくなると救援も休養も進まない。教師と見習いは訓練所から戻せるので、出せる人に数える。引退も同じ決まりで断る。定義は `lastToSend`。
  - 引退していない仲間が `SCOUT_TUNE.freeBelow` 人を下回る引退も断る。解雇や引退で人を減らして、無料のスカウト（下）と入れ替えられないようにするため。引退した仲間の解雇は断らない。定義は `leavesTooFew`。
  - 解雇した仲間は仲間・闘技場の組・ルール・経験から消え、戻らない。`GuildProgress.departed` に残す。リーグの制覇で来た仲間も、そのあとの勝ちで戻らない。
  - 遭難の待ちが尽きてロストした仲間も、`GuildProgress.departed` に残して戻さない。
- 引退できるのは、個人の成長の上限に届いた仲間だけ。定義は `memberAtPersonalCap`・`retireMember` in `src/logic/guild/roster.ts`。
  - 引退した仲間は仲間の人数に数え、闘技場の組にも潜行にも入らない。教師にだけなれる。
  - 引退した仲間が持つルールと経験は残る。
- 受付はスカウトの候補を `SCOUT_TUNE.candidates` 人持つ。定義は `scoutCandidates`・`scoutPrice` in `src/logic/guild/scout.ts`。
  - 候補は職業・顔・名前・今のレベル・伸び方・個人の成長の上限・素質・キャラの条件を持つ。今のレベルは今のリーグの下限から、ギルドの上限の少し下まで。
  - 候補の能力値（HP・攻撃・防御・速さ）は今のレベルと伸び方、素質、今の熟練の段で計算する。同じ職業の仲間の今の値の一番高いものより高い能力値は色を変える。定義は `receptionModel`・`scoutStats` in `src/ui/screens/reception.ts`。
  - 顔・名前・気質・伸び方・伸びしろ・素質・キャラの条件は、ギルドの種から枠と同じくじで引く。ギルドにいる仲間と同じ名前は候補にしない。`drawLook` in `src/logic/guild/memberPool.ts`。
  - 名前は候補が `member.name.` のキーを持ち、雇ったあともそのキーで画面に出す。`memberNameById` in `src/ui/members.ts`。
  - 値段は `SCOUT_TUNE.price` の基準・今のレベル・伸びしろ・素質の合計で決まる。
  - 候補はギルドの上限が上がったときと、潜行から帰ったときに入れ替わる。同じ種と同じ、名前に使った一覧なら同じ候補になる。
  - 引退していない仲間が `SCOUT_TUNE.freeBelow` 人未満で、一番安い候補の値段も払えないときは、その一番安い候補を無料で雇える。どのダンジョンも抜けられずお金も稼げない行き詰まりから戻すため。定義は `freeScout`・`scoutCost`・`canHireScout` in `src/logic/guild/roster.ts`。
    - 雇うたびに数え直し、`SCOUT_TUNE.freeBelow` 人になるまで続く。お金は減らず、借りがあっても雇える。
    - 潜行中・遭難中・倒れている仲間、教師、見習いも人数に数える。わざと遭難させた仲間の代わりを無料で雇い、あとで救助して人数を増やせないようにするため。遭難した仲間がロストすると人数から外れる。
    - 仲間が一杯のときは無料でも雇えない。
  - 雇うとお金を払い、仲間に入る。作戦は職業の初めの作戦で、条件は職業のもの。
  - 候補とスカウトで来た仲間の顔は、くじで決めた顔の絵を出す。絵がまだ無い顔は職業の紋章で代わりにする。

### 施設・教師・見習い

- 施設（票2569・票2638）は宿舎と作戦室と訓練所。建てる・増やす段階ごとにお金と素材を払う。値は `FACILITY_TUNE` in `src/data/guild.ts`、仕組みは `buildFacility`・`facilityCost`・`facilityStage` in `src/logic/guild/facility.ts`。
  - 宿舎は段階ごとに仲間の上限を増やす。上限は `rosterCap` in `src/logic/guild/roster.ts`。
  - 作戦室は段階ごとに、ダンジョンへまとめて出せる組の数を増やす。組の数の上限は `PARTY_GROUP_TUNE.base` に作戦室の段階を足した数で、`partyGroupCap` in `src/logic/guild/diveParty.ts`。作戦室は最初から建てられる。
  - 訓練所は段階ごとに教師の数を増やす。訓練所を建てるまで教師は置けない。`teacherCap`。
  - 訓練所は、ギルドに初めて個人の成長の上限に届いた仲間が出たときに開く（票2600）。開いたことはギルドの進み具合に覚え、その仲間がいなくなっても閉じない。定義は `trainingHallOpen`・`openTrainingHall`。
  - 訓練所が開く前は、施設のタブに訓練所の札を出さない。鍵の札も出さない。`facilityCards`。
  - 段階は表の最後で止まる。お金か素材が足りないときは建てない。訓練所が開く前は建てない。
- 教師は、個人の成長の上限に届いた仲間か、引退した仲間から置く。定義は `teacherEligible`・`appointTeacher` in `src/logic/guild/facility.ts`。
  - 訓練所の段階の数まで置ける。潜行中・遭難中・倒れている仲間は置かない。
  - 教師は闘技場の組にも潜行にも入らない。置くと闘技場の組から外す。
- 見習いは教師1人につき1人置ける。定義は `appointApprentice` in `src/logic/guild/facility.ts`。
  - 見習いは出せる仲間から置く。置くと闘技場の組から外す。
  - 見習いは闘技場の組にも潜行にも入らない。潜行か試合が1回終わるたびに経験が入る。`trainApprentices`。
  - 経験は `APPRENTICE_TUNE.expBase` に、教師のレベル × `APPRENTICE_TUNE.expPerTeacherLevel` を足した値。`apprenticeExperience`。
  - ギルドの上限と個人の成長の上限で止まり、入らない分は捨てる。
- 教師の継承（票2669）は、見習いを付けるときに能力・技・条件のうち渡すものを1つ選んで始める。定義は `startInheritance`・`trainApprentices` in `src/logic/guild/facility.ts`、値は `INHERITANCE_TUNE` in `src/data/guild.ts`。
  - 見習いが潜行か試合をこなすたびに1回数え、`INHERITANCE_TUNE.roundsPerStage` 回ごとに1区切り、`INHERITANCE_TUNE.stages` 区切りで完了して弟子に渡す。完了すると教師の見習いの枠が空く。
  - 教師1人は通算 `INHERITANCE_TUNE.teacherApprentices` 人まで教えられる。弟子1人は `INHERITANCE_TUNE.apprenticeInheritances` 回まで継承を受けられ、同じ種類は重ねない。
  - 能力は教師の個人の上限の `INHERITANCE_TUNE.ability.pctOfCap` % を HP・攻撃・防御・速さの割合として渡す。教師が継承を受けた世代ほど `INHERITANCE_TUNE.ability.generationMul` を掛けて少なくする。
  - 技は教師が覚えた熟練の技のうち1つを渡す。条件は教師のキャラの条件を渡す。
  - 完了したとき、教師が個人の上限まで育っていれば弟子の個人の上限を `INHERITANCE_TUNE.capBoost.from`〜`to` レベル上げる。教師の世代が深いほど上げ幅を増やし、`INHERITANCE_TUNE.capBoost.max` で止める。
  - 継承の進み具合は `GuildProgress.inheritances` に教師ごとに持ち、通算の人数は `GuildProgress.inheritanceTaught` に持つ。
  - 継承が完了したときは、ホームの掲示板に1行出す。文は `GuildProgress.homeInheritanceFact` に持つ（11章）。
