# PasteWarden detection rules (formerly ClipGuard)

> English translation of [`detection-rules.md`](detection-rules.md). The Traditional Chinese file is the source of truth; change both in the same PR (the docs build checks that their section outlines match).

> **Note**: This document is the specification of PasteWarden's detection behavior. Code locations point to Rust modules (`crates/core/src/`); the machine-verifiable version of the behavior lives in `corpus/` (`cargo run -p xtask -- corpus run`). The Windows App and browser extension components marked "legacy" are in git history (the commits before their deletion in Phase 0) and will be rebuilt in Phases 3 and 4.

This document is ClipGuard's **specification of detection behavior**: when to block, warn, or allow, and the reasoning behind each decision.

- **People changing rules**: change this document first, then the code and tests; all three must agree.
- **Reviewers (human or agent)**: check the PR item by item against the "[Review checklist](#9-review-checklist)". When the program's behavior differs from this document, either it is a bug or the document needs updating, and the PR must say which.

> This document deliberately contains no complete malicious command examples, to avoid triggering antivirus (Defender quarantines files that contain ClickFix examples). Samples in tests must be assembled from fragments at runtime, and URLs always use `example.invalid`.

---

## 1. Design principles

| # | Principle | What it means |
|---|---|---|
| P1 | **Better to miss a block than to wrongly clear** | Only clear the clipboard when it is "definitely a scam" (Malicious). Uncertain cases only warn (Suspicious), so the user's data never disappears because of a false positive. |
| P2 | **At most one notification per copy** | Notifications overwrite each other (the block notification carries "click to restore"), so only one is shown, by priority; copies are also throttled against each other, and stale notifications are not shown. See §2. |
| P3 | **Do not retain clipboard content** | No writing to files, no logging, no network. Blocked original text exists only in memory, for restoring. |
| P4 | **Notifications never show a full secret** | Always masked, e.g. `A12****789`; wallet addresses are not shown even in masked form, see §6. |
| P5 | **If there is a checksum, verify it** | Formats with a checksum (Taiwan national ID, Taiwan business ID (統編), credit card, IBAN, national ID numbers of other countries, BTC address) must pass verification to count as a match, to keep false positives down. Exception: Korean resident registration numbers issued after 2020 have a random check digit, so they always require a keyword instead (§5.6). |
| P6 | **Short formats without a checksum need context** | Formats such as a bare 8-digit number must be accompanied by a keyword to count as a match (e.g. Taiwan business ID, US SSN, Japanese My Number). International phone numbers have no checksum, so they must start with `+` instead. |
| P7 | **Core is pure logic** | All decisions live in `ClipGuard.Core`, with no dependency on WinForms or Win32, and every rule must have unit tests. |

## 2. Processing flow and notification priority

```
Clipboard changes (also runs once at startup)
  ├─ Read only the first 1 Mi chars (ClipboardLimits.MaxAnalyzedChars, see §2.2); old notifications not yet shown are discarded (§2.1)
  ├─ Content = text the user just restored → allow, state set to Suspicious (entry point still warns)
  ├─ ① Command detection    Malicious → clear, store in quarantine, red notification (click to restore)
  │                         Suspicious → yellow warning, not cleared
  ├─ ② Secret detection     runs only when ① = None
  ├─ ③ Hidden characters    notifies only when ① = None and ② had no match
  ├─ ④ Wallet swap          always recorded; on a match it notifies, replacing ①'s warning, ② and ③ (no notification when ① clears)
  └─ Record secret summary  when ① did not clear the clipboard, record "kind + mask + clipboard sequence number" for ⑥ (original text is not recorded)
Foreground window switch → ⑤ execution entry-point guard (based on the current clipboard state)
Ctrl+V / Shift+Insert pressed → ⑥ paste interception (based on the secret summary and settings, see §5.3)
```

⑥ is not a notification but a topmost confirmation dialog, and does not take part in the priority table below; only when the paste flow fails (cannot switch back to the original window, cannot write to the clipboard) does it pop up a Warning notification. The masked version that ClipGuard itself temporarily writes for "paste masked version", and the original text it restores afterward, do not trigger another secret notification.

| Priority | Notification | Level |
|---|---|---|
| 1 | Command blocked | Error (red) |
| 2 | Wallet swap | Error |
| 3 | Command suspicious | Warning (yellow) |
| 4 | Secret (personal data (PII), API key, registered secret) | Warning |
| 5 | Hidden characters | Warning |

Wallet swap now also catches addresses inside sentences (§6.2), so it can coincide with other notifications on the same copy. It ranks after "command blocked": the block notification carries "click to restore", and the clipboard has already been cleared, taking the fake address with it. It ranks before the other warnings: a swap means malware is very likely running on the computer, which is more urgent than "this text contains a secret or hidden characters". Only the notification is suppressed; the clipboard state (the Suspicious used by the entry-point guard) is set as usual.

Code location: `TrayApp` (legacy Windows App; rebuilt in Phase 4 by `crates/platform` and the desktop app) (`OnClipboardChanged`), `crates/core/src/policy/guard.rs`.

### 2.1 Notification throttling (#24 F18)

Code: `crates/core/src/policy/throttle.rs` (decisions, time is injectable); `TrayApp` (legacy Windows App; rebuilt in Phase 4 by `crates/platform` and the desktop app) only handles display and timing.

Windows queues notifications and shows them in order, so during rapid copying, what pops up tens of seconds later is long stale. Therefore every notification (including error notifications from the execution entry-point guard and paste interception) first goes through the throttle:

```
Send notification
  ├─ Block notification (restorable) → show immediately
  ├─ ≥ 1 second since the previous one → show immediately
  │   └─ Previous one shown less than 6 seconds ago (may still be on screen or queued) → withdraw it first, then show
  └─ Otherwise → into the waiting slot (only one slot, keeps the newest; a waiting Error is not overwritten by a Warning), shown when due
Clipboard content changes → waiting slot cleared (it refers to the old content)
```

- **Replace, don't queue**: the old notification is withdrawn by removing and re-adding the tray icon (`NIM_DELETE` + `NIM_ADD`), so the new notification is not queued behind the old one.
- **Block notification (P2)**: always shown immediately, and not discarded when the clipboard changes. While it is displayed (6 seconds), only an Error-level notification (e.g. the entry-point warning for opening Win+R right after a block) can replace it; a Warning must wait until it finishes, and is discarded if the clipboard changes in the meantime. Whether or not the notification is replaced, the tray menu's "Restore cleared content" still works.
- **Click action**: overwritten on every display ("restore" for the block notification, none for others). It is not cleared when the notification closes, because when an old notification is withdrawn, its close message may arrive after the new notification; `Restore` itself checks whether there is still anything to restore.
- The notification text does not say "which copy" it is about: after throttling it is shown at most 1 second late (or 6 seconds for the block notification), and it is discarded when the clipboard changes, so a notification for a different copy is never shown.

### 2.2 Read limit (#24 F20)

On copy, only the first `ClipboardLimits.MaxAnalyzedChars` = **1,048,576 chars** (1 Mi UTF-16 characters, about 2 MB) of the clipboard are read, copying just the needed portion directly from the `CF_UNICODETEXT` memory, bypassing WinForms/OLE (that path copies the whole content several times; 5 MB of content peaked at about 250 MB; after the change, measured peak for 5.4M chars of content is about 82 MB, of which 50 MB is already present at idle).

- **Why 1 Mi chars**: it is no smaller than any detector's own limit, so truncation does not weaken detection. Command detection looks at most at 256 Ki chars and 4000 lines after whitespace collapsing (§3.0), and before truncation there is still about 768 Ki chars left for uncounted padding such as spaces and blank lines; secret detection's limit is exactly this value (1 Mi chars, §5.0), and registered secrets 20,000 chars (§5).
- **This is the only read limit**: when raising any detector's length limit (e.g. #22), it must not exceed this, since anything beyond it is never read (`ClipboardLimitsTests` enforces this).
- **Quarantine**: when truncated content is judged Malicious, the full content is read once more and stored in quarantine, so nothing is cut off on restore; "text the user just restored" is compared using the prefix that was read.
- Truncation never splits a surrogate pair in half.

## 3. Command detection (ClickFix / FileFix)

Code: `crates/core/src/command/` (`verdict.rs` verdict, `signals.rs` signals, `download_exec.rs` download-then-execute, `normalize.rs` normalization, `deobfuscate/` deobfuscation, `markdown.rs`, `finding.rs` context and `risk_score`, `explain.rs` plain-language explanation); data is in `rules/command/`. The legacy versions are `crates/core/src/command/verdict.rs` and `crates/core/src/command/normalize.rs`.

### 3.0 Pre-matching processing (#19)

**Length**: content is never skipped entirely because of its total length.

| Content length | Analysis scope |
|---|---|
| ≤ 4096 chars | Analyze the whole content together (signals may be spread across different lines) |
| > 4096 chars | First collapse runs of more than 64 consecutive whitespace characters within a line to 64 spaces (still satisfying "30 or more whitespace followed by `#`"); if the result is ≤ 4096 chars, analyze it whole. If it is still too long, keep only the first 1024 chars of every run of more than `MAX_BASE64_RUN` = 1024 consecutive Base64 characters (`[A-Za-z0-9+/]`; a multiple of 4, so the kept head still decodes; otherwise the segments below would cut a long Base64 payload, the decoder and its payload would not be in the same segment, and it would never be decoded); if that result is ≤ 4096 chars, it is also analyzed whole. Otherwise analyze in segments and take the highest level: the first 4096 chars (covering the first line and Win+R's 259-char limit), plus every subsequent line; lines longer than 4096 chars are cut into overlapping pieces advancing 2048 chars at a time, so a command of 2048 chars or less falls entirely within some piece no matter where it is in the line. At most 256 KB and 4000 lines are analyzed in total; anything beyond is not analyzed, to avoid freezing the UI |

All rules use Rust's `regex` crate (guaranteed linear time; in the legacy version, rules containing `.*` used `RegexOptions.NonBacktracking`), so the same character repeated many times does not become O(n²). From 1b on, each segment also runs through deobfuscation once (§3.5), and the verdict takes the higher level of the two.

**Normalization** (`normalize.rs`, legacy `CommandNormalizer`, pure function): rules match against the normalized text; the original text is kept separately for quarantine restore, and is not written to files or logged. The plain-language explanation (§3.3) uses the same normalization result and only looks at the first 4096 chars. Steps, in order:

| Step | Example |
|---|---|
| Remove invisible characters that can split keywords: soft hyphen U+00AD, zero-width characters U+200B–200D, U+2060, U+FEFF, U+180E, Hangul fillers U+115F, U+1160, U+3164, U+FFA0, and the TAG block U+E0000–E007F (UTF-16 surrogate pairs). The hidden-character notification (§6.1) allows soft hyphens in ordinary text, so the keyword-splitting problem can only be handled here | `pow<U+00AD>ershell` → `powershell` |
| Replace dash variants with `-`: U+2010–2015, U+2212, U+FE58, U+FE63, fullwidth U+FF0D | `–w hidden` → `-w hidden` |
| Remove cmd's `^` escapes; `^^` becomes `^`; a `^` at line end joins the next line | `m^s^h^t^a` → `mshta` |
| Substitute `%x%` set by `set x=…` or `set "x=…"`, and delayed-expansion (`cmd /v:on`) `!x!` (one level only; at most 16 variables, 64 substitutions, values at most 1024 chars). An `!x!` that was never set is left alone, so exclamation marks in sentences are unaffected (#21) | `set x=…&& call %x%`, `call !a!!b!` |
| Expand fixed system environment variables: `%SystemRoot%`, `%windir%`, `%SystemDrive%`, `%ComSpec%`, `%ProgramFiles%`, etc., and the PowerShell `$env:windir` form; 1b adds `%PUBLIC%`, `%ALLUSERSPROFILE%`, `%ProgramData%`, `%OS%`, `%PATHEXT%`, which ClickFix often slices substrings from (list in `rules/command/programs.json`). The machine's real environment variables are not read | `%ComSpec% /c` → `cmd /c` |
| Merge quotes inside a word | `"m"sh"ta"`, `ms""hta` → `mshta` |
| v0.1.1: program names split by single quotes and backslashes. Within a word (made of alphanumerics, `_`, `'`, `"`, `\`, at most `MAX_SPLIT_WORD_CHARS` = 64 chars) where each kind of quote is balanced, merge only if removing the quotes and backslashes yields exactly a `known_programs` or `split_word_programs` entry in `rules/command/programs.json` (case-insensitive). Only program names are recognized, so PowerShell string literals (`'it''s'`) and ordinary English (`rock'n'roll`) are left alone. Recorded as `quote` | `c''url`, `'ba'sh`, `b\ash` → `curl`, `bash` |
| Full paths of known programs (powershell, pwsh, mshta, cmd, certutil, bitsadmin, rundll32, regsvr32, msiexec, conhost, curl, wget, and from #21 wscript, cscript, hh, cmstp, pcalua, odbcconf, installutil, ftp, explorer, net, net1) are reduced to the file name, with or without quotes or `.exe` | `"C:\…\System32\mshta.exe"` → `mshta` |

- Only paths of "known programs" are shortened: other paths (e.g. `C:\x\a.ps1`) are left as is, because PowerShell argument checks need them. When adding a rule that uses a program, add it to the list as well (`CommandNormalizer.KnownPrograms`).
- Paths with only `/` (`github.com/powershell/powershell`) and URLs (containing `://`) are not treated as paths, to avoid treating URLs as commands.
- A full path on a line by itself (e.g. just `C:\Windows\System32\mshta.exe`) is judged Suspicious, the same as writing just `mshta.exe`, because pasting it into Win+R executes it. A path mentioned inside a sentence does not count.

### 3.1 Two kinds of signals

**Execution signals**: this text launches an executable program.

| Signal | Condition |
|---|---|
| PowerShell | `powershell` / `pwsh` (optionally with `.exe`) appears at line start or after a separator, followed by a `-x` or `/x` parameter, a quote, `#`, `$`, `&`, a bracket, a cmdlet or alias (iwr, irm, iex, `Invoke-*`, `Start-*`, etc.), a script path, or `.ps1`. It may also appear alone after a pipe, or followed only by `-` (reading commands from standard input, #20 F5) |
| mshta | Followed by a URL, `vbscript:`, `javascript:`, `about:`, or an `.hta` file |
| cmd | `cmd /c`, `cmd /k`, optionally preceded by other switches (`cmd /q /v:on /c`) |
| cmd delayed expansion (#21) | `cmd /v:on`, `cmd /v` (may follow other switches). `!x!` is substituted by normalization, and the resulting command is judged by the normal rules |
| LOLBins for download or execution | certutil with `-urlcache`, bitsadmin with `/transfer`, rundll32 with a script or URL, regsvr32 with `/i:` and a URL, msiexec with a URL, conhost with `--headless` |
| #21 LOLBins | wscript / cscript with a script file (`.vbs`, `.js`, `.wsf`…) or `//e:`; hh with a URL, UNC, `mk:@MSITStore:`, `its:`, or `.chm`; cmstp with `.inf`; pcalua with `-a`; odbcconf with a `/x` or `-x` switch; InstallUtil with `.dll` / `.exe`; ftp with `-s:file` |
| Executing a file on a remote share (#21) | `\\host\share\…` with an executable extension (exe, lnk, bat, cmd, dll, msi, hta, ps1, vbs, js, cpl, scr, search-ms…), in a "command position": line start, after a separator, or after programs such as start, explorer, call, rundll32, pcalua, cmd. `\\host@SSL\DavWWWRoot\` counts too |
| WebDAV remote folder (#21) | `\\host@SSL\…`, `\\host@port\…`, `\\host\DavWWWRoot`, in a command position, or after `net use`, `pushd` |
| Executing after mapping a network drive (#21) | After `net use Z: \\host\…` (or `*`), an executable on `Z:\…` is run in a command position; with `*`, any drive letter counts |
| Protocol handler (#21) | `search-ms:` / `search:` with parameters such as `query=`, `crumb=`, `displayname=`; `ms-msdt:` followed by a `/x` or `-x` parameter |
| Download then hand to shell | curl/wget output piped to sh, bash, or zsh |
| Download-then-execute (#20) | See the explanation below. It is an execution signal in itself: forms that omit the program name and are pasted into a PowerShell window also count |
| osascript (1b, macOS) | `osascript -e …` (optionally preceded by `-l JavaScript`), or download output piped to `osascript` |
| Removing the quarantine attribute (1b, macOS) | `xattr -d com.apple.quarantine …`, `xattr -c` / `-cr` (bypasses the Gatekeeper check). `spctl --master-disable` on its own is a system administration command and does not count (benign corpus `benign.cmd.234`) |
| Decode then hand to shell (1b) | Output of `base64 -d` / `-D` (macOS) / `--decode`, `xxd -r`, `openssl base64 -d` piped to sh, bash, zsh, python, perl, osascript; or `sh -c "$(… base64 -d)"`, `eval "$(… base64 -d)"`. The PowerShell and Python forms are in the rules data (§3.7): `iex` / `Invoke-Expression` / `[scriptblock]::Create` together with `FromBase64String(` on the same line (`data-exec-008`), `exec(` / `eval(` together with `b64decode(` (`data-exec-009`); the strong scam signal is the same as `-enc` (`data-scam-008`, `data-scam-009`) |
| Shell network connection (1b) | `/dev/tcp/host/port`, `/dev/udp/…`, `nc -e /bin/sh`, `mkfifo … \| nc`. A `/dev/tcp`-only port check (`echo > /dev/tcp/host/22`) only warns |

Strength of macOS/Linux signals (1b, P1): forms that launch a program or hand over control count as execution signals; only forms "obviously used only by attacks" count as strong scam signals (table below). `xattr`, `osascript -e`, and `/dev/tcp` each have legitimate uses on their own (opening an unsigned app, writing automation scripts, checking ports), so they only warn; they are blocked only when combined with a strong signal such as download-then-execute.

The "looks like issuing a command" condition exists to exclude ordinary sentences (e.g. `I use powershell every day`, #8) and URL paths (`github.com/powershell/...`). The same holds for the #21 programs: sentences that merely mention a program name (`wscript and cscript are …`) and UNC paths in the middle of a sentence (`檔案放在 \\fileserver\share\setup.exe` ("the file is at \\fileserver\share\setup.exe")) do not count; a UNC executable on a line by itself does count, because pasting it into Win+R executes it (same as §3.0).

**Download-then-execute** (`download_exec.rs`, legacy `crates/core/src/command/download_exec.rs`) means any of the following forms, looking only at the normalized text:

| Form | Example (fragment) |
|---|---|
| Download output piped to iex, Invoke-Expression, powershell, pwsh, cmd, sh / bash / zsh. v0.1.1: the pipe may first be followed by PowerShell's call operator `&` or `.` (`\| & iex`, `\| . iex` are the same as `\| iex`). The download command must have at least one argument, to avoid treating a table `\| curl \| cmd \|` as a command. 1b: may also first be followed by `sudo` (with arguments), paths such as `/bin/`, `/usr/bin/env`, and ksh, dash, osascript; python, perl, ruby, node count only when reading the script from standard input (no arguments, or only `-`); `\| python3 -m json.tool` does not count | `irm … \| iex`, `curl … \| cmd`, `curl … \| powershell -`, `curl … \| sudo -E bash -`, `curl … \| python3` |
| iex directly wrapping a download | `iex(iwr …)`, `iex ((New-Object Net.WebClient).DownloadString(…))`, `iex "& { $(irm …) }"` |
| 1b: `.Invoke(…)` / `.InvokeScript(…)` directly wrapping a download | `$ExecutionContext.InvokeCommand.InvokeScript((irm …))` |
| 1b: command or process substitution (shell, python, perl, ruby, node executing the downloaded content) | `/bin/bash -c "$(curl …)"`, `eval "$(wget -qO- …)"`, `source <(curl …)`, `bash <(curl …)` |
| Store in a variable first, then iex that variable | `$c = iwr …` plus `iex $c`; v0.1.1: `$c \| & iex` also counts |
| `[ScriptBlock]::Create` (1b adds `InvokeCommand.NewScriptBlock` / `InvokeScript`) together with any download | `&([scriptblock]::Create((irm …)))` |
| Download to a file (`-OutFile`, `DownloadFile`, `curl -o`, `certutil -urlcache`, `bitsadmin /transfer`, `Start-BitsTransfer`) then launch it (`Start-Process`, `start`, `&`, writing `.exe` / `.bat` / `.msi`… directly in a command position; 1b adds loading the file with `rundll32` / `regsvr32`, `Invoke-Command -FilePath`) | `iwr … -OutFile a.exe; Start-Process a.exe`, `iwr … -OutFile $env:TEMP\a.dll; rundll32 $env:TEMP\a.dll,Start` |
| 1b: curl / wget saves to a file (`-o filename`, `-O`, `--output`, `> filename`; curl `-O` and wget without `-O` use the last URL segment as the file name), then the **same file name** is executed in a command position: run directly (`./x`, `/tmp/x`), handed to sh / bash / python etc., `source`, `open` | `curl -o /tmp/u … && chmod +x /tmp/u && /tmp/u`, `wget …/i.sh; sh i.sh` |
| 1b: interpreter one-liners (`python -c`, `perl -e`, `ruby -e`, `node -e`, `php -r`) that both download (urlopen, requests.get, LWP, `get("https://…")`, fetch…) and execute (`exec(`, `eval`, `os.system`, subprocess…) on the same line | `python3 -c "…exec(u.urlopen('…').read())"`, `perl -e 'use LWP::Simple; eval get(…)'` |

- Execute-after-save must match the file name, so `curl -LO …app.tar.gz && tar xzf app.tar.gz` and `curl -o data.json … && cat data.json` do not count.
- One-liners that only download without executing (`print(urlopen(…).status)`) or only execute without downloading (`python -c 'print(1)'`) do not count.

**Scam signals**:

| Signal | Strength |
|---|---|
| Hidden window: any prefix of `-WindowStyle` (`-w`, `-win`, `-WindowSt`…; it is the only parameter starting with W), starting with `-` or `/` (dash variants handled by normalization), with the value `hidden` (or its prefixes `h`, `hid`…) or the number `1` (ProcessWindowStyle: Normal=0, Hidden=1, Minimized=2, Maximized=3), optionally quoted, and also writable as `-w:hidden` (#20 F3) | Strong |
| Download-then-execute where the source is **not** on the official install site list (see §3.2, #20 F4) | Strong |
| `-enc`-family parameter plus 16 or more chars of Base64 | Strong |
| A comment (after `#`) containing robot, captcha, verif, human, cloudflare, 驗證 ("verification"), 機器人 ("robot"), 人機 ("human/machine"), or the multilingual versions added in #27 (see below) | Strong |
| Check marks ✅ ✔ ☑ | Strong |
| 30 or more whitespace characters followed by `#` (pushing the real command out of the input box) | Strong |
| mshta followed directly by a remote URL | Strong |
| 1b: .NET hidden-window forms: `[Diagnostics.ProcessWindowStyle]::Hidden`, `.WindowStyle = 'Hidden'`, `CreateNoWindow = $true` (same reasoning as hidden window). `Start-Process … -WindowStyle Hidden` is already covered by the `-WindowStyle` rule above | Strong |
| 1b: decode then hand to shell (`base64 -d \| sh` etc., see execution signals), same reasoning as `-enc` | Strong |
| 1b: reverse shell: `sh -i` connected to `/dev/tcp`, `/dev/tcp/…` with redirects such as `0>&1`, `exec 5<>/dev/tcp/…`, `nc -e /bin/sh`, `mkfifo … \| nc` | Strong |
| 1b: detached background execution with output suppressed (the Unix version of a hidden window): `nohup`, `disown`, `setsid`, `>/dev/null 2>&1 &`, `&>/dev/null &`. Cases without an execution signal, such as `nohup python app.py > app.log 2>&1 &`, are unaffected | Strong |
| 1b: msiexec silently installing a remote package: URL plus `/q`, `/qn`, `/quiet`, `/passive` (starting with `-` also counts). When not silent, the installer UI still shows the publisher, so it only warns | Strong |
| 1b: execution signals that appear only after deobfuscation (`cmd-reason-obfuscated`, §3.5) | Strong |
| Still not fully peeled after 5 layers (`cmd-reason-too-deep`, §3.5). Malicious by itself, no execution signal needed | Strong |
| Downloading from the network (iwr, irm, DownloadString, WebClient…) | **Weak** |
| Executing content as code (iex / Invoke-Expression) | **Weak** |

**Multilingual versions of bait comments** (#27, `CommandDetector.BaitCommentPattern`):

| Language | Keywords |
|---|---|
| Simplified Chinese | 验证、机器人、人机 |
| Japanese | ロボット、人間であること、認証 ID (「認証」 must be followed by ID) |
| Korean | 로봇、사람인지、인증 ID (「인증」 must be followed by ID) |
| Portuguese, French | robô (robot not included), vérif (with accent) |
| Russian | робот、капч、верифик |
| Vietnamese | người máy、xác minh |
| Spanish, German, Italian, Indonesian, Turkish | Already covered by robot (roboter, robotem), verif (verificación, Verifizierung, verifikasi), human (humano, humain) |

- Only words that ClickFix bait uses and ordinary comments rarely use are included. Japanese 「認証」 and Korean 「인증」 on their own are too common (認証トークン ("auth token"), 인증서 = certificate), so they count only when followed by ID, e.g. 「認証 ID: 4821」 on a fake verification screen.
- As before, only the text after `#` is examined, and an execution signal is required for it to become Malicious (P1); a lone sentence 「私はロボットではありません」 ("I am not a robot") is not acted on. Tests: `CommandBaitTests`, with should-match and should-not-match comments for every language.

### 3.2 Verdict table

| Execution signal | Strong scam signal | Result | Action |
|---|---|---|---|
| None | Any | None | No action |
| Yes | None (weak signals allowed) | **Suspicious** | Warn, do not clear |
| Yes | Yes | **Malicious** | Clear and quarantine, restorable |

**Download-and-execute and the official install site list** (#20 F4, F17): "Download and execute directly" is the core action of ClickFix, so on its own it is judged Malicious, without waiting for signals such as a hidden window. But official install commands look the same, so to avoid clearing legitimate content (P1), when every source is a site in the table below the verdict is only Suspicious.

| Site (including subdomains) | Purpose |
|---|---|
| astral.sh | uv, ruff |
| bun.sh | Bun |
| get.scoop.sh, scoop.sh | Scoop |
| deno.land | Deno |
| sh.rustup.rs | rustup |
| get.pnpm.io | pnpm |
| community.chocolatey.org | Chocolatey |
| claude.ai | Claude Code |
| ollama.com | Ollama |
| dot.net | dotnet-install |
| aka.ms | Microsoft's official short URLs (e.g. install-powershell) |
| get.docker.com | Docker convenience install script (1b: saving to a file and then running `sudo sh get-docker.sh` now also counts as download-and-execute) |

**Official install URL paths** (1b, phase-1.md §1.8, `rules/command/official-paths.json`): shared hosts such as raw.githubusercontent.com cannot be listed as a whole; only path prefixes of specific projects are listed.

| Prefix | Purpose |
|---|---|
| `raw.githubusercontent.com/Homebrew/install/` | Homebrew |
| `raw.githubusercontent.com/nvm-sh/nvm/` | nvm |
| `raw.githubusercontent.com/ohmyzsh/ohmyzsh/` | Oh My Zsh |

- The URL must be `https`; the host must **equal** the prefix's host (subdomains excluded); each path segment may only be `[A-Za-z0-9._~-]` and cannot be `.` or `..` (`%2e`, `//`, backslashes, and userinfo fields do not count); each prefix segment must match segment by segment, case-insensitively (GitHub account and repo names are case-insensitive), and there must be at least one more segment (the file) after the prefix. `Homebrew/install-tools/` and `Homebrew-x/install/` do not count.
- All other rules are exactly the same as for the host list: assembled URLs do not qualify, other strong signals still yield Malicious, and every source on every relevant line must be in the host list or the path list.
- As a result, the benign corpus cases `benign.cmd.410`–`413` (Homebrew, nvm, oh-my-zsh, tagged `spec-escalates`) drop from Malicious to Suspicious.

- **Inclusion criteria**: the official documentation tells users to paste a "download then execute" command, and the domain is controlled by the project itself. Sites where anyone can host files, such as raw.githubusercontent.com, are not listed as whole hosts; only the path prefixes in the table above are listed (before 1b, the Homebrew and nvm install commands were blocked).
- **Hostnames are compared, not substrings**: the host must equal a site in the list or be a subdomain of it. `astral.sh.example.invalid` and `notastral.sh` do not count; for the userinfo field in a URL (`https://astral.sh@主機/`), the real host is what counts; the host is truncated at a backslash; any host that is not pure ASCII does not count.
- **Which lines are checked**: on the lines that download, execute (iex, ScriptBlock), or set variables (`$u = …`, `set u=…`), every host must be in the list; if no host can be found (e.g. `irm $u | iex` where `$u` is not in the text), it does not count. Other lines (e.g. a GitHub link attached from a README) are not checked, so an official command copied together with its description is not escalated.
- **Assembled URLs are not trusted**: when the text contains string concatenation (`'…'+'…'`), `-join`, `-f`, `-replace` / `-creplace`, `[char]`, `[char[]]`, or `FromBase64String`, the list does not apply; 1b adds `[string]::…`, string methods such as `.Insert()` / `.Substring()` / `.Remove()` / `.Replace()`, cmd substrings (`%x:~…`, `!x:~…`), `\x` escapes, three or more consecutive `%xx`, `base64 -d`, `xxd -r`, `b64decode`, and any text that went through any "string assembly" step in §3.5.
- **Backticks count only as PowerShell escapes** (1b, phase-1.md 1b to-do): backticks in markdown code fence lines (```` ```sh ````, `~~~`, followed by at most one language name) and inline code (`` `bun upgrade` ``: not preceded by an alphanumeric character, with a closing run of the same length on the same line, and not followed by an alphanumeric character after the closing run) do not count as an "assembled URL". Other backticks (`` p`ow`er ``, `` `. `` inside a URL, line continuation) still count. To keep the inline-code shape from being used to hide URLs, hosts are extracted twice, once "keeping backticks" and once "with markdown markup removed", and every source from both readings must be in the list: for `` `irm https://astral.sh`.example.invalid/x | iex ``, the host after removing markup is `astral.sh.example.invalid`, so it is judged Malicious. As a result, the benign corpus cases `benign.cmd.416`, `417`, and `421` drop to Suspicious.
- **The list removes only the single "download-and-execute" strong signal**: if a command from an official site also has strong signals such as a hidden window or a lure comment, it is still judged Malicious.
- "Download from the network" or "iex" appearing alone still counts only as a weak signal. The scoop form that does not name a program (only download + iex) is now judged Suspicious just like uv and bun (F17: previously it produced no warning at all).

### 3.3 Plain-language explanations (`explain.rs`, legacy `crates/core/src/command/explain.rs`)
- When a command is judged Suspicious or Malicious, a plain-language explanation is generated, e.g. 「從 example.invalid 下載並執行」 ("downloads and runs from example.invalid"), 「隱藏視窗」 ("hidden window"), 「藏了一段編碼過的指令」 ("hides an encoded command"). The explanation follows the UI language (zh-TW or English, #27); the text is in `Explain_*` in `src/ClipGuard.Core/Resources/CoreStrings*.resx`; this document quotes the zh-TW version.
- The #21 signals share the same set of patterns as detection, each with its own sentence, e.g. 「用 wscript／cscript 執行腳本檔」 ("runs a script file with wscript/cscript"), 「執行 example.invalid 網路分享上的檔案」 ("runs a file on a network share at example.invalid"), 「連到 example.invalid 的 WebDAV 遠端資料夾」 ("connects to a WebDAV remote folder at example.invalid"), 「用 ms-msdt: 呼叫疑難排解工具（Follina 漏洞的手法）」 ("invokes the troubleshooter via ms-msdt: (the Follina exploit technique)").
- Download source hosts are extracted the same way as for the official site list (for the userinfo field, the real host is what counts), and at most 3 are listed.
- Arguments in the `-enc` family are decoded as UTF-16LE and shown; if the result is not plausible text, it is not shown.
- Notification bodies are at most 255 characters and titles at most 63 characters; anything longer is truncated with `…`. English is longer than Chinese, so the opening and closing sentences of the interception notification together must still leave at least 60 characters for the plain-language explanation; `LocalizationTests` checks this room and the title length for both languages.

### 3.4 Known gaps (not yet fixed)

Fixed in 1b (with corpus `corpus/cases/command-1b-*.jsonl`): cmd substrings (`%x:~0,3%`, `!x:~0,3!`) and replacement (`%x:a=b%`), multi-level variable substitution, program names assembled from PowerShell variables or string concatenation (`& ('ms'+'hta')`), backtick escapes, full-width Latin letters (§3.5); the official install commands for Homebrew, nvm, and oh-my-zsh (§3.2 path list); URLs assembled with `[string]::Concat` or `.Insert()` (§3.2 string-assembly list); msiexec silently installing a remote package, `.Invoke()`, `InvokeScript`, `Invoke-Command -FilePath`, and `rundll32` loading a just-downloaded DLL (§3.1).

Fixed in v0.1.1 (with corpus `corpus/cases/command-v011-*.jsonl`; these three vulnerabilities were the reference answers to the arena's three levels at the presentation, and the arena is pinned to the v0.1.0 engine, see phase-6.md §6.11): PowerShell invocation through a variable (`$v='ie'+'x'; irm … \| & $v`, the `&`/`.` after a pipeline in §3.1), a cmd `for` loop that splits a program name into the loop variable (§3.5 `for_loop`), and single quotes or backslashes splitting a program name (`c''url`, `'ba'sh`, §3.0).

Fixed after v0.1.5 (corpus `corpus/cases/command-deep-layers.jsonl`): obfuscation more than 5 layers deep (layer 6 and beyond used to be allowed, e.g. 6 layers of `iex (…FromBase64String(…))`), a single Base64 payload longer than 4096 chars cut by the segments and never decoded, `iex` running decoded Base64 (not a signal before), and nested Python `b64decode` beyond the first layer.

| Gap | Issue |
|---|---|
| Beyond 4096 characters, when signals are spread across different lines and not within the first 4096 characters (e.g. a command on line 1 paired with a lure comment on line 200), each line is examined separately and the result may only be Suspicious; the same applies when more than 2048 non-whitespace characters separate the execution signal and the scam signal on the same line; anything beyond 256 KB / 4000 lines is not analyzed. Deobfuscation is also done segment by segment, so variable assignments and uses across segments are not connected | Trade-off of #19 |
| The part of the clipboard beyond 1 Mi characters is not read at all (§2.2), so padding with more than 1 Mi characters of whitespace before the command also goes unseen (whitespace collapsing happens only after reading) | Trade-off of #24 |
| Deobfuscation only handles "literals": `set /p` (reading a value from input), `for /f`, `for /l`, and `for` loops whose list contains wildcards, values known only at run time (`$env:` variables not on the fixed list, command output), arithmetic (`[char](100+5)`), `-split`, reversed array indexing (`'atl'[-1..-3]`), `.Substring()`, wildcard command lookup such as `Set-Alias`/`gcm i*x`, and compressed content (`GzipStream`, `DeflateStream`) cannot be unpacked. Most of these forms still keep the official list from applying via the §3.2 string-assembly list, but the assembled program name is not visible, so the result may only be Suspicious or None | Trade-off of 1b (linear-time, non-executing literal analysis only) |
| Deobfuscation goes at most 5 layers deep, text may grow at most 4x, and total length is at most 1 Mi characters (§3.5). Text that cannot be fully peeled is Malicious (`cmd-reason-too-deep`), but what is underneath stays unknown, so the reason only says it could not be peeled. In segment mode only the first 1024 Base64 chars are decoded, so multi-layer Base64 longer than 4096 chars is caught by the decoder's own strong signal (`-enc`, `base64 -d \| sh`, `data-*-008`, `data-*-009`), without `cmd-reason-too-deep`. Forms that are only complete at their closing parenthesis, such as `[char[]](…)` and `-join` lists, may still be cut by the segments when longer than 2048 chars | Trade-off of 1b |
| Markdown detection is simplified: fence lines are recognized only as "three or more backticks or `~` plus at most one language name", and inline code only as same-length pairs of one or two backticks. It does not fully follow CommonMark; e.g. code blocks indented by 4 spaces get no special handling | Trade-off of 1b |
| If a command from the official list (host or path) is additionally written with string assembly, encoding, or similar techniques, the list never applies (judged Malicious; the user can restore it by clicking the notification) | Trade-off of #20 |
| msiexec without silent arguments only warns (the install screen shows the publisher); launching a just-downloaded file via `Start-Job`, scheduled tasks (`schtasks`, `Register-ScheduledTask`), or WMI is not covered | Trade-off of 1b |
| `xattr` removing the quarantine attribute, `osascript -e`, and `/dev/tcp` port checks appearing alone only warn; `spctl --master-disable` is not a signal; downloading to `/tmp` and then running it under a different file name (e.g. after `mv`) does not count as "save then execute" | Trade-off of 1b (P1) |
| For interpreter one-liners, the download and the execution must be on the same line; Python scripts split across multiple lines are not analyzed | Trade-off of 1b |
| Plain-language explanations (§3.3) still describe only the normalized text and the `-enc` decoding result; other deobfuscation steps appear only in the trace (§3.5) | No issue opened yet |
| `setlocal enabledelayedexpansion` (delayed expansion in batch files) is not a signal by itself; `!x!` is still substituted | Trade-off of #21 |
| Remote files count only "at the position where the command is issued": running via a relative path after `pushd \\主機\…`, and `net use` with other switches written before the drive letter (`net use /persistent:no Z: …`), are not covered | Trade-off of #21 |
| The #21 LOLBins, UNC/WebDAV, `search-ms:`, and `ms-msdt:` appearing alone only warn (P1); they are blocked only together with a strong scam signal | Trade-off of #21 |

### 3.5 Deobfuscation and the onion trace (1b, `deobfuscate/`)

`command::deobfuscate(text)` peels the text layer by layer, recording each step as a `DeobfuscationStep`: kind (`kind`), layer number (`layer`), description (message ID `cmd-deob-*`, parameter `count` = number of places changed), and a preview of the text after this step. It does literal analysis only: no execution, no network, no environment variables, and everything uses the `regex` crate.

| Layer | Steps (in order) |
|---|---|
| 0 | The §3.0 normalization (each sub-step recorded separately: `invisible`, `dash`, `caret`, `variable`, `quote`, `program_path`), then markdown markup removal (`markdown`: fence lines removed entirely, backticks around inline code removed, detected as in §3.2) |
| 1–5 | Full-width alphanumerics (`full_width`, only letters and digits are converted; full-width punctuation is left alone) → PowerShell backtick escapes (`backtick`; a backtick at line end joins the next line) → `%xx` URL encoding (`url_decode`, three or more consecutive, decoding to UTF-8 text) → `\xHH` escapes and hex strings of 16 or more digits (`hex_decode`, must decode to printable ASCII) → `-EncodedCommand` (`encoded_command`, UTF-16LE, same criteria as §3.3) → Base64 (`base64`: `[Text.Encoding]::UTF8/Unicode/….GetString([Convert]::FromBase64String('…'))`, `echo … \| base64 -d`, `base64 -d <<< …`, Python `b64decode('…')`; the shell and Python results are put back in place, unquoted, so a nested next layer still matches) → `[char]NN`, `[char[]](…)` (`char_code`) → PowerShell string variables `$a = '…'` (`ps_variable`; if the same variable is set to different values, it is not substituted) → cmd substring and replacement (`cmd_substring`: `%x:~a,b%`, `!x:~a,b!`, `%x:舊=新%`, `%x:*舊=新%`, using the value from `set` or fixed system variables) → v0.1.1: cmd `for` loops (`for_loop`: `for %X in (清單) do 指令`, written as `%%X` in batch files; the list contains only constants, without `*`, `?`, `%`, `!`, at most `MAX_FOR_ITEMS` = 8 items, and at most `MAX_FOR_LOOPS` = 16 loops expanded per layer; the loop variable is substituted into the command after `do` up to the end of the line, one copy per item, joined with ` & `. Options such as `/f` and `/l` are not expanded) → `[string]::Concat/Join/Format` (`string_method`) → `'a'+'b'` (`concat`) → `-join` (`join`) → `-f` (`format`) → `-replace` / `-creplace` / `.Replace()` (`replace`) → unwrap strings used as commands (`unwrap`: `('x')` → `'x'`, `& 'mshta'` → `& mshta`, `iex 'iwr …'` → `iex iwr …`; v0.1.1: dot-sourced `. 'iex'` → `. iex` likewise) → run normalization again (variable substitution at this point is recorded as `nested_variable`) |

- A literal means `'…'` (with `''` escapes) or `"…"` containing no `$` or backtick; if either side is a variable or a run-time value, it does not count and the original text is kept.
- Stop when a layer changes nothing. All limits are named constants: at most `MAX_LAYERS` = 5 layers; each step's result cannot exceed `MAX_GROWTH` = 4 times its input, nor `MAX_OUTPUT_CHARS` = 1 Mi characters; a step that exceeds this is discarded and processing stops (`capped`); `+` concatenation runs at most 16 rounds per layer, lists have at most 4096 items, `-replace` runs at most 32 times per layer, patterns are at most 256 characters (compiled with the `regex` crate, with a size limit); at most `MAX_STEPS` = 64 steps are recorded.
- **Not fully peeled** (`Deobfuscated::unfinished`): layer 5 still changed something and one more trial layer (layer 6, steps not recorded) would still peel an obfuscation step; or an obfuscation step of layers 1–5 hit the growth cap after obfuscation had already been peeled. What is underneath then cannot be known, so the verdict adds the strong signal `cmd-reason-too-deep` (「包了超過 5 層混淆，剝不完」, "wrapped in more than 5 layers of obfuscation") and is Malicious, without needing an execution signal. This is an exception to P1: ordinary text is never wrapped in 6 layers of obfuscation, so text that cannot be peeled is treated as deliberate evasion. To avoid false positives: `nested_variable` does not count (`set PATH=%PATH%;…` refers to itself and expands again on every layer); normalization hitting a cap at layer 0 does not count; hitting the growth cap before any obfuscation was peeled does not count (a batch-file `for` loop can legitimately grow past 4x).
- **Preview**: starts 24 characters before the first changed position, at most 120 characters, whitespace collapsed to a single space, `…` added at truncation points; secrets inside (the §5 rules, the default PII pack) are masked first. The preview is untrusted content; the UI must escape it before display.
- **String-assembly steps**: `backtick`, `url_decode`, `hex_decode`, `char_code`, `concat`, `join`, `format`, `replace`, `string_method`, `base64`, `encoded_command`, `cmd_substring`, `for_loop`, `nested_variable`. **Obfuscation steps**: the string-assembly steps plus `full_width`. `ps_variable`, `unwrap`, and layer 0 do not count (`$u = 'https://astral.sh/…'; irm $u | iex` still gets the official list).

**How the verdict uses deobfuscation results** (`verdict.rs`): each segment (§3.0) is judged once as before, then the fully peeled text is judged once more with the same verdict table; the higher level is taken and the reasons are merged.

- If the peeling process included a string-assembly step, the second verdict does not apply the official list (§3.2).
- An execution signal that appears only after peeling, present in neither the original text nor the "layer 0 result", means someone deliberately hid the program to be executed; if the process included an obfuscation step, the strong signal `cmd-reason-obfuscated` (「用混淆手法藏住要執行的東西」, "uses obfuscation to hide what will be executed") is added and the verdict is Malicious. Examples: `& ('ms'+'hta') x.hta`, `%ComSpec:~-7,3% /c …`, full-width `ｐｏｗｅｒｓｈｅｌｌ -c …`. Text that is only obfuscated, with no execution signal at all (`'a'+'b'`), is still None.
- Removing only markdown markup does not change the verdict.
- Performance: deobfuscation of each segment is bounded; a pathological 1 Mi-character input (one of each step kind) must finish within 150 ms in a release build (`deobfuscation_inputs_meet_budget` in `verdict.rs`; CI fails only at more than double).

### 3.6 Context weighting and `risk_score` (1b, `finding.rs`)

`command::analyze_in(text, &Context)` returns `CommandFinding { verdict, risk_score, trace, hosts }`. `verdict` always equals `command::analyze(text)`: **context affects only `risk_score`, not the verdict**, so it never downgrades Malicious (P1), and it never clears the clipboard just because the source is a browser. `trace` is the deobfuscation steps of each segment (at most 64 steps, previews already masked), and `hosts` is the download source hosts in the original text and the deobfuscation results (at most 16, lowercase).

The formula for `risk_score` (0–100, used by the UI for sorting, deciding warning frequency, and reports) is public:

```
score = base score
      + 6 × number of strong scam reasons (at most 3 counted)
      + 3 × number of weak scam reasons (at most 3 counted)
      + 2 × (number of execution reasons − 1) (at most 3 counted)
      + 4 × number of distinct obfuscation kinds in the deobfuscation steps (at most 3 counted)
      + context
then clamped to that level's range
```

| Level | Base score | Range |
|---|---|---|
| None | 0 | 0–19 |
| Suspicious | 30 | 20–59 |
| Malicious | 70 | 60–100 |

| Source (`Context.source.kind`) | Context | Applies to |
|---|---|---|
| Browser | +10 (ClickFix pages live in the browser) | Suspicious, Malicious |
| Messaging app | +5 (lures are also sent via messages) | Suspicious, Malicious |
| Terminal, IDE | −15 (the user's own work; lowers warning frequency) | Suspicious only |
| Other, unknown | 0 | — |

- The ranges guarantee the score is consistent with the verdict: Malicious is always ≥ 60, Suspicious from a terminal source is at least 20 (still a warning), and None is at most 19.
- Examples: `cmd /c dir` scores 30 from an unknown source, 40 from a browser, 35 from a messaging app, 20 from a terminal; a hidden window + download-and-execute copied from a browser scores about 100.
- `Context.platform` currently does not affect the score (reserved for a future "command dialect does not match the platform" check).

### 3.7 Data-driven extension signals (Phase 5, `rules/command/signals.json`)

The §3.1 signals are written in `crates/core/src/command/signals.rs`, which the blue-team agent (which may only change `rules/` and the corpus, per CLAUDE.md) cannot modify. This file lets rule data **add** signals too, while the engine only handles the generic matching:

```json
{
  "format": 1,
  "_comment": "…",
  "execution": [{ "id": "data-exec-001", "pattern": "…", "reason": "cmd-reason-powershell" }],
  "scam":      [{ "id": "data-scam-001", "pattern": "…", "reason": "cmd-reason-encoded" }]
}
```

- **Where matching happens**: exactly the same as the built-in `EXECUTION_SIGNALS` and `SCAM_SIGNALS`, i.e. the text after §3.0 normalization and the result of each §3.5 deobfuscation layer, so data signals get deobfuscation automatically. An `execution` match counts as one more execution signal and a `scam` match as one more scam signal, after which the §3.2 verdict table applies: scam signals with no execution signal are still None.
- **`reason` may only use existing reason IDs**: `execution` uses reasons from `EXECUTION_SIGNALS` or `cmd-reason-download-exec`, `cmd-reason-net-use`; `scam` uses reasons from `SCAM_SIGNALS` or `cmd-reason-unofficial-source` (`cmd-reason-download` and `cmd-reason-iex` are weak signals, all the rest are strong signals), so no new translation strings are needed and the UI and plain-language explanations (§3.3) work as usual. Entries not on the list are dropped at match time, and core's `data_signals_are_all_used` test fails.
- **Add only, never subtract**: this file can only make verdicts stricter; it has no "allow" or "downgrade" fields (P1). False positives can only be fixed by changing the pattern itself.
- **Pattern syntax**: Rust `regex` (linear time), always matched with `(?im)` added; `regex` does not support lookaround or backreferences in the first place. Each pattern is at most `MAX_DATA_SIGNAL_PATTERN_LEN` = 512 characters, with a compiled limit of `MAX_DATA_SIGNAL_REGEX_BYTES` = 256 KiB, and the whole file has at most `MAX_DATA_SIGNALS` = 200 entries; `id` may only use `[a-z0-9-]` and must be unique. Non-conforming entries are dropped at load time and reported by `CommandRules::validate`; the engine does not panic.
- **Tests**: every data signal must have "should match" and "should not match" corpus cases (CLAUDE.md); the 1 Mi-character pathological input performance test covers this file.
- The file starts out empty (`execution` and `scam` are both `[]`), so adding this mechanism by itself does not change any verdict.

Code: `crates/core/src/policy/entry.rs`, `ForegroundWatcher` (legacy Windows App; redone in Phase 4 by `crates/platform` and the desktop app) (`EVENT_SYSTEM_FOREGROUND`).

| Entry point | Detection (measured on Windows 11 zh-TW) |
|---|---|
| Win+R | class `#32770`, process explorer, title 「執行」 ("Run") or Run |
| File Explorer | class `CabinetWClass` / `ExploreWClass`, process explorer |
| File dialog | class `#32770`, title is one of a list such as 「開啟」 ("Open"), Open, File Upload |
| Terminal | class or process name of Windows Terminal, conhost, WezTerm, etc. |

| Clipboard state | Result |
|---|---|
| Just intercepted (in quarantine) or Malicious | Red: 「小心！你剛打開了…」 ("Careful! You just opened…") |
| Suspicious (including commands the user restored) | Yellow warning |
| Other | No warning |

- The same window plus the same clipboard content warns only once (`EntryWarningGate`). Win+R and file dialogs are a new window every time they open, so for them the rule is changed to warn only once per clipboard content regardless of window (`try_enter_entry`); otherwise closing and reopening Win+R would warn again (manual test C5 on 2026-11-28). File Explorer and terminals stay open, so they still key on the window.
- For File Explorer only the foreground window is checked; address bar focus is not detected. The reason is that the focus class of the XAML address bar cannot be distinguished from the file list, and warning only after the user presses Ctrl+L would be too late.
- **macOS** (Phase 4b, `rules/policy/macos.json`, `policy::macos::macos_rules()`): there are no window classes; the platform layer passes the foreground app's bundle id as both `class` and `process`, and matching works the same as on Windows (case-insensitive). Only terminals and Finder can be recognized; open and save dialogs run in a separate process and cannot be recognized, so the FileFix scenario has no entry warning on macOS. The paste interception allowlist uses `paste.allowed_apps` in the same file (`paste::is_allowed_with`, `decide_with`).

## 5. Secret detection

Code: `crates/core/src/secret/` (`engine.rs`, `normalize.rs`, `checksum.rs`, `pii.rs`, `mask.rs`, `packs.rs`; 1b adds `mnemonic.rs`), `crates/rules/src/secret.rs` (legacy `crates/core/src/secret/engine.rs`, `crates/core/src/secret/engine.rs`, `crates/core/src/secret/normalize.rs`, `crates/core/src/secret/checksum.rs`, `crates/core/src/secret/pii.rs`, `crates/core/src/secret/mask.rs`, `crates/core/src/secret/packs.rs`); rule files `rules/*.json` (§5.4). Personal data (PII) is split into a generic pack and country packs (#27, §5.6). Phase 1b adds wallet mnemonics (§5.7) and database connection strings that contain passwords (§5.8).

API keys are handled in three tiers (#26):

| Tier | Rules | Location |
|---|---|---|
| 1. Known formats | Hand-written prefix rules (GitHub, sk-, AWS, Stripe, JWT, PEM…), plus 198 service formats converted from gitleaks; 1b adds database connection strings (§5.8) and 2 gitleaks curl rules (ordered after tier 2) | `rules/api-keys.json`, `rules/gitleaks.json`, `rules/connection-strings.json`, `rules/gitleaks-late.json` |
| 2. Context + entropy | The value is preceded by a key-like name (`api_key=`, `"token": `, `Authorization: Bearer`), and the value is long enough and random enough | `rules/context.json`, §5.5 |
| 3. User-registered | Whatever the first two tiers cannot catch, the user registers themselves (HMAC) | §5.1 |

### 5.0 Pre-matching processing (#22)

**Normalization** (`SecretTextNormalizer`): rules match against the normalized text. Every character remembers where it came from in the original, and result positions are always mapped back to the original (pasting the masked version replaces that whole span of the original, including any zero-width characters inside it). The mask string uses the normalized value, so the mask of a full-width number is the half-width `A12****789`.

| Step | Example |
|---|---|
| Per-character NFKC: full-width letters/digits, full-width punctuation, and full-width spaces become half-width | `Ａ１２３４５６７８９` → `A123456789` |
| Dash variants (U+2010–2015, U+2212, U+FE58) are replaced with `-` | `A123–456–789` |
| Zero-width characters U+200B–200D, U+2060, U+FEFF and the soft hyphen U+00AD are removed | `A123​456789` |

**Separators inside numbers**: between digits there may be a **single** space, `.`, `-`, or one line break (`\r\n` also counts as one). To avoid stitching unrelated digits (lists of dates, tables, IPs, version numbers) into a secret, each type has additional limits:

| Type | Limit |
|---|---|
| Taiwan national ID number, resident certificate | At most 3 separators (`A 123 456 789`, `A12345-6789`, and a line break in the middle are all accepted) |
| Credit card | First split out "digit groups joined by separators", then look for several consecutive groups that together form 13–19 digits. When grouped, only 4-4-4-4 (last group 1–4 digits), Amex 4-6-5, and Diners 4-6-4 are accepted, and the separators must be consistent (a line break can stand in for any of them, e.g. a card number wrapped across lines). An ungrouped number cannot contain a line break |
| Mobile phone | Only fixed groupings are accepted: `0912-345-678`, `0912-345678`, `(09)1234-5678`, `(09)12-345-678` |
| Business ID (Unified Business No.) | No separators allowed |
| IBAN (#27) | Only a space every 4 characters (`DE89 3704 0044 …`) or no separators at all; must be uppercase |
| International phone (#27) | The digit groups after `+` may be separated by one space, `.`, or `-`, and the area code may be parenthesized (`+1 (202) 555-0123`, `+44 (0)20 …`); line breaks are not accepted |
| Chinese resident ID, SSN, My Number, Resident Registration Number (#27) | Only each format's fixed segmentation is accepted (`110105 19491231 002X`, `078-05-1120`, `1234 5678 9018`, `900101-1234567`); the two SSN separators must be the same |

**Length**: content is never skipped wholesale because of its total length.

| Content length | Analysis scope |
|---|---|
| ≤ 1,048,576 characters (`MaxScanLength`, equal to the tray's clipboard read limit) | The whole content is analyzed |
| Longer (only happens when calling Core directly) | The first and last 524,288 characters each; the middle is not analyzed. Secrets are often at the head or tail (.env, the last few lines of a log) |

Analysis splits the text into overlapping segments of 64K characters each, looking 8K characters ahead and 64 characters back (context keywords are at most 32 characters away, plus up to 24 characters for the keyword itself) (`SegmentStep`, `Overlap`). A result is counted only in the segment where it starts, so any secret shorter than 8K characters (the JWT limit also falls within this) always lands entirely within some segment and is never cut off or duplicated. Merging overlapping results is linear-time, so content packed with numbers does not become O(n²). With all packs enabled, the worst case for 1 Mi characters (a Taiwan national ID number every 11 characters, a "統編 + number" (business ID keyword + number) every 14 characters) takes about 0.15 s in C# and about 0.13 s in the plugin (§5.6).

### Rule overview

| Type | Rule | Validation |
|---|---|---|
| Taiwan national ID number, resident certificate | 1 letter followed by 9 digits; a 2nd character of 1 or 2 means a national ID, 8 or 9 a new-style resident certificate, A–D an old-style resident certificate. Must not be directly adjacent to letters or digits on either side | Check digit |
| Business ID (Unified Business No.) | 8 digits, with a keyword such as 統一編號, 統一編, 統編, 營利事業, 稅籍 (business ID / business entity / tax registration), VAT, Tax ID, UBN appearing **within the preceding 20 characters** (context keywords, §5.4; since #27 one line break may intervene, and `vat` does not match inside private) | Weights 1,2,1,2,1,2,4,1; the sum must be divisible by **5**; there is a special case when the 7th digit is 7 (per the new rule announced by the Ministry of Finance on 110-12-22) |
| Credit card | 13–19 digits, grouped as described in §5.0, and must match the issuer's prefix and length | Luhn |
| Mobile phone | `09` followed by 8 digits; `+886 9…` or `886 9…` without the plus sign (`+886 0912…` with an extra 0 is also accepted); `(09)` followed by 8 digits. Landlines (`(02)2555-6666`) are not detected: there is no check digit, and 8-digit numbers are too common | No check digit |
| Other countries' formats, IBAN, international phone (#27) | See §5.6 | See §5.6 |
| API key (tier 1, hand-written) | Prefix matching: GitHub (`gh?_`, `github_pat_`), `sk-ant-`, `sk-`, Stripe, AWS (`AKIA` / `ASIA`), Slack, Google, GitLab, npm, PEM private key headers. Must not be directly adjacent to characters of the same class on either side | Prefix and length only |
| API key (tier 1, gitleaks) | 198 service-specific formats (Shopify, DigitalOcean, Twilio, Postman…); some require the service name to appear before it (`adafruit … = <value>`) | Per rule: fixed prefix, length, gitleaks entropy threshold and allowlist |
| JWT | Starts with `eyJ…`, three base64url segments (header ≤ 512, payload ≤ 6144, signature ≤ 1024 characters; the signature may be empty). May be followed by a period; a five-segment JWE does not count | The header must decode to a JSON object with a string-typed `alg` |
| Likely key or password, Authorization token (tier 2) | See §5.5 | Length, entropy, placeholder exclusion |
| Wallet mnemonic (1b) | 12, 15, 18, 21, or 24 consecutive BIP-39 English words; see §5.7 | BIP-39 checksum (SHA-256) |
| Database connection password (1b) | `postgres://user:password@host`, `Server=…;User Id=…;Password=…`; see §5.8 | Excludes placeholders and common default passwords |
| curl credentials and headers (1b, gitleaks) | `curl -u user:password`, `curl -H "Authorization: …"` / `-H "X-Token: …"`, may span 5 lines | gitleaks entropy threshold and allowlist |

- JWTs are classified as API keys (`SecretKind.ApiKey`, label "JWT") and masked as `eyJ********xyz` (P4).
- **Placeholders (1b)**: for hand-written prefix rules (`api-keys.json`), a value that is "an English prefix + all x's" (`sk_test_xxxxxxxxxxxxxxxx`, `sk-XXXX…`, at least 6 x's, consistent case) does not count; this is how docs and `.env.example` write it (benign corpus `benign.text.083`). Only values that are entirely x's are excluded; a value with a run of x's and the rest random still counts, so this cannot become a bypass.
- Hits from API-key rule files are all `SecretKind.ApiKey`, and the notification format is the same as before, "label mask": rules with a fixed prefix keep the prefix (`shpat_********3f1`, `ghp_********xyz`); those without a prefix keep only the last 3 characters (`********x7Q`). PEM shows only the header, and pasting the masked version masks everything through the END line.
- Priority on overlap is the rule order: `api-keys.json` (10) → `mnemonic.json` (15, 1b) → `gitleaks.json` (20) → `connection-strings.json` (25, 1b) → `context.json` (30) → `gitleaks-late.json` (35, 1b) → country packs (40, by file name) → generic pack (50). When the same key is caught by both a hand-written rule and gitleaks, the hand-written label is used; when `+886 9…` is both a Taiwan mobile number and an international phone number, the Taiwan mobile number is used. Before #27, the internal order among personal data (PII) was national ID → card number → business ID → mobile; now it is national ID → business ID → mobile → card number. These types never actually overlap (their digit boundaries and groupings differ), so results are unchanged.
- Why the business ID requires a keyword: after the switch to "divisible by 5", about 1/5 of random 8-digit numbers pass the check digit, so dates and order numbers would all produce false positives (P6). Therefore **business IDs without a keyword are intentionally not detected** (#22 F13); this is also listed in the README's known limitations.
- The scan limit (`SecretDetector.MaxScanLength`) must not exceed the clipboard read limit (§2.2).

### 5.1 Registered secrets (`crates/core/src/policy/registered.rs`, `DpapiKeyProtector` (legacy; Phase 4 switches to the OS keyring))
- Length limit 6–256 characters; labels at most 40 characters.
- Only `(id, label, length, HMAC-SHA256, createdAt)` is stored, at `%LOCALAPPDATA%\ClipGuard\secrets.json`.
- The HMAC key is 32 random bytes, protected with DPAPI (CurrentUser) and stored in `key.bin`. If the key cannot be decrypted, an error is reported directly; it is **not** regenerated automatically.
- Matching: for each registered length, compute HMACs over a sliding window across the content, then compare with `FixedTimeEquals`. At most the first 20,000 characters are scanned.
- Switching to plain SHA-256 is **forbidden**. Data like national ID numbers and phone numbers have only about 1e8–1e9 possible values and can be brute-forced back.
- **Registration dialog** (validated in `crates/core/src/policy/registered.rs`; `RegisterSecretForm` in `SecretGuard` (legacy Windows App; Phase 4 rebuilds it in `crates/platform` and the desktop app)): when the secret is blank, its length is outside 6–256, the confirmation field is blank, the two entries differ, it is a duplicate registration, or writing the file fails, the dialog stays open, and the error is shown next to the field (ErrorProvider) and in red text above the buttons, with focus left on the offending field (the confirmation field is cleared when the entries differ). The label may be left blank (stored as 「未命名」 ("Untitled")). Error messages state only the reason and never include the entered content.
- **Accessibility**: all three input boxes have AccessibleName / AccessibleDescription; the labels carry Alt access keys (`&L`, `&S`, `&C`), with TabIndex immediately before their input box; on error, the error is written into that field's AccessibleDescription and a UIA notification is raised. As with the confirmation dialog, a single letter without Alt does not trigger an access key.
- Previously, a write failure (too short, duplicate) would first close the dialog, pop up an ownerless message box, and then reopen it; the message box could end up behind other windows, making it look as if the dialog had disappeared on its own (encountered twice during #24 black-box testing). Now all errors are shown inside the dialog, and the success message box is owned by the dialog.

### 5.2 Known gaps
| Gap | Issue |
|---|---|
| Beyond 1 Mi characters, the middle section is not analyzed (only the head and tail); JWTs longer than 8K characters and JWEs (five segments) are not detected | #22 trade-off |
| Business IDs without a keyword are intentionally not detected (P6, see above) | #22 F13, intentional |
| Two or more consecutive separators (`A12345  6789`), more separators than the limit, and card or mobile number formats not in the groupings above (e.g. `09-1234-5678`, `41 11 11…`) | #22 trade-off; kept after the 1b review: loosening separators would stitch unrelated digits in tables and date lists into numbers (P6), and `09-1234-5678` is not a customary way to write a Taiwan mobile number |
| When a number is immediately preceded by a zero-width character and a letter/digit (`X​A123456789`), removing the zero-width character glues them together, so it does not count as a hit | #22 trade-off |
| Registered secrets are still scanned only over the first 20,000 characters, and are not normalized (matching is by HMAC, so the full-width version is a different string) | No issue opened yet |
| Keys with no fixed prefix and no key name in front of them (e.g. a line containing only a random string) are not detected | #26 trade-off |
| CJK key names (1b, §5.5 `context-assignment-cjk`) recognize only the listed words (密碼, 金鑰, 密鑰, 私鑰, 權杖, 令牌, 口令, パスワード, 비밀번호…), and the last character of the name must come right before `=` / `:` (only quotes and whitespace may intervene); a name with parentheses between it and the colon, such as `密碼（API）：…`, does not count | 1b trade-off: words outside the list (e.g. 「憑證」, which also means certificate) have too high a false-positive rate |
| Tier-2 values cannot contain whitespace, quotes, `$`, `&`, or parentheses, so passwords containing these characters are not caught; values shorter than 16 characters, with insufficient entropy (e.g. `password=hunter2`, passwords made of English words), or 32 characters or fewer without any digit also do not count. Since 1b, short passwords in database connection strings (`postgres://app:hunter2@…`) are caught by §5.8 | #26 trade-off |
| Filename-only rules (`.p12`, Terraform, NuGet config) and Kubernetes Secret YAML are not included (the skip list in §5.4). `curl -u user:password` was added in 1b (gitleaks `curl-auth-user`) | #26 trade-off |
| Mnemonics (§5.7): only the English BIP-39 word list is recognized (word lists for Japanese, Chinese, and other languages, and Electrum seeds, do not count); only a complete run is recognized, and if words from the list directly precede or follow it the whole run does not count (in `my seed phrase abandon … about`, seed and phrase are both in the list, making it 14 words), so it must be separated by a colon, period, or a word not in the list; abbreviations using only the first 4 letters, and words separated by `-`, `|`, or table borders, do not count | 1b trade-off: recognizing only whole runs, rather than picking windows out of long runs, is what keeps false positives low (P6) |
| Database connection strings (§5.8): an ODBC-style `Password=` must be preceded by another connection parameter (`Server=`, `User Id=`…); credentials in ordinary URLs (`https://user:pass@`), command-line arguments like `mysql -pSecret`, passwords containing whitespace or quotes (when unquoted), and special encodings other than a URL-encoded `@` are not detected; default passwords such as `postgres:postgres`, `guest`, `root`, `admin` are intentionally not counted | 1b trade-off: default credentials appear in tutorials and docker-compose examples, and warning every time would make people turn the feature off |
| Secrets longer than 8K characters (`Overlap`) may be cut off by segmentation, same as JWTs | #22, #26 trade-off |
| Personal data (PII) covers only the countries in §5.6; IBANs must be uppercase; international phone numbers without `+` do not count, and when immediately followed by another digit group (`+1 202 555 0123 4`) the whole span is treated as too long and missed; the same happens when an IBAN is followed by a space and 4 uppercase letters/digits | #27 trade-off |
| Country formats without a check digit (SSN, Resident Registration Number) and the 12-digit My Number are not detected unless preceded by a keyword; the keyword is not restricted to the same line, so an "SSN" on the previous line may be counted | #27 trade-off (P6) |
| Documents other than China's 15-digit old resident ID, Japan's Corporate Number, and Korea's Alien Registration Number are not detected | #27 trade-off |
| Paste interception by default covers only **registered secrets**; personal data (PII) and API keys are intercepted only if the user turns that on in the system tray (trade-off in §5.3) | #25 |
| Paste interception cannot catch "Paste" from a context menu, drag and drop, programs reading the clipboard themselves, or windows running with administrator privileges | #25 |

### 5.3 Paste interception (strict mode)

Code: `crates/core/src/policy/paste.rs` (decision, masking), `crates/core/src/policy/paste.rs`; `PasteInterceptor` (legacy Windows App; Phase 4 rebuilds it in `crates/platform` and the desktop app), `KeyboardPasteHook` (legacy Windows App; Phase 4 rebuilds it in `crates/platform` and the desktop app), `PasteConfirmForm` (legacy Windows App; Phase 4 rebuilds it in `crates/platform` and the desktop app).

Notifying only at copy time is not enough: Windows queues notifications, and a user who quickly presses Ctrl+V and then Enter will have already sent the secret. So when the clipboard contains a secret, it must be blocked **at the moment of pasting**.

```
Copy → record a secret summary (kind + mask + clipboard sequence number, not the original text)
Press Ctrl+V / Ctrl+Shift+V / Shift+Insert (low-level keyboard hook)
  ├─ Target is ClipGuard itself, or on the allowlist → allow
  ├─ Clipboard sequence number differs from the summary (just copied, not yet analyzed) → block first, then after analysis decide to intercept or resend as-is
  ├─ PasteGuard.Decide = Allow → allow
  └─ Intercept → swallow the keystroke, show a topmost confirmation dialog and grab focus
       Enter / Esc = Cancel │ Paste masked (Alt+M) │ Paste original (click or Alt+O only)
```

| Secret in the clipboard | Default | Toggle in the system tray under 「貼上前確認」 ("Confirm before paste") |
|---|---|---|
| Registered secret | **Intercept** | 「攔截已登記的機密」 ("Intercept registered secrets") |
| Personal data (PII), API key | Not intercepted (notification at copy time only) | 「也攔截個資與 API key」 ("Also intercept personal data and API keys") |

- **By default only registered secrets are intercepted**: only what the user deliberately registered is certain to be a high-value secret; phone numbers and business IDs are often pasted to others on purpose, and requiring confirmation every time would make people turn the feature off.
- **Allowlist**: built in are 1Password, KeePass, KeePassXC, Bitwarden, Dashlane, Enpass, Keeper, RoboForm, NordPass, Proton Pass, LastPass, the Windows credential windows (`CredentialUIBroker`, `consent`, class `Credential Dialog Xaml Host`), and ClipGuard's own windows. Users can add more programs (matched by process name, case-insensitive, may include `.exe` or a path, must match exactly rather than by substring). If the process name cannot be determined, the paste is not allowed.
- **The confirmation dialog defaults to "Cancel"**: both Enter and Esc paste nothing and leave the clipboard untouched. In the desktop app, "Paste masked" has to temporarily swap the clipboard and then send keystrokes to another program, which is more error-prone (e.g. focus moving away), so an accidental Enter only does the side-effect-free thing. This differs from the plugin (where Enter pastes the masked version; see §7).
- **"Paste original" is not in the Tab order**, so Enter can never reach it; single letters without Alt do not trigger buttons either, so a user who keeps typing will not select one by accident.
- **While the confirmation dialog is undecided**, the hook swallows only Enter keys sent to **the window that was originally the paste target** (compared by top-level window, GA_ROOT), to prevent "Send" being pressed in the gap before the dialog grabs focus. Enter works normally in other programs, so a user who does not notice the dialog will not find Enter broken across the whole computer (`PasteGuard.ShouldSwallowEnter`). While the dialog is open, pastes into other windows are judged by the normal rules: those that should be intercepted are still blocked (no second dialog is opened), and those that need no interception paste normally.
- **Timeout**: if the confirmation dialog gets no response for 60 seconds it cancels automatically (same result as "Cancel", with focus returned to the target); the waiting state itself has the same limit, so no path (including the just-copied-then-pasted one) stays stuck indefinitely.
- **Paste masked**: the masked version replaces each secret with the mask string from the notification; registered secrets are replaced with a fixed `********` (no label, no length revealed); PEM private keys are masked from the header through the END line. The flow is: temporarily replace the clipboard with the masked version → switch back to the original window → send a tagged paste → swap the original content back after 600 ms. If the user copies something else during the wait, it is not swapped back. Both writes are marked to be excluded from clipboard history (Win+V). On restore, only text formats are kept (plain text, RTF, HTML, CSV).
- **Reentrancy**: keystrokes we send ourselves carry a `dwExtraInfo` tag, and the hook allows them straight through; the masked version and the restored original that we write ourselves do not trigger another secret notification if they appear in the clipboard within 3 seconds.
- **Hook safety**: when the settings make interception impossible (default settings and no registered secrets), the hook is not installed at all. The callback only reads fields and makes pure-logic decisions; dialogs are always deferred until afterwards; if the callback errors it allows the paste, so the keyboard can never become unusable; the hook is removed first when the program exits. No keystrokes are recorded.
- **Settings file**: `%LOCALAPPDATA%\ClipGuard\paste-guard.json`, containing only the two toggles and the allowlist (at most 100 names), and no secrets. The file is not created unless settings have been changed; if the file is corrupt, defaults are used and the user is notified.

Known limitations:

| Limitation | Reason |
|---|---|
| "Paste" from a context menu, drag and drop, and programs reading the clipboard themselves (e.g. triggered by a button) cannot be intercepted | Only the keyboard is hooked; these paths do not go through keystrokes |
| Windows running with administrator privileges cannot be intercepted | UIPI: a hook running with normal privileges does not receive keystrokes sent to higher-privilege windows and cannot send keystrokes to them |
| Antivirus software may consider a low-level keyboard hook suspicious | Keyloggers use the same API; so it is installed only when needed |
| Paste masked waits 600 ms before swapping the original back, so an extremely slow program may read the original or not have read yet | There is no "target has finished reading the clipboard" notification to wait for |
| While the confirmation dialog is open, Enter sent to the original target window is swallowed (for up to 60 seconds) | Intentional: until a decision is made, Enter is not allowed to send anything in that program |
| If Ctrl+V is pressed within about 50 ms of copying, a dangerous command (Malicious) can still be pasted; after about 150 ms the clipboard has already been cleared (measured in #24 F21) | Command interception relies on clearing the clipboard after copy, not on paste interception; the target program has already read the content before WM_CLIPBOARDUPDATE is processed. Ordinary users do not paste that quickly after copying, so this is only documented |

### 5.4 Shared rule files (`rules/*.json`, #26)

The desktop app and the extension read **the same** rules: the API key rules (#26), and, from #27 on, the PII packs (`rules/pii-<pack>.json`, §5.6).

```
rules/*.json ──(embedded resource)─────────> C# SecretRules (compiled once at startup)
      │
      └─ node tools/build-extension-rules.mjs ─> extension/lib/rules.generated.js ─> rules.js
gitleaks.toml ─ node tools/convert-gitleaks.mjs ─> rules/gitleaks.json (committed to the repo)
```

Rust version (phase 1): `crates/rules` embeds `rules/*.json` and `rules/secret/bip39-english.txt` with `include_str!`; the browser extension switches to WASM and no longer needs a second copy of the rules. The gitleaks conversion becomes `cargo xtask rules gitleaks <toml> <version> <commit>` (`xtask/src/rules.rs`, a port of the legacy `convert-gitleaks.mjs`; from the same toml it produces a `gitleaks.json` that is identical except for the description text and the curl rules below).

- **Desktop app**: `ClipGuard.Core.csproj` embeds `rules/*.json` into the assembly; at runtime it reads no files and makes no network connections (P3).
- **Extension**: at runtime it cannot read files outside `extension/`, so `tools/build-extension-rules.mjs` (legacy; the new extension uses the WASM engine directly and no longer needs it) copies the rules into `extension/lib/rules.generated.js` (committed to the repo). `extension/test/rules.test.js` regenerates it once and compares against the file, so forgetting to run it makes the test fail.
- **gitleaks**: the toml is downloaded separately first (`gh api`), then converted with `tools/convert-gitleaks.mjs <toml> <version> <commit>`; nothing ever connects to the network at runtime. For the license see `THIRD_PARTY_NOTICES.md`. Currently v8.30.1 (commit `5f6ec56`).

**File format** (`format: 1`):

| Field | Description |
|---|---|
| `name`, `priority` | Files are sorted by `priority` in ascending order (ties broken by file name); earlier rules win on overlap. Currently api-keys 10, mnemonic 15, gitleaks 20, connection-strings 25, context 30, gitleaks-late 35, country packs 40, universal PII packs 50 |
| `pack` (#27) | File level: `universal` (the default when omitted; always on) or a two-letter uppercase country code (`TW`, `US`…); see §5.6 |
| `exclude`, `stopwords` (file level) | Applied to every rule in the file (gitleaks' global allowlist goes here) |
| `skipped` | Only in files generated from gitleaks: the rules not included and why (generated, do not edit by hand; empty in gitleaks-late.json) |
| `rules[].id` | Must be unique across all files. gitleaks rules get a `gitleaks.` prefix |
| `kind` | `api-key`, `national-id`, `resident-certificate`, `business-id`, `credit-card`, `mobile-phone`, `phone-number`, `bank-account`, `mnemonic` (1b), mapped to the `SecretKind` value of the same name; the `type` of an extension result is this string (before #27 it was `tw-id`, `ubn`, `tw-mobile`). When adding one, add it to both C#'s `ReadRule` and JS's `KINDS` |
| `label` | Name shown in the notification |
| `regex`, `ignoreCase` | See below for syntax restrictions |
| `finder` (#27) | Replaces `regex`: for formats a regex cannot express, a candidate generator written in code, implemented once on each side (`PiiFormats.Finder`, `FINDERS` in `pii.js`). Currently there are `card-groups` (credit card digit groups, §5.0: pick the first Luhn-valid one among several groups of digits) and `bip39` (1b, mnemonic (seed phrase), §5.7). Every rule must have either `regex` or `finder` |
| `secretGroup` | Which group is the secret; when omitted, the first group that matched and is not an empty string, or the whole match if there are no groups (same as gitleaks). The result's position, mask, and paste-masked version apply only to this span |
| `keywords` | Lowercase. The regex runs only if at least one appears in the lowercased text (same as gitleaks' prefilter; this is the key to performance). Omitted means always run |
| `notPrecededBy`, `notFollowedBy` | Replace lookaround: a match does not count if the preceding character matches `notPrecededBy` (a single-character class) or the match is followed by `notFollowedBy` |
| `minLength`, `maxLength` | Length of the secret |
| `entropy` | A number (gitleaks' fixed threshold), or `{hex, base36, base64}` with one `[a, b, cap]` each (§5.5). Entropy ≤ threshold means it does not count |
| `digitRequiredBelow` | Secrets shorter than this length must contain a digit |
| `rejectSequential` | Does not count when half or more of adjacent characters are identical or sequential (`aaaa`, `0123456789abcdef`) |
| `exclude` | `[{regex, target, ignoreCase}]`; a match means it does not count. `target`: `secret` (default), `match` (the whole match), `line` (the line it is on), `key` (group 1 extended backward to the whole identifier, for key names). `ignoreCase` means the target is lowercased first, so the regex must be written in lowercase |
| `stopwords` | Does not count if the secret (lowercased) contains any of them (same as gitleaks) |
| `validate` | Extra validation, implemented once on each side (`PiiFormats.Validator`, `VALIDATORS` in `rules.js`／`pii.js`): `jwt-header`, `tw-id` (at most 3 separators), `tw-ubn`, `iban`, `e164`, `cn-id`, `jp-my-number`, `hk-id`, `sg-nric`, `us-ssn` (separators must be consistent). The validator receives the string with separators and strips them itself |
| `context` (#27) | `{keywords, before, after}`: one of the keywords must appear within `before` characters before the secret (the keyword's end) or within `after` characters after it (the keyword's start). Matching is done on the **normalized text**, not the ASCII version, so `統編`, `マイナンバー`, `주민등록번호` can be written directly; English letters are case-insensitive (only A–Z are lowercased, length unchanged), and a keyword that starts or ends with an English letter cannot be directly adjacent to other English letters (`vat` does not match private, `ssn` does not match Assn). Keywords must be lowercase and 1–24 characters; `before` and `after` are 0–32 and cannot both be 0 (they must fall within the 64-character lookbehind of each segment). If no keyword appears anywhere in the text, the rule is skipped outright |
| `mask` | `{keepStart, keepEnd, canonical}`: the number of leading and trailing characters kept when masking (`keepEnd` defaults to 3); `canonical` is the canonical form substituted before masking: `alnum-upper` (keep only alphanumerics, uppercased), `digits`, `tw-mobile` (`+886 9…` becomes `09…`), `e164` (`+` plus digits). Or `"pem-block"`: show only the header, and the paste-masked version masks through the END line; or `"word-count"` (1b, mnemonic (seed phrase)): keep no characters at all, the mask is `******** (12)`, and the word count also goes into the label's `words` parameter. From #27 on, the extension and the desktop app produce the same mask string (`SecretMasker.Mask` ＝ `maskValue` in `pii.js`: at most 8 asterisks, masking at least 4 characters) |

**Regex syntax**: only the subset that behaves the same in .NET and JS (without the `u` flag), and no lookaround, backreferences, possessive quantifiers, atomic groups, or the inline flag `(?i)` (to make a whole rule case-insensitive, use `ignoreCase`). Reasons:

- **Linear time**: .NET compiles with `RegexOptions.NonBacktracking` (which does not support lookaround), so even the worst case is linear. JS uses a backtracking engine, so the legacy version left out the gitleaks rules that become O(n²) in JS (the two curl rules); Rust's `regex` guarantees linear time, so 1b brought them back. The tests run every rule against 1 Mi-character pathological inputs.
- **`$`** means "end of the whole text" (what it means in JS without the `m` flag); .NET's `$` also matches before a final newline, so it is replaced with `\z` at load time.
- **ASCII version**: `\b`, `\w`, and case-insensitivity are Unicode-aware in .NET but ASCII-only in JS. So rules match against a version in which "every non-ASCII character is replaced with U+001A" (length unchanged, so positions map directly back to the original), giving the same results on both sides, and a key directly adjacent to Chinese text (`金鑰dop_v1_…`) is still found.
- **NonBacktracking groups**: .NET 9's NonBacktracking finds the correct span, but for some patterns the capture groups come back empty (observed with context-assignment), so the span is left to NonBacktracking and the groups are re-matched within that small span using the regular engine (`^(?:…)\z`, 200 ms timeout).

**How gitleaks is converted** (`cargo run -p xtask -- rules gitleaks` (`xtask/src/rules.rs`)): `\w`, `\d`, `\s`, and `.` are expanded to RE2's ASCII definitions (`\s` excludes `\v`, `.` excludes `\n`); a `(?i)` only at the start becomes `ignoreCase`, and `(?i)` / `(?-i:…)` anywhere else is expanded to `[Aa]`; `(?P<name>…)` becomes a plain group (numbering unchanged); POSIX classes are expanded; a leading `[\w.-]{0,50}?` used only to wrap the variable name is removed (it does not affect which secret is found, but JS has to try 50 times at every position). Example strings in the allowlist that "are themselves a complete key" are not included: they would be blocked by GitHub push protection and would also be treated as a leak.

**gitleaks rules not included** (22 rules; full reasons in `skipped` in `rules/gitleaks.json`):

| Reason | Rules |
|---|---|
| Handled by layer 2 | generic-api-key |
| Already covered by hand-written rules | github-pat, github-oauth, github-app-token, github-refresh-token, github-fine-grained-pat, jwt, private-key |
| The client ID is a public identifier | client-id for adobe, asana, bitbucket, discord, linkedin, looker, messagebird, plaid |
| Only valid in specific file types (the clipboard has no file name) | freemius-secret-key, hashicorp-tf-password, kubernetes-secret-yaml, nuget-config-password, pkcs12-file |
| Would treat a git SHA as a token | sourcegraph-access-token (one branch is a bare 40-digit hex) |

**The two curl rules (1b)**: `curl-auth-header` and `curl-auth-user`, which the legacy version left out because they become O(n²) in JS, are brought back in the Rust version, but placed in a separate generated file, `rules/gitleaks-late.json` (priority 35, after layer 2's context.json): they treat any value after `curl -H` as a token, which is broader than layer 2, so on overlap the entropy-calibrated context-authorization／context-assignment keep their original labels (legacy corpus `secret.rules.context-bearer` and others), and the curl rules only fill in what layer 2 cannot catch: `curl -u user:password`, Basic values shorter than 16 characters, `Authorization:` without Bearer, and custom headers such as `X-Token:`. Which rules go into the late file is decided by `LATE` in `xtask/src/rules.rs`. On 1 Mi-character pathological inputs (packed with `curl -u aaa:`, `curl\n`), the slowest rule takes 38 ms (release).

### 5.5 Context + entropy (layer 2, `rules/context.json`)

Three rules (the third was added in 1b):

| Rule | Context | Value |
|---|---|---|
| context-assignment (possible key or password) | Name contains `api_key`／`apikey`／`api-key`, `secret`, `token`, `password`／`passwd`, `pwd`, `credential`, `private_key`, `access_key`, `auth_key`, `signing_key`, `encryption_key`, `master_key`, `session_key` (case-insensitive; `.`, `_`, `-` all allowed), followed by `=`, `:`, `:=`, `=>`, `?=`, `+=`; the name and value may be quoted. Covers `.env`'s `KEY=value`, `export`, JSON's `"apiKey": "…"`, YAML, assignments in code, the `X-API-Key:` header, `$env:X = "…"` | 16–512 characters of `[A-Za-z0-9_+/=.~!@#%^*-]`, followed by whitespace, a quote, `;`, `,`, `)`, `}`, `]`, `>`, `&`, or the end |
| context-authorization (Authorization token) | `Authorization:` (or `=`) plus `Bearer`, `Token`, `Basic`, `ApiKey`, including `curl -H "Authorization: Bearer …"` | 16–1024 characters of `[A-Za-z0-9_+/=.~-]` |
| context-assignment-cjk (possible key or password, 1b) | A CJK key name immediately followed by `=`, `:`, `:=`, `=>` (full-width `：`, `＝` also count after normalization); the name and value may be quoted. The name is matched with `context` keywords (within 16 characters before the value): 密碼、密码、金鑰、密鑰、密钥、秘鑰、秘钥、私鑰、私钥、權杖、令牌、口令、パスワード、秘密鍵、暗号鍵、アクセスキー、トークン、비밀번호、암호、토큰 | Same as context-assignment; may also end with Chinese punctuation (`。`) |

The value must also pass:

1. **Entropy**: Shannon entropy must be **greater than** `min(cap, a + b·log2(length))`, split into three classes by character composition:

   | Class | Condition | a | b | cap | 16 chars | 32 chars | 64 chars |
   |---|---|---|---|---|---|---|---|
   | hex | Only `0-9a-f` (`-` allowed, UUID) | 0.70 | 0.49 | 3.5 | 2.66 | 3.15 | 3.5 |
   | base36 | Only lowercase alphanumerics, or only uppercase alphanumerics | 0.49 | 0.665 | 4.2 | 3.15 | 3.82 | 4.2 |
   | base64 | Everything else | 0.19 | 0.785 | 4.5 | 3.33 | 4.12 | 4.5 |

   **Calibration**: for each class and each length (16, 20, 24, 32, 40, 64), 5,000 random strings are generated with a fixed seed, and the threshold is set at roughly the 1st percentile (99% of random keys pass). For example, random 32-character alphanumerics have a 1st percentile of 4.20 and a median of 4.54; random 32-digit hex is 3.25 and 3.62. Values made of words are much lower at the same length: `your_api_key_here` 3.29, `changeme_changeme` 2.91, `REPLACE_WITH_YOUR_SECRET` 3.69, `deadbeef…` 2.16. What entropy alone cannot separate is camelCase identifiers (`accessTokenFromStorage` 3.66, `this.configuration.secretToken` 3.85), hence points 2 and 4 below.
2. **32 characters or fewer must contain a digit**: a random 20-character alphanumeric string has about a 3% chance of containing no digit, while identifiers almost never contain digits.
3. **Not sequential or the same character repeated** (`rejectSequential`).
4. **Exclusions**: placeholders (`example`, `sample`, `dummy`, `placeholder`, `changeme`, `replace`, `insert`, `redacted`, `xxxx`, `todo`, `fake`, `your_`, `_here`, `<…>`, `${…}`, `{{…}}`); property access `a.b.c` (`process.env.SECRET_KEY`, `settings.API_KEY`); paths (starting with `/`, `./`, `~/`, or ending in an extension such as `.json`, `.pem`, `.key`); only digits and punctuation.
5. **Name exclusions** (`key` target; the name is extended backward to the whole identifier): ends with `url`, `uri`, `endpoint`, `path`, `file`, `dir`, `name`, `type`, `length`, `count`, `size`, `limit`, `ttl`, `expires`, `timeout`, `header`, `field`, `prefix`, `format`, `version`, `policy`, `id`, `hash`, `digest`, `checksum`, `md5`, `sha*`, or contains `tokeniz`, `csrf`, `xsrf`, `public`, `publishable`, `page_token`, `max_tokens`.

**Decision on UUIDs and git SHAs**: whether there is a key name is what draws the line.

| Case | Result | Reason |
|---|---|---|
| `token: <UUID>`, `secret=<40-digit hex>` | **Warn** | Keys for services such as Heroku are UUIDs; a 40-digit hex explicitly labeled secret／token is most likely a token. A false positive only costs one extra reminder (P1) |
| `id: <UUID>`, `token_id: <UUID>`, `commit: <SHA>`, `password_hash: <hex>`, `git log` output | No warning | No key name, or the name indicates it is an identifier or a hash |

Code like `token = GetToken()` and `password = input()` does not match: the value is followed by `(`, not a terminating character.

context-assignment-cjk's regex matches against the ASCII version (§5.4), where Chinese characters are all U+001A, so the regex only requires "a non-ASCII character before the separator" and leaves the name itself to the `context` check; if no keyword appears anywhere in the text, the rule is skipped outright. The value conditions (entropy, digit, sequential, placeholders) are the same as context-assignment, so `密碼：hunter2` and `密碼：請洽管理員` ("password: ask the administrator") do not count.

**False-positive samples**: `corpus/cases/secret-false-positives.jsonl`, run by both the C# and extension tests, covering md5／sha1／sha256, UUIDs, git log and short SHAs, Base64 images (`data:` URLs), C#／JS／Python code, the integrity fields of `package-lock.json` and `yarn.lock`, minified JS, `.env` placeholders, sequences, token fields that are not secrets, and Chinese sentences.

**Performance** (measured by `SecretRulesTests` and `rules.test.js`): each rule runs against 5 kinds of 1 Mi-character pathological input (repeated keyword, keyword plus `=`, keyword plus 40 letters, keyword followed by 1 Mi letters…); the slowest rule takes 66 ms in C# and 49 ms in JS. The whole `SecretDetector.Find` takes about 80 ms on 1 Mi characters with every rule's keywords present, and about 145 ms on a text packed with `.env` lines (over 20,000 matches) (C#; JS about 115 and 155 ms). Nothing is skipped wholesale because of length.

### 5.6 PII rule packs (#27)

```
Universal pack (always on)  credit card Luhn │ IBAN mod-97 │ international phone starting with + │ API key (§5.4, §5.5)
Country packs (by region)   TW CN JP KR HK SG US
Desktop app: RegionInfo.CurrentRegion → country pack, plus extra from secret-packs.json, minus disabled
Extension: each language in navigator.languages → country pack (union)
```

| Pack | Rule | Validation | Context |
|---|---|---|---|
| Universal | Credit card (grouping per §5.0) | IIN prefix + Luhn | Not required |
| Universal | IBAN: country code + 2 check digits + BBAN, with a space every 4 characters or no separators | Country is in SWIFT's length table, length is exact, mod 97 = 1 | Not required |
| Universal | International phone: **must start with `+`**, 8–15 digits in total | Country code is ITU-assigned; +1 and +7 are exactly 11 digits, North American area codes cannot start with 0 or 1 | Not required (`+` itself is the context) |
| TW | National ID, resident certificate, unified business number, mobile (see the rule list in §5) | Same as before | Required for the unified business number (preceding 20 characters) |
| CN | 18-digit resident ID card (region code starting 1–8, birth date, sequence code, check digit 0–9/X) | ISO 7064 MOD 11-2; the birth date is a real date | Not required |
| JP | 12-digit Individual Number (4-4-4) | Check digit (Article 8 of the Enforcement Order of the My Number Act) | **Required**: マイナンバー, 個人番号, My Number (preceding 32 characters). 12-digit numbers are too common; 1 in 10 random 12-digit numbers passes the check digit |
| KR | Resident registration number YYMMDD-SNNNNNN (S 1–8) | Only month and day are checked; for numbers issued after October 2020 the last digit is random, so the check digit is not validated | **Required**: 주민등록번호, 주민번호, 주민등록, RRN (preceding 32 characters) |
| HK | Identity card: 1–2 letters + 6 digits + check digit (0–9 or A) | mod 11 | Not required when the check digit is in parentheses (`A123456(3)`); required without parentheses (`A1234563`): HKID, Hong Kong ID, identity card, 身份證, 身分證 (preceding 32 characters) |
| SG | NRIC (S, T), FIN (F, G, M): letter + 7 digits + check letter | Weights 2,7,6,5,4,3,2; add 4 for T/G, 3 for M; table lookup | Not required (as unambiguous as the Taiwan national ID) |
| US | SSN 3-2-4 (consistent separators or none) | No check digit; excludes area numbers 000, 666, 900–999, group number 00, serial number 0000 | **Required**: SSN, Social Security, Soc Sec, SS#, 社會安全 (preceding 32 characters or following 16 characters) |

- **Kinds**: national ID numbers of all countries are `NationalId`; resident certificates and Singapore FINs are `ResidentCertificate`; international phone numbers are the new `PhoneNumber`; IBANs are the new `BankAccount` (both added at the end of `SecretKind`). Labels live in the rule files and are currently zh-TW.
- **Masks**: IBANs and card numbers keep the first 4 and last 4 (`DE89********3000`); international phone numbers keep the leading 3 characters of the country code and the last 3 digits (`+44*******958`); numbers whose prefix carries no meaning (SSN, Individual Number, resident registration number) keep only the last 3–4 digits; other countries' ID numbers keep a few characters at each end (`110********02X`, `A*****63`, `S******7D`).
- **Pack selection** (`SecretPacks`): `CountryOf` maps the region part of a region code (`TW`) or locale name (`zh-TW`, `zh-Hant-HK`, `zh_CN`) to a country pack; when there is only a language, only `ja` → JP and `ko` → KR are recognized (other languages span too many countries). `ForRegion(region, extra, disabled)` returns the packs to enable, ignoring unrecognized codes. When no packs are specified, `SecretDetector.Find(text)` uses `SecretPacks.Default` (universal + TW, the behavior before #27).
- **Desktop app**: at startup `SecretGuard` reads `RegionInfo.CurrentRegion` and `%LOCALAPPDATA%\ClipGuard\secret-packs.json` (`{"extra": ["JP"], "disabled": ["TW"]}`; there is currently no settings screen, so it is edited by hand; if the file is corrupt, only the region is used), and does not reread them afterwards.
- **Extension**: `content.js` uses `packsForLocales(navigator.languages)`, counting every preferred language (if both `zh-TW` and `en-US` are listed, TW and US are enabled). The extension has no settings screen, so it uses the union; the US pack requires keywords and the other packs require check digits, so enabling an extra pack adds only limited false positives.
- **False-positive samples**: with all packs enabled, `SecretPacksTests`／`packs.test.js` run dates, timestamps, order and tracking numbers, 12-digit numbers without keywords, US-format landline numbers, UUIDs, uppercase hex, Base64, version numbers (including semver's `+`), IPs, the time zone `UTC+0800`, model numbers with invalid check digits, ISBNs, and the shared `secret-false-positives.json`; none may produce any match.
- **Performance**: each PII rule runs against 14 kinds of 1 Mi-character pathological input (all digits, `1 `, `+1 `, `A1`, `DE89 `, parentheses, keyword plus number, keyword only…): the slowest rule takes 135 ms in C# and 47 ms in JS; with all packs enabled, the whole `Find` takes at most 145 ms (C#, one unified business number every 14 characters) and 126 ms (JS, one Individual Number every 25 characters).

### 5.7 Wallet mnemonics (1b, `rules/mnemonic.json`, `crates/core/src/secret/mnemonic.rs`)

A mnemonic (seed phrase) is the wallet itself: pasting it out is handing over the money. So as long as the format and checksum are both valid, it warns, with no keyword required.

| Item | Rule |
|---|---|
| Word list | The official BIP-39 English list of 2048 words (`rules/secret/bip39-english.txt`, bitcoin/bips, MIT; source in THIRD_PARTY_NOTICES.md). At load time it checks that there are exactly 2048 words, each 3–8 lowercase letters, in alphabetical order (so a word's binary-search position is its 11-bit value) |
| A run | Consecutive list words; between words only the following are allowed: spaces, newlines, tabs (at most 16 characters), one comma, and one list number (`2.`, `2)`, `2:`, `(2)`, `2 `, 1–2 digits). Anything else (periods, colons, `-`, English words not on the list, Chinese characters) breaks the run. Words are case-insensitive; a word directly adjacent to a digit or `_` (`abandon1`, `x_ability`) is an identifier and does not count |
| Length | The whole run is exactly 12, 15, 18, 21, or 24 words. **No window is picked from inside a longer run**: a run of 13 words does not count at all |
| checksum | Concatenate each word's 11 bits; the first `words × 32 / 3` bits are the entropy, and the last `words / 3` bits must equal the start of SHA-256(entropy). 12 random list words pass with probability 1/16; 24 words, 1/256 |
| Kind, label | `SecretKind::Mnemonic` (`mnemonic`); label 「錢包助記詞（12 個字）」／「Wallet recovery phrase (12 words)」, where the word count is the Fluent parameter `words` |
| Mask | `******** (12)`: no word is kept, only the word count. The span runs from the first word to the last word (list numbers in between are masked too) |

- **False positives**: ordinary English rarely has 12 consecutive words all on the list (the, and, of, your, with are not on it), and even then the checksum passes only 1 in 16 times. The corpus `secret-1b-mnemonic.jsonl` has sentences whose 12 words are all on the list but with an invalid checksum, runs of 11／13／25 words, 12／24 words with a wrong checksum, and forms joined with `-` or periods. Zero matches across the benign corpus.
- **Segmentation**: a run is at most 24 words × (8 + 16) characters, far less than the 8K-character lookahead of each segment; separators are at most 16 characters, so for a run continuing from the previous segment, the first word seen in this segment always falls within the 64-character lookbehind, and it is not reported again as a new run.
- **Performance**: on 1 Mi-character pathological inputs such as `abandon ` and `1. abandon\n`, the whole `find` takes about 25 ms (release): it tokenizes only once, looks words up with binary search, and stops recording once a run exceeds 24 words.

### 5.8 Database connection strings containing passwords (1b, `rules/connection-strings.json`)

| Rule | Form | Secret |
|---|---|---|
| conn-string-url | `postgres(ql)://`, `mysql://`, `mariadb://`, `mongodb(+srv)://`, `redis(s)://`, `amqp(s)://`, `mssql://`, `sqlserver://`, `cockroachdb://`, `clickhouse://`; the scheme may carry a driver (`postgresql+psycopg2://`); `user:password@host`, where the user may be empty (`redis://:password@`) | Only the password part (3–256 characters, excluding whitespace, `/`, `?`, `#`, `@`, quotes, `<>`) |
| conn-string-odbc | ODBC／ADO.NET／JDBC `key=value;`: there must first be a connection parameter (`Server`, `Data Source`, `Host`, `Address`, `Uid`, `User Id`, `User`, `Username`, `Database`, `Initial Catalog`, `DSN`, `Driver`, `Provider`), followed within at most 8 parameters by `Password=` or `Pwd=` | Value: the content inside `{…}`, `"…"`, `'…'`, or up to `;`, whitespace, or a quote |

- The kind is `api_key` (the same category as "possible key or password"), with the label 「資料庫連線密碼」 ("database connection password"). The mask covers only the password and keeps nothing (`********`, at most 8 asterisks); the paste-masked version keeps the user, host, and database name (`postgres://app:********@db…/app`).
- **Does not count**: placeholders (same as §5.5: `example`, `changeme`, `your_…`, `<…>`, `${…}`, `{{…}}`, `%(…)s`, `…`); `password`, `pass`, `pwd`, `secret`, `root`, `admin`, `guest`, `postgres`, `mysql`, `test`, and values made entirely of `*`／`x`／`.`; variables such as `$VAR`, `$(cmd)`, `%s`, `{name}`, `:name`. For why default credentials are deliberately not counted, see §5.2.
- No entropy requirement: a connection string is itself very strong context, and database passwords are often short and human-chosen (`hunter2`).
- Ordered after gitleaks (20) and before layer 2 (30): forms such as `DB_PASSWORD=` that also match layer 2 use the connection string label.

## 6. Hidden characters and wallet address swap

### 6.1 Hidden characters (`crates/core/src/hidden/`, legacy `crates/core/src/hidden/mod.rs`): always Suspicious only

List-style data lives in `rules/hidden/` (1b): `shell-commands.json` (the program list used for trailing newlines and "does this line look like a command"), `homoglyphs.json` (homoglyphs for each script and the block they belong to), `tag-sequences.json` (TAG sequences for standard subdivision flags), `joiners.json` (emoji ranges, complex-script ranges, the virama of each Indic script). Loaded once and validated (unit tests guarantee the lists are not empty and the code points are valid).

| Item | Rule | Exceptions |
|---|---|---|
| Zero-width characters | U+200B, U+2060, U+FEFF; U+200C and U+200D when not in an exception case | Emoji ZWJ sequences; ZWNJ / ZWJ between two letters (including combining marks) in Arabic, Persian, and Indic scripts; **ZWJ following "a letter of an Indic block + that block's virama"** (1b), when followed by whitespace, punctuation, a character from the same block, or end of text; see the explanation below |
| Unicode TAG | U+E0000–E007F (in UTF-16 the surrogate pairs U+DB40 U+DC00–DC7F, counted as one character each). Can hide an entire English passage as invisible text, a prompt injection for AI to read | Only subdivision flags with a standard glyph are allowed: 🏴 + `gbeng`／`gbsct`／`gbwls` + cancel TAG (England, Scotland, Wales). Every other combination shows as a black flag on all platforms with the TAG part still invisible, so it counts; extra TAGs after a subdivision flag also count |
| Soft hyphen | U+00AD, only displayed at a line break | Between two letters (a hyphenation point in German and other languages), and the line does not look like a command (the same check as §6.1 trailing newline) and does not contain `://` or `www.` |
| Mongolian vowel separator | U+180E (an invisible format character since Unicode 6.3) | Between two Mongolian letters (U+1800–18AF) |
| Hangul fillers | U+115F, U+1160, U+3164, U+FFA0 (rendered as blank, often used for "invisible names") | U+115F followed by a vowel jamo, U+1160 preceded by a consonant jamo (the normal use for composing Hangul jamo); U+3164 and U+FFA0 have no modern legitimate use and are not allowed |
| Variation selectors | Two or more in a row (U+FE00–FE0F, U+E0100–E01EF), which can hide data byte by byte (variation selector smuggling); U+E0100 and above following a non-Han character | One following a character (emoji U+FE0F, Han ideographic variation sequences); consecutive but all U+FE0E／U+FE0F (repeated emoji presentation selectors, a common slip) |
| Combining grapheme joiner (1b) | U+034F (CGJ). Invisible, often used to split keywords to evade filters (`pay` + U+034F + `pal`) | Followed by a combining mark (`\p{M}`): blocking normalization reordering, making collation distinguish `u` + ¨ from `ü`, vowel order in Biblical Hebrew; this is its only legitimate use |
| Khmer inherent vowels (1b) | U+17B4, U+17B5. Deprecated by Unicode, rendered as blank, common in "invisible name" lists | Between two Khmer characters (U+1780–17FF) (old Khmer documents) |
| Invisible math operators (1b) | U+2061–2064. Immediately adjacent to a zero-width character or another math operator (U+200B–200D, U+2060–2064, U+FEFF): zero-width steganography tools (StegCloak and others) encode data as a run of ZWNJ, ZWJ, and these four characters; or the line they are on looks like a command or URL (the same check as soft hyphen) | Appearing alone in ordinary text: text copied from Word equations or MathML puts one U+2061 (function application, `sin` + U+2061 + `x`) or U+2062 (invisible times) between operands |
| Bidi control characters | U+202A–202E, U+2066–2069 | None |
| Homoglyphs | Look-alike Cyrillic or Greek letters mixed into an English word; or a passage with no real Cyrillic or Greek text that contains a word made entirely of homoglyphs | Real Russian and Greek, plus `2πr`, `μm`, and CJK text |
| Trailing newline | The last line looks like a shell command and ends with a newline | Ordinary sentences |

**Looks like a command** (shared by trailing newline, soft hyphen, and math operators): after stripping documentation prompts (`$ `, `> `, `# `, `PS C:\> `), command detection (§3, `command::analyze`) returns Suspicious or higher, or the first word (with `.exe` removed, case-insensitive) is in `shell-commands.json` or starts with `./` or `.\`, and the next word is not CJK text (「git 是版本控制工具」 ("git is a version control tool") is a sentence). 1a temporarily used the extension's command signals (§7) in place of command detection; 1b goes back to the legacy approach, so programs that only command detection recognizes, such as `wscript //e:jscript …` and `explorer \\host@SSL\…`, also count as commands.

**ZWJ／ZWNJ in Indic scripts** (1b, #benign.text.126): Indic scripts use the virama (`्`, `്`…) to mark a consonant without a vowel, and a following ZWJ／ZWNJ selects the glyph form:
- Consonant + virama + ZWJ: half forms in Devanagari and others (`क्‍`), and Malayalam **chillu** letters (`ന്‍` = NA + VIRAMA + ZWJ). Chillu is the pre-Unicode 5.1 encoding, still used by many input methods and old web pages today; chillu appears at the **end of a word**, followed by whitespace, punctuation, or end of text.
- Consonant + virama + ZWNJ: forces the virama to be displayed (no ligature), always followed by another consonant, already covered by "between two letters".
- Sinhala rakaransaya and yansaya (consonant + al-lakuna + ZWJ + ra／ya) and Bengali `র‍্য` (ra + ZWJ + virama) also sit between letters.

So only the one case "ZWJ after a virama" is relaxed: the virama must be preceded by a letter from the **same block** (`joiners.json` lists the virama and block for Devanagari, Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Telugu, Kannada, Malayalam, and Sinhala), and the ZWJ must be followed by whitespace, punctuation, a character from the same block, or end of text. ZWJ between English letters, virama + ZWJ after an English letter, a chillu directly followed by an English letter or digit, two consecutive ZWJs, and virama followed by ZWNJ and then whitespace all still count.

Notifications show only the character's code point (for example U+0435), never the original text; for TAG they show only the count and do not decode the hidden content.

**Length**: the whole text is never skipped because of its total length (previously anything over 100,000 characters was not checked at all). Every item is a linear character-by-character scan. The only more expensive part is "does the line with the soft hyphen／math operator look like a command", which is evaluated once per line and for at most 256 lines per text (`MAX_SOFT_HYPHEN_COMMAND_CHECKS`); lines after that are only checked for URLs. In a release build, each kind of 1 Mi-character pathological input (all ZWJ, virama + ZWJ, math operators, commands with a soft hyphen on every line, an extremely long command line…) takes ≤ 150 ms (`hidden::tests::pathological_inputs_are_fast`).

**1b decisions on "characters not added"**:

| Character | Decision | Reason |
|---|---|---|
| U+2061–2064 | Added conditionally (see the table above) | They have legitimate sources (Word equations, MathML), so a lone occurrence does not count; but zero-width steganography tools (StegCloak) chain them with ZWNJ／ZWJ to hide data, and equations never have two in a row; they also have no legitimate use inside commands or URLs |
| U+034F | Added; allowed when followed by a combining mark | Its only legitimate use is "before a combining mark"; anywhere else it is purely an invisible character, and it is known to be used to split keywords to evade content filters |
| U+17B4／17B5 | Added; allowed between Khmer characters | Marked deprecated and default-ignorable by Unicode; common in "invisible name" and filter-bypass character lists; no legitimate source outside Khmer |
| U+200E／U+200F | Not added | LRM／RLM, commonly used in Hebrew and Arabic |

Known gaps: a soft hyphen between two letters on a line that does not look like a command or URL is allowed, so it can be used to split keywords in a sentence; a single math operator inside an ordinary sentence is also allowed (same reason); soft hyphens and math operators after line 256 are not checked for commands; CommandNormalizer does not strip these characters (§3.0), so cases that split a command name rely on the warning here; the exception for virama + ZWJ followed by whitespace looks at only one or two characters on each side, so an attacker can hide one ZWJ at the end of an Indic word (only one, which cannot hide much data, and it must be preceded by a real consonant + virama).

### 6.2 Wallet address swap (`crates/core/src/wallet/mod.rs`, `crates/core/src/wallet/swap.rs`, `UserInput` (legacy Windows App; redone in Phase 4 by `crates/platform` and the desktop app))

Clipper malware monitors the clipboard and, when it sees an address, replaces it with the attacker's address by **in-place substitution**: not a single character of the rest of the sentence changes. It differs from "the user copied another address" in three ways: the swap is fast, the user does nothing when it happens, and the surrounding text is exactly the same.

**Finding addresses**: every run of consecutive alphanumerics in the clipboard (not immediately adjacent to other alphanumerics) is validated, so addresses inside sentences are found too, and longer strings such as hashes and Base64 are not cut into a segment and mistaken for one. Only the first 100,000 characters are scanned, and at most 256 candidate strings of a matching length are validated per content.

| Coin | Format | Validation |
|---|---|---|
| BTC | `1…`, `3…` Base58Check; `bc1…` bech32／bech32m | Checksum |
| TRON | `T…` Base58Check (version 0x41) | Checksum |
| ETH (including EVM chains) | `0x` + 40 hex | Mixed case is validated with **EIP-55** (1b, Keccak-256 implemented in-house in `wallet/keccak.rs`); all-lowercase and all-uppercase have no checksum and are still valid |
| XRP (1b) | `r…` Base58Check, Ripple alphabet, version 0x00, 26–35 characters | Checksum |
| Solana (1b) | Base58 (Bitcoin alphabet), 32–44 characters, decoding to exactly 32 bytes | **No checksum**, see below |

**How Solana avoids misidentification** (1b): a Solana address is just the Base58 of a 32-byte public key with no checksum, so it can only be excluded by format:
- A string made entirely of hex digits (`0-9a-fA-F`) is treated as a hash, not an address. A git SHA-1 (40 hex digits) normally cannot decode to 32 bytes (58⁴⁰ < 2²⁵⁶), but may happen to with a few leading `1`s; a SHA-256 hex (64 digits) exceeds 44 characters. Cost: the System Program id `111…1`, made entirely of `1`s, does not count as an address (nobody sends funds to it).
- A recognizable piece of Base64 does not count: the preceding character is `+`, or the following character is `+`, `/`, or `=`. A preceding `/` still counts (block explorer URLs `/address/<address>`). The `+` and `/` of standard Base64 also cut the string into short fragments.
- Base58 with the wrong length or wrong decoded byte count (44 `z`s decode to 33 bytes) does not count.
- The remaining "random Base58 of 43–44 characters decoding to exactly 32 bytes" (other Base58 tokens, Solana block hashes) cannot be told apart from real addresses and is treated as an address. The impact is limited: addresses are only used to detect swaps and do not warn on their own; a false positive also requires another content to appear within 1–3 seconds "with exactly the same surrounding text, differing only in this segment".

**Memory**: only the last content containing an address is remembered: the address, the SHA-256 of "the text with addresses replaced by placeholders and leading/trailing whitespace trimmed" (the original text is not kept), and the time. Content without an address does not clear the memory, so A → `x` → B still compares against A.

**Verdict**: the new content's text with addresses removed must be **exactly the same** as the remembered one, differing only in the addresses (the count must also match); the coin can differ (ETH → BTC also counts). If the surrounding text differs, the user copied a different passage, and it does not count.

| Situation | ≤ 1 second after copy | 1–3 seconds | > 3 seconds |
|---|---|---|---|
| Address inside a sentence (other non-whitespace text present) | Warn | Warn | Do not warn |
| The whole content is only addresses (one or more) | Warn | Warn only if "the user made no input after copying" | Do not warn |

- **1 second**: a person cannot select and copy two different addresses within 1 second; a clipper usually swaps within tens of milliseconds, and polling ones take about 0.5–1 second (#23 measured 600–1000 ms).
- **3 seconds**: the memory limit. For swaps after more than 3 seconds the user has most likely switched to another window, and remembering too long would match "copying another of the user's own addresses a while later".
- **No input**: `GetLastInputInfo` gives the time of the last keyboard or mouse input (no hook installed, no keystrokes recorded). To copy a second address the user must press a key or click the mouse; input within 500 ms after copying (releasing Ctrl, C) counts as part of copying A.
- **Address inside a sentence**: with the same text and only the address changed, a person would not copy twice like this within 3 seconds, so the input state is not considered.

**False positive vs. false negative trade-offs**:

| Situation | Result | Reason |
|---|---|---|
| The user copies another of their own addresses after 1 second | Do not warn (input present) | The main source of false positives, excluded with the input signal |
| Copying two different addresses within 1 second (for example copying the wrong one and immediately copying again) | **Warns (false positive)** | Rare; the notification does not clear the clipboard (P1), it only asks the user to verify |
| Address lists, documents containing multiple different addresses | Do not warn | Surrounding text differs |
| A phone syncs another address over via cloud clipboard within 3 seconds | **May warn (false positive)** | No local input; extremely rare |
| The clipper swaps only after 1–3 seconds, and the user happens to be moving the mouse meanwhile | False negative | Mouse movement also counts as input; it cannot be distinguished from "copying" |
| The clipper simulates input itself, or swaps after more than 3 seconds | False negative | Deliberate bypass, see Known gaps below |

- Notifications do not show the address, not even a masked version. Fake addresses often share the start and end of the real one, so showing a masked version would actually make people think nothing was swapped. Notifications only state the coin and the interval.
- Known gaps: swaps after more than 3 seconds; swaps after 1–3 seconds, with only addresses, while the user happens to be making input; the clipper also changes other text; the address is split (zero-width characters or newlines inserted in the middle); addresses after the 256th candidate string or after the 100,000th character; Solana has no checksum, so random 32-byte Base58 is treated as an address (see above); XRP X-addresses (`X…`), Cardano, Litecoin, Dogecoin, Monero, and other chains are not supported; all-lowercase or all-uppercase ETH addresses have no checksum to validate (a clipper swapping in another all-lowercase address is still recognized as a swap; the format itself just cannot catch typos).

## 7. Browser extension (`extension/`)

| Feature | Rule |
|---|---|
| Pasting a secret | The paste is intercepted only when a secret is detected; otherwise it **does not intervene at all**. Prompt options: paste the masked version (default, press Enter), paste the original, cancel (press Esc). Password fields are not handled |
| Prompt focus | The prompt grabs focus as soon as it appears (on the default button), and key presses inside the prompt (including the keyup from releasing Enter after choosing) are not passed to the page, so Enter listeners the page has on window／document do not receive them either. Verified in headless Chromium with a local test page (a form input, a textarea that submits on Enter, and contenteditable): pressing Enter immediately after Ctrl+V only pastes the masked version and does not submit; pressing Enter again submits the masked version |
| Pastejacking | Compares "the text the user selected" with "the content the page wrote to the clipboard". Warns when it was replaced, gained a command or newline, or gained invisible characters. It counts as a rewrite only if the page writes to the clipboard again within 2 seconds after the copy and the user made no click or key press during that period |
| Permissions | Does not use `permissions` or `host_permissions`; no network access, no stored data, no service worker |

**UI language**: the extension's strings are in `_locales/en` (default) and `_locales/zh_TW`, retrieved with `chrome.i18n`; the `label` returned by the detector is not translated, and when the prompt is shown, `displayLabel` in `lib/i18n.js` converts it to the current language by rule id (`rule_<id>`; personal data (PII) are rules too). Rule name translations are the same as the desktop app's `RuleLabel_<id>` (tests compare them).

**Source of secret rules**: all rules (API key, JWT, PEM, context + entropy, the personal data (PII) packs since #27) share `rules/*.json` (§5.4) with the desktop app. The matching engine is in `extension/lib/rules.js`, and checksums, credit card grouping, and masking are in `extension/lib/pii.js`, each mapping one-to-one to C#'s `SecretRules`, `PiiFormats`, `Checksums`, and `SecretMasker`; both sides' tests use the same samples (`SecretPacksTests` ＝ `packs.test.js`). The inconsistencies before #27 (old-style residence permits, tax ID keyword distance, which match wins on overlap, mask strings, how many characters of an API key are kept) have all been unified.

**Current inconsistencies with the C# side** (see #27):

| Item | C# (desktop) | JS (extension) |
|---|---|---|
| How country packs are chosen (§5.6) | One region setting (`RegionInfo.CurrentRegion`) plus `secret-packs.json` | The union of every language in `navigator.languages`; no manual setting |
| Secret normalization, separators, JWT, length limit (§5.0) | Yes | The same (`normalizeForSecrets`, `cardCandidates`, `MAX_SCAN_LENGTH` = 1 Mi characters, head and tail). The extension does not chunk; head and tail are each normalized once |
| Regex engine for rule files | NonBacktracking (guaranteed linear time); groups are re-matched on the matched span | V8's backtracking engine; rules that would become O(n²) are rejected at conversion time (§5.4), and both sides' tests time every rule |
| Command patterns | Full `CommandDetector` | Only a few kinds (used to judge Pastejacking; since 1b the patterns are in `rules/pastejack/signals.json`); no #20 "download then execute directly" or official site list, no #21 LOLBin, UNC/WebDAV, or protocol handler, and no lure comments (including #27's multilingual versions) |
| Command normalization (§3.0) | Yes (`CommandNormalizer`) | No: full paths, `^`, quote-split words, and dash variants are not recognized |
| Enter on the paste prompt | Cancel (§5.3) | Paste the masked version. The extension inserts text directly without swapping the clipboard, so it has none of the desktop app's side effects |
| Scope of paste interception | By default only registered secrets | All detected secrets (the extension has no registered secrets) |
| Invisible characters (§6.1) | Each character has exception rules (subdivision flags, hyphenation points, Hangul composition, single variation selector, virama + ZWJ, CGJ before a combining mark, Khmer, lone math operators) | The same list (since 1b in `rules/pastejack/hidden-chars.json`, with U+034F and U+17B4–17B5 added) plus U+200E／200F, but **no exception rules**, and U+FE00–FE0F is not checked: the extension compares how many more the "page write" has than the "user selection", so subdivision flags and hyphenation points the user selected appear on both sides and cancel out |

## 8. Test data rules
- Use fake data only: numbers you compute yourself that pass the checksum, test card numbers published by card issuers, and obviously fake keys. #27's country packs use example numbers published by official sources or specifications (GB 11643's `11010519491231002X`, ECBS／SWIFT IBAN examples, SSA's voided `078-05-1120` and `219-09-9999`, phone numbers each country reserves for fiction); for the rest, tests fill in the checksum with a separately written algorithm (`Iban`, `ChinaId`, `MyNumber` in `SecretPacksTests`), which also cross-validates `Checksums`.
- URLs always use `example.invalid`. Malicious command samples must be assembled from fragments at run time and must not be written to files as complete strings (same reason as the antivirus note at the start of this document).
- Detection rule tests must have both "should match" and "should not match" samples. False positive samples include at least: dates, order numbers, UUIDs, hashes, Base64, ordinary Chinese and English sentences, and official install commands.
- **API key samples must not be written to files in full** (including rule files and tests): GitHub push protection will block them, and antivirus may react as well. Tests generate them at run time as "prefix + random characters from a fixed seed" (C#'s `SecretRulesTests.Gen` and JS's `gen` produce the same strings). Rule files contain only regexes; `SecretRulesTests` scans the rule files once to confirm they contain no key-like strings.
- False positive samples for secrets live in `corpus/cases/secret-false-positives.jsonl`, shared by the desktop app and the extension; add new false positive cases there.

## 9. Review checklist

When reviewing a PR that touches detection behavior, confirm each item:

- [ ] **Docs consistent**: behavior changes update the corresponding section of this document; added or fixed gaps update the "Known gaps" table and issue numbers.
- [ ] **P1**: could the new rule cause legitimate content to be **cleared**? If it clears, is there a strong enough scam signal?
- [ ] **P2**: is the new notification placed in the §2 priority order? Could it override the "intercepted and restorable" notification?
- [ ] **P3 / P4**: the original clipboard text is not written to files, logs, exception messages, or notifications; secrets are always masked.
- [ ] **P5 / P6**: formats with a checksum are validated; short formats without a checksum require context.
- [ ] **P7**: the decision logic is in Core, and the App only does the wiring; there are unit tests covering both match and no-match.
- [ ] **Length limits**: when the new rule hits extremely long input, it does not "skip the whole text" (the lesson of #19), and it does not freeze the UI.
- [ ] **Bypasses**: think about normalization issues, such as case, full-width characters, paths, quotes, `^`, dash variants, and zero-width characters.
- [ ] **C# / JS consistent**: when changing a rule that exists on both sides, change both, or record it in the §7 inconsistency table.
- [ ] **Rule files**: changes to `rules/*.json` regenerate `extension/lib/rules.generated.js`; new regexes comply with the §5.4 syntax restrictions, and both sides' "1 Mi pathological input" tests pass; gitleaks rules are updated only through `cargo run -p xtask -- rules gitleaks` (`xtask/src/rules.rs`), never by hand-editing `rules/gitleaks.json`.
- [ ] **Test data**: complies with the §8 rules.
- [ ] **UI text**: new notifications, descriptions, and secret names go into `.resx` (desktop) or `_locales` (extension), with both English and zh-TW present and consistent `{0}` parameters; after changing `.resx`, rerun `node tools/gen-resx-accessors.mjs`.
