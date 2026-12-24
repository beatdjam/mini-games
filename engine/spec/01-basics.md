# 1. 基本

- 開発・ビルド・テストのコマンドはリポジトリの README「開発」、型や名前の付け方は STYLE.md
- engine が外に見せる型（設定オブジェクト・システム・world のオブジェクト・言語ファイルの形など）は、持ち主のモジュールから export する。ブラウザ固有の古い API の型は `engine/src/vendor.d.ts`
- **engine はゲームを import しない**。ゲームの状態や操作は、設定オブジェクト（`LOOP`, `INPUT`, `TOUCH_LAYOUT`, `MUSIC`, `SETTINGS`）、登録用の関数（`setI18nHook`, `addSystem`, `spawn`）、ゲームが中身を入れる器（`SFX`, `MUSIC_STYLES`, `LAYER_MIX`, `LANG`）で受け取る
- 他のモジュールの変数には代入できないので、ゲームや engine の状態を外から変えるときは、持ち主のモジュールの関数（`setTileWorld`, `setVolumes` など）を呼ぶ
- 乱数の種（`createRng`・`createStreams` の `seed`）は整数にする。小数は切り捨てるので、`Math.random()` を渡すと、いつも種 0 になる
- `createStreams(salt)` の salt は、列ごとに違う値にする（同じ値が2つあると例外）。0 は `rng()` と同じ並びになるので、`rng()` から引かないゲームだけが使う
- モジュールの読み込み時は、宣言だけにする。要素の取得とイベントの登録は入口（`games/<id>/src/main.ts`）の初期化関数（`initRender`・`initInput`・`initTouchLayout`）から行い、ほかのモジュールの値を使う起動処理は、入口が全部を読み込んだあとに呼ぶ（import が循環していると、読み込みの順番は保証されないため）
- engine が前提にする HTML の要素（`<canvas id="gl">`, `#touch` など）は README の一覧の「ゲーム側」の行に書く
