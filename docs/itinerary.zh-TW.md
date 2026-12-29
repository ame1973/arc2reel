# 行程格式參考

[首頁](../README.zh-TW.md) · [English](itinerary.md) · **繁體中文**

可以從[搭機往返](../examples/round-trip.json)或完整的[繁體中文](../examples/demo.zh-TW.json)與[英文](../examples/demo.json)範例開始。請用 UTF-8 儲存 JSON，不要加入註解或結尾逗號。修改後執行 `npm run check -- private/mytrip.json`。錯誤訊息中的 `trips[0].legs[2]` 表示第一趟的第三個路段。

## 地點和地區

**地點**是路線端點，可以是建築物、景點、碼頭或城鎮。`places` 的鍵是固定 ID，例如 `"station": {"name":"中央車站","flag":"fr","coordinates":[2.35,48.86]}`。變更顯示名稱不會改變 ID。`trip.from` 和 `leg.to` 都填 ID，不填顯示名稱。

- 座標採用**［經度，緯度］**，單位為度，範圍分別為 −180 至 180、−90 至 90。選填的 `pin` 可改變相鄰路段的動畫端點，包含航線；里程仍以 `coordinates` 計算。
- 在 Studio 按名稱和旗幟選擇國家／地區。在 JSON 中，`flag` 填入對應的兩個小寫英文字母，例如法國填 `fr`。
- **地區**用於統計旅程次數。每趟首次抵達時，依目的地的旗幟計入一次。跨國旅程可用 `trip.region` 指定途中其他目的地的旗幟，不含出發站。畫面最多容納五個不同地區，不必另建地區清單。四至五個地區時會顯示旗幟和兩個字母的代碼，取代全名。

## 旅程與路段

`trips` 是依播放順序排列的非空陣列。每趟需要 `title`、`dates`（建議 `MM.DD – MM.DD`）、`color`（例如 `#51eac8`）以及至少一個 `legs` 路段。每趟都用 `from` 指定自己的出發地 ID，兩趟之間不會自動補上路段。下一段從上一站啟程。若要往返，請將出發地 ID 填入最後一站的 `to`。相鄰站點不可相同。

| 路段欄位 | 說明 |
| --- | --- |
| `to`、`mode` | 目的地 ID，交通方式為 `flight`、`train`、`car`、`ferry`、`bicycle` 其中一種。 |
| `moveSeconds`、`holdSeconds` | 必填的移動和停留時間，分別至少為 0.1 秒和 0 秒。 |
| `title`、`note` | 選填。取代旅程標題或加上簡短備註。 |
| `arc` | 飛行弧高係數，不可為負，預設 `0.15`。航線在本機沿大圓計算。 |
| `line` | 非飛機路段必填。使用 GeoJSON `LineString` 幾何物件，不是 Feature。依行進順序填入至少兩個不同座標，兩端與對應 `pin` 或 `coordinates` 的距離須小於 20 公尺。 |
| `layer` | 選填。對應 `maps.layers` 中的近景圖層。 |
| `shareCamera` | 設為 `true` 與上一段共用固定鏡頭。省略或設為 `false` 會開始新鏡頭。每趟第一段不能勾選。 |

**汽車 → 渡輪 → 汽車**仍是三個獨立計時的路段。先把兩座碼頭加入地點，再只為渡輪與最後一段汽車勾選「與上一段共用鏡頭」。Studio 會把整條路線和沿途的轉彎納入同一畫面。取消勾選即可從該處拆分群組。以下簡例可替換任一範例中長崎到熊本的三段路線，直線僅供示意，不能用於導航。

```json
[
  {
    "to": "ShimabaraPort", "mode": "car", "moveSeconds": 1.0, "holdSeconds": 0.2,
    "line": { "type": "LineString", "coordinates": [[129.8737, 32.7503], [130.375, 32.744]] }
  },
  {
    "to": "KumamotoPort", "mode": "ferry", "shareCamera": true,
    "moveSeconds": 1.0, "holdSeconds": 0.2,
    "line": { "type": "LineString", "coordinates": [[130.375, 32.744], [130.586, 32.761]] }
  },
  {
    "to": "Kumamoto", "mode": "car", "shareCamera": true,
    "moveSeconds": 0.7, "holdSeconds": 0.5,
    "line": { "type": "LineString", "coordinates": [[130.586, 32.761], [130.7079, 32.8031]] }
  }
]
```

## 選用線上查詢

Studio 每次查詢前都會要求確認。「查詢經緯度」會將地名和語言送至 [Nominatim](https://operations.osmfoundation.org/policies/nominatim/)，選定候選地址後才會套用座標和旗幟。若使用自訂服務，請在啟動前將 `NOMINATIM_URL` 設成搜尋端點。請勿傳送私人地址。

在路段的「細節 → 自動計算路線」中，汽車、自行車和火車會將兩端座標送至 [BRouter](https://brouter.de/)。渡輪透過 [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API) 搜尋起點附近的航線，再於本機比對終點。只支援已標記為單一路徑，且兩端碼頭分別距指定端點不超過 3 公里的航線。不提供班次或導航資訊。

計算成功才會取代原有路線，失敗時保留原值。請檢查結果，必要時手動修改座標陣列，或選「使用直線示意」離線繪製。套用查詢結果會將 OpenStreetMap 署名加入 `credits`，詳見[授權說明](../NOTICE.zh-TW.md)。

## 影片設定與時間

| 欄位 | 說明 |
| --- | --- |
| `language` | 單選 `en`（預設）、`zh-TW`、`zh-CN`、`ja`、`es`、`fr`，控制字幕、計數器和 MP4 標題。 |
| `year`、`overview` | 正整數年份與片頭片尾的鏡頭中心座標。預設片尾標題使用次年。 |
| `intro`、`outro` | 片頭至少 1.0 秒，片尾至少 1.3 秒。 |
| `fps`、`aspectRatio` | 30（預設）或 60；`9:16`（1080×1920，預設）、`4:5`（1080×1350）、`1:1`（1080×1080）、`16:9`（1920×1080）。 |
| `openingTitle`、`closingTitle` | 選填片頭、片尾標題，接受文字或翻譯物件。 |
| `detailedRecap` | 設為 `true` 顯示各交通方式里程與段數、環地球圈數、最長旅程、重複到訪的地點與目的地旗幟。回到該趟出發地只計里程，不計到訪。里程與主計數器一樣依端點估算。 |
| `theme` | 地球與字幕主題：`natural`（預設）、`midnight`、`minimal`、`vintage`、`atlas` 或 `pastel`。夜景亮點為示意，套用的衛星圖層保留原始影像。 |
| `camera` | 全片預設或路段設定：`{"mode":"auto"}`。另有 `follow` 跟隨、`fixed` 固定、`cinematic` 電影、`panorama` 全景（保留可見足跡）和 `custom` 自訂。自訂需填 `center` ［經度，緯度］、`zoom` 1–100000、`tilt` 0–65°。共用鏡頭一律固定。 |
| `showPreviousRoute` | `false`（預設）隱藏已完成路徑；`true` 只顯示同一趟的上一段；`"group"` 保留目前鏡頭群組內所有已完成路徑。片頭片尾一律顯示全部路線。 |
| `maps`、`credits` | 本機地圖設定，以及不可空白的素材署名。 |

### 標題與鏡頭範例

在 Studio 用「匯入 JSON」開啟以下檔案，或直接在命令列指定檔名。兩份範例都只用內附地圖，將 `language` 設為 `zh-TW` 即可輸出繁體中文。

- [夜航釜山](../examples/cinematic.json)：全片使用 `"theme": "midnight"` 和 `"camera": {"mode": "cinematic"}`。回程路段另設 `"camera": {"mode": "fixed"}`，可對照兩種運鏡。若路段屬於共用鏡頭群組，整組固定取景，優先於路段和全片設定。
- [兩趟韓國之旅](../examples/recap.json)：自訂中英文片頭、片尾，開啟 `detailedRecap`。釜山到訪兩次，但只算一個地點；回台北的路段計入里程與搭機次數，不算到訪。火車路線為示意。

省略 `openingTitle` 或 `closingTitle` 就會使用該欄位的自動標題。以[五趟旅行](../examples/world.json)的繁中版為例，片頭為「2026，我出發了 5 趟」，片尾為「2027，繼續看世界」。在 Studio 清空欄位即可恢復預設值；手動編輯 JSON 時請刪除欄位，不要填空字串。

片頭與片尾標題、地點 `name`、旅程和路段 `title` 及路段 `note` 可填共用文字或翻譯物件，例如 `{"en":"Spring","zh-TW":"春日","ja":"春"}`。物件必須有 `en` 作為備用。Studio 會編輯物件中所選語言的文字，不會自動翻譯自訂內容。遇到缺字時請安裝本機備用字型，例如 Noto Sans CJK SC 或 JP。

### 時長與里程

秒數使用數字，以 0.1 秒為單位。**總長＝片頭＋每段移動＋每次停留＋片尾**。[round-trip.json](../examples/round-trip.json) 為 2 + 2 × (1 + 0.5) + 2 = 7 秒，30 fps 時共 210 格。不必另設總長，Studio 預覽影片固定為 20 fps，寬高均為原來的 40%，各段移動與停留時間不變。

**里程與地點數**：影片加總相鄰站點之間的大圓距離，不是實際的公路或鐵路長度。繞路不增加里程，增加中途站則可能改變里程。每個目的地 ID 只計一次。返回該趟出發地不計入，但同一地點仍可算作另一趟的目的地。

## Sentinel-2 衛星影像

地球主題先處理底圖，再疊加路段指定的真彩色衛星影像。切換主題不會移除 `layer`。若只下載影像而未套用，該路段仍使用底圖。

Studio 可選用 [Copernicus Data Space 的 Sentinel Hub Process API](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Process/Examples/S2L2A.html)。下載的是以 L2A 的 B04、B03、B02 波段製作的真彩色 PNG 裁切圖，不是原始多光譜產品。

在 **Sentinel-2** 分頁選擇行程範圍，按「檢查涵蓋範圍」。本機影像只要涵蓋整段路線（含繞行點）或選定的 20 公里端點範圍，即可預覽並套用，不需要憑證或額度。影像邊界不必完全相同。Studio 優先列出符合年份和雲量上限的影像，也可自行選用其他年份或雲量條件的影像。套用時保留原圖的經緯度和年份署名。

需要新影像時：

1. [建立 Copernicus OAuth 用戶端](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Overview/Authentication.html)。在專案根目錄建立 `.env.sentinel`，將以下範例換成自己的憑證，或設定同名環境變數，再重新啟動 Studio。切勿將憑證寫入行程或分享此檔案。

```dotenv
CDSE_CLIENT_ID=your-client-id
CDSE_CLIENT_SECRET=your-client-secret
```

2. 在「旅程 → 細節 → 下載 Sentinel-2 衛星圖」選擇整段路線，或以起點、終點為中心的 20 公里見方範圍，再選擇年份與雲量上限。確認地理範圍、圖片尺寸和預估解析度。每次連線下載前都會要求確認，並使用帳戶額度。Copernicus 只收到矩形範圍與影像設定，不會收到地名或路線頂點清單。
3. 確認後可關閉視窗、繼續編輯或重新整理頁面。請保持 Studio 伺服器運行，在 **Sentinel-2** 查看佇列、下載進度與失敗原因。若服務未提供檔案總長度，會顯示處理階段及已接收的資料量。
4. 檢查結果後，可「另存 PNG」或「套用到路段」。套用會設定 `maps.layers`、路段 `layer` 和素材署名。若要恢復底圖，請在「衛星圖層 → 移除圖層」操作。改動路線後請重新檢查覆蓋範圍。

共用鏡頭時選「群組衛星圖 → 鏡頭群組」，Studio 會將整組路線納入同一個裁切範圍，確認後才下載。按「套用到群組」即可讓所有路段使用同一圖層，換乘時不會切換底圖。「移除群組影像」會解除所有群組成員的圖層設定，不會刪除 PNG。改選「整段路線」則只編輯目前路段。

每像素 10 公尺時，20 公里見方的影像約為 2000 × 2000 像素。更大的範圍會降低解析度，限制在 2500 × 2500 以內。超長或跨換日線的路段可選端點或拆段。系統優先拼接雲量較低的影像，但雲量是整幅影像的估算，局部仍可能有雲或缺少資料。查無資料時可改選年份或提高雲量上限。

**影像庫管理**：按「重新下載」會再次使用額度，驗證成功後才會替換所有行程共用的檔案。移除圖層不會刪除本機影像；請先解除目前行程的引用，再按「刪除」。其他已儲存的行程若有引用，刪除後需補回該檔案。

Studio 與命令列會從 `private/sentinel-2/` 讀取 `sentinel-2/<hash>.png`，即使行程旁已有 `maps/` 也一樣。換電腦時請複製 PNG 和同名 `.json` 影像資料檔；行程 JSON 不包含圖片。舊版 PNG 若缺少資料檔，請匯入原行程並開啟 **Sentinel-2** 分頁，Studio 會在本機嘗試還原下載條件。未能確認範圍的影像仍可預覽與刪除。請保留[素材署名](../NOTICE.zh-TW.md)。

## 地圖

所有範例都能直接使用內附地圖。若要加入自己的影像，請依使用方式選擇目錄：

- **Studio**：將自訂地圖放入 `assets/`。匯入 JSON 時，不會一併匯入旁邊的圖檔。
- **命令列**：預設從 `assets/` 讀取地圖。若 JSON 旁有 `maps/` 目錄，則改從該目錄讀取。例如行程是 `private/mytrip.json`，建立 `private/maps/` 後，就要把行程用到的地圖全放進去，包括仍需使用的 `earth.jpg` 和 `korea.jpg`。
- **Sentinel-2**：無論使用 Studio 或命令列，都從 `private/sentinel-2/` 讀取 Studio 下載的影像。

使用北向上的經緯度等距圓柱投影。Web Mercator 或 UTM 影像請先重新投影。使用相對路徑，各層目錄和檔名只用英文字母、數字、`_` 或 `-`，副檔名為小寫 `.jpg`、`.png` 或 `.webp`。

- `base`：寬高比 2:1 的全球圖，最大 16384 × 8192。
- `detail`：含 `file` 和 `bounds` 的物件。範圍依**［西、南、東、北］**排列，西小於東、南小於北，不可跨越國際換日線。
- `layers`：選填。每個圖層名稱對應一至三個與 `detail` 格式相同的物件，由粗至細排列，可帶透明邊界。區域圖和近鏡圖的長邊最多 8192 像素。

路段若設定 `"layer": "seoul"`，可使用以下 `maps` 值（需自備符合指定範圍的 `seoul.png`）：

```json
{
  "base": "earth.jpg",
  "detail": { "file": "korea.jpg", "bounds": [124, 32, 132, 41] },
  "layers": {
    "seoul": [{ "file": "seoul.png", "bounds": [126.7, 37.4, 127.3, 37.8] }]
  }
}
```
