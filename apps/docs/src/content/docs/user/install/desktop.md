---
title: 桌面版
description: Windows、macOS、Linux 桌面程式的安裝方式。
sidebar:
  order: 4
---

桌面版保護瀏覽器以外的地方：剪貼簿出現可疑指令時清掉它，打開「執行」視窗或終端機時再提醒一次，貼上機密前先確認。只裝擴充功能或只裝桌面版都能完整運作，兩者都裝時可以互通。

桌面版保護得到和保護不到的情況，見[保護範圍與平台限制](../../limits/)。檔案在 [GitHub Releases](https://github.com/aionyx02/paste-warden/releases/latest)，各平台的檔名見[下載](../download/)。

:::danger[不要為了安裝任何程式貼上終端機指令]
**PasteWarden 的安裝說明永遠不會要你在終端機貼上指令**。「為了安裝或驗證，請貼上這段指令」正是 ClickFix 攻擊的手法，看到這種說明時請提高警覺，不論它聲稱來自誰。
:::

## Windows

1. 下載 `.msi` 或 `-setup.exe`（兩者擇一，功能相同）。
2. 打開安裝檔。PasteWarden 還沒有程式碼簽章，SmartScreen 可能會擋下：按 **其他資訊** → **仍要執行**。
3. 安裝完成後啟動 PasteWarden，照第一次啟動的導覽看完說明。系統匣出現 PasteWarden 圖示，狀態是「防護中」就完成了。

解除安裝：到 **設定 → 應用程式**，找到 PasteWarden 解除安裝。你的設定和登記的機密會保留，重新安裝後還在。

## macOS

:::caution[預覽版]
macOS 版的程式已經完成，但還在實機驗證中。遇到問題請回報。
:::

1. 下載 `.dmg`，打開後把 PasteWarden 拖到「應用程式」資料夾。
2. 第一次打開時，macOS 會因為 App 還沒經過 Apple 公證而擋下。到 **系統設定 → 隱私權與安全性**，在頁面下方找到 PasteWarden，按 **強制打開**。
3. 攔截貼上需要「輔助使用」權限。App 第一次啟動時會說明用途，並帶你打開 **系統設定 → 隱私權與安全性 → 輔助使用**，把 PasteWarden 打開。沒有這個權限時，PasteWarden 只會通知，不會攔截。

**每次更新後都要重新授權「輔助使用」**：PasteWarden 沒有 Apple 開發者簽章，macOS 會把新版本當成另一個 App。更新後如果 PasteWarden 提示需要重新授權，先在「輔助使用」清單裡把舊的 PasteWarden 移除（選取後按「−」），再按「+」重新加入。

## Linux

:::caution[預覽版]
Linux 版的程式已經完成，但還在實機驗證中。遇到問題請回報。
:::

- **AppImage**：下載後在檔案管理員對它按右鍵 → **內容** → **權限**，勾選「允許以程式執行檔案」，再按兩下打開。
- **deb**（Debian、Ubuntu 及其衍生版）：按兩下 `.deb`，用系統的軟體中心安裝。

Wayland 和 X11 能保護的範圍不同，見[保護範圍與平台限制](../../limits/)。
