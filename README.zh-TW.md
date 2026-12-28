# ArcToReel

[English](README.md) · **繁體中文**

用一份 JSON 行程，在本機製作直式 3D 旅行回顧。ArcToReel 會繪出航線、沿鐵路和公路移動，並統計到訪次數與累計公里數。地圖、旗幟及字型都從本機載入，不需要地圖 API 金鑰。

![示範影片截圖：行程總覽、飛往釜山、搭火車前往大田、搭渡輪橫渡有明海](docs/demo-preview.zh-TW.jpg)

<p align="center">
  <video src="docs/demo-preview.zh-TW.mp4" controls muted playsinline preload="metadata" width="324">
    <img src="docs/demo-preview.zh-TW.webp" width="324" alt="兩趟從台北出發的旅行，沿途搭飛機、坐火車穿越韓國，再搭渡輪橫渡有明海">
  </video>
</p>

[完整影片（MP4，20 秒）](docs/demo-preview.zh-TW.mp4)

地球影像：NASA Earth Observatory (Blue Marble: Next Generation)。[素材出處](NOTICE.zh-TW.md)

**20 秒示範影片**記錄了兩趟從台北出發的旅行。路線為手繪示意，不能用於導航。

| 行程 | 路線 | 亮點 |
| --- | --- | --- |
| 春日韓國 | 台北 → 釜山 → 大田 → 首爾 → 台北 | 搭火車北上，再開車進入首爾。 |
| 秋遊九州 | 台北 → 長崎 → 熊本 → 台北 | 開車到港口，搭渡輪橫渡有明海，下船後繼續開車。 |

輸出為 **1080 × 1920、30 fps 的 MP4**（H.264、`yuv420p`），附靜音的立體聲 AAC 音軌。

## 試跑範例

準備 **Node.js 24 或更新版本**與 npm。在 `package.json` 所在目錄執行：

```sh
npm ci
npm run check
```

預期結果是 **2 趟、5 個地點、7 個路段、600 格**。這一步會檢查行程和本機素材，不會開啟瀏覽器或編碼影片。未指定檔名的指令預設使用英文範例。

預覽和渲染時，Remotion 首次執行可能會下載 Chrome Headless Shell。Linux 另需安裝 [Chromium 系統相依套件](https://www.remotion.dev/docs/miscellaneous/linux-dependencies)。渲染和驗證前，請確認 `PATH` 中有 `ffmpeg` 和 `ffprobe`，且 FFmpeg 支援 `libx264`、AAC、`lavfi` 及 `blackframe`。

```sh
npm run preview
npm run render
npm run verify
```

| 指令 | 如何確認結果 |
| --- | --- |
| `preview` | 先看 `out/demo/frame-*.png`，確認文字沒有被裁切、鏡頭構圖合適、交通工具方向正確。 |
| `render` | 開啟 `out/demo/demo.mp4`。`credits` 的文字會寫入 MP4 註解與 `out/demo/credits.txt`。 |
| `verify` | 檢查編碼、尺寸、幀率、格數、時長、靜音軌及近乎全黑的畫格。不檢查排版或路線是否正確。 |

要製作繁中版，請指定中文行程檔。兩個版本會分別輸出至 `out/demo/` 和 `out/demo.zh-TW/`，不會互相覆寫。第 414 格可以看到渡輪橫渡有明海。

```sh
npm run preview -- examples/demo.zh-TW.json 30 85 145 414 599
npm run render -- examples/demo.zh-TW.json
npm run verify -- examples/demo.zh-TW.json
```

## 製作自己的影片

1. 建立 `private/` 目錄。只需搭機往返時，將 [round-trip.json](examples/round-trip.json) 複製成 `private/mytrip.json`；需要混合交通方式時，改用 [demo.zh-TW.json](examples/demo.zh-TW.json)。
2. 修改 `cities`、`home`、`overview` 和 `trips`。座標一律以度為單位，順序是**［經度，緯度］**。每趟從家出發，最後必須回到家。按照素材來源更新 `credits`。
3. 執行以下指令。保留 `--`，讓 npm 將後續參數傳給腳本。

```sh
npm run check -- private/mytrip.json
npm run preview -- private/mytrip.json 15 75 100
npm run render -- private/mytrip.json
npm run verify -- private/mytrip.json
```

畫格編號從 0 開始。省略編號時會抽取片頭、每種交通方式的第一個路段中段、每次渡輪航程、首次抵達及最後一格。影片若已移至其他位置，可執行 `npm run verify -- private/mytrip.json path/to/movie.mp4`。

**請使用不重複且不含空格的檔名**，例如 `mytrip.json`。無論輸入檔在哪個目錄，結果都會寫入 `out/mytrip/`。同名檔案會被覆寫，先前的其他預覽圖可能仍會保留。一次只能執行一個預覽或渲染工作。

## 進一步閱讀

- [行程格式參考](docs/itinerary.zh-TW.md)：欄位、地圖圖層、路線座標、時間分配與里程計算。
- [疑難排解](docs/troubleshooting.zh-TW.md)：輸入錯誤、瀏覽器設定、渲染及驗證。
- [貢獻指南](CONTRIBUTING.zh-TW.md)：程式碼結構、撰寫規範與 `npm run validate`。

版面適合短標題和區域行程。長地名、跨洲航線或近極地路線請先仔細預覽。本專案不提供地名搜尋、路線規劃或衛星影像下載功能。

## 分享前

請將個人行程、定位資料和未公開影像存放在 `private/`。分享前先檢查影片和中繼資料，並在貼文中附上 `credits.txt` 中的相關署名。

原創程式碼和範例採用 [MIT 授權](LICENSE)。地圖、字型、旗幟和套件各有授權條款。使用或散布前請閱讀[素材與套件授權](NOTICE.zh-TW.md)，尤其是 **Remotion 的獨立授權**。
