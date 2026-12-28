# 參與 ArcToReel 開發

[首頁](README.zh-TW.md) · [English](CONTRIBUTING.md) · **繁體中文**

## 建立環境與檢查修改

使用 Node.js 24 或更新版本，在專案根目錄執行：

```sh
npm ci
npm run validate
```

`validate` 會執行 Node.js 測試，並用本機素材檢查兩份範例行程，不會下載瀏覽器或渲染影片。只跑測試可使用 `npm test`。`npm run check -- path/to/trip.json` 只檢查單份行程，不檢查程式碼風格。

修改鏡頭、文字或渲染流程時，請先按照[渲染環境說明](README.zh-TW.md)完成設定，再執行：

```sh
npm run preview
npm run render
npm run verify
```

請查看封面、每種交通方式至少一格、抵達畫面及最後一格。檢查文字是否被裁切、路線端點是否吻合、鏡頭是否意外跳動。請在合併請求中列出已檢查的畫格編號。

## 程式碼結構

| 檔案 | 職責 |
| --- | --- |
| [plan.mjs](src/plan.mjs)、[測試](tests/) | 驗證輸入，計算各段起訖畫格、里程及次數。規劃邏輯不應依賴瀏覽器或檔案系統 API。 |
| [run.mjs](scripts/run.mjs)、[verify.mjs](scripts/verify.mjs) | 檢查素材、準備暫存輸入、渲染畫格、編碼與驗證影片。 |
| [trips.mjs](src/trips.mjs)、[Main.jsx](src/Main.jsx) | 讀取暫存 JSON 並註冊 Remotion 影片組合。暫存輸入由 `preview` 或 `render` 建立。 |
| [scene.jsx](src/scene.jsx)、[ground-path.jsx](src/ground-path.jsx) | 路徑插值、跟隨交通工具，以及以共同站點為錨點的鏡頭轉場。 |
| [Globe.jsx](src/Globe.jsx)、[Graphics.jsx](src/Graphics.jsx) | 繪製 WebGL 地球與 React/SVG 疊加圖形。 |
| [bake.cjs](scripts/bake.cjs) | 選用，用來重製全球貼圖。 |

## 程式碼與文件規範

- 使用 UTF-8、LF 換行、兩個空格縮排，檔案末尾保留換行。JavaScript 使用單引號，省略非必要分號。編輯器可讀取 [EditorConfig](.editorconfig) 和 [Prettier 設定](.prettierrc.json)。Prettier 為選用工具，不是已安裝的相依套件。
- 函式與變數採用 `camelCase`，React 元件採用 `PascalCase`。優先使用 `const` 和能說明用途的名稱。ES 模組用 `.mjs`，瀏覽器場景用 `.jsx`，CommonJS 腳本用 `.cjs`。
- 動畫由畫格編號和行程決定，不依賴系統時間，以便重現結果。座標維持 `[經度, 緯度]` 順序。時間變數名稱標明單位，幀率使用規劃模組匯出的 `fps`。
- 修正錯誤或處理邊界情況時請補上回歸測試，使用簡短的虛構路線。同步維護英文 `.md` 與繁中 `.zh-TW.md` 的連結、指令和範例。保留第三方授權原文。

## 提交前

每次修改聚焦一個問題，說明原因、預期行為和已執行的檢查。回報錯誤時附上作業系統、Node.js 與 FFmpeg 版本、指令、錯誤訊息和最小範例。先從日誌和截圖移除個人資訊。

提交前執行 `git status --short` 與 `git diff --cached`。請勿提交真實旅行紀錄、GPS 軌跡、私人影像、`.work/`、`out/` 或產生的影片。新增素材時，請在中英文[授權說明](NOTICE.zh-TW.md)中註明來源及散布條件，並視需要更新範例署名。
