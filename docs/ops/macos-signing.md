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

在 Mac 上做。`cert.cnf`：

```ini
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = PasteWarden Self-Signed Code Signing
O = PasteWarden
[ext]
basicConstraints = critical,CA:false
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,codeSigning
subjectKeyIdentifier = hash
```

```sh
openssl req -x509 -newkey rsa:3072 -nodes -keyout key.pem -out cert.pem -days 3650 -config cert.cnf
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
