---
title: Firefox
description: 在 Firefox 使用 PasteWarden。
sidebar:
  order: 2
---

Firefox 正式版只接受經過 Mozilla 簽章的附加元件，而 PasteWarden 的 Mozilla 簽章（AMO unlisted）還沒完成，所以 Releases 裡目前**沒有** Firefox 的 xpi。

## 現在請用 userscript

Firefox 使用者請先安裝 [userscript 版](../userscript/)：先裝 Violentmonkey 或 Tampermonkey，再安裝 `paste-warden.user.js`。它提供和擴充功能網頁部分相同的保護（攔截網頁寫入剪貼簿、貼上機密前確認、Pastejacking 偵測），而且會自動更新。

想保護瀏覽器以外的地方（「執行」視窗、終端機），另外安裝[桌面版](../desktop/)。

## 之後的簽章版

簽章完成後，Releases 會附上 `.xpi`：在 Firefox 中點它，按 **新增** 就能安裝。屆時會更新這一頁。

## 權限

Firefox 可能把「存取所有網站的資料」列為選用權限。PasteWarden 需要它才能在網頁寫入剪貼簿時攔截，請在附加元件管理員的「權限」分頁開啟。原因見[隱私承諾](../../privacy/#擴充功能的權限)。
