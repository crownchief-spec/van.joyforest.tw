# 靜態網站 SEO 維護

## 新增或改版頁面

1. 一般頁在 `seo-map.json` 維護 `title`、`description`、`canonical` 和 `noindex`，再執行 `npm run seo:sync` 寫入 HTML。故事頁的標題、描述和主圖先改原始 Markdown 或公開故事資料，再執行 `npm run build:all`。
2. 分享圖優先採用實際 hero 或封面。頁面如需指定主圖，可填 `heroImage` 並設 `heroImageOverride: true`。若已有裁切合適的分享圖，或需改從特定實拍圖取材，可填 `ogImageSourceOverride`。原始照片留在原位置。
3. 有多張主圖時，工具依 hero 樣式、文章封面、hero 圖片或預載主圖順序取圖。其後使用主內容照片或影片海報。只有縮圖時保留原圖尺寸並搭配頁名，以文字卡呈現完全沒有合適媒體的頁面。工具會產出 1200×630 JPEG，寫入 `ogImage` 與 `ogImageSource`。
4. 在原始 HTML 或文章模板維護對應內容的 JSON-LD。從 HTML 擷取的 `schemaType` 欄位供稽核，缺少 WebPage 時由同步工具補上。FAQ 問答同步對照頁面可讀文字。
5. 執行 `npm run seo:publishable` 後，跑 `npm run seo:validate` 和 `npm run seo:links`。SEO、OG、X/Twitter 與 JSON-LD 都應由最終 HTML 回傳。後台、電子合約、錯誤頁和轉址頁維持 noindex 並排除於 sitemap。視需要維護 `robots.txt`、`_redirects` 與 `llms.txt`。
6. 部署後執行 `npm run seo:validate -- --live`，確認公開 canonical 回傳 200，社群圖回傳 JPEG。抽查首頁、價格、教學、案例各一頁的 LINE、Facebook 預覽。曾經分享過的 URL 可能仍顯示平台快取，Facebook 可用 Sharing Debugger 重新擷取。

## 待補資料

- 對照 `seo-map.json` 的 `todo` 與全站表中「無獨立 hero 的頁面與分享圖來源」。五頁現以頁名卡處理，其餘無 hero 的頁面使用當頁照片、影片海報或指定圖片。
- 地址、商家名稱與官方社群資料依既有 `docs/local-seo-pending-confirmation.md` 待確認。
- 追蹤設定已預留於可索引頁的 HTML head，實際量測 ID 及同意設定有待確認。
