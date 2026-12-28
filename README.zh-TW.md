<p align="center"><img src="assets/logo.svg" width="86" height="86" alt="ArcToReel 地球與軌道標誌"></p>
<h1 align="center">ArcToReel</h1>
<p align="center">把旅行足跡畫在 3D 地球上，在自己的電腦製作旅程回顧影片。</p>

<p align="center">
  <a href="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml"><img src="https://github.com/ame1973/arc2reel/actions/workflows/ci.yml/badge.svg" alt="CI 狀態"></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-24%2B-08796b" alt="Node.js 24 或更新版本"></a>
  <a href="https://ffmpeg.org/"><img src="https://img.shields.io/badge/FFmpeg-H.264-08172d" alt="支援 H.264 的 FFmpeg"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-08796b" alt="程式碼採 MIT 授權"></a>
</p>

[English](README.md) · **繁體中文** · [Studio](#快速開始) · [命令列](#命令列) · [行程格式](docs/itinerary.zh-TW.md) · [版本下載](https://github.com/ame1973/arc2reel/releases)

![示範影片截圖：行程總覽、飛往釜山、搭火車前往大田、搭渡輪橫渡有明海](docs/demo-preview.zh-TW.jpg)

**20 秒回顧兩趟旅行。** 從台北飛往釜山，搭火車到大田，再開車進入首爾。到了九州，從長崎開車到島原港，搭渡輪橫渡有明海，最後從熊本港開車進市區。

<p align="center">
  <video src="docs/demo-preview.zh-TW.mp4" controls muted playsinline preload="metadata" width="324">
    <img src="docs/demo-preview.zh-TW.webp" width="324" alt="韓國與九州兩趟旅行的動態預覽">
  </video>
</p>

[觀看完整 MP4](docs/demo-preview.zh-TW.mp4) · [查看範例行程](examples/demo.zh-TW.json) · [地球影像：NASA Earth Observatory](NOTICE.zh-TW.md)

## 快速開始

下載並解壓縮[發行版 ZIP](https://github.com/ame1973/arc2reel/releases)，或複製這個儲存庫。請先安裝 **Node.js 24 以上版本**、npm、**FFmpeg** 和 **ffprobe**。ZIP 包含原始碼、範例、本機地圖和字型，並非安裝程式。在 `package.json` 所在目錄執行：

```sh
npm ci
npm run studio
```

在同一台電腦開啟 [ArcToReel Studio](http://127.0.0.1:4173/)，從範例開始或按「匯入 JSON」。右上角的語言選單同時決定預覽和成片語言，每次選一種：英文、繁體中文、簡體中文、日文、西班牙文或法文。自訂文字不會自動翻譯。

![Studio 旅程編輯器，可修改站點、移動與停留時間，右側可播放預覽影片](docs/studio.zh-TW.png)

| 步驟 | 操作 |
| --- | --- |
| **1. 地點** | 新增車站、景點、建築物或城鎮。按國家名稱選旗幟，設定座標。刪除使用中的地點時，可替換或移除相關站點。 |
| **2. 旅程** | 為每趟旅程選擇出發地，再新增、插入或移除站點。每段單選**飛機、火車、汽車、渡輪或自行車**。移動和停留時間以 0.1 秒為單位，可不停留。 |
| **3. 影片設定** | 設定片頭、片尾、地圖中心，以及要保留哪些已完成的路徑。選擇 **30 或 60 fps** 和 **9:16、4:5、1:1 或 16:9** 畫面比例。 |

**換車、搭船不換鏡頭。** 九州範例的 12.3–15.9 秒，從長崎開車到島原港、搭船到熊本港、再開車到熊本，三段共用固定畫面。只要在第二、三段勾選「與上一段共用鏡頭」，再選「已完成的路徑 → 目前鏡頭群組內的所有已完成路徑」，就能保留整段足跡。按「群組衛星圖」可將同一張影像套用到三段。

總長由片頭、每段移動、每次停留和片尾自動加總。若要**開車 → 搭船 → 再開車**，先加入兩座碼頭，再建立三個路段，各自設定路線和時間。**地點**是路線的端點；**地區**用於統計旅程次數，預設依第一站的旗幟判定，跨國行程可另選。

### 預覽與輸出

- **預覽影片**：固定以 **20 fps**、正式輸出寬高的 40% 渲染完整影片，可播放、暫停或拖曳進度檢查時間和文字。首次預覽前，播放器展示的是範例。資源足夠時，Studio 會平行渲染畫格。每次啟動伺服器後最多可重用 8 支已驗證的預覽影片，只改正式輸出的幀率不必重新渲染預覽。
- **生成影片**：產生並驗證一支完整解析度的 MP4。預設為 1080 × 1920、30 fps、H.264 `yuv420p`，附靜音立體聲 AAC 音軌。可下載影片和署名，也可在 `out/studio-<工作編號>-<語言>/` 找到檔案。
- **儲存 JSON**：重新整理前請先儲存，瀏覽器不會自動保存草稿。處理期間請保持終端機開啟，一次只執行一個預覽或渲染工作。

Remotion 首次執行可能下載 Chrome Headless Shell。Linux 另需安裝 [Chromium 系統相依套件](https://www.remotion.dev/docs/miscellaneous/linux-dependencies)。請確認 `PATH` 中有 `ffmpeg` 和 `ffprobe`，且 FFmpeg 支援 `libx264`、AAC、`lavfi` 及 `blackframe`。

### 本機編輯與選用線上查詢

內附地圖不需要金鑰。若想使用 **Sentinel-2 衛星影像**，請先[設定 Copernicus](docs/itinerary.zh-TW.md#sentinel-2-衛星影像)，再到「旅程 → 細節 → 下載 Sentinel-2 衛星圖」預覽真彩色裁切圖，可另存 PNG 或直接套用到路段。小範圍影像最高約每像素 10 公尺。

Studio 只監聽本機，接受最多 2 MiB 的 JSON，地圖從 `assets/` 載入。請勿把服務公開到網路。若想讓行程資料留在本機，可手動填寫座標，使用直線示意或自備路線。

**每次線上查詢都要先確認。**「查詢經緯度」將地名和語言送到 Nominatim，再由你選定候選地址。「細節 → 自動計算路線」將公路、鐵路或自行車路段的端點送到 BRouter；渡輪則透過 Overpass 查詢出發碼頭附近的直達航線。飛機航線在本機計算。不會把整份行程傳給這些服務。請勿傳送私人地址，並留意[服務限制與署名](docs/itinerary.zh-TW.md#選用線上查詢)。路線僅供示意，不能用於導航。

## 命令列

執行 `npm ci` 後，不必啟動 Studio 就能試跑英文範例：

```sh
npm run check
npm run preview
npm run render
npm run verify
```

| 指令 | 結果 |
| --- | --- |
| `check` | 檢查 JSON 與素材，不渲染影片。預期為 **2 趟、7 個地點、9 個路段、600 格**。 |
| `preview` | 與 Studio 的影片預覽不同，命令列會輸出 `out/demo/frame-*.png` 靜態截圖。 |
| `render` | 寫入 `out/demo/demo.mp4` 和 `credits.txt`，MP4 註解也會包含署名。 |
| `verify` | 檢查編碼、尺寸、幀率、格數、時長、靜音軌和近乎全黑的畫格。排版和路線正確性仍需自行確認。 |

要製作繁中版，請執行以下指令。第 420 格可以看到渡輪橫渡有明海。兩個版本使用不同的輸出目錄。

```sh
npm run preview -- examples/demo.zh-TW.json 30 85 145 420 599
npm run render -- examples/demo.zh-TW.json
npm run verify -- examples/demo.zh-TW.json
```

### 製作自己的行程

把[搭機往返](examples/round-trip.json)或[多語範例](examples/demo.json)複製成 `private/mytrip.json`。修改 `places`、`overview` 和 `trips`。座標順序為**［經度，緯度］**。每趟以 `from` 指定出發地，不強制返回。請按素材來源更新 `credits`。

```sh
npm run check -- private/mytrip.json
npm run preview -- private/mytrip.json 15 75 100
npm run render -- private/mytrip.json
npm run verify -- private/mytrip.json
```

畫格編號從 0 開始，省略編號時會自動抽取代表畫面。影片若已移至其他位置，可執行 `npm run verify -- private/mytrip.json path/to/movie.mp4`。請使用不重複且不含空格的檔名，無論輸入檔在哪個目錄，結果都寫入 `out/mytrip/`，同名檔案會被覆寫。

## 指南與授權

- [行程格式參考](docs/itinerary.zh-TW.md)：地點 ID、翻譯、路線座標、地圖圖層、時間與里程計算。
- [疑難排解](docs/troubleshooting.zh-TW.md)：輸入錯誤、瀏覽器設定、渲染與驗證。
- [貢獻與發版指南](CONTRIBUTING.zh-TW.md)：開發環境、測試、示範預覽與版本標籤。

請將個人行程和未公開影像存放在 `private/`。分享前先檢查影片和中繼資料，附上 `credits.txt` 中的相關署名。原創程式碼和範例採用 [MIT 授權](LICENSE)。請閱讀[第三方授權說明](NOTICE.zh-TW.md)，尤其是 **Remotion 的獨立授權**。
