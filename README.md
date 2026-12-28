# ArcToReel

用一份 JSON 行程製作直式 3D 旅行回顧。Remotion 控制每格時間，Three.js 繪製地球與相機，React 和 SVG 排版地名與圖示。影片為 1080 × 1920、30 fps、H.264、yuv420p，附完全靜音的立體聲 AAC 音軌。

## 快速試用

使用 Node.js 24、npm、可執行的 ffmpeg 和 ffprobe。FFmpeg 需支援 libx264、AAC 及 lavfi。第一次渲染可能會下載 Chrome Headless Shell，需要連線。Linux 主機需要 Chromium 的系統相依套件。地圖、旗幟與字型在渲染時由本機載入，不需要地圖 API 金鑰。

在 package.json 所在目錄依次執行。

```sh
npm ci
npm test
npm run check
npm run preview
npm run render
npm run verify
```

預設用 [示範行程](examples/demo.json)，輸出在 `out/demo/`。這條 9 秒的虛構行程從台北出發，經釜山、大田和首爾返回台北。公路和鐵路用手繪示意座標，只用於展示輸入格式。先看 PNG 檢查圖，再看 demo.mp4。發帖時請一併附上 credits.txt 的內容。

## 換上自己的行程

將範例複製到 `private/mytrip.json`，修改地名、座標、路段和主題。如果已有私人行程包，可直接按包內說明操作。檔名請勿含空格。輸出會按檔名分組，同名影片會被覆寫。

```sh
npm run check -- private/mytrip.json
npm run preview -- private/mytrip.json
npm run preview -- private/mytrip.json 15 75 100
npm run render -- private/mytrip.json
npm run verify -- private/mytrip.json
```

預覽可指定從 0 開始的格數。預設抽出片頭、各交通方式的首個中段、首次抵達及片尾。驗證會檢查影片規格、時長、黑格及音訊，文字排版與交通工具方向仍需查看預覽。一次運行一個渲染命令。若中途強制終止，請先確認沒有其他渲染程序，再清理 .work/arctoreel 內的暫存資料。

## 行程格式

| 欄位 | 用途 |
| --- | --- |
| year、home、overview | 年份、出發城市名稱、總覽鏡頭中心 [經度, 緯度]。請讓所有目的地接近鏡頭中心。 |
| seconds、intro、outro | 總長最多 60 秒。片頭至少 30 格，片尾至少 38 格。秒數換算為最近的整格。 |
| cities | 以繁體中文地名為鍵。en 為英文名，flag 為兩個小寫字母的旗幟代碼，coordinates 為城市中心，選填 pin 為站點座標。 |
| regions | 一至三個地區的旗幟代碼及顯示名。每趟首次抵達時計一次。 |
| trips | 每趟使用 dates、title、region、color、hold、legs。日期格式為 MM.DD – MM.DD，顏色用六位十六進位色碼。 |
| legs | 每段指定 to、mode。首段由 home 出發，最後一段必須返回 home。mode 只接受 flight、train、car。單段 title 可更改該段字幕，note 可加入簡短說明。 |
| line | 每段地面交通都要提供 GeoJSON LineString，座標依行進次序排列。首尾與 pin 或城市座標的距離要小於 20 米。自行從有權使用的路網、鐵路或 GPS 資料匯入。 |
| ferry | 可在 car 路段填入一對從 0 開始的折線頂點索引，代表上船及下船位置。該段以渡輪圖示移動。 |
| frames、hold、cameraFrames | 每段移動及抵達停留的格數。hold 可按趟設定，單段優先。cameraFrames 可單獨調整交接時間。航線的 arc 控制弧高，預設 0.15。 |
| maps、layer | 指定全球圖、區域圖、可選的高清圖層。地面段的 layer 對應 maps.layers 內的鍵。 |
| credits | 署名會寫入影片 metadata 和旁邊的文字檔。 |

## 動畫與里數

1. [plan.mjs](src/plan.mjs) 逐段用 Haversine 公式計算城市中心距離，地球半徑 6371.0088 km。計入回程，顯示時才四捨五入。繞路只改變畫面路徑。地點數按名稱去重並排除出發城市。
2. 先扣起片頭、片尾、停留及指定移動格數。其餘每段保留 10 格，再按距離平方根分配餘額。地面權重乘 2.2，方便看清轉彎。精確重現舊片時可逐段指定 frames，合計必須符合時長。
3. [scene.jsx](src/scene.jsx) 以球面旋轉和弧高繪出航線，地面沿折線累計弧長前進。以路線投影範圍決定鏡頭距離，交接時以共同站點為錨點。飛機、車和船跟隨切線，火車維持直立。
4. [Globe.jsx](src/Globe.jsx) 用 WebGL 疊加區域影像並繪製大氣及星空。[Graphics.jsx](src/Graphics.jsx) 繪製標籤、旗幟、交通圖示和里數面板。[run.mjs](scripts/run.mjs) 依序將 Remotion 畫格送到 FFmpeg。
5. 版面針對短地名、短標題及區域行程設計。長文字、跨洲或近極地的路線需要先檢查鏡頭和排版。未內建地名搜尋、即時導航或衛星影像下載器。

## 地圖

範例附 4096 × 2048 全球圖及區域圖。自訂圖可放在行程檔旁的 maps/。如該目錄存在，所有指定地圖均從此處讀取，否則讀取 assets/。請使用經緯度等距圓柱投影、北向上、檔名只含英數字及底線或連字號，副檔名可用 jpg、webp、png。

- base 使用寬高比 2 比 1 的全球影像，最大 16384 × 8192。
- detail 指定一張區域圖。layers 的每組可指定一至三張近鏡圖，由粗至細疊加，可帶透明邊界。每張區域或近鏡圖長邊最多 8192 像素。
- 每張區域或近鏡圖均使用 file 和 bounds。範圍依次為西、南、東、北，不跨日期變更線。請先重投影 Web Mercator 或 UTM 來源。
- 如要重新製作全球圖，下載 [來源說明](NOTICE.md) 內的 10 月全球原圖到本機，再執行下列指令。這步需要額外記憶體。貼圖亮度及飽和度各乘 0.88，國界使用 world-atlas 50m、白色 20% 不透明度，經度跳動超過 180° 時斷開。

```sh
npm run bake -- october.jpg earth.jpg
```

## 公開前

程式碼採用 MIT。請閱讀 [素材與套件授權](NOTICE.md)，尤其是 Remotion 的獨立條款。不要提交個人行程、定位資料、影片、暫存檔或沒有再發佈權的影像。預設忽略 private/、out/ 和 .work/，提交前仍應檢查 git status 和 git diff --cached。
