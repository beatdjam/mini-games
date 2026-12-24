# STORMBREACHER の試作（動く防壁）

`games/stormbreacher/` を作り直すための試作の退避場所。master には入れない。

- `breach/`: 試作。ルールは `src/rules.js`（1面と共通）と `src/stage2.js`（2面）、画面と操作は `src/main.js`
  - 組み立て: リポジトリの直下で依存を入れてから `node proto/stormbreacher/breach/tools/build.mjs`。できた `game.js` は git に入れない。`index.html` をブラウザで直接開く
  - 遊び方の比較: `node proto/stormbreacher/breach/tools/door.mjs 40`
  - 通しの自動プレイと撮影: `tools/run.mjs`（1面）・`tools/run2.mjs`（2面）。撮った画面は `shots/` に出る（git に入れない）
  - 歩兵の形 `assets/human.glb` は Quaternius の素材（CC0）
- `models/`: 今の STORMBREACHER の機体と設備を glb に書き出したもの。`export/` は書き出しの道具で、元は `.tasks/` の下に置いて動かしていたため、ここからそのままは動かない
- `reuse-audit.md`: engine と今のコードの何が使えるかの調べ
