# 開發過程與技術細節（work-process.md）

本文記錄《古文觀止》網站（`https://guwen.mrwengkb.com`）的資料採集、文本清洗、字下注音與前端部署細節。

## 一、資料採集與清洗

- **資料來源**：透過中文維基文庫 MediaWiki API 拉取《古文觀止》總目頁及全部 13 頁分卷原始 wikitext（`序` + `卷1`～`卷12`），零缺失。
- **文本清洗**：
  - 依總目順序對齊全部 **225 目**（〈序一〉〈序二〉〈例言〉 + 卷一至卷十二共 222 篇古文）。
  - 剝離維基頁中 `{{*|...}}` 夾行原評原註及 `{{header}}`、`{{Main}}`、`<ref>` 等模板，展開 `{{ProperNoun|...}}`、`{{WavyBookMark|...}}` 與 `-{zh-hant:...}-` 繁簡轉換標記，確保 225 篇皆無殘留維基語法，輸出為 `data/guwen.json`（正文計 121,037 漢字）。

## 二、非一級字字下注音

- 以 2013 年《通用規範漢字表》一級字表（3,500 字）為界，經繁簡正規化比對後，正文非一級字計 1,439 字種（4,449 字次，僅佔全文 3.68%）。
- 自 Unicode 官方 `Unihan_Readings.txt`（`kMandarin` → `kXHC1983` → `kHanyuPinyin`）生成 `data/pinyin.json`，前端以 `<ruby>` 搭配 `ruby-position: under; -webkit-ruby-position: after;` 標注於字下，並提供頂部「注音」開關。

## 三、前端架構與部署

- 沿用 `ShiJing` 的零依賴純靜態前端架構（`index.html` + `style.css` + `app.js` + `js/fold.js`），支援繁簡通檢、固定竹簡背景、響應式側邊欄與獨立 URL Hash 路由（`#a001`～`#a225`）。
- 同步部署至 AWS Lightsail（`/var/www/mrwengkb/guwen/`，Caddy 自動簽發 `guwen.mrwengkb.com` HTTPS 憑證）並推送備份至 GitHub `MrWengKB/GuWen`。
