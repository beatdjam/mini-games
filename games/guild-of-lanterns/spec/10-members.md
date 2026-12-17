## 10. 仲間と気質

- ギルドの仲間は、8つの枠（`ROSTER_ORDER`）と、スカウトで来る人。枠は職業・列・魔法使いの属性・熟練の技を持ち、人は顔・髪の色・名前・気質・伸び方・伸びしろ・キャラの条件を、ギルドの種からくじで決める。定義は `ROSTER` in `src/data/roster.ts`、くじの表は `FACE_POOL`・`NAME_POOL`・`MEMBER_CONDITION_POOL`・`MEMBER_GROWTH_POOL` in `src/data/memberPool.ts`、くじは `guildMembers`・`drawLook` in `src/logic/guild/memberPool.ts`。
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
  - 伸び方は2章の職業の伸びを各レベルに配る割合になる。どの伸び方も、最も深い上限のレベルでは普通とほぼ同じ値になる。
  - 個人の成長の上限は `MEMBER_GROWTH_POOL.capMin`〜`capMax` から引く。この上限に届くと引退できる（下の「名簿・解雇・引退・スカウト」）。
- 闘技場と潜行の戦闘は、仲間それぞれのレベルと伸び方で値を出す。定義は `memberStats` in `src/logic/memberStats.ts`。
  - 仲間の詳細の画面の能力の表も、その仲間のレベルで出す（11章）。
  - 敵のレベルは、闘技場が7章、潜行が12章。

### 熟練

- 仲間の熟練の段は、制覇したリーグの数だけで決まる。試合に出ても点では変わらない。計算は `masteryRankCap` in `src/logic/mastery.ts`。
  - 段は「制覇したリーグの数 × `MASTERY_TUNE.capPerLeague` + 1」。全員が同じ段になる。
- 段でその仲間だけの技を覚える。表は `MASTERY_STEPS` in `src/data/roster.ts`。
  - 表の技も、職業・気質・使える属性に合うものだけを置く。
  - スカウトは、同じ職業の始めの枠の表（`CLASS_MASTERY_STEPS`）を持つ。
  - 前の保存で表が無いスカウトには、読むときに職業の表を入れる。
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

### 名簿・解雇・引退・スカウト

- 名簿が持てる仲間の数は `GUILD_TUNE.rosterCap` と宿舎の段で決まる（下の「施設・教師・見習い」）。上限に達したらスカウトは雇えない。制覇で来る仲間は上限を超えてよい。定義は `rosterCap`・`hireScout` in `src/logic/guild/roster.ts` と `finishArenaMatch` in `src/logic/guild/arenaBattle.ts`。
- 仲間は誰でも解雇できる。定義は `dismissMember` in `src/logic/guild/roster.ts`。
  - 名簿の最後の1人、潜行中の仲間、遭難中の仲間、闘技場の組が空になる解雇は断る。
  - 解雇した仲間は名簿・闘技場の組・ルール・経験から消え、戻らない。`GuildProgress.departed` に残す。
  - 遭難の待ちが尽きてロストした仲間も、`GuildProgress.departed` に残して戻さない。
- 引退できるのは、個人の成長の上限に届いた仲間だけ。定義は `memberAtPersonalCap`・`retireMember` in `src/logic/guild/roster.ts`。
  - 引退した仲間は名簿の人数に数え、闘技場の組にも潜行にも入らない。教師にだけなれる。
  - 引退した仲間が持つルールと経験は残る。
- 受付はスカウトの候補を `SCOUT_TUNE.candidates` 人持つ。定義は `scoutCandidates`・`scoutPrice` in `src/logic/guild/scout.ts`。
  - 候補は職業・顔・名前・今のレベル・伸び方・個人の成長の上限・キャラの条件を持つ。今のレベルは今のリーグの下限から、ギルドの上限の少し下まで。
  - 候補の能力値（HP・攻撃・防御・速さ）は今のレベルと伸び方、今の熟練の段で計算する。同じ職業の仲間の今の値の一番高いものより高い能力値は色を変える。定義は `receptionModel`・`scoutStats` in `src/ui/screens/reception.ts`。
  - 顔・名前・気質・伸び方・伸びしろ・キャラの条件は、ギルドの種から枠と同じくじで引く。ギルドにいる仲間と同じ名前は候補にしない。`drawLook` in `src/logic/guild/memberPool.ts`。
  - 名前は候補が `member.name.` のキーを持ち、雇ったあともそのキーで画面に出す。`memberNameById` in `src/ui/members.ts`。
  - 値段は今のレベルと伸びしろで決まる。
  - 候補はギルドの上限が上がったときと、潜行から帰ったときに入れ替わる。同じ種と同じ、名前に使った一覧なら同じ候補になる。
  - 雇うとお金を払い、名簿に入る。作戦は職業の初めの作戦で、条件は職業のもの。
  - 候補とスカウトで来た仲間の顔は、くじで決めた顔の絵を出す。絵がまだ無い顔は職業の紋章で代わりにする。

### 施設・教師・見習い

- 施設（票2569・票2638）は宿舎と作戦室と訓練所。建てる・増やす段ごとにお金と素材を払う。値は `FACILITY_TUNE` in `src/data/guild.ts`、仕組みは `buildFacility`・`facilityCost`・`facilityStage` in `src/logic/guild/facility.ts`。
  - 宿舎は段ごとに名簿の上限を増やす。上限は `rosterCap` in `src/logic/guild/roster.ts`。
  - 作戦室は段ごとに、ダンジョンへまとめて出せる組の数を増やす。組の数の上限は `PARTY_GROUP_TUNE.base` に作戦室の段を足した数で、`partyGroupCap` in `src/logic/guild/diveParty.ts`。作戦室は最初から建てられる。
  - 訓練所は段ごとに教師の数を増やす。訓練所を建てるまで教師は置けない。`teacherCap`。
  - 訓練所は、ギルドに初めて個人の成長の上限に届いた仲間が出たときに開く（票2600）。開いたことはギルドの進み具合に覚え、その仲間がいなくなっても閉じない。定義は `trainingHallOpen`・`openTrainingHall`。
  - 訓練所が開く前は、施設のタブに訓練所の札を出さない。鍵の札も出さない。`facilityCards`。
  - 段は表の最後で止まる。お金か素材が足りないときは建てない。訓練所が開く前は建てない。
- 教師は、個人の成長の上限に届いた仲間か、引退した仲間から置く。定義は `teacherEligible`・`appointTeacher` in `src/logic/guild/facility.ts`。
  - 訓練所の段の数まで置ける。潜行中・遭難中・倒れている仲間は置かない。
  - 教師は闘技場の組にも潜行にも入らない。置くと闘技場の組から外す。
- 見習いは教師1人につき1人置ける。定義は `appointApprentice` in `src/logic/guild/facility.ts`。
  - 見習いは出せる仲間から置く。置くと闘技場の組から外す。
  - 見習いは闘技場の組にも潜行にも入らない。潜行か試合が1回終わるたびに経験が入る。`trainApprentices`。
  - 経験は `APPRENTICE_TUNE.expBase` に、教師のレベル × `APPRENTICE_TUNE.expPerTeacherLevel` を足した値。`apprenticeExperience`。
  - ギルドの上限と個人の成長の上限で止まり、入らない分は捨てる。
