# 2. 構成

## 層

依存の向きは `.dependency-cruiser.cjs` の `sb-…` の規則が確かめる。

| フォルダ | 中身 | 読んでよいもの |
| --- | --- | --- |
| `src/data/` | 調整の値（`tune.ts`）・場所と壁（`field.ts`・`routes.ts`）・動ける範囲とミッションの並び（`areas.ts`）・名前の id（`names.ts`）・色（`colors.ts`） | なし |
| `src/logic/` | ルール。three と DOM を読まない | `data` |
| `src/view/` | 描画・音・HUD。状態を読むだけで変えない | `logic`・`data` |
| `src/app/` | 起動・操作・画面の移り変わり・保存 | 全部（`dev` を除く） |
| `src/dev/` | 確認用の入口。公開のビルドに入らない | 全部 |

- ルールの入口は `src/logic/sortie.ts` の `newSortie`・`stepSortie`・`retrySortie`。状態は `Game`（`src/logic/types.ts`）の1つに集める
- ルールは起きたことを `emit(種類, 中身)` で知らせる。種類と中身の型は `GameEvents`。光・音・言葉は `src/view/events.ts` が受け持つ
- ルールは 90 分の 1 秒の固定の刻みで進める（`STEP` in `src/app/boot.ts`）。1コマで 8 刻みまでにし、遅い環境では飛ばずにゆっくり進む
- engine から使うのは、ループ・乱数の列・文言・保存。描画は `src/view/stage.ts` が自前で持つ（engine の共通の描画には、影と画面の後処理が無いため）

## 乱数

乱数の口は `src/logic/dice.ts` の1つ。ルールは `battle` の列（`roll`・`between`）、見た目と音は `look` の列（`lookRoll`・`lookBetween`）から引く。見た目の効果を足しても、戦いの中身は変わらない。

## テスト

| 層 | 場所 | 見るもの |
| --- | --- | --- |
| unit | `test/unit/` | 1つの決まり |
| integration | `test/integration/` | 自動操縦（`test/bots/`）で出撃を最後まで流した結果 |
| e2e | `test/e2e/` | ページの起動・出撃・一時停止・結果 |

- `test/integration/pins.test.ts` は、同じ種の出撃が同じ結果になることを見る。ルールや値を変えたら数が変わるので、意図した変更かを確かめてから書き直す
- `test/integration/marches.test.ts` は、行軍の4面が、下手な操作でも最後まで進めることを見る
- `test/integration/retries.test.ts` は、全部の面の全部の場面で、いくつかの時点と「点火中」「砲弾を持っている間」などの瞬間に倒されても、再出撃から最後まで行けることを見る
- `test/integration/shield.test.ts` は、受けて撃ち返す遊び方が、盾を使わないよりずっと得で、構えっぱなしに負けないことを見る。値を調整したときに、ここが崩れないようにする
