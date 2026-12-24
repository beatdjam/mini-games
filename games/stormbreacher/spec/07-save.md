# 7. セーブ

形は `src/logic/save.ts`、読み書きは `src/app/storage.ts`。

| キー | 中身 |
| --- | --- |
| `stormbreacher-campaign` | 版 `v`・ミッションごとの、最後にクリアしたときに生き残った人 `men` と倒れた人 `fallen`（名前の id）・ミッションごとの記録 `records`（クリア数・最短の秒・生き残りの最多） |
| `stormbreacher-settings` | 言語・視点の速さ・消音 |

- 書くのはクリアしたときだけ（`settleClear`）。形を変えたら `SAVE_VERSION` を上げ、`MIGRATIONS` に変換を足す
- 次のミッションは、1つ前のミッションの `men` で始まる（`rosterFor`）。前のミッションを遊び直すと、その分だけが置き換わる。首都の結果で、全部の `fallen` の名前を出す
- 途中の中断は保存しない
- `stormbreacher-v1` と `stormbreacher-suspend` は、同じ名前の以前のゲームのキー。読まない
