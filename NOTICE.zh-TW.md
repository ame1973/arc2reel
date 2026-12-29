# 軟體與素材授權說明

[首頁](README.zh-TW.md) · [English](NOTICE.md) · **繁體中文**

根目錄的 [MIT 授權](LICENSE)涵蓋本專案的原創程式、文件及範例行程，不會改變第三方軟體、資料、字型或影像的授權。[licenses/](licenses/) 保留各來源提供的授權原文。發布影片時請附上所用素材的相關署名。

## 地球影像與國界

地球影像：NASA Earth Observatory (Blue Marble: Next Generation)

本機貼圖來自 [10 月全球影像](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/october/world.topo.bathy.200410.3x21600x10800.jpg)及 [10 月 D1 圖幅](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/october/world.topo.bathy.200410.3x21600x21600.D1.jpg)，經裁切、調色、縮圖及疊加國界等處理。不得暗示 NASA 認可本專案。

[world-atlas](https://github.com/topojson/world-atlas) 2.0.2 採用 [ISC 授權](licenses/world-atlas.txt)。國界資料來自 [Natural Earth](https://www.naturalearthdata.com/)。

## 字型與旗幟

[Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc) 採用 [SIL Open Font License 1.1](licenses/NotoSansTC.txt)。[flag-icons](https://github.com/lipis/flag-icons) 經 npm 安裝，採用其 [MIT 授權](licenses/flag-icons.txt)。

## 渲染與編碼

[Remotion](https://www.remotion.dev/) 另有使用條款。請先閱讀[本專案鎖定版本的授權](licenses/Remotion-4.0.551.md)及[官方授權說明](https://www.remotion.dev/license)，尤其是公司、團隊及自動產片服務的使用情況。本專案的 MIT 授權不代表使用者符合 Remotion 的免費使用資格。

React、Three.js、TopoJSON、Sharp 等 npm 相依套件保留各自的授權。FFmpeg、ffprobe 及 Chromium 由本機提供或執行時另行取得。本儲存庫不附帶這些執行檔。

## 選用 Sentinel-2 衛星影像

Studio 可向 [Copernicus Data Space Ecosystem](https://dataspace.copernicus.eu/terms-and-conditions) 取得調色及重新投影的影像。發布時請保留「Contains modified Copernicus Sentinel data [year]」並填入對應影像年份。五趟旅行範例的預覽影片、動圖及截圖使用 2025 年九州北部、加州海岸及伊比利半島的 Sentinel-2 影像。Contains modified Copernicus Sentinel data 2025. 本專案發行包不含衛星影像原始 PNG。

## 自備資料

GPS 軌跡、鐵路、道路及衛星影像可能另有署名或散布規定。請確認使用權限，並更新行程的 `credits` 欄位。使用 OpenStreetMap 時請參閱[版權與署名指引](https://www.openstreetmap.org/copyright)。發文前請確認影片旁的 `credits.txt` 內容是否完整。

Studio 的選用查詢使用 [Nominatim](https://operations.osmfoundation.org/policies/nominatim/)、[BRouter](https://brouter.de/) 和 [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API)。套用查詢結果時，請保留「© OpenStreetMap contributors」及[授權連結](https://www.openstreetmap.org/copyright)，並依發表媒介提供可見署名。內附範例為示意路線。
