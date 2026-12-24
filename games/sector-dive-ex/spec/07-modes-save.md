# 7. モードとセーブ

- **モード**: ARCADE と ENDLESS（`GameMode` in src/data/types.ts）。ARCADE の潜行の決まりは8章、ENDLESS はこれまでの潜行
- **セーブの分け方**: 進み具合と中断中の潜行は、モードごとに別のデータにする。ENDLESS は `SAVE_KEY`（`sector-dive-ex-v1`）、ARCADE は `ARCADE_SAVE_KEY`（`sector-dive-ex-arcade-v1`）in src/core/save.ts。片方のモードで遊んでも、もう片方のセーブと中断は変わらない
- **設定**: 言語・操作・キー・音量などの設定は、両方のモードで共通。`SETTINGS_KEY`（`sector-dive-ex-settings`）に1つだけ置き、どちらのモードもそこから読む（`persist`・`loadSave` in src/core/save.ts）。セーブの中にも設定を残す（セーブのコードで運ぶため）
  - `SETTINGS_KEY` に設定が無いときは、ENDLESS のセーブ（`SAVE_KEY`）に入っている設定を使う。それも無ければ既定値
- **モードの記録**: 最後に選んだモードは `MODE_KEY`（`sdx-mode`、既定は `endless`）に好みとして置く（`prefGet`・`prefSet` in src/core/save.ts）。`ARCADE_OPEN` in src/data/progress.ts が `false` の公開版では、保存された値に関係なく ENDLESS で始まる
- **モード選択**: ゲームの名前と ARCADE・ENDLESS のボタンを出す画面（`openModeSelect` in src/screens/mode.ts）
  - 起動時は、公開版では `ARCADE_OPEN` が `true` なら毎回出す（今は `true`）。開発サーバーでは `ARCADE_OPEN` に関係なく、`#modes` を付けて開いたときだけ出す（確認用フックの起動を変えないため）
  - 拠点の「モード」ボタンからも開ける。中断中の潜行があるモードのボタンには「中断中」の札を出す
  - 今のモードと同じモードを選ぶと閉じるだけ。違うモードなら今のセーブを保存してからモードを記録し、ページを読み直す（`switchMode` in src/core/save.ts）。読み直した起動ではモード選択を出さない。選んだばかりのため（`MODE_CHOSEN_KEY` を sessionStorage に置き、起動時に `takeModeChosen` で見て消す）
- **完全消去**: 今のモードのセーブ（`ACTIVE_SAVE_KEY`）だけを消す。設定は既定値に戻し、`SETTINGS_KEY` にも書く。もう片方のモードのセーブは消さない（`#btnWipeGo` in src/screens/data.ts）
- **セーブのコード**: 読み込むと今のモードのセーブ（`ACTIVE_SAVE_KEY`）に入り、コードの設定も `SETTINGS_KEY` に入る（`importSave` in src/core/save.ts）
- **ENDLESS の縛りの挑戦**: `SaveData.challenge`（`Challenge | null` in src/data/types.ts）に、挑戦中の縛り・強さ（`weapon` の挑戦では選んだ武器の id も）と、挑戦を始めたときの本線の `shortcut`・`startTier`・`records.bossArea`・`suspend`・`loadout` の写しを持つ。`defaultSave` は `null`、古いセーブは読み込みで `null` にそろえる（`loadSaveFrom` in src/core/save.ts。セーブの版は上げない）。詳しくは「ENDLESS の縛り」
- **公開**: `ARCADE_OPEN` が `false` の間は、公開版でモード選択の画面・拠点の「モード」ボタン・今のモードの札を出さない
