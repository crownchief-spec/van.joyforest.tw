# van.joyforest.tw

揪好森露營車出租｜靜態網站（HTML + CSS + JS），可直接部署到 Cloudflare Pages。

## 目錄結構

```
/
├── index.html
├── pages/
│   ├── campervan.html
│   ├── guide.html
│   └── faq.html
├── blog/
│   └── index.html
├── assets/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── main.js
│   └── images/
│       ├── home/
│       ├── campervan/
│       ├── guide/
│       ├── faq/
│       └── shared/
```

## 本機預覽

```bash
python3 -m http.server 8787
```

然後在瀏覽器打開 `http://localhost:8787/`。

## 客戶體驗評價文章（Markdown）

文章原始檔在 `content/trip-stories/*.md`（含 YAML frontmatter）。**改過文章或新增 `.md` 後**，請在專案根目錄執行：

```bash
npm install   # 首次或依賴變更時
npm run build
```

建置會更新：

- `content/trip-stories/articles.json`
- `assets/data/trip-stories-articles.json`（全站列表與 Footer 隨機兩則用）
- `trip-stories/<slug>/index.html`（各篇靜態頁）
- `sitemap.xml`（文章網址）

**請將上述變更一併提交並部署**，線上的客戶體驗評價列表、Footer 與 SEO 才會同步。

## Cloudflare Pages

- **Build command**：可設為 `npm install && npm run build`（若希望每次部署自動產生 JSON 與文章頁）；若改在本地建置後只上傳靜態檔，可留空。
- **Output directory**：留空（或 `/`）

## Facebook 歷年故事

入口 `/stories/`。建置器 `scripts/build-facebook-stories.mjs` 使用明確選定並授權公開的快取 `assets/data/facebook-stories-compiled.json` 產生靜態 HTML、分頁、索引、sitemap 與文章底部隨機二至三則故事推薦。照片／影片是 `assets/facebook-stories/` 的網站用副本，原始備份及 Markdown 整理來源留在本機網站整合資料夾，不部署。

日期是原 Facebook 發文日，不推定拍攝日期；方案資訊另連到服務介紹與洽詢入口。原文與新增整理文字分開。個人 Facebook 帳號不在這次公開範圍。新增故事須先更新本機逐篇來源，再重建公開快取。執行 `npm run build` 可從乾淨 Git 版本重建已選定的公開故事。

縮圖須經視覺核對並登記於 `assets/data/facebook-story-thumbnail-review.json`；未核定或不適合的小圖不顯示，不以其他故事的照片補位。縮圖完整顯示直橫構圖；原文、照片與影片仍保留在文章中。
