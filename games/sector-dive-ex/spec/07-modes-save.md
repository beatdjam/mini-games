# 7. モードとセーブ

## モード

- **種類**: ARCADE（8章）と ENDLESS（9章）（`GameMode` in src/data/types.ts）
  - モードで決まりを分けるのは、`isArcade()` in src/core/save.ts を見る所だけ。係数の違いは `MODE_TUNE` in src/data/progress.ts にまとめ、`modeTune()` で読む
- **モードの記録**: 最後に選んだモードは `MODE_KEY`（`sdx-mode`、既定は `endless`）に好みとして置く（`prefGet`・`prefSet`）
- **モード選択**: ゲームの名前と ARCADE・ENDLESS のボタンを出す画面（`openModeSelect` in src/screens/mode.ts）
  - 公開版では起動時に毎回出す。開発サーバーでは、`#modes` を付けて開いたときだけ出す（確認用フックの起動を変えないため）
  - 拠点の「モード」ボタンからも開ける。中断中の潜行があるモードのボタンには「中断中」の札を出す
  - 今のモードと同じモードを選ぶと閉じるだけ。違うモードなら今のセーブを保存してからモードを記録し、ページを読み直す（`switchMode` in src/core/save.ts）
  - 読み直した起動では、選んだばかりなのでモード選択を出さない（`MODE_CHOSEN_KEY` を sessionStorage に置き、起動時に `takeModeChosen` で見て消す）
- **公開の切り替え**: `ARCADE_OPEN` in src/data/progress.ts（今は `true`）が `false` だと、公開版は、保存された値に関係なく ENDLESS で始まる。モード選択の画面・拠点の「モード」ボタン・今のモードの札も出さない

## セーブ

- **分け方**: 進み具合と中断中の潜行は、モードごとに別のデータにする（src/core/save.ts）。片方のモードで遊んでも、もう片方のセーブと中断は変わらない
  - ENDLESS は `SAVE_KEY`（`sector-dive-ex-v1`）、ARCADE は `ARCADE_SAVE_KEY`（`sector-dive-ex-arcade-v1`）。今のモードのキーは `ACTIVE_SAVE_KEY`
- **設定**: 言語・操作・キー・音量などの設定は、両方のモードで共通。`SETTINGS_KEY`（`sector-dive-ex-settings`）に1つだけ置き、どちらのモードもそこから読む（`persist`・`loadSaveFrom`）
  - セーブの中にも設定を残す（セーブのコードで運ぶため）
  - `SETTINGS_KEY` に設定が無いときは、ENDLESS のセーブに入っている設定を使う。それも無ければ既定値
- **完全消去**: 今のモードのセーブだけを消す。設定は既定値に戻し、`SETTINGS_KEY` にも書く。もう片方のモードのセーブは消さない（`#btnWipeGo` in src/screens/data.ts）
- **セーブのコード**: 書き出し・読み込みの仕組みは Sector Dive と同じで、コードの先頭の文字が別（Sector Dive のコードは読み込めない）
  - 書き出すコードには、書き出したモード（`mode`）を入れる（`exportSave`）
  - 読み込むと今のモードのセーブに入り、コードの設定も `SETTINGS_KEY` に入る（`importSave`）
  - 違うモードのコードは読み込まない。セーブも設定も変えず、どちらのモードのコードかをトーストで知らせる（`importProblem`）
  - `mode` の無い古いコードは、片方のモードだけが書く値で見分ける（`modeOfCode`）。見分けられないコードと、両方の値があるコードは、今のモードに読み込む
    - ARCADE: `continueFrom`・`records.bestTime`・`records.bestTimeContinued` のどれかがある
    - ENDLESS: `challenge` がある、`loop` が 2 以上、`records.endless` に潜行の回数（`dives`）が 1 以上の行がある

## セーブの版

- **版**: `SAVE_VERSION`（2）。古い版のセーブは、読み込み時に `MIGRATIONS` in src/core/save.ts の順に換算する
- **版1へ**（`migrateTo1`）
  - 基本武器の改造に使ったビットを、所持ビットに返す
  - 拠点強化の段数は、そのままレベルの点数にする
  - 再起動のボーナスは点数にする: +10HP は装甲 2/3点、+5% 最大HP は 0.67点、+5% 与ダメージは出力 5/8点、選択肢拡張はそのまま。ほかの再起動のボーナスと、使っていない再起動ポイントは消える
- **版2へ**（`migrateTo2`）: 1つの深度が2深度ぶんに当たる形（10章の「深度の倍率」）に、深度を合わせる
  - `shortcut`・`startTier`・`peak`・`records.bossArea.tier`・中断中の `run.stage`・`run.startTier` を、`floor(旧 / DEPTH_SCALE)` にする
  - `best` と `run.stage` は、深度の中の段（`% PER`）をそのままにする。ボスエリアの深度は節目に切り上げる
  - 中断中の建物（`run.bld`）は捨て、その深度の建物の最初から再開する。ビット・レベル・武器・チップはそのまま
- **読めないセーブ**: 形の合わない所があっても拠点が開くように、`dropBroken` in src/core/save.ts が読み込みで直す。形の違う項目や数でない値は既定に戻し、今は無い武器・壊れた記録の行・読めない挑戦・再開できない中断は捨てる。ほかは残す
- **版を上げずに足した項目**: 古いセーブに無ければ、読み込みで埋める（`loadSaveFrom`）
  - `records.bestTime`・`records.bestTimeContinued`・`records.bestTimeContinuedCount`・`continueFrom`・`challenge` は `null`、`loop` は 1
  - `records.endless` の埋め方は 9章の「古いセーブ」
- **中断中の潜行の与ダメージ**: 倍率を分ける前（`P.lvlDmg` が無い）の中断は、チップの倍率に足してあったレベルのぶんを引いてから、掛け算で戻す（`restoreSnapshot` in src/flow/suspend.ts）
