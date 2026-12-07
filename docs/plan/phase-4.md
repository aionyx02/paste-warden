# Phase 4：桌面版（4a Windows、4b 其他平台）

> 分支：`feature/phase-4-desktop` → PR 到 `dev`（Phase 3 的 PR 已合併）
> 依賴：core 的 `policy::{guard, entry, throttle, paste, registered, windows}`、`wallet::swap`（Phase 1）；`crates/report`（Phase 2 §2.2）。
> 參考：`docs/spikes/s3-windows-monitor.md`、`s9-native-messaging.md`（4b 另參考 S4、S5、S6）；`docs/spec/detection-rules.md` §2、§4、§5.1、§5.3、§6.2；`docs/THREAT_MODEL.md` T1、T5、T6、T15、T16

## 4.1 範圍

Phase 4 拆成兩段。**4a** 讓 Windows 和舊版 ClipGuard 的功能完全對等，再加上 Windows 的 Native Messaging；完成條件就是 roadmap 寫的「Windows 手動測試清單（含舊 #9）全部通過」。**4b** 做 macOS、Linux、Android，照 S4、S5、S6 的建議做法，規格見 §4.9。

這樣拆是因為發表現場是 Windows（roadmap 開頭），而 4a 完成時離發表日不到兩週。4b 原本排在 4a 之後；現在改成由 macOS 上的另一位成員平行開發（分支 `feature/phase-4b-macos`，從本分支拉出，完成後合併回本分支，Phase 4 仍然只有一個 PR）。2026-12-01 更新：4b 的程式碼已併回（#44），但實機驗證還沒做；為了不讓 Phase 5、6 一直等，Phase 4 先合併，4b 剩下的驗證從 `dev` 另開 PR（見 §4.7）。4b 不會擋 Phase 4 的完成條件：沒做完的平台照 §4.9.5 處理，發表時只有瀏覽器端的保護。

兩段共用的部分（`PasteGate`、`ProtectionStatus`、UI、設定、Native Messaging 協定）由 4a 定義。4b 只新增 `crates/platform/src/{macos,linux,android}/` 和平台專屬的設定。要改共用部分時，先在 #43 上和 4a 對齊。

判斷邏輯都已經在 core 裡，4a 只寫平台介接（`crates/platform`）和 UI 接線（`apps/desktop`），不改偵測行為（P7）。core 的介面不夠用時，先改 `docs/spec/detection-rules.md` 再改 core。

| 元件 | 位置 | 技術 |
|---|---|---|
| 平台介接 | `crates/platform/src/windows/` | `windows` crate；`#[cfg(windows)]` |
| 設定與登記機密的儲存 | `crates/platform/src/store.rs` | JSON 檔＋OS keyring（Windows Credential Manager） |
| Native Messaging host | `crates/platform/src/bin/paste-warden-nmh.rs` | 獨立的小 binary（S9：大型執行檔的 spawn 時間太長） |
| 桌面 App | `apps/desktop` | Tauri v2＋React＋TypeScript＋Tailwind；權限寫在 `src-tauri/capabilities/*.json`，禁用 v1 API |

## 4.2 執行緒

| 執行緒 | 負責的事 | 限制 |
|---|---|---|
| `main` | Tauri 事件迴圈、系統匣、所有視窗 | 不呼叫 core 的分析函式 |
| `pw-clip` | message-only window：`AddClipboardFormatListener`、`SetWinEventHook(EVENT_SYSTEM_FOREGROUND)`，所有 `OpenClipboard` 都用這個 hwnd | 只讀資料、轉成事件，不分析 |
| `pw-hook` | `WH_KEYBOARD_LL`，只跑訊息迴圈，優先權 `THREAD_PRIORITY_HIGHEST` | callback 不配置記憶體、不拿鎖、不做 IO，只讀 `PasteGate` |
| `pw-work` | 持有 core 的所有狀態機，負責分析和決策，透過 `AppHandle` 把結果送給 UI | 不碰 Win32 視窗訊息 |

```
 pw-clip ──ClipEvent/FgEvent──┐
 pw-hook ──HookEvent─────────┼──mpsc──► pw-work（core 狀態機）
 Tauri invoke ──UiCommand────┘             │ 寫入
                                           ▼
                     PasteGate（atomic）◄── pw-hook 只讀
                                           │ emit
                                           ▼
                                main：通知、確認框、系統匣
```

`PasteGate` 是唯一跨執行緒共用的狀態，全部是 atomic：`analyzed_seq: AtomicU32`、`decision: AtomicU8`（`Allow`／`Intercept`／`Unknown`）、`fg_root: AtomicIsize`、`fg_allowed: AtomicU8`、`pending_target: AtomicIsize`（0 代表沒有等待中的確認框）。前景視窗是否在允許清單內，由 `pw-work` 在前景切換時先算好，所以 hook callback 不必查行程名稱（S3：callback 超過約 615 ms 就 fail-open）。

## 4.3 輸入與常數

所有上限、時間、名稱都寫成具名常數。標成「自訂」的值是本 Phase 定的，理由寫在表後；其他值沿用規格或 spike 實測，不能改。視窗 class、行程名稱這類資料放進 `rules/policy/windows.json`。core 已經有的常數直接引用，不重新定義。

### 剪貼簿變動（`windows/clipboard.rs`）

| 常數 | 值 | 來源 |
|---|---|---|
| `OPEN_RETRY_COUNT`／`OPEN_RETRY_DELAY_MS` | `20`／`5` | S3 |
| `MAX_ANALYZED_CHARS` | 引用 `core::limits` | §2.2 |
| `FORMAT_EXCLUDE_MONITOR` | `"ExcludeClipboardContentFromMonitorProcessing"` | S3 |
| `FORMAT_HISTORY_FLAG` | `"CanIncludeInClipboardHistory"`，值為 0 才略過；單獨的 `CanUploadToCloudClipboard=0` 照常分析 | S3 發現 7 |
| `FORMAT_CHROMIUM_SOURCE_URL`／`FORMAT_HTML` | `"Chromium internal source URL"`／`"HTML Format"`（讀標頭的 `SourceURL:`） | S3 發現 2 |
| `SOURCE_URL_MAX_BYTES` | `2_048` | 自訂 |
| `HTML_HEADER_SCAN_BYTES` | `4_096`：CF_HTML 只掃這麼多 bytes 找 `SourceURL:`，不讀頁面內容 | 自訂 |
| `CLIPBOARD_READ_DELAY_MS` | `25`：收到 `WM_CLIPBOARDUPDATE` 後延遲再讀，期間有新通知就重新計時 | 實測（見下） |
| `CLIPBOARD_COMMAND_TIMEOUT_MS` | `1_000`：其他執行緒等 `pw-clip` 執行寫入、清空、快照的上限 | 自訂 |
| `MAX_IMAGE_PATH_UNITS` | `32_768`：`QueryFullProcessImageNameW` 的緩衝區（UTF-16 單位） | Win32 路徑上限 |
| 去重 | `(GetClipboardSequenceNumber, SHA-256(分析用的前綴))`，只記最後一組。同一個序號一律算重複；序號不同但內容相同，只有在上一次變動後 `CLIPBOARD_DEDUPE_WINDOW_MS` 內才算重複 | S3 發現 4 |
| `CLIPBOARD_DEDUPE_WINDOW_MS` | `3_000`：S3 的輔助程式會在幾百毫秒內重寫 2～3 次；超過這段時間再複製一樣的內容，就是使用者自己又複製了一次，要重新分析和通知。2026-11-28 手動測試 B3：沒有時間限制時，隔幾秒再複製同一個身分證字號完全沒有通知 | 自訂（同 detection-rules §6 的 3 秒） |
| `SELF_WRITE_SUPPRESS_MS`／`SELF_WRITE_CACHE_LEN` | `3_000`／`4` | §5.3／自訂 |
| `RUN_INITIAL_CHECK` | `true`，啟動後立刻分析現有剪貼簿 | 舊 #9 |
| `MASKED_PASTE_RESTORE_DELAY_MS` | `600` | §5.3 |
| `RESTORE_TEXT_FORMATS` | `CF_UNICODETEXT`、`Rich Text Format`、`HTML Format`、`CSV`；寫入時附加 `CanIncludeInClipboardHistory=0` | §5.3 |

來源判斷的順序是剪貼簿 metadata 的來源網址、剪貼簿 owner、變動前的前景視窗（S3 發現 5）。owner 是 `powershell` 不算可疑訊號（S3 發現 4）。

**為什麼要延遲讀取**：C1 的整合測試發現，收到通知就立刻打開剪貼簿時，用 .NET `Clipboard.SetText` 複製的程式 20 次裡有 11 次失敗（對照組沒開監看程式時 0 次）。.NET 寫入後會再打開一次剪貼簿呼叫 `OleFlushClipboard`，被我們搶先打開就會丟出例外，使用者會在那個程式裡看到錯誤。延遲 25 ms 之後連續 4 輪、共 80 次寫入都沒有失敗（`crates/platform/tests/windows_clipboard.rs` 的 `external_writers_are_not_disturbed`）。代價是 §5.3 已知限制裡「複製後很快按 Ctrl+V，危險指令仍會被貼出去」的時間窗會多約 25 ms，C7 實測後更新 detection-rules.md 的數字。

**自我寫入**：我們寫入時會加上 `CanIncludeInClipboardHistory=0`，看起來跟密碼管理器的內容一樣。所以自我寫入快取同時記下寫入後的序號，序號相符就不看這個標記、照常讀取並標成 `self_write`。

### 前景視窗（`windows/foreground.rs`）

| 常數 | 值 | 來源 |
|---|---|---|
| `WINEVENT_FLAGS` | `WINEVENT_OUTOFCONTEXT \| WINEVENT_SKIPOWNPROCESS` | S3 |
| `FOREGROUND_HISTORY_LEN`／`WINDOW_TITLE_MAX_CHARS` | `16`／`256` | 自訂 |
| `uwp_host_process`／`uwp_frame_class`（`rules/policy/windows.json`） | `"ApplicationFrameHost"`／`"ApplicationFrameWindow"` | S3 發現 6 |
| `MAX_WARNED_WINDOWS` | 引用 `core::policy::entry` | §4 |

UWP 用 `EnumChildWindows` 找 PID 和 frame host 不同的子視窗，找不到就回報「未知」，等下一次前景事件。

### 貼上按鍵（`windows/paste_hook.rs`）

| 常數 | 值 | 來源 |
|---|---|---|
| `PASTE_COMBOS` | Ctrl+V、Ctrl+Shift+V、Shift+Insert | §5.3、S3 |
| `SELF_INPUT_TAG` | `0x5057_0001`（`dwExtraInfo`；不能用 `LLKHF_INJECTED` 判斷） | S3 發現 3；值自訂 |
| `PROBE_VK` | `VK_F24` | S3 |
| `HOOK_PROBE_INTERVAL_MS`／`HOOK_PROBE_DEADLINE_MS` | `30_000`／`1_000` | 自訂 |
| `HOOK_FAIL_OPEN_MS` | `615`（文件常數，只當測試門檻） | S3 實測 |
| `CALLBACK_BUDGET_US` | `100`（不呼叫 Win32 的探測路徑） | 自訂 |
| `PASTE_CALLBACK_CEILING_US` | `10_000`（暖機後的貼上路徑） | 實測＋自訂 |
| `PENDING_ANALYSIS_TIMEOUT_MS` | `2_000` | 自訂 |
| `AUTO_REPEAT_MAX_GAP_MS` | `1_500` | 自訂（見下） |
| `PENDING_TIMEOUT_MS`、`REGISTERED_MASK`、`MAX_ALLOWED_APPS`、`MAX_APP_NAME_LENGTH` | 引用 `core::policy::paste` | §5.3 |
| `HOOK_PROBE_FAIL_THRESHOLD` | `2`：連續 2 次探測失敗才顯示「失效」，第 1 次只重裝 hook | 自訂 |
| 真實按鍵的存活證據（2026-12-06 新增） | callback 每收到一個沒有 `LLKHF_INJECTED` 的按下事件就把 `HookContext` 的計數 +1。探測送出時記下計數，到期時計數有增加就算 hook 存活，不算失敗 | 自訂，理由見 §4.4 |
| 探測暫停條件 | 前景視窗的 integrity level 高於自己（系統管理員視窗）、工作階段鎖定中（`WTSRegisterSessionNotification` 的 `WTS_SESSION_LOCK`/`UNLOCK`）、secure desktop（UAC 提示） | S3＋自訂，理由見 §4.8 |

`PasteGuardSettings::can_intercept` 為 false 時不裝 hook；結束程式時先拔 hook。

### 錢包掉包用的輸入時間（`windows/input.rs`）

只用 `GetLastInputInfo`，不裝 hook、不記錄按鍵。時間常數引用 `core::wallet::swap`（`FAST_WINDOW_MS`、`WINDOW_MS`、`COPY_INPUT_GRACE_MS`）。時間由 `pw-work` 取得後傳進 core。

### 設定與登記機密（`store.rs`）

| 常數 | 值 | 來源 |
|---|---|---|
| `DATA_DIR` | `%LOCALAPPDATA%\PasteWarden` | 舊版位置改名 |
| `SETTINGS_FILE`／`PASTE_GUARD_FILE`／`SECRETS_FILE` | `settings.json`／`paste-guard.json`／`secrets.json` | 自訂／§5.3／§5.1 |
| `STORE_FILE_MAX_BYTES` | `65_536`，超過當作損毀 | 自訂 |
| `KEYRING_SERVICE`／`KEYRING_ACCOUNT` | `"PasteWarden"`／`"registered-secrets-hmac-key"` | 自訂 |
| `KEY_LENGTH`、`MIN_LENGTH`、`MAX_LENGTH`、`MAX_LABEL_LENGTH`、`MAX_SCAN_LENGTH` | 引用 `core::policy::registered` | §5.1 |
| `MAX_REGISTERED_SECRETS` | `100` | 自訂 |
| `LEGACY_DATA_DIR`／`LEGACY_FILES` | `%LOCALAPPDATA%\ClipGuard`／`secrets.json`、`key.bin`、`paste-guard.json` | 舊版 |

金鑰讀不到時直接報錯，不自動重建（§5.1）。

### Native Messaging（`bin/paste-warden-nmh.rs`）

| 常數 | 值 | 來源 |
|---|---|---|
| `NMH_NAME` | `"org.pastewarden.nmh"` | 自訂 |
| `NMH_PROTOCOL_VERSION` | `1` | S9 |
| `NMH_MAX_MESSAGE_BYTES` | `65_536`，超過就結束、不先配置記憶體 | S9 |
| `BROWSER_HOST_MESSAGE_LIMIT_BYTES` | `1_048_576`（文件常數） | S9 實測 |
| `NMH_OPS` | `hello`、`policy.get`、`verdict`、`match_registered`、`trust_once`（2026-12-08 加）；未知的 op 回 `unknown_op` | S9 |
| `IPC_PIPE_NAME` | `\\.\pipe\paste-warden-<使用者 SID>`，ACL 只給本人 | 自訂 |
| `IPC_TIMEOUT_MS` | `500`；桌面 App 沒執行時回 `desktop: "not_running"`，不啟動 GUI | 自訂 |
| `EXT_PROBE_RETRY_MS`／`EXT_PROBE_RETRY_MAX_MS` | `600_000`／`3_600_000` | 自訂 |

訊息裡不放剪貼簿或輸入框的原文、遮罩前的機密、完整網址（只放 host）、HMAC 金鑰；host 不提供讀剪貼簿或讀機密的 op（T16）。

S9 的 Windows 實測結果決定了三件事。第一，桌面版每次啟動時寫 `HKCU\Software\{Google\Chrome,Microsoft\Edge,Chromium,Mozilla}\NativeMessagingHosts\org.pastewarden.nmh` 四個 key 和 manifest；解除安裝時，NSIS（`NSIS_HOOK_PREUNINSTALL`）和 MSI（WiX custom action，以解除安裝的使用者身分執行）呼叫 `paste-warden-desktop --unregister-nmh` 全部刪除，更新時不刪。第二，argv 的第 3 個參數是 `--parent-window=<HWND>`，host 要接受它，只比對第 2 個參數的 extension ID。第三，`sendNativeMessage` 單次呼叫在 Windows 上約 50–60 ms，只用在啟動探測和偶爾的 `verdict`，需要即時回覆的 op 一律走 `connectNative`。

### UI 指令（`apps/desktop/src-tauri/src/commands.rs`）

`restore`、`set_paste_guard { registered, detected }`、`allowlist_add`／`allowlist_remove(name)`、`register_secret { secret, confirm, label }`、`list_secrets`、`remove_secret(id)`、`set_locale`（`system`／`zh-TW`／`en`）、`set_theme`（`system`／`light`／`dark`）、`paste_choice`（`cancel`／`masked`／`original`）、`get_protection_status`（§4.8.1）、`forget_secrets`（刪除全部登記的機密，見 §4.5「登記機密的儲存」）、`quit`。所有參數都在 Rust 端用 core 的檢查函式重新驗證；`register_secret` 收到後立刻放進 `Zeroizing`，錯誤只回欄位和訊息 ID。每個視窗的 capability 只開它需要的指令。

### 自訂值的理由

- `HOOK_PROBE_INTERVAL_MS = 30_000`、`HOOK_PROBE_DEADLINE_MS = 1_000`：S3 連續 14 次逾時都沒看到 hook 被移除，失效應該很少見；30 秒探測一次的成本是每分鐘 2 個被吞掉的 F24。1 秒的期限遠大於實測的 `SendInput → callback` p99（約 0.26 ms）。
- `CALLBACK_BUDGET_US = 100`：S3 實測「查旗標、決定吞不吞」最長 14.8 µs，留約 7 倍的餘裕，又比 fail-open 門檻低四個數量級。這個預算只套用在**不呼叫 Win32 的路徑**，也就是帶標記的 F24 探測（`tagged_probe_is_answered_within_budget`）。
- `PASTE_CALLBACK_CEILING_US = 10_000`：貼上路徑每次要呼叫 7 個 win32k 函式（`GetAsyncKeyState` ×5、`GetAncestor`、`GetClipboardSequenceNumber`），它們會等全系統共用的 USER 鎖，耗時取決於其他 GUI 程式，不是我們的程式碼能控制的。2026-11-28 在 Windows 實機（同時開著 Defender、輸入法、Snipaste、Everything）上：hook 裡暖機後的貼上 callback 連續 4 輪最長 179 µs～1.3 ms，計時顯示幾乎都花在這些呼叫上（`try_send` 不到 1 µs）；在一般 thread 上單獨呼叫同一組函式 5000 次，p50 1.2 µs、p99 58～71 µs、p99.9 322～540 µs、最長 2.0 ms，同一時間純運算 1 秒內只有 14 次超過 100 µs 的停頓。所以 100 µs 對貼上路徑不成立，改成 10 ms：約實測最長值的 5 倍，仍比 `HOOK_FAIL_OPEN_MS` 低 60 倍，使用者也感覺不到。第一次貼上（冷啟動，包含 page fault 和第一次喚醒 worker）實測 46～280 µs，`windows_paste_hook` 只檢查它低於 `HOOK_FAIL_OPEN_MS`，後面 5 次才套用這個上限。
- `PENDING_ANALYSIS_TIMEOUT_MS = 2_000`：1 Mi 字的病態輸入在 release 下約 150 ms（§6.1）；超過 2 秒代表出了問題，這時**不補送**按鍵（fail closed），改跳 Warning 通知。
- `AUTO_REPEAT_MAX_GAP_MS = 1_500`：吞掉貼上鍵後，hook 記下這個鍵，要等到它的放開事件才清掉，中間再來的按下都當成按住不放的自動重複。如果放開事件沒進到 callback（Windows 跳過了逾時的 callback，或按住時 hook 剛好重裝），這個鍵會一直被當成自動重複，之後每次 Ctrl+V 都被默默吞掉，連確認框都不會跳（2026-11-28 手動測試遇到）。low-level hook 沒有自動重複旗標，所以改看事件時間：Windows 最慢的設定是 1 秒後才開始重複，之後每秒至少約 2.5 次，兩次按下相隔超過 1.5 秒就當成新的一次按鍵，清掉舊狀態後重新判斷。macOS 的 tap 有自動重複旗標，之後另外處理。
- `SOURCE_URL_MAX_BYTES`、`WINDOW_TITLE_MAX_CHARS`、`STORE_FILE_MAX_BYTES`、`MAX_REGISTERED_SECRETS`、`FOREGROUND_HISTORY_LEN`、`SELF_WRITE_CACHE_LEN`：讓每個外部輸入都有上限；值取正常使用的數倍。
- `STATUS_POLL_MS = 250`（`macos/host.rs`）：`pw-host` 每 250 ms 檢查安全輸入、輔助使用權限、剪貼簿存取權限，變了就送 `HostEvent::StatusChanged`。worker 本來每 `TICK_MS` = 1 秒就會重讀狀態，這個值只是讓變化立刻出現在系統匣；檢查只讀幾個系統旗標，成本可以忽略。
- 桌面 App 的其他常數（`apps/desktop/src-tauri/src/`，都是自訂）：`TICK_MS = 1_000`（worker 最少多久醒一次，重讀 host 狀態和探測排程）、`COMMAND_TIMEOUT_MS = 5_000`（UI 指令等 worker 回覆的上限）、`SHUTDOWN_TIMEOUT_MS = 2_000`（結束時等 host 和 worker 停下的上限）、`FOREGROUND_SETTLE_MS = 150`（複製前這麼短時間內才切換的前景視窗不算來源，大於 `CLIPBOARD_READ_DELAY_MS` 加上 100 ms 的前景輪詢）、`CONFIRM_PREVIEW_MAX_CHARS = 400`、`NOTIFY_MAX_SECRETS = 3`（同舊版 `SecretGuard.MaxListed`）、`NOTIFY_MAX_REASONS = 2`。
- `IPC_TIMEOUT_MS = 500`：named pipe 在本機的來回時間是毫秒以下，500 ms 夠讓忙碌中的桌面 App 回應，又不會讓擴充功能等太久。

## 4.4 流程

### 剪貼簿變動

```
WM_CLIPBOARDUPDATE（pw-clip）
  ├─ 序號＋雜湊與上一筆文字相同 → 丟掉（空的剪貼簿會清掉這筆記錄）
  ├─ 有 Exclude 標記，或 History=0 → 只送 Empty 事件，不讀文字
  └─ 讀 CF_UNICODETEXT 前 1 Mi 字＋來源網址＋owner → ClipEvent
       （雜湊在自我寫入快取內 → self_write：照常分析、不發通知）
pw-work：
  ① guard.on_clipboard_text → Quarantine：清空、存隔離區、紅色通知
  ② 機密 ③ 隱藏字元 ④ 錢包（帶 GetLastInputInfo 的時間）
  ⑤ 更新 PasteGate.analyzed_seq / decision → throttle.submit
```

### 貼上攔截

```
Ctrl+V 等（pw-hook callback，只讀 atomic）
  ├─ dwExtraInfo == SELF_INPUT_TAG → 放行
  ├─ 前景 == fg_root 且 fg_allowed → 放行
  ├─ GetClipboardSequenceNumber != analyzed_seq → 吞掉，通知 pw-work
  │     └─ 等分析，最多 2 s：Allow 就帶標記補送；逾時不補送、跳 Warning
  ├─ decision == Allow → 放行
  └─ Intercept → 吞掉（連同放開事件），pw-work 開確認框
        取消（Enter／Esc／60 s）│ 貼遮罩版 │ 貼原文
```

確認框還沒做決定時，送往 `pending_target` 的 Enter 也吞掉（`PendingPaste::should_swallow_enter`）。貼遮罩版照 §5.3：暫時寫入遮罩版、切回原視窗、送出帶標記的 Ctrl+V、600 ms 後換回；期間使用者又複製了別的東西就不換回。

### hook 健康檢查

```
每 30 s：pw-work 檢查探測暫停條件（§4.3）
  ├─ 前景是系統管理員視窗／工作階段鎖定／secure desktop → 這一輪不探測，記為 skipped
  └─ 送出帶標記的 F24
       ├─ 1 s 內 callback 收到（並吞掉）→ 正常，失敗次數歸零
       ├─ 沒收到，但送出後 callback 收到過真實（非注入）按鍵 → 視為存活，失敗次數歸零，
       │    照樣重裝 hook（回到鏈的最前面），記一筆 `hook.probe result=alive-by-input`
       └─ 沒收到 → 失敗次數 +1，重裝 hook，30 s 後再探測一次
            └─ 連續 HOOK_PROBE_FAIL_THRESHOLD 次 → ProtectionStatus.intercept = Degraded(HookLost)
                 UI 顯示「貼上保護暫時失效」，系統匣圖示改成警示狀態
                 └─ 下一次探測收到 → 清掉提示
```

實作紀錄（2026-12-04）：組員實測 Windows 上 hook 偶爾會一直裝不回來，自動重裝沒用，但結束再重開 PasteWarden 就好了；原本沒有地方告訴使用者可以這樣做。

- 進入 `HookLost`（`Degraded` 或啟動時的 `Unavailable`）時跳**一則**通知（`ui-desktop-toast-hook-lost-*`），同一段失效期間不重複；探測恢復後再失效才會再跳。通知關掉時照 §4.8.5 由 `MissedNotices` 補顯示。
- 系統匣選單在「結束」旁邊固定有「重新啟動 PasteWarden」。設定頁的狀態卡在任何一項是 `hook-lost` 或 `host-failed` 時顯示「重新啟動 PasteWarden」按鈕。
- 重新啟動走和「結束」相同的順序：先讓 `pw-work` 停下（移除 hook），再呼叫 Tauri 的 `AppHandle::restart()`。single-instance 的鎖在 `cleanup_before_exit` 裡、啟動新行程之前就釋放，新行程不會被當成第二個實例。

**探測沒到、但真實按鍵有到（2026-12-06 新增）**：使用者回報桌面版在看設定頁、在檔案總管和 Discord 之間複製貼上時，跳出 `degraded(hook-lost)`，重裝 hook 也沒用，過一陣子又自己恢復。調查結果（重現工具是 `crates/platform/tests/windows_probe_soak.rs`，每秒送一次探測，另裝一個觀察用的 hook 記錄注入的標記鍵和真實按鍵）：

- 假設「Discord、AutoHotkey、PowerToys 這類程式後裝的 hook 吞掉 F24 或所有注入按鍵」**不成立**：這些程式都開著、Discord 在前景時，270 次探測全部收到；只有一個 PasteWarden 時，前景是它自己的隱藏視窗也沒有失敗。
- 唯一能重現的情況：**同時有第二個會吞帶標記 F24 的 hook**（第二個 PasteWarden 行程，或 `windows_paste_hook`／`windows_host` 這些 `#[ignore]` 測試正在跑）。低階 hook 是越晚裝的越先被呼叫，誰先看到帶標記的 F24 就吞掉它，所以另一個永遠收不到。失敗的一方重裝後換到最前面，換對方失敗、重裝，兩邊輪流，和回報的「重裝沒用、偶爾恢復又失敗」相同。這時真實按鍵照樣會經過我們的 callback，貼上攔截其實沒有中斷，只是誤報。
- 回報當時第二個 hook 從哪裡來，沒有確認（見 §4.10 第 11 項）。

所以把「探測送出後 callback 收到過真實按鍵」也當成存活證據。只有 callback 真的在執行才會讓計數增加，hook 真正遺失時計數不會動，判定和以前完全一樣；而且只算送出**之後**的按鍵，送出前打的字不能遮住之後的遺失。使用者剛好沒打字時，仍照舊算失敗。探測失敗或靠真實按鍵判定存活時，診斷記錄多一筆 `hook.probe` 事件：`result`（`failed`／`alive-by-input`）、前景的執行檔名稱 `fg`（只記名稱，不記視窗標題）、重裝的結果 `reinstall`、這段期間的真實按鍵數 `real_keys`（只有數量）。探測到期後才收到的答覆記 `result=late`，用來分辨「沒到」和「worker 太晚處理」。

為什麼要暫停：送往系統管理員視窗的 `SendInput` 會被 UIPI 擋下，而且**回傳值和 `GetLastError` 都看不出失敗**（Win32 文件寫明）；鎖定畫面和 UAC 的 secure desktop 也一樣。在這些情況下探測一定會失敗，如果不暫停，使用者每次開系統管理員終端機都會看到誤報的「hook 失效」。所以探測失敗只代表 hook 本身出問題；系統管理員視窗的情況由 §4.8 另外告知。

### 執行入口守衛與還原

前景切換時用 `entry::classify_with(&windows_rules().entry, class, title, process)` 判斷入口，`entry::decide_for(entry, guard.level(), guard.quarantine_active())` 決定紅黃提醒，再經過 `EntryWarningGate::try_enter(hwnd, guard.generation())`；同時算好 `fg_allowed` 寫進 `PasteGate`。還原從系統匣選單觸發：`begin_restore` 先把內容標為可信，再寫入剪貼簿，最後 `end_restore(ok)`。

### Native Messaging

```
擴充功能啟動 → sendNativeMessage({op:"hello"})
  ├─ 失敗 → desktop=absent，安靜降級，1 分鐘後重試（backoff 到 10 分鐘）
  └─ 成功 → paste-warden-nmh 透過 named pipe 問桌面 App
              ├─ 沒在執行 → desktop:"not_running"
              └─ 執行中 → 交換版本與 caps；之後只送 verdict（規則 ID、
                 嚴重度、host）、match_registered（擴充功能先算好的 HMAC）
                 和 trust_once（放行文字的 SHA-256）
```

~~`nativeMessaging` 放在擴充功能的 `optional_permissions`，裝了桌面版才請求。~~

**2026-12-04 改為自動連結**：組員實測兩個都裝、但沒按「連接桌面版」時，同一件事會跳兩次警告（擴充功能的網頁內提示＋桌面版通知；貼上機密時兩邊各問一次）。改成：

- `nativeMessaging` 改成必要權限，擴充功能啟動時就自動探測；選項頁只留「自動連結桌面版」開關（預設開，關掉就完全不探測、不送訊息）。探測失敗的重試改成 1 分鐘起、最長 10 分鐘（`EXT_PROBE_RETRY_MS`／`EXT_PROBE_RETRY_MAX_MS`），桌面版晚開也能很快連上。連上後順便送一次 `policy.get`，記下桌面版的貼上確認設定。
- **連上桌面版時，只由桌面版跳提示**（外觀統一用桌面版）：
  - ~~擴充功能仍在寫入時攔截（剪貼簿換成提示文字），但不顯示網頁內對話框，改送 `verdict`＋`"notify":true`，桌面版收到後跳通知。送不出去（桌面版剛關掉）就退回網頁內對話框，不會沒有提示。~~ **2026-12-08 改**：攔截照樣在網頁內顯示對話框，`verdict` 不帶 `notify`（桌面版只記錄）。原因：剪貼簿已換成提示文字，原文只在那個分頁裡；交給桌面版後，網頁沒有「仍要寫入一次」、桌面版也沒有東西可以從系統匣還原，使用者完全還原不了（v0.1.4 使用者回報，兩個都裝的 Windows 11）。攔截跟貼上確認一樣是要使用者回應的事，不交出去。
  - **2026-12-08 加 `trust_once`**：對抗測試發現網頁按「放行一次」寫回剪貼簿後，桌面版把這次寫入當成新的複製，一秒內又隔離掉。現在擴充功能寫回前先送 `{"op":"trust_once","sha256":"<base64>"}`：只有文字的 SHA-256（CRLF 先換成 LF，因為 Chromium 在 Windows 寫入時會轉成 CRLF），不送原文。桌面版在回覆前就把它排進 worker 佇列，所以一定比這次剪貼簿變更先處理；`TRUST_ONCE_MS` = 5000 內、內容完全相同的下一次變更放行一次，比照從系統匣還原。舊版桌面回 `unknown_op`，擴充功能最多等 1.5 秒（`TRUST_ONCE_WAIT_MS`）就照樣寫入，這時仍可用系統匣還原。只拿得到雜湊的網頁或程式無法用它放行別的內容；能送 NMH 訊息的只有擴充功能本身。
  - 可疑但沒攔的寫入：內容本來就會進剪貼簿，桌面版自己會分析並通知，擴充功能只記錄、不提示。**例外是 pastejack**（桌面版看不出內容被換過），一樣請桌面版通知。
  - 貼上機密：桌面版的貼上確認開著、而且這次貼上是 Ctrl/Cmd+V 觸發的（桌面版已經問過），擴充功能就不再問；右鍵選單貼上桌面版攔不到，擴充功能照問。
  - ~~代價：連上時沒有網頁內的「仍要寫入一次」；要用的話從擴充功能選項關掉自動連結。~~ 2026-12-08 起攔截不再交給桌面版，這個代價不存在；只有警告由桌面版顯示。
- 只裝其中一個時行為不變。

## 4.5 已決定的事項與偏離

| 項目 | 決定 | 原因 |
|---|---|---|
| 通知 | 用 `tauri-plugin-notification`（Windows toast），throttle 照常執行。**偏離 §2.1**：做不到「撤掉已顯示的舊通知」和「點擊通知還原」，還原一律從系統匣選單 | 自己做通知視窗的成本留到之後；「一次複製最多一則」和「過期的不顯示」仍由 throttle 保證 |
| 舊版資料 | 不遷移。啟動時只刪 `LEGACY_FILES` 列出的三個檔案，資料夾空了才刪資料夾，並跳一次通知請使用者重新登記 | 舊的 HMAC 金鑰由 DPAPI 保護，新版改用 keyring |
| 擴充功能 ID | 用 manifest 的 `key` 固定 Chrome、Edge 的 ID，Firefox 用固定的 gecko id，三個都寫進 `allowed_origins`／`allowed_extensions` | roadmap 決定不上架 Chrome Web Store，沒有商店 ID |
| 重複警告 | ~~瀏覽器內發生的事由擴充功能顯示；桌面版收到 `verdict` 只記錄、不跳通知~~ **2026-12-04 改**：連上時由桌面版顯示，擴充功能送 `"notify":true` 的 `verdict`（見 §4.4 Native Messaging）；沒有 `notify` 的 `verdict` 仍只記錄。**2026-12-08**：攔截例外，一律在網頁內顯示（要能「仍要寫入一次」），只送記錄用的 `verdict` | 使用者要的是同一種外觀、只跳一次；擴充功能沒連上時照舊在網頁內顯示 |
| CI | hook 相關測試標成 `#[ignore]`，只在本機和手動清單驗證；CI 只跑純邏輯測試和建置 | Windows runner 能不能裝低階 hook 未確認 |
| 簽章 | 4a 不處理，留給 Phase 6；下載頁教使用者用圖形介面按「仍要執行」 | S3 待決問題 3 |
| CLI 的 Report JSON | Phase 4 前已改成直接用 `crates/report`（phase-2.md 實作備註的要求）；`crates/cli/src/report_json.rs` 和 parity 測試刪除。JsonSchema 放在 `crates/report` 的 `schema` feature，只有 CLI 開啟 | 一份實作就不需要 parity 測試；WASM 不必帶 schemars |
| 共用介面（2026-11-25 補） | `crates/platform` 新增三個平台無關的模組：`gate.rs`（`PasteGate`，由 macOS 的 `TapGate` 搬出來，`analyzed_seq` 和 `decision` 打包成一個 `AtomicU64`，另加 `fg_root`、`pending_target`）、`status.rs`（§4.8.1）、`host.rs`（`Host` trait 和 `HostEvent`，三個平台各有 `start_host`）。worker 只透過 `Host` 操作 OS | 讓 4a、4b 和桌面 App 可以平行開發，worker 只寫一份 |
| hook 探測常數 | `HOOK_PROBE_*` 和探測排程器放在平台無關的 `probe.rs`，`windows/paste_hook.rs` 再 re-export；系統管理員視窗通知的去重（每組 `(hwnd, seq)` 一次）也在這裡 | 排程器是純邏輯，macOS 的 worker 也要用 |
| 前景偵測（macOS、Linux） | host 每 100 ms（`FOREGROUND_POLL_MS`）比對前景紀錄，變了才送 `HostEvent::Foreground` | observer 和 tracker 沒有回呼介面；100 ms 的延遲遠小於使用者切視窗再貼上的時間 |
| macOS 的遮罩貼上 | `paste_into` 一律送 Cmd+V，不重現原本被吞掉的組合鍵 | 「貼上並符合樣式」的差別對純文字沒有意義 |
| 登記機密的儲存 | keyring v4 的 `v1` feature（Windows Credential Manager、macOS Keychain、Linux 用 zbus 的 Secret Service；規格原本寫的 `sync-secret-service` 是 v3 的名稱）。金鑰用 `getrandom` 產生。keyring 沒有金鑰但 `secrets.json` 還有資料時回 `KeyMissing`，不自動重建（§5.1），使用者可以用 `forget_secrets` 清掉舊資料後重新登記。寫檔一律先寫暫存檔再 rename，Unix 上資料夾 0700、檔案 0600 | §5.1 禁止自動重建金鑰，但使用者要有出路 |
| 確認框的 Enter | 焦點在任何按鈕上按 Enter 都是取消，「貼原文」只能用滑鼠或 Space。**偏離 detection-rules §5.3**（2026-11-28 補記）：舊版的 Alt+M（貼遮罩版）、Alt+O（貼原文）沒有做，「貼原文」也在 Tab 順序裡 | 避免連按 Enter 誤貼原文；Enter 已經不會誤觸，Alt 快捷鍵留到之後 |
| Native Messaging 的範圍 | manifest 也寫給 Brave（只寫偵測得到設定資料夾的瀏覽器）；Windows 的 manifest 放在 `%LOCALAPPDATA%\PasteWarden\NativeMessagingHosts\`。一個連線只處理一個請求，最多同時 8 個連線。`match_registered` 協定已實作，但擴充功能沒有桌面端的 HMAC 金鑰，目前不會送這個 op（見 §4.10 第 7 項） | 啟動時重跑安裝，之後才裝的瀏覽器也會被設定 |
| Android | 2026-11-25 決定照 §4.9.5 先不做，發表版的平台表標成「尚未提供」 | 時間留給 Windows、macOS、Linux |
| host 啟動失敗（2026-11-26 補） | 平台 host 啟動失敗或中途停止時，改用 `NullHost`：四個項目全部是 `Unavailable(HostFailed)`（`host-failed`），不讀也不寫剪貼簿，App 照常開著讓使用者看到原因、改設定。`HostFailed` 不算平台限制（`is_platform_limit` 是 false），所以系統匣顯示「失效」而不是「部分受限」 | 不能因為 host 起不來就整個 App 結束，也不能假裝還在保護 |
| 清除全部機密（2026-11-26 補） | 設定頁的「清除全部登記的機密」按鈕呼叫 `forget_secrets`：只刪 `secrets.json`（keyring 的金鑰保留），再重新載入；金鑰已經不見時，重新載入會建立新的金鑰。這是 `KeyMissing` 唯一的出路。按鈕按下後要再確認一次才執行 | §5.1 禁止自動重建金鑰 |
| 設定頁的導覽（2026-12-04 補） | 左側欄列出所有區塊，點了捲動過去並移動焦點，捲動時標示目前的區塊（視窗窄於 640 px 時隱藏、改回單欄）。系統匣的「登記機密…」「管理已登記的機密…」「允許清單…」「設定…」打開設定頁後會捲到對應位置，並短暫加外框；「登記機密…」和「允許清單…」直接把游標放進輸入框。設定視窗第一次打開時才建立，`navigate` 事件可能比頁面先到，所以 Rust 另外記住要去的區塊，頁面載入時用 `take_navigation` 取一次 | 原本 `navigate` 事件沒有頁面在聽，組員實測要自己找區塊 |
| 打包設定（2026-11-26 補） | `tauri.conf.json` 不含 NMH；正式打包用 `cargo tauri build --config src-tauri/tauri.release.conf.json`，它在 `beforeBuildCommand` 多跑 `scripts/build-nmh.mjs`，並把 `binaries/paste-warden-nmh` 設成 `externalBin`，放在 App 執行檔旁邊。desktop CI job 也用這份設定 | `cargo tauri dev` 和一般 `cargo test` 不必先建置 NMH；externalBin 的檔案不存在時 Tauri 會直接建置失敗 |
| 附帶 CLI、安裝時勾選 agent hook（2026-12-05 補） | `scripts/build-nmh.mjs` 也建置 `paste-warden`（crates/cli），`externalBin` 多一個 `binaries/paste-warden`。NSIS 用 tauri-cli 2.13.0 起才有的 `NSIS_HOOK_PREFINISHPAGE`，在完成頁前加一頁勾選 Claude Code、opencode（預設不勾），勾了就執行 `paste-warden hook install <agent>`，並記在 `HKCU\Software\PasteWarden\Installer`；解除安裝（非更新）時只移除記錄過的 hook。passive、silent 模式和 MSI 沒有這一頁 | AI 功能預設關閉，所以預設不勾；hook 要指向固定路徑的執行檔，附帶在安裝目錄最穩定；解除安裝時不移除的話，agent 每次呼叫工具都會回報 hook 錯誤 |
| MSI 先結束執行中的程式（2026-12-06 補） | `windows/close-running.wxs` 在 `InstallValidate` 之前執行一個 immediate custom action（`WixQuietExec64` 執行 PowerShell），結束所有執行檔位於 `[INSTALLDIR]` 底下的程序：主程式、瀏覽器啟動的 `paste-warden-nmh`、當 MCP server 的 `paste-warden`。用路徑比對，不用名稱，所以其他地方安裝的 `paste-warden.exe` 不受影響。失敗時忽略（`Return="ignore"`）。安裝和解除安裝都會執行；`desktop.yml` 在 Windows 上實際安裝、啟動、再用 MSI 解除安裝，確認程式被結束、檔案被移除、exit code 不是 3010 | 程式還開著時用 MSI 安裝會卡在「正在驗證安裝」：主程式住在系統匣，關視窗只會隱藏，NMH 和 CLI 沒有視窗，Restart Manager 都關不掉。NSIS 版由 Tauri 的 `CheckIfAppIsRunning` 詢問後關閉主程式 |

## 4.6 測試

- 單元測試：`crates/platform` 的純邏輯（去重、自我寫入快取、`PasteGate` 的編碼、儲存檔損毀與過大、舊版資料只刪列出的檔案）一律把時間當參數傳入。keyring 用 mock 後端。
- 整合測試（`#[ignore]`，本機執行）：真的剪貼簿（測試前備份、結束時還原）；同一個行程用 `SendInput` 送帶標記的 F24，斷言 callback ≤ `CALLBACK_BUDGET_US`；貼上路徑暖機後斷言 ≤ `PASTE_CALLBACK_CEILING_US`。跨行程的逾時行為手動測一次。
- Native Messaging：Chromium E2E 用 Playwright 的暫存 `user-data-dir`；Windows 的 registry 只寫 HKCU，測完刪掉。
- 手動測試清單（整理在 `docs/testing/windows-manual.md`，2026-11-28）：舊 #9 的 4 項（系統匣還原且還原後不再被攔、通知文字完整、啟動時現有的剪貼簿會被分析、第二個實例直接結束，已在執行的那個打開設定視窗。2026-11-28 補記：原本第二個實例什麼都不顯示，系統匣圖示又常被 Windows 收進 `^`，使用者會以為打不開）、§4 的入口表、§5.3 的已知限制。

## 4.7 完成條件

- [x] CLI 改用 `crates/report`。
- [x] S9 的 Windows 部分（registry 位置、`--parent-window`、stdout 是否為 binary mode）實測，結果寫回 `s9-native-messaging.md`。Chromium、Edge 已測；這台電腦沒有 Firefox，Windows 的 Firefox 放進手動測試清單。
- [x] `crates/platform` 的 Windows 元件與 §4.6 的測試。2026-11-28 在 Windows 11 實機（Windows Terminal、一般權限）通過：`windows_paste_hook` 6 個（Ctrl+V 冷啟動 84.4 µs、暖機後最慢 8.6 µs）、`windows_host` 1 個、`windows_clipboard` 6 個；實體鍵盤的 `manual_physical_ctrl_v` 也通過（被吞掉的 Ctrl+V 不會影響前景終端機裡執行中的程式）。注入按鍵時每次貼上都重按 Ctrl，第二次會讓主控台收到 Ctrl+C（Tabby、Windows Terminal 都會，實體鍵盤不會），所以測試改成按住 Ctrl 連按 V。
- [x] `apps/desktop`：系統匣選單和舊版對等、通知、確認框、登記和管理機密、允許清單、設定頁、深淺色、語言（`locales/{zh-TW,en}/ui-desktop.ftl`，前綴 `ui-desktop-`）。手動測試 A5、B1–B5、D1–D11、E1–E7 通過（`docs/testing/windows-manual.md` 2026-11-28 的結果紀錄）。
- [x] `paste-warden-nmh` 與擴充功能的探測、降級。手動測試 H1、H2、H4、H5 通過；H3（Firefox）因為測試電腦沒有 Firefox，只驗了 manifest 和登錄機碼（`docs/testing/windows-manual.md` 2026-11-28 的結果紀錄）。
- [x] `cargo tauri build` 產出 msi 與 nsis 安裝檔。手動測試 A1 兩種都安裝成功，解除安裝也會清掉 Native Messaging 註冊（H5）。
- [x] §4.8：`ProtectionStatus`、探測暫停、系統管理員視窗與右鍵貼上的告知（Windows）。手動測試 E6、F1–F7 通過（`docs/testing/windows-manual.md` 2026-11-28 的結果紀錄）。
- [x] Windows 手動測試清單全部通過（含 §4.8.4 新增的項目）。2026-11-28 在 Windows 11 實測，A–H 區都通過；途中發現的 C5、允許清單名稱、H5、啟動死結都已修正。**兩項沒有測到**，原因都是測試電腦缺軟體，不是失敗：B6（沒有桌面版密碼管理器；Bitwarden 只有瀏覽器擴充功能，測它要複製真的密碼）、H3（沒有 Firefox）。兩項的程式路徑和 Chromium／一般複製相同，2026-12-01 決定不擋合併，有機會再補測。
- [x] 4b：§4.9.5 的必要項目完成；沒完成的平台照 §4.9.5 處理並寫明原因。2026-12-01 狀態：macOS 與 Linux 的平台層、core 的 `macos_rules()`／`linux_rules()` 已併進本分支（#44），CI 在 macOS 與 Linux 上編譯和跑單元測試，`dmg`、`appimage`、`deb` 打包目標已設定；但 **§4.9.5 要求的 macOS、Linux 手動測試清單還沒寫、也還沒有實機測試紀錄**。依 §4.9.5，2026-12-04 前沒完成實機驗證的平台不放進發表版 Release、平台表標成「尚未提供」、程式碼保留。Android 2026-11-25 決定不做（§4.9 決策表）。4b 後續的驗證與修正從 `dev` 另開 PR，不再併回本分支（本分支先合併，2026-12-01 決定）。

## 4.8 保護範圍的誠實告知（4a 補充，4b 共用）

S3 實測有兩種情況攔不到貼上：**右鍵／選單的「貼上」**（不經過鍵盤）和**系統管理員視窗**（UIPI 讓低階 hook 收不到按鍵）。這兩種情況在 Windows 上沒辦法修好，只能讓使用者知道。原則是：**在使用者以為受到保護、實際上沒有的時候，一定要看得到提示**。

### 4.8.1 `ProtectionStatus`（`crates/platform/src/status.rs`，平台無關、純邏輯）

```rust
pub struct ProtectionStatus {
    pub watch: Capability,      // 背景監聽剪貼簿
    pub write: Capability,      // 清空、遮罩後寫回、還原
    pub foreground: Capability, // 前景視窗（入口警告、允許清單）
    pub intercept: Capability,  // 貼上前攔截
}
pub enum Capability { Active, Degraded(Reason), Unavailable(Reason) }
```

`Reason` 是列舉，每個值對應一個 Fluent 訊息 `ui-desktop-status-<reason>`（platform 和 core 一樣不產生給人看的文字）。4a 用到的值：`HookLost`、`ElevatedForeground`、`DisabledInSettings`。4b 新增的值見 §4.9.4。

- `pw-work` 是唯一能改 `ProtectionStatus` 的執行緒，每次改變都 emit `protection-status` 事件給 UI，UI 也能用 `get_protection_status` 指令主動查詢（加進 §4.3 的 UI 指令表，capability 只開給主視窗和系統匣）。
- 系統匣圖示有三種狀態：正常、部分降級（任何一項是 `Degraded`）、失效（`intercept` 或 `watch` 是 `Unavailable`，而且設定上是開著的）。tooltip 列出每一項降級的原因。
- 2026-12-04 補：使用者以為受到保護、但 hook 失效時，除了狀態卡和系統匣圖示，也會跳一次通知，並提供「重新啟動 PasteWarden」（系統匣選單、狀態卡按鈕），見 §4.4 hook 健康檢查的實作紀錄。

### 4.8.2 系統管理員視窗

- 前景切換時，`pw-work` 用 `OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION)` 加 `GetTokenInformation(TokenIntegrityLevel)` 比較前景行程和自己的 integrity level（S3：系統管理員行程也查得到），結果寫進 `ForegroundInfo.elevated`。查詢失敗時當作「是」（fail closed：寧可多告知一次）。
- 前景是較高 integrity 的視窗時，`intercept = Degraded(ElevatedForeground)`，離開後恢復。系統匣圖示跟著變，但**不跳通知**，因為使用者常常開著系統管理員終端機，每次切換都跳通知會很吵。
- **會跳通知的情況**：剪貼簿目前的判定是 `Intercept`（裡面有機密，或使用者登記的機密），而且使用者切到系統管理員視窗。每組 `(hwnd, 剪貼簿序號)` 最多一次，經過 throttle。訊息 `ui-desktop-toast-elevated-unprotected`，內容只說「這個視窗以系統管理員身分執行，PasteWarden 攔不到這裡的貼上；剪貼簿裡有 {kind}」，`kind` 是機密種類，不含任何內容。
- 惡意指令不受這個限制影響：嚴格模式在**複製的當下**就清空剪貼簿（§4.4 的 ①），所以貼到系統管理員終端機也貼不出東西；入口警告也照常顯示。設定頁要把這一點寫清楚，避免使用者以為系統管理員視窗完全沒有保護。
- 「用系統管理員身分執行 PasteWarden，讓 hook 收得到」列在 §4.10 待決問題，4a 不做。

### 4.8.3 右鍵貼上、拖放、其他貼上方式

hook 只看得到 §4.3 `PASTE_COMBOS` 列的按鍵。右鍵選單、App 的「編輯 → 貼上」選單、拖放、遠端桌面的剪貼簿同步都攔不到。

- **設定頁的「保護範圍」區塊**：用一張表列出「複製當下（清空、遮罩）」和「貼上前確認」各自涵蓋哪些貼上方式，右鍵、選單、拖放那幾格明確寫「不涵蓋」，並說明惡意指令在複製時就清掉，所以仍然受保護；**機密的貼上前確認則不涵蓋**。表格旁邊即時顯示 §4.8.1 的狀態。
- **第一次執行的導覽**有一頁專門講這件事（訊息 `ui-desktop-onboarding-limits-*`），使用者必須按「我知道了」才能進下一頁。
- 貼上攔截的設定說明（`set_paste_guard` 的開關旁邊）要提一次「只攔鍵盤貼上」。
- 文件網站的平台限制頁（`apps/docs`）同步寫一份。

### 4.8.4 測試

- 單元測試：探測排程器（時間當參數）在三種暫停條件下記為 skipped、不累計失敗；連續 2 次失敗才變成 `HookLost`；探測沒到但送出後有真實按鍵時不算失敗、也會清掉 `HookLost`，沒有真實按鍵（或只有送出前的按鍵）時照舊失敗；hook 的 `decide` 只把非注入的按下事件算成真實按鍵；`ElevatedForeground` 的通知每組 `(hwnd, seq)` 最多一次；integrity 查詢失敗時當作已提權。
- 手動測試清單新增：
  1. 開著系統管理員 Windows Terminal 兩分鐘以上，不會出現「hook 失效」。
  2. 複製一筆假的機密，切到系統管理員終端機，跳出一次通知；再切走、切回來不會重複跳。
  3. 複製惡意指令樣本，貼到系統管理員終端機，貼不出東西。
  4. 右鍵貼上機密：會貼出去（已知限制），而且設定頁的「保護範圍」表格和實際行為一致。
  5. 鎖定畫面一分鐘後解鎖，不會出現「hook 失效」。
  6. dev build 的除錯指令 `debug_drop_hook` 拔掉 hook：約 60 秒內 UI 顯示失效，系統匣圖示改變；`debug_restore_hook` 後恢復。這兩個指令只存在於 `cfg(debug_assertions)`。

### 4.8.5 Windows 關閉了通知（2026-12-04 新增）

**macOS 由我們自己送通知**（2026-12-06 實測發現）：權限改用 `UNUserNotificationCenter` 查詢之後，tauri-plugin-notification 底層的舊 API `NSUserNotificationCenter` 送出的通知全被 usernoted 拒絕（系統記錄：`You can't mix modern clients with legacy clients`）。所以 macOS 改由 `paste_warden_platform::notify::post` 用 `UNUserNotificationCenter` 送出，並設定 delegate（`willPresentNotification` 回傳 banner、list、sound），App 在前景（例如按「傳送測試通知」）時也會顯示橫幅。不在 App bundle 裡（`cargo run`）時退回外掛。

2026-12-04 在學校電腦實測：危險指令照常被清掉、也能還原，但複製機密和危險指令都沒有跳通知；到「設定 → 系統 → 通知」打開 PasteWarden 的通知後就正常了。Windows 可以把某個 App 的通知關掉（單一 App、整個帳號，或群組原則），這時 toast 的 `show()` 照樣成功，畫面上什麼都沒有。使用者只會看到「剪貼簿怎麼空了」，不知道是被攔下來的。這違反本節的原則，所以：

- `crates/platform/src/notify.rs` 的 `NotificationState`（`enabled`、`disabled-app`、`disabled-user`、`disabled-policy`、`unknown`），Windows 用 `ToastNotificationManager::CreateToastNotifierWithId(identifier).Setting()` 查詢（`windows/notify.rs`）。AppUserModelID 用 Tauri 的 identifier `org.pastewarden.app`，就是 msi／nsis 安裝程式設在捷徑上的那個；有測試確認兩者一致。查詢失敗（例如 dev build 沒有捷徑）記為 `unknown`，不算關閉，避免誤報。
- 桌面版的 `pw-notify` 執行緒每 `NOTIFICATION_POLL_MS` = 10 秒查一次。狀態改變時發出 `notification-state` 事件；**從開啟變成關閉時**（包含啟動時就是關閉的）打開設定視窗。
- 設定頁的狀態卡片最上面顯示警告，說明危險指令仍會被清掉、但不會看到提醒。`disabled-app`、`disabled-user` 有「打開『通知』設定」按鈕（`ms-settings:notifications`，用 `%WINDIR%\explorer.exe` 的完整路徑開，不經過 PATH）；`disabled-policy` 是管理員設定的，不放按鈕。
- 通知關閉時，每次要發通知都改成打開設定視窗，並在最上面用紅框顯示那則通知本來的標題和內文（和 toast 同一段文字，機密已遮罩），加上發生時間和「我知道了」按鈕。只保留最新一則，存在記憶體、不寫檔，按「我知道了」就清掉（`MissedNotices`，`missed-notice` 事件；視窗可能在事件之後才建立，所以前端載入時也會用 `get_missed_notice` 問一次）。v0.1.3 只開視窗、沒有說明發生什麼事，組員實測看不懂，2026-12-04 補上。頻率受 §2.1 的通知 throttle 限制。
- 做不到的：Windows 的「請勿打擾」和它的自動規則（例如接投影機「複製顯示器」時）只是把橫幅收進通知中心，`Setting` 仍是 `Enabled`，沒有公開 API 可以查。這種情況由 Demo 腳本的事前準備處理。Linux 一律回報 `unknown`；macOS 見下一段。
- 測試：`NotificationState` 的對應與 `is_disabled`、`notify_watch::transition`（只有「變成關閉」才開視窗；`unknown` 不觸發）、identifier 一致性；前端的警告元件、按鈕、事件更新、未知 id 不顯示。Windows 實機項目見 `docs/testing/windows-manual.md` B7。

**macOS（2026-12-06 新增）**：macOS 預設不讓新的 App 傳送通知，第一次送出通知時系統才跳出「允許通知嗎？」。結果是第一次攔下危險指令時，使用者只看到系統的詢問視窗，看不到發生了什麼，會以為程式有問題。所以：

- `macos/notify.rs` 用 `UNUserNotificationCenter` 的 `getNotificationSettingsWithCompletionHandler` 查 `authorizationStatus`：`NotDetermined` → 新狀態 `not-asked`，`Denied` → `disabled-app`，`Authorized`／`Provisional`／`Ephemeral` → `enabled`。發行版的通知由 tauri-plugin-notification 以 identifier `org.pastewarden.app` 送出，和這裡查的是同一份授權。不是 app bundle 時（`cargo run`、測試）`UNUserNotificationCenter` 會丟 Objective-C 例外，所以先檢查 `NSBundle.mainBundle.bundleIdentifier`，沒有就回報 `unknown`；查詢最多等 `NOTIFICATION_QUERY_TIMEOUT_MS` = 2 秒。
- `pw-notify` 在 macOS 也啟動。`not-asked` 不算關閉（不會自己開視窗），但 `hides_notices()` 為真：這時要發的通知和 `disabled-*` 一樣改成打開設定視窗並顯示 `MissedNotices`。
- 新指令 `request_notification_permission`（settings、onboarding 視窗）呼叫 `requestAuthorizationWithOptions(Alert | Sound)` 讓系統跳出詢問，之後每 500 ms 查一次、最多 2 分鐘，使用者一按下去畫面就更新。沒有東西可以問（不是 app bundle）時回傳 `false`，前端改成打開通知設定。
- 首次啟動導覽在「輔助使用」之後多一頁「允許 PasteWarden 傳送通知」，有「允許通知」按鈕；已允許時顯示「已允許通知」，被拒絕時改成「打開『通知』設定」。
- 設定頁狀態卡片：`not-asked` 顯示「還沒允許 PasteWarden 傳送通知」與「允許通知」按鈕；`disabled-app` 用 macOS 的說法，按鈕打開 `x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=org.pastewarden.app`。
- **測試通知（Windows、macOS）**：「請勿打擾」、專注模式和「顯示通知橫幅」關閉都沒有公開 API 可以查（`Setting` 仍是 `Enabled`／`Authorized`），通知只進通知中心、不跳出來。所以保護狀態卡片下方有「傳送測試通知」按鈕（`send_test_notification`，只開放給 settings 視窗）：worker 直接交給 UI 發出，不經過 §2.1 的 throttle，但 `TEST_NOTIFICATION_MIN_INTERVAL_MS` = 3 秒內只發一次；通知被關掉時和其他通知一樣改用視窗顯示。按下後顯示依平台的檢查方式（Windows：請勿打擾、通知橫幅、接投影機；macOS：專注模式、通知的顯示方式、分享螢幕）。Linux 不顯示按鈕。
- **導覽結束後打開設定頁（所有平台）**：原本按「開始使用」只把導覽收起來，程式直接縮進系統匣，組員實測以為沒有東西可以設定。現在 `complete_onboarding` 收起導覽後接著打開設定視窗，導覽最後一頁也寫明會打開設定頁。
- 輔助使用權限原本就由 `ProtectionStatus.intercept` 的 `no-accessibility`／`no-accessibility-after-update` 偵測，狀態卡片和首次啟動導覽都有「打開『輔助使用』設定」按鈕，這次不變。
- 測試：`from_macos_status` 對應、`not-asked` 不算關閉但會改用視窗顯示、非 app bundle 時不丟例外也不詢問、設定網址的 bundle id、首次啟動導覽與狀態卡片的按鈕。實機項目：第一次啟動時在導覽按「允許通知」，系統跳出詢問；選「允許」後畫面變成「已允許通知」；選「不允許」後狀態卡片出現「macOS 關閉了 PasteWarden 的通知」，按鈕打開系統設定的 PasteWarden 通知頁。

## 4.9 4b：macOS、Linux、Android

4b 沿用 4a 的執行緒分工（§4.2）、`PasteGate`、`ProtectionStatus`、UI、`store.rs` 介面和 Native Messaging 協定，只換掉平台介接。下面只寫和 Windows 不同的部分；沒寫的常數沿用 §4.3。

### 4.9.1 macOS（`crates/platform/src/macos/`，`objc2` 系列，禁用 `cocoa`）

| 元件 | 做法 | 來源 |
|---|---|---|
| `clipboard.rs` | `pw-clip` 執行緒每 `POLL_INTERVAL_MS` 讀 `NSPasteboard.changeCount`；**整個迭代**包在 `autoreleasepool` 裡。有密碼管理器標記就送 Empty 事件、不讀文字；否則讀 `public.utf8-plain-text` 前 `MAX_ANALYZED_CHARS` 字和來源網址 | S4 |
| `foreground.rs` | 在 main 執行緒訂閱 `NSWorkspaceDidActivateApplicationNotification`，維護前景紀錄（`FOREGROUND_HISTORY_LEN`），剪貼簿變動時取「變動前最後一個前景 App」；有 `org.chromium.source-url` 時以它為準 | S4 發現 2 |
| `paste_tap.rs` | `pw-hook` 執行緒自己的 `CFRunLoop` 跑 active `CGEventTap`（`kCGHIDEventTap`、只聽 `keyDown`/`keyUp`/`flagsChanged`）。callback 和 Windows 一樣只讀 `PasteGate` | S4 發現 4 |
| `writer.rs` | `clearContents()` 後只寫純文字；自我寫入快取記 `changeCount` | S4 |
| `input.rs` | `CGEventSourceSecondsSinceLastEventType(CombinedSessionState, AnyInputEventType)`，不需要任何權限，對應 Windows 的 `GetLastInputInfo` | 自訂 |
| 儲存 | `~/Library/Application Support/PasteWarden/`；Keychain（`keyring` crate 的 `apple-native`）。沒登記機密不碰鑰匙圈，讀取前先說明，見下方「鑰匙圈：先說明，再讓 macOS 詢問」 | §5.1 |
| Native Messaging | manifest 寫到 S9 表格列的使用者層級路徑；IPC 用 Unix socket `~/Library/Application Support/PasteWarden/nmh.sock`，權限 `0600`，連線時用 `getpeereid` 確認是同一個使用者 | S9 |

| 常數 | 值 | 來源 |
|---|---|---|
| `POLL_INTERVAL_MS` | `250` | S4 |
| `CONCEALED_TYPES` | `org.nspasteboard.ConcealedType`、`org.nspasteboard.TransientType`、`org.nspasteboard.AutoGeneratedType` | S4（nspasteboard.org 慣例） |
| `SOURCE_URL_TYPE` | `org.chromium.source-url`，長度上限沿用 `SOURCE_URL_MAX_BYTES` | S4 發現 1 |
| `PASTE_COMBOS` | Cmd+V、Cmd+Shift+V、Cmd+Option+Shift+V（「貼上並符合樣式」） | 自訂 |
| `SELF_INPUT_TAG` | 同 Windows 的值，寫在 `kCGEventSourceUserData` | 自訂 |
| `TAP_CHECK_INTERVAL_MS` | `30_000`：檢查 `CGEventTapIsEnabled`、`AXIsProcessTrusted` | 自訂 |
| `SECURE_INPUT_CHECK` | 每次輪詢順便呼叫 `IsSecureEventInputEnabled()` | 自訂，理由見下 |

**hook 健康檢查改成問系統**：macOS 停用 tap 時會主動送 `TapDisabledByTimeout`／`TapDisabledByUserInput`（S4 發現 4），所以不需要像 Windows 那樣送 F24 探測。收到就重新啟用並計數；重新啟用後 `CGEventTapIsEnabled` 仍是 false，或 `TAP_CHECK_INTERVAL_MS` 檢查時發現 false，就設成 `Degraded(HookLost)`。使用者在執行中撤銷「輔助使用」權限時，tap 會收不到事件，所以同一個檢查也看 `AXIsProcessTrusted`，變成 false 就是 `Unavailable(NoAccessibility)`。

**macOS 版的「系統管理員視窗」是 Secure Event Input**：終端機的「安全鍵盤輸入」、密碼欄位、部分密碼管理器會開啟 Secure Input，期間**所有** event tap 都收不到按鍵。`IsSecureEventInputEnabled()` 是 true 時設成 `Degraded(SecureInput)`，告知方式和 §4.8.2 相同：系統匣圖示改變；剪貼簿判定是 `Intercept` 時跳一次通知。系統 API 查不到是哪個 App 開的，訊息只說「有 App 開啟了安全輸入」。

**權限**：active tap 需要「輔助使用」。第一次執行的導覽說明用途，按鈕用 `x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility` 打開系統設定；沒有權限時 `intercept = Unavailable(NoAccessibility)`，其他功能照常（只通知、不攔截）。S4 待決問題 2（全新 App bundle 的授權流程）在 4b 用乾淨的使用者帳號實測，結果寫回 S4。

**ad-hoc 簽章**（2026-11-25 決定：沒有預算，不買 Apple Developer ID）：TCC 用簽章辨識 App，ad-hoc 簽章每次建置都不同，所以**每次更新後「輔助使用」權限都會失效**。處理方式：
- 啟動時如果版本和上次不同，而且 `AXIsProcessTrusted` 是 false，顯示專門的訊息 `ui-desktop-status-no-accessibility-after-update`：「更新後 macOS 需要重新授權」，附授權按鈕。系統設定裡舊的項目可能還顯示為開啟，訊息要教使用者先移除舊項目再重新加入。
- Release notes 和文件網站的 macOS 安裝頁寫明這一點。和 roadmap §8 相同，只教圖形介面操作，不教任何終端機指令。

**改用固定的自簽憑證**（2026-12-06 決定，取代上面的 ad-hoc）：使用者實測，換安裝檔後「輔助使用」一定失效，只切換開關沒用，要「−」再「+」。原因是 ad-hoc 簽章的 designated requirement 是 `cdhash`，每次建置都不同。改用一張固定的自簽憑證（CN `PasteWarden Self-Signed Code Signing`，有效到 2036 年）簽章後，requirement 變成 `identifier "org.pastewarden.app" and certificate root = H"…"`，之後的版本都相同，TCC 會保留授權。
- 產生、存放、驗證和更換的步驟見 `docs/ops/macos-signing.md`。
- 憑證放在 repository secrets `MACOS_SIGNING_P12`（base64 PKCS#12）、`MACOS_SIGNING_PASSWORD`。`.github/scripts/macos-signing.sh` 匯入到暫時的 keychain，設定 `APPLE_SIGNING_IDENTITY` 給 `cargo tauri build`；`release.yml` 沒有憑證就失敗，`desktop.yml` 退回 ad-hoc 並警告。建置後 `.github/scripts/macos-check-signature.sh` 檢查 requirement 和每個執行檔的簽章。
- 不需要 Apple 開發者帳號，也沒有公證：Gatekeeper 的「仍要打開」步驟不變。
- **換憑證會讓所有人再失效一次**，所以私鑰要妥善備份，到期前不要換。
- 從 ad-hoc 版更新到第一個自簽版時仍要「−」再「+」一次，之後的更新就不用；`ui-desktop-status-no-accessibility-after-update` 的提示保留，應付這一次和換憑證的情況。

**鑰匙圈：先說明，再讓 macOS 詢問**（2026-12-06 補）：使用者實測，換版後一啟動就跳「PasteWarden 想存取鑰匙圈中的密碼」，擔心使用者以為程式要駭入鑰匙圈。查鑰匙圈項目的存取控制：「允許的程式」已是憑證 requirement（換版仍符合），但 `partition_id` 是 `cdhash:…`。自簽憑證沒有 Team ID，macOS 只能用 cdhash 分區，所以**每個新版本都會問一次**；Data Protection keychain 需要 Team ID 和描述檔，沒有 Apple 開發者帳號做不到。處理方式：
- **沒登記機密就不碰鑰匙圈**：macOS 啟動時只讀 `secrets.json`；沒有項目就不讀也不建金鑰（`PersistError::NotLoaded`），第一次登記時才建立。原本啟動就會建金鑰，所以每個使用者更新後都會被問。
- **安靜讀取**：有登記機密時，用 `SecKeychainSetUserInteractionAllowed(false)` 讀（`KeyBackend::get_quiet`，`security-framework` 的 `disable_user_interaction`，結束時自動恢復）。macOS 需要詢問時會立即回 `errSecAuthFailed`／`errSecInteractionNotAllowed`，不跳視窗（實測 0.01 秒），對應 `StoreError::KeyNeedsConsent` → `PersistError::NeedsConsent`。讀得到（這一版已按過「永遠允許」）就直接用。比記錄 cdhash 準確：只按「允許」的情況也接得住。
- **說明卡**：`NeedsConsent` 時登記機密的偵測暫停（其他保護照常），啟動時打開設定頁的「登記的機密」，顯示 `KeychainNotice`：為什麼需要（HMAC 金鑰）、存取範圍（只有自己建立的那一筆 `PasteWarden`／`registered-secrets-hmac-key`）、接下來 macOS 視窗長什麼樣、為什麼更新後又問、要選「永遠允許」。按「繼續」才呼叫 `unlock_keychain`，用一般讀取讓 macOS 詢問。被拒絕或取消時說明卡留著可以重試；金鑰其實不見或損毀時改顯示原本的錯誤和「清除全部」。不想授權的人可以在同一頁清除登記的機密。
- 登記時需要讀既有金鑰而 macOS 會詢問（例如清除後再登記）也一樣先顯示說明卡，不直接跳視窗。**剛才輸入的機密不丟掉**（使用者實測回報要重新輸入）：已通過驗證的那筆由 worker 暫存（`PendingRegistration`，`Zeroizing`，只在記憶體），按「繼續」並允許後自動完成登記；被拒絕時保留可重試；清除全部機密或超過 `PENDING_REGISTRATION_MAX_MS`（10 分鐘）就丟棄。前端仍照原本做法，送出後立刻清空輸入框，機密不放進 React state。允許後登記失敗（例如存檔失敗）時，`unlock_keychain` 回傳該錯誤並顯示。
- Windows、Linux 不變（啟動時照舊讀取，Linux 靠它判斷 `NoSecretService`）。
- 實機測試：`crates/platform` 的 `real_keychain_quiet_read_does_not_ask`（ignored，macOS 手動執行）。

**剪貼簿隱私提示（4b 實作時發現）**：AppKit 的 `NSPasteboard.accessBehavior` 註解寫明，程式讀取一般 pasteboard 的**內容**時，系統預設會跳出提示；讀 `changeCount` 和 `types` 不會。S4 在 macOS 27.2 沒遇到，可能是因為從終端機執行，所以正式的 App bundle 很可能每次讀文字都會跳提示，這就是 S4 待決問題 3。處理方式：
- 讀取前先查 `accessBehavior`。`alwaysDeny` 時 `watch = Unavailable(PasteboardAccessDenied)`；`ask` 時 `watch = Degraded(PasteboardAccessAsk)`，並在第一次執行的導覽請使用者在系統設定把 PasteWarden 設成「永遠允許」。
- 被拒絕時 monitor 送出 `Empty{Unreadable}`，不重試，以免一直跳提示。
- 用乾淨的使用者帳號和正式的 App bundle 實測，結果寫回 S4。

**和 Windows 不同的時間窗**：macOS 的 tap callback 裡不能呼叫 `changeCount`，只能比對 `pw-clip` 上一次發布的序號，所以「複製後很快按 Cmd+V」的已知限制在 macOS 上約有 `POLL_INTERVAL_MS`（250 ms）的時間窗，detection-rules.md §5.3 要補上這個數字。`TapGate` 把 `analyzed_seq` 和 `decision` 打包成同一個 `AtomicU64`，避免 callback 讀到新序號配舊判定；4a 的 `PasteGate` 建議用同樣的做法。

入口警告的 App 清單（Terminal、iTerm2、Ghostty、Warp 等的 bundle ID）放進 `rules/policy/macos.json`，格式和 `windows.json` 一樣（`class` 和 `process` 都填 bundle ID）。core 目前只有 `windows_rules()` 會載入規則檔，`paste::is_allowed` 也寫死用 Windows 的規則，所以 core 要新增 `policy::macos::macos_rules()` 和能傳入規則的 `is_allowed_with`，這是 4b 唯一需要改 core 的地方。macOS 的開啟、存檔對話框在另一個行程裡，也沒有視窗 class，所以入口警告只認得出終端機和 Finder，認不出檔案對話框（Windows 的 FileFix 情境在 macOS 上沒有對應的偵測）。

### 4.9.2 Linux（`crates/platform/src/linux/`）

照 S5 的建議做法。4b 的範圍是**監聽、分析、清空、遮罩寫回、入口警告**，不做貼上攔截。

| 元件 | 做法 | 來源 |
|---|---|---|
| 後端選擇 | `WAYLAND_DISPLAY` 存在 → 先綁 `ext_data_control_manager_v1`，沒有再綁 `zwlr_data_control_manager_v1`；兩者都沒有但有 `DISPLAY` → XWayland＋XFixes，標成 `Degraded(XWaylandUnverified)`；純 X11 → XFixes | S5 |
| 讀取 | 先看 MIME／TARGETS，有 `x-kde-passwordManagerHint` 就不讀文字；讀 `text/plain;charset=utf-8`（X11 是 `UTF8_STRING`，含 INCR）；`flush()` 之後在 dispatch 外讀 pipe | S5 坑 4、6 |
| 寫入 | Wayland 用 data-control source，X11 成為 selection owner；只 offer 純文字；收到 `cancelled` 就結束 | S5 |
| 前景 | X11：`_NET_ACTIVE_WINDOW` 的 PropertyNotify＋XRes `QueryClientIds`；Wayland：有 `zwlr_foreign_toplevel_manager_v1` 就用，沒有就 `foreground = Unavailable(NoForeignToplevel)`，入口警告停用 | S5 |
| 儲存 | `$XDG_DATA_HOME/paste-warden/`；Secret Service（`keyring` crate 的 `sync-secret-service`）。**沒有 Secret Service 時停用登記機密**，不退回成把金鑰寫進檔案 | §5.1 |
| Native Messaging | S9 表格的 Linux 路徑；IPC 用 `$XDG_RUNTIME_DIR/paste-warden/nmh.sock`（`0600`，`SO_PEERCRED` 確認使用者） | S9 |
| 打包 | AppImage、deb（roadmap §8）；不做 Flatpak | 自訂 |

| 常數 | 值 | 來源 |
|---|---|---|
| `PASSWORD_MANAGER_HINT` | `x-kde-passwordManagerHint` | S5 |
| `DATA_CONTROL_READ_TIMEOUT_MS` | `500`：讀 pipe 的上限，逾時就放棄這一筆 | S5 坑 4；值自訂 |
| `DATA_CONTROL_READ_MAX_BYTES` | `MAX_ANALYZED_CHARS × 4`（UTF-8 最長 4 bytes），超過就停止讀取 | S5 坑 4 |
| `COSMIC_ENV_HINT` | `XDG_CURRENT_DESKTOP=COSMIC` 且沒有 data-control global → 提示設定 `COSMIC_DATA_CONTROL_ENABLED=1` | S5 |

**GNOME（Mutter 不支援 data-control）**：`watch = Unavailable(NoDataControl)`。系統匣選單提供「檢查剪貼簿」：使用者按下時 PasteWarden 視窗取得焦點，用一般的 `wl_data_device` 讀一次（Wayland 允許有焦點的 client 讀）。設定頁建議改裝瀏覽器擴充功能。GNOME Shell extension 列在 §4.10 待決問題 3。

**貼上攔截**：Wayland 沒有標準做法（S5），`intercept = Unavailable(WaylandNoIntercept)`，設定頁說明原因。X11 的 `XGrabKey` 會和使用者的其他快捷鍵工具衝突，也攔不到 Ctrl+Shift+V、中鍵和右鍵（S5），4b 不做。PRIMARY selection 見 §4.10 待決問題 2。

實作備註（2026-11-25，Alpine edge 容器實測：sway 1.12 headless 的 ext 與 wlr data-control、foreign-toplevel；Xvfb＋openbox 關掉 BIG-REQUESTS 測 INCR）：
- 全模組沒有 `unsafe`：`wayland-client` 0.31、`x11rb` 0.14、`rustix` 1。
- **自我寫入只比對雜湊**：Wayland 和 X11 都要等通知才知道寫入後的序號，猜序號可能把夾在中間的別人的複製當成自己的。`write_text` 會等自己讀回那筆變動後才回傳序號。
- 寫入用第二條 Wayland 連線（monitor 讀 pipe 時，同一個執行緒處理不了自己 source 的 `send`）；pipe 只有讀取端設 `O_NONBLOCK`（這個旗標會透過 fd 傳給來源 client）。
- X11 寫入超過一個 request 的大小時不走 INCR，直接拒絕（有 BIG-REQUESTS 時上限約 16 MB）。
- 新增 `Reason`：`X11NoIntercept`（4b 不做 XGrabKey）、`NoDisplay`（沒有 `WAYLAND_DISPLAY` 也沒有 `DISPLAY`）。
- 沒有實測：XWayland 後備、GNOME、KDE、COSMIC、真的 KeePassXC、只有 wlr 的 compositor（只有 `select()` 的單元測試）。

### 4.9.3 Android（`crates/platform/src/android/`＋`apps/desktop/src-tauri/gen/android/`）

照 S6 的建議做法。Android 不能背景讀剪貼簿（S6 發現 5），所以只做使用者主動觸發的檢查。

| 元件 | 做法 | 來源 |
|---|---|---|
| `ProcessTextActivity`（Kotlin，無 WebView） | 選取文字選單的「PasteWarden 檢查」。用 JNI 呼叫 Rust；可編輯時把選取文字換成遮罩版，唯讀時用原生對話框顯示結果 | S6 發現 1 |
| JNI 入口 | `#[unsafe(no_mangle)] extern "system" fn Java_org_pastewarden_app_ProcessTextActivity_scan`，只在 `target_os = "android"` 編譯；只回傳遮罩後的文字和訊息 ID，不回傳原文；入口初始化 `android_logger` | S6 |
| `ACTION_SEND` | 交給 `MainActivity`（Tauri UI）顯示完整報告；app 內的 `IntentPlugin.kt` 處理 `onNewIntent`，用「這個 intent 處理過了」旗標去重 | S6 |
| 前景檢查 | App 在前景時，主畫面提供「檢查剪貼簿」按鈕 | S6 發現 5 |
| 打包 | 只出 arm64 的 release APK，`applicationId` 是 `org.pastewarden.app`；`gen/android/` 進版控 | S6 |

`ProtectionStatus` 在 Android 固定是 `watch = Unavailable(AndroidNoBackground)`、`intercept = Unavailable(AndroidNoBackground)`，主畫面直接寫明。登記機密（Keystore）不在 4b 範圍，見 §4.10 待決問題 4。選單只出現在「看得到我們」的 App 裡（S6 發現 2），說明頁要列出實測過的 App。

### 4.9.4 新增的 `Reason`

| 值 | 平台 | 狀態 | 使用者看到的意思 |
|---|---|---|---|
| `SecureInput` | macOS | `intercept` Degraded | 有 App 開啟了安全輸入，暫時攔不到貼上 |
| `NoAccessibility` | macOS | `intercept` Unavailable | 沒有「輔助使用」權限，只通知、不攔截（附授權按鈕） |
| `NoAccessibilityAfterUpdate` | macOS | `intercept` Unavailable | 更新後 macOS 需要重新授權（ad-hoc 簽章，見 §4.9.1） |
| `PasteboardAccessAsk` | macOS | `watch` Degraded | 每次讀剪貼簿系統都會詢問，請在系統設定改成「永遠允許」 |
| `PasteboardAccessDenied` | macOS | `watch` Unavailable | 系統設定拒絕 PasteWarden 讀剪貼簿 |
| `NoDataControl` | Linux GNOME | `watch` Unavailable | 這個桌面環境不允許背景監聽，請用「檢查剪貼簿」或瀏覽器擴充功能 |
| `XWaylandUnverified` | Linux | `watch` Degraded | 只能透過 XWayland 監聽，原生 Wayland App 的複製可能收不到 |
| `CosmicDisabled` | Linux COSMIC | `watch` Unavailable | 要設定 `COSMIC_DATA_CONTROL_ENABLED=1` |
| `NoForeignToplevel` | Linux Wayland | `foreground` Unavailable | 拿不到前景視窗，入口警告停用 |
| `WaylandNoIntercept` | Linux Wayland | `intercept` Unavailable | Wayland 不允許攔截按鍵，只通知、不攔截 |
| `NoSecretService` | Linux | 登記機密停用 | 沒有 Secret Service（例如 GNOME Keyring、KWallet），無法安全保存金鑰 |
| `AndroidNoBackground` | Android | `watch`、`intercept` Unavailable | Android 不允許背景讀剪貼簿，請用選取文字選單或分享 |
| `HostFailed` | 全部 | 四個項目都 Unavailable | 平台整合沒有啟動，PasteWarden 現在沒有保護剪貼簿（§4.5「host 啟動失敗」） |

### 4.9.5 優先順序與截止線

順序是 macOS → Linux → Android。**2026-12-04** 還沒完成的平台不放進發表版的 Release，文件網站的平台表標成「尚未提供」，已寫好的程式碼用 `cfg` 關掉，不刪除。

| 平台 | 必要項目（完成條件） | 可以延後 |
|---|---|---|
| macOS | 監聽、密碼管理器標記、清空與遮罩寫回、入口警告、CGEventTap 攔截（含權限導覽、tap 失效偵測、Secure Input 告知）、Keychain、Native Messaging、dmg | 錢包掉包的輸入時間 |
| Linux | ext／wlr data-control 與 X11 監聽、密碼管理器標記、清空與遮罩寫回、X11 前景與入口警告、Secret Service、AppImage | Wayland 前景、GNOME「檢查剪貼簿」、deb |
| Android | `PROCESS_TEXT`、`SEND`、前景檢查、APK | 其他 App 的選單相容性實測 |

測試：`crates/platform` 的 macOS 單元測試用私有具名 pasteboard（`NSPasteboard::pasteboardWithName`），CI 的 macOS runner 也能跑（S4）；Linux 的整合測試在 OrbStack 容器跑 sway（ext 和 wlr 都要測）和 Xvfb，標成 `#[ignore]`；Android 用模擬器加 `adb` 手動測。macOS、Linux 各自有一份手動測試清單，項目對應 §4.8.4。

## 4.10 待決問題

1. **Windows 要不要提供「以系統管理員身分執行」**：PasteWarden 自己是高 integrity 時，hook 就收得到系統管理員視窗的按鍵。代價是每次登入都要按 UAC，而且整個 App（包括 WebView）都用系統管理員權限執行，攻擊面變大。`uiAccess=true` 的 manifest 可以不用提權就繞過 UIPI，但需要簽章，而且要安裝在 Program Files，等 Phase 6 的 SignPath 有結果再說。4a 只做 §4.8 的告知。
2. **Linux PRIMARY selection**：KeePassXC 會把密碼同時放進 PRIMARY（S5 坑 7），中鍵就能貼出去。PRIMARY 每次選取文字都會變，全部送進引擎太貴。4b 先不監聽 PRIMARY，設定頁列為已知限制。
3. **GNOME Shell extension**：S5 建議的路線之一，要另外發布到 extensions.gnome.org，4b 不做。
4. **Android 登記機密**：要用 Android Keystore 保存 HMAC 金鑰，而且只能在 `PROCESS_TEXT`／`SEND` 時比對。範圍不大，但 4b 先不做。
5. **Linux 讀取逾時時要不要分析已讀到的部分**：目前逾時就整筆放棄（`Unreadable`），所以故意慢慢送資料的 source 可以躲過分析。建議改成分析已讀到的前段並標成 `truncated`，因為這樣只會多擋、不會少擋。
6. **COSMIC 沒開 data-control 但有 `DISPLAY` 時**：表格寫 `watch = Unavailable(CosmicDisabled)`，實作其實還會用 XWayland 盡力監聽。建議改成 `Degraded(CosmicDisabled)`，和實際行為一致。
7. **`match_registered` 的金鑰**：擴充功能要算出和桌面版相同的 HMAC 才能比對，但 T16 禁止傳送 HMAC 金鑰。可能的做法是讓擴充功能把候選字串的長度和雜湊前綴送過去，由桌面版比對；或乾脆讓擴充功能自己登記機密。4a 先不做，協定保留這個 op。
8. **Chromium 擴充功能 ID 的私鑰**：manifest 的 `key` 是一次性產生的，私鑰沒有保存。載入未封裝的擴充功能或用 zip 安裝都不需要它；如果之後要自己打包 CRX 並維持同一個 ID，要重新產生 key 並更新 `ALLOWED_CHROMIUM_EXTENSION_IDS`。
9. **Linux 的最後輸入時間**：沒有不需要權限的 API（X11 要 XScreenSaver extension，Wayland 要 `ext-idle-notify`），目前 `idle_ms` 回傳「不知道」，錢包掉包只套用快速替換的時間窗。
10. ~~**Windows 解除安裝不會清掉 Native Messaging 註冊**~~ 已解決（2026-11-28）：手動測試 H5 發現解除安裝後四個 key 和 manifest 都還在，改成由安裝程式呼叫 `--unregister-nmh`，見 S9 實測結果那段。另外，NSIS per-user 的預設安裝位置 `%LOCALAPPDATA%\PasteWarden` 和資料夾是同一個；解除安裝不會刪設定（實測三個設定檔不變），但介面上的「刪除應用程式資料」勾選框刪的是 `%LOCALAPPDATA%\org.pastewarden.app`，碰不到我們的資料。資料夾要不要和安裝位置分開，留到 Phase 6 打包時再決定。
11. **2026-12-06 hook-lost 誤報的第二個 hook 從哪裡來**：§4.4 的調查只在「同時有第二個吞帶標記 F24 的 hook」時重現。回報當時是不是有 hook 測試或另一份 build 在跑，沒有確認。如果之後在只有一個 PasteWarden 的情況下又看到探測失敗，看 `hook.probe` 事件：出現 `alive-by-input` 表示 callback 還活著、另有東西擋住注入的按鍵；出現 `late` 表示答覆有到、但 worker 太晚處理；`failed` 時的 `fg` 是當時前景的程式。

## 4.11 背景執行與開機自啟動（2026-12-06 新增）

使用者要求：macOS 按 X 關閉視窗後不出現在 Dock，程式繼續在背景執行並常駐選單列；桌面版預設開機自啟動，可以關閉；佔用要小，長期執行不能有記憶體洩漏。

**關閉視窗**
- 設定、導覽視窗按 X 會**銷毀**，不是隱藏：隱藏的 WebView 會一直佔著記憶體（macOS 每個 WebView 有自己的 WebContent 行程）。`show_window` 下次再從設定建立，`PendingNavigation` 照舊處理建立前送來的導覽。
- 確認視窗維持隱藏：攔截貼上時要立刻出現，重建太慢。按 X 一樣等於取消貼上。
- 最後一個視窗關閉不會結束程式（`RunEvent::ExitRequested` 照舊擋下），只有選單列／系統匣的「結束」會。

**macOS Dock**：沒有設定或導覽視窗時是 `ActivationPolicy::Accessory`（只有選單列圖示，不在 Dock、不在 Cmd-Tab）；打開設定或導覽時切成 `Regular`，關閉後切回。確認視窗不影響 Dock。啟動時先設成 `Accessory`，所以開機自啟動不會出現 Dock 圖示。

**開機自啟動**（`crates/platform/src/autostart.rs`，`auto-launch` crate，不經過 tauri-plugin-autostart，所以 WebView 沒有額外的外掛權限）：

| 平台 | 方式 |
|---|---|
| Windows | `HKCU\…\CurrentVersion\Run`（只有目前使用者，不需要系統管理員） |
| macOS 13 以上 | `SMAppService.mainApp`，出現在「系統設定 → 一般 → 登入項目」的「登入時打開」 |
| macOS 11–12 | `~/Library/LaunchAgents` 的 LaunchAgent |
| Linux | `~/.config/autostart` 的 XDG `.desktop` |

- **預設開啟**：release 版第一次啟動時開啟一次，記在 `settings.json` 的 `autostart_default_applied`；之後只由使用者改（設定頁或作業系統）。舊版升級上來的使用者也會開啟一次。debug 版不註冊自己。失敗時不記錄，下次啟動再試。
- **狀態以作業系統為準**：設定頁「開機與背景執行」的開關每次都向作業系統讀取，使用者在系統設定裡關掉也會反映。指令 `get_autostart`／`set_autostart` 只開給設定視窗。
- 同一段說明告訴使用者關閉視窗後程式在哪裡、怎麼完全結束（依平台）。

**佔用與長時間執行**：背景時只剩 Rust 行程和確認視窗的 WebView。長時間執行的記憶體在實機量測（大量剪貼簿變動、反覆開關設定視窗），結果記在 PR。
