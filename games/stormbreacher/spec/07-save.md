# 7. セーブ

形は `src/logic/save.ts`、読み書きは `src/app/storage.ts`。

| キー | 中身 |
| --- | --- |
| `stormbreacher-campaign` | 版 `v`・最後にクリアしたミッションを生き残った人の名前の id `roster`・上陸から後に倒れた人 `fallen`・ミッションごとの記録 `records`（クリア数・最短の秒・生き残りの最多） |
| `stormbreacher-settings` | 言語・視点の速さ・消音 |

- 書くのはクリアしたときだけ（`settleClear`）。形を変えたら `SAVE_VERSION` を上げ、`MIGRATIONS` に変換を足す
- 強襲上陸をクリアすると `fallen` は数え直し、その後のミッションは足していく。首都の結果で全員の名前を出す
- 途中の中断は保存しない
- `stormbreacher-v1` と `stormbreacher-suspend` は、同じ名前の以前のゲームのキー。読まない
