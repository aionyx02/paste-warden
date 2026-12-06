# macOS 簽章：固定的自簽憑證（2026-12-06）

規格見 `docs/plan/phase-4.md` §4.9.1。這份記錄怎麼產生、存放、使用、驗證和更換憑證。

## 為什麼

macOS 的「輔助使用」等權限（TCC）認的是程式的 **designated requirement**（DR），不是檔名。

| 簽章 | DR | 更新後 |
|---|---|---|
| ad-hoc（`signingIdentity: "-"`） | `cdhash H"…"`（程式內容的雜湊） | 每次建置都不同，授權失效，使用者要在「輔助使用」按「−」再按「+」 |
| 固定的自簽憑證 | `identifier "org.pastewarden.app" and certificate root = H"…"` | bundle ID 和憑證不變就相同，授權保留 |

自簽憑證不需要 Apple 開發者帳號，但沒有公證，所以 Gatekeeper 的「仍要打開」步驟不變。

## 目前的憑證

| 項目 | 值 |
|---|---|
| CN | `PasteWarden Self-Signed Code Signing`（O = PasteWarden） |
| 演算法 | RSA 3072，EKU 只有 codeSigning |
| SHA-1 指紋 | `A4:09:80:1A:66:EE:A2:F7:43:3E:BC:E3:0D:7F:F7:0D:E6:A2:1E:9C` |
| 有效期限 | 到 2036-12-02 |
| GitHub secrets | `MACOS_SIGNING_P12`（base64 PKCS#12）、`MACOS_SIGNING_PASSWORD` |
| 私鑰備份 | 維護者自己保管（建議放密碼管理器）。**不要放進 repo** |

## 產生憑證

在 Mac 上做。設定檔是 `docs/ops/macos-signing-cert.cnf`（沒有機密，進版控）。**CN 不能改**：CI 用這個名稱在 keychain 找簽章身分。

```sh
# 在 repo 根目錄執行；私鑰產生在暫存資料夾，不要落在 repo 裡
CNF=$PWD/docs/ops/macos-signing-cert.cnf
cd "$(mktemp -d)"
openssl req -x509 -newkey rsa:3072 -nodes -keyout key.pem -out cert.pem -days 3650 -config "$CNF"
PW=$(openssl rand -hex 24); printf %s "$PW" > p12pass
# -legacy：OpenSSL 3 預設的加密格式 macOS 的 security import 讀不了
openssl pkcs12 -export -legacy -inkey key.pem -in cert.pem \
  -name "PasteWarden Self-Signed Code Signing" -out cert.p12 -passout pass:$PW
```

先用暫時的 keychain 試簽，不動到登入 keychain：

```sh
KC=$PWD/test.keychain-db; KP=$(openssl rand -hex 16)
security create-keychain -p $KP $KC
security unlock-keychain -p $KP $KC
security import cert.p12 -k $KC -P "$PW" -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple: -s -k $KP $KC
cp -R /Applications/PasteWarden.app Test.app
codesign --force --deep -s "PasteWarden Self-Signed Code Signing" --keychain $KC --options runtime Test.app
codesign -d -r- Test.app            # 要看到 certificate root = H"…"
codesign --verify --strict Test.app
security delete-keychain $KC
```

## 存進 GitHub

需要 repo 的寫入權限：

```sh
base64 -i cert.p12 | tr -d '\n' | gh secret set MACOS_SIGNING_P12
gh secret set MACOS_SIGNING_PASSWORD < p12pass
```

secret 存進去就讀不回來，所以 `cert.p12` 和密碼要另外備份。備份好之後刪掉 `key.pem` 和其他暫存檔（p12 裡已經有私鑰）。

## CI 怎麼使用

`.github/scripts/macos-signing.sh`（在 `cargo tauri build` 之前）：

1. 從 secret 解出 p12 到 `$RUNNER_TEMP`，結束時刪除。
2. 建一個隨機密碼的暫時 keychain，匯入憑證，私鑰只給 `codesign` 用（`-T`、`set-key-partition-list`，不跳視窗）。
3. 把這個 keychain 加進搜尋清單（codesign 從這裡找身分）。
4. 把 `APPLE_SIGNING_IDENTITY` 寫進 `$GITHUB_ENV`。Tauri CLI 會用它覆蓋 `tauri.conf.json` 的 `"signingIdentity": "-"`。
5. 沒有 secret：`desktop.yml` 退回 ad-hoc 並警告；`release.yml`（`REQUIRED=1`）直接失敗。

不用 Tauri 內建的 `APPLE_CERTIFICATE`：它只找 `Developer ID Application:` 這類 Apple 憑證名稱，找不到自簽憑證。

`.github/scripts/macos-check-signature.sh`（建置之後）：`codesign --verify --deep --strict` 通過、DR 有 `certificate root`、`Contents/MacOS/` 每個執行檔（主程式、`paste-warden-nmh`、`paste-warden`）都由這張憑證簽章。

## 鑰匙圈仍會每個版本問一次

固定憑證只解決了「輔助使用」。登記機密的金鑰存在鑰匙圈，項目的「允許的程式」記的是憑證 requirement（換版仍符合），但 `partition_id` 只能記 `cdhash:…`：自簽憑證沒有 Team ID。所以有登記機密的使用者每次更新後，macOS 會問一次能不能讀取。程式的處理（沒登記不碰鑰匙圈、先安靜讀取、需要時先顯示說明卡）見 `docs/plan/phase-4.md` §4.9.1「鑰匙圈：先說明，再讓 macOS 詢問」。要完全不問，只能改用 Apple Developer ID。

查看某個項目的分區（只看屬性，不會印出密碼）：

```sh
security dump-keychain -a ~/Library/Keychains/login.keychain-db | grep -A40 '"svce"<blob>="PasteWarden"' | grep -A2 partition_id
```

## 使用者端確認

```sh
codesign -d -r- /Applications/PasteWarden.app
```

看到 `certificate root = H"a409801a…"` 是新簽章；看到 `cdhash` 是舊的 ad-hoc 版。從 ad-hoc 版換到第一個自簽版時，「輔助使用」要「−」再「+」一次，之後的更新不用。

## 更換憑證

**換憑證會讓所有使用者再失效一次**，所以只在這些情況換：

- 私鑰遺失或外洩。外洩的風險是別人能簽出被 macOS 當成 PasteWarden 的程式並繼承它的「輔助使用」權限，要立刻換。
- 2036-12-02 到期前。
- 改用 Apple Developer ID（`Developer ID Application:` 加公證，Gatekeeper 不再擋）。

步驟：照上面重新產生、更新兩個 secrets、更新本文件的指紋和期限，並在發行說明告訴 macOS 使用者這一版要重新授權（「−」再「+」）。
