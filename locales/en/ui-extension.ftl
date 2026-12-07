# Browser extension and userscript (apps/extension, apps/userscript). Ids use the `ui-ext-`
# prefix. The content-script strings (notice, toast) are single-line with plain variables.

## Written to the clipboard instead of a blocked command (must stay harmless when pasted)
ui-ext-clipboard-notice = [PasteWarden] Blocked: this website tried to put a command on your clipboard. Never paste commands from a website into the Run dialog, a terminal or PowerShell.

## Non-blocking notice on the page
ui-ext-toast-warn-title = Check before you paste
ui-ext-toast-warn-body = This site put something on your clipboard that looks risky.
ui-ext-toast-pastejack-title = This site changed what you copied
ui-ext-toast-pastejack-body = What is on your clipboard is not what you selected.
ui-ext-toast-dismiss = Dismiss
ui-ext-toast-brand = PasteWarden

## Userscript manager menu (Violentmonkey, Tampermonkey: pages can't cover or click it)
ui-ext-menu-release-at = Release what was blocked at { $time }
ui-ext-menu-release = Release what was just blocked
ui-ext-release-done-title = Released
ui-ext-release-done-body = What was just blocked is now on your clipboard. Check it again before you paste it into a terminal or the Run dialog.
ui-ext-release-failed-title = Couldn't release it
ui-ext-release-failed-body = The browser didn't let PasteWarden write to the clipboard. Use "I'm sure it's safe, allow once" in the dialog instead: press Tab to reach the button, then Space.
ui-ext-release-none-title = Nothing to release
ui-ext-release-none-body = Only something blocked in the last minute, and shown in the dialog, can be released.

## Popup
ui-ext-popup-status-on = Protecting this page
ui-ext-popup-status-off = Protection is off
ui-ext-popup-status-paused = Paused on { $host }
ui-ext-popup-status-unavailable = PasteWarden can't run on this page. Browser pages and extension stores are off-limits to extensions. If this tab was open before PasteWarden was installed or reloaded, refresh the page.
ui-ext-popup-page-stats = This page: { $blocked } blocked, { $warned } warnings
ui-ext-popup-engine = Engine: { $backend }
ui-ext-popup-toggle-enabled = Protection
ui-ext-popup-toggle-site = Pause on this site
ui-ext-popup-recent = Recent blocks
ui-ext-popup-recent-empty = Nothing blocked yet.
ui-ext-popup-recent-note = Only the site, time, kind and masked values are kept, never what you copied.
ui-ext-popup-clear = Clear
ui-ext-popup-settings = Settings
ui-ext-kind-command = Command blocked
ui-ext-kind-warning = Warning
ui-ext-kind-pastejack = Pastejacking
ui-ext-kind-secret = Secret paste

## Options page
ui-ext-options-title = PasteWarden settings
ui-ext-options-privacy = Everything runs in your browser. Nothing you copy or paste is sent anywhere.
ui-ext-options-protection = Protection
ui-ext-opt-enabled = Protection on
ui-ext-opt-enabled-desc = Turns every check below on or off.
ui-ext-opt-guard-writes = Block commands websites put on your clipboard
ui-ext-opt-guard-writes-desc = Fake "verify you are human" pages copy a command for you to paste into Run or a terminal. PasteWarden swaps it for a harmless notice.
ui-ext-opt-guard-paste = Confirm before pasting secrets
ui-ext-opt-guard-paste-desc = When you paste an ID number, card number or API key into a page, choose between the masked version and the original. Password fields are never touched.
ui-ext-opt-pastejack = Detect pastejacking
ui-ext-opt-pastejack-desc = Warns when a page changes or adds to the text you copy.
ui-ext-options-strictness = Strictness
ui-ext-opt-block-malicious = Block malicious commands
ui-ext-opt-block-malicious-desc = Off: only warn, and let the command through.
ui-ext-opt-warn-suspicious = Warn about suspicious commands
ui-ext-opt-warn-suspicious-desc = Commands that aren't clearly malicious but deserve a second look.
ui-ext-opt-detect-secrets = Detect secrets and personal data
ui-ext-opt-detect-secrets-desc = ID numbers, card numbers, API keys, private keys, recovery phrases.
ui-ext-opt-detect-hidden = Detect hidden characters
ui-ext-opt-detect-hidden-desc = Zero-width and text-direction characters that hide what text really says.
ui-ext-options-packs = Personal data packs
ui-ext-options-packs-desc = Which countries' ID and phone number formats to look for. Credit cards, IBAN, international phone numbers and API keys are always checked.
ui-ext-opt-packs-auto = Follow my browser languages
ui-ext-pack-universal = Universal
ui-ext-pack-tw = Taiwan
ui-ext-pack-cn = China
ui-ext-pack-jp = Japan
ui-ext-pack-kr = Korea
ui-ext-pack-hk = Hong Kong
ui-ext-pack-sg = Singapore
ui-ext-pack-us = United States
ui-ext-options-appearance = Language and appearance
ui-ext-options-appearance-desc = Warnings shown inside web pages follow your system's light or dark mode, not the page's.
ui-ext-options-allowlist = Allowed sites
ui-ext-options-allowlist-desc = PasteWarden does nothing on these sites, including their subdomains. Use it for internal tools you trust.
ui-ext-allowlist-label = Hostname
ui-ext-allowlist-placeholder = intranet.example.com
ui-ext-allowlist-add = Add
ui-ext-allowlist-remove = Remove { $host }
ui-ext-allowlist-empty = No sites yet.
ui-ext-allowlist-invalid = Enter a hostname such as intranet.example.com.

## Options page: desktop app link (Native Messaging)
ui-ext-options-desktop = Desktop app
ui-ext-options-desktop-desc = If you also installed the PasteWarden desktop app, the extension finds it and links up on its own. Once linked, the desktop app shows the warnings, so you get one warning per event; the extension only tells it the rule, the site's host name and what was done, never what you copied. Without the desktop app, the extension still works fully.
ui-ext-opt-link-desktop = Link the desktop app automatically
ui-ext-opt-link-desktop-desc = When the desktop app is installed, link up and let it show the warnings. Blocked content is still offered in the page, and "allow once" tells the desktop app not to block it again. Turn this off to show every warning in the page.
ui-ext-desktop-check = Check again
ui-ext-desktop-state-off = Linking is off; warnings show in the page.
ui-ext-desktop-state-absent = Desktop app not found. The extension keeps protecting you on its own and checks again later.
ui-ext-desktop-state-not-running = The desktop app is installed but not running.
ui-ext-desktop-state-incompatible = The desktop app and this extension use different versions. Update both; until then the extension works on its own.
ui-ext-desktop-state-running = Linked to the desktop app; it shows the warnings.

## Diagnostics and bug reports (docs/spec/diagnostics.md)

ui-ext-diag-title = Diagnostics and bug reports
ui-ext-diag-desc = When something goes wrong, export the diagnostics and attach them to your report so we can find the cause. They contain only the version, your settings and codes of recent events (such as blocks, allows and errors): never what you copied or pasted, and no full URLs. The log stays in your browser and is cleared when it closes. Read it before you send it.
ui-ext-diag-export = Export diagnostics
ui-ext-diag-preview = Diagnostics (read before sending)
ui-ext-diag-copy = Copy
ui-ext-diag-download = Download
ui-ext-diag-clear = Clear log
ui-ext-diag-report = Report a problem on GitHub
ui-ext-diag-copied = Copied. Paste it into the "Diagnostics" field of the GitHub report form.
ui-ext-diag-copy-failed = Couldn't copy. Use Download, or select all in the box above and copy it yourself.
ui-ext-diag-cleared = Diagnostics log cleared.

## Update reminder and About (docs/spec/update-check.md): shown only in the popup and settings, never popped up
ui-ext-update-available = New version v{ $version }
ui-ext-update-download = Download
ui-ext-update-steps = How to update
ui-ext-update-notes = Release notes
ui-ext-options-about = About
ui-ext-about-name = PasteWarden
ui-ext-about-version = Version { $version }
ui-ext-about-desc = Treats the clipboard as a trust boundary: blocks commands websites slip onto your clipboard, and checks with you before you paste secrets.
ui-ext-about-repo = GitHub project
ui-ext-about-site = Docs and live demo
ui-ext-about-issue = Report a problem
ui-ext-opt-update-check = Check for updates automatically
ui-ext-opt-update-check-desc = Asks GitHub once a day whether there is a newer version. Only the version is looked up; no personal data or anything you copied is sent. A new version is only shown here and in the popup, never downloaded automatically.
ui-ext-update-check-now = Check now
ui-ext-update-checking = Checking…
ui-ext-update-last-checked = Last checked: { $time }
ui-ext-update-never-checked = Not checked yet.
ui-ext-update-latest = You have the latest version.
ui-ext-update-failed = Couldn't reach GitHub. Try again later.

## Userscript manager menu: About
ui-ext-menu-about = About PasteWarden
