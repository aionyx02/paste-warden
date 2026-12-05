---
title: 下載
description: PasteWarden 各平台的下載檔案、支援狀態與驗證方式。
sidebar:
  order: 0
---

所有檔案都在 [GitHub Releases](https://github.com/aionyx02/paste-warden/releases/latest)。PasteWarden 不上架任何應用程式商店，每個版本都能對照原始碼和建置紀錄。

只裝擴充功能或只裝桌面版都能完整運作，兩者都裝時會互通。

## 平台與檔案

| 平台 | 狀態 | 檔案 | 安裝說明 |
|---|---|---|---|
| Windows 10／11 | 提供 | `PasteWarden_<版本>_x64_en-US.msi` 或 `PasteWarden_<版本>_x64-setup.exe` | [桌面版](../desktop/#windows) |
| macOS 11 以上（Apple 晶片） | 預覽版：實機驗證中 | `PasteWarden_<版本>_aarch64.dmg` | [桌面版](../desktop/#macos) |
| Linux（x64） | 預覽版：實機驗證中 | `PasteWarden_<版本>_amd64.AppImage` 或 `.deb` | [桌面版](../desktop/#linux) |
| Chrome、Edge | 提供 | `PasteWarden_<版本>_chrome-edge.zip` | [Chrome／Edge](../chrome-edge/) |
| Firefox | 用 userscript | 有 Mozilla 簽章的版本尚未提供 | [Firefox](../firefox/) |
| 其他瀏覽器、iOS Safari | 提供（userscript） | `paste-warden.user.js` | [Userscript](../userscript/) |
| Android | 尚未提供 | — | — |

「預覽版」是程式已經完成、但還沒在實機上跑完手動測試清單的平台，遇到問題請回報。

:::note[安裝桌面版時跳出警告是正常的]
PasteWarden 還沒有付費的程式碼簽章，所以瀏覽器、Windows（「Windows 已保護您的電腦」）和 macOS（「Apple 無法檢查 App 是否為惡意軟體」）都可能跳出警告。這表示系統不認識發行者，不是找到病毒。照[桌面版安裝步驟](../desktop/#為什麼會跳出警告)點幾下就能繼續，只需要在第一次安裝時做一次。
:::

## 驗證下載的檔案（選用）

下載後可以確認檔案沒有被竄改：

- **SHA-256**：每個版本都附 `SHA256SUMS`，列出每個檔案的 SHA-256。GitHub Releases 頁面上每個檔案旁也會顯示它的 sha256。Windows 可以用 7-Zip 的右鍵選單「CRC SHA → SHA-256」算出下載檔案的值再比對。
- **建置來源證明**：每個檔案都有 GitHub 的 artifact attestation，證明它是由這個 repo 的 Release 流程建置的。開發者可以用 GitHub CLI 的 `gh attestation verify <檔案> --repo aionyx02/paste-warden` 檢查。

這兩種驗證都是選用的，安裝時不需要。

:::danger[不要為了安裝任何程式貼上終端機指令]
**PasteWarden 的安裝說明永遠不會要你在終端機貼上指令**。「為了安裝或驗證，請貼上這段指令」正是 ClickFix 攻擊的手法，看到這種說明時請提高警覺，不論它聲稱來自誰。
:::
