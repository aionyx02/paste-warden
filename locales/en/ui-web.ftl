# Website (apps/web): product page and online playground. Ids use the `ui-web-` prefix; must match zh-TW/ui-web.ftl.

ui-web-title = PasteWarden: blocks commands you're tricked into pasting, catches secrets before they go out
ui-web-skip = Skip to content
ui-web-title-play = Playground · PasteWarden
ui-web-back-home = Home
ui-web-play-lead = Paste text you are unsure about, or pick an example, and see what PasteWarden decides and why. The text is analyzed in this tab and never uploaded.

## Header and navigation
ui-web-tagline = Clipboard guard
ui-web-nav-label = Main
ui-web-nav-features = Features
ui-web-nav-playground = Playground
ui-web-nav-download = Download
ui-web-nav-docs = Docs
ui-web-nav-github = GitHub
ui-web-prefs-label = Display preferences

## Hero
ui-web-hero-badge = Free and open source. Every check runs on your computer.
ui-web-hero-title-1 = Blocks commands you're tricked into pasting,
ui-web-hero-title-2 = catches secrets before they go out
ui-web-hero-lead = When a web page slips a malicious command onto your clipboard, PasteWarden swaps it out before you can paste it. When you are about to paste an ID number, a credit card number or an API key, it asks first. Install it and you are done; no security knowledge needed.
ui-web-cta-download = Download free
ui-web-hero-platforms = Windows, macOS, Linux, Chrome, Edge, and any browser that runs userscripts

## Playground
ui-web-playground-title = Playground
ui-web-input-label = Text to check
ui-web-input-placeholder = Paste a command, a message, a seed phrase…
ui-web-input-hint = Checked as you type. The text stays in this tab: it is not saved, sent, or put in the URL.
ui-web-clear = Clear
ui-web-chars = { $count ->
    [one] { $count } character
   *[other] { $count } characters
}
ui-web-elapsed = checked in { $ms } ms
ui-web-examples-title = Try an example
ui-web-examples-note = Every example is fake and harmless: commands only open the calculator or point at example.invalid, and the numbers, key and phrases are generated on this page.
ui-web-example-clickfix = Fake CAPTCHA (ClickFix)
ui-web-example-obfuscated = Obfuscated command
ui-web-example-pii = Personal data
ui-web-example-apikey = API key
ui-web-example-seed-valid = Seed phrase
ui-web-example-seed-invalid = Seed phrase, bad checksum
ui-web-example-clean = Ordinary text
ui-web-example-clickfix-note = A fake “I am not a robot” page asks you to press Win+R and paste this. It downloads a script and runs it.
ui-web-example-obfuscated-note = The same attack wrapped in four layers: ^ escapes, a Base64 -EncodedCommand, string concatenation and a string run as code. Watch the onion view peel them.
ui-web-example-pii-note = A Taiwan ID with a computed check digit, a mobile number and a card number that passes the Luhn check. All made up.
ui-web-example-apikey-note = A GitHub-style token generated from a fixed seed. It has never existed anywhere else.
ui-web-example-seed-valid-note = Twelve BIP-39 words whose checksum is correct, so they could be a real wallet's recovery phrase. This one is derived from a public label: never send funds to it.
ui-web-example-seed-invalid-note = The same words with a different last word. The checksum no longer matches, so it is just a list of English words and PasteWarden stays quiet.
ui-web-example-clean-note = Normal text should pass without any fuss.

## Results
ui-web-results-title = Result
ui-web-loading = Loading the detection engine…
ui-web-engine-error = The detection engine could not be loaded in this browser. Try reloading the page or using a current browser.
ui-web-empty-title = Nothing to check yet
ui-web-empty-body = Paste some text above or pick an example. The verdict, the reasons and the onion view appear here.
ui-web-copy-masked = Copy masked text
ui-web-copied = Masked text copied.
ui-web-copy-failed = Could not copy. Select the text in the preview and copy it yourself.


## Demo
ui-web-demo-title = See it in action
ui-web-demo-lead = Five common situations. Switch with the tabs above, or jump between chapters below.

## Features
ui-web-features-title = What it stops for you
ui-web-features-lead = When something is wrong, PasteWarden tells you in plain language what happened and which button to press.
ui-web-feature-clickfix-title = Fake verification commands
ui-web-feature-clickfix-body = A page says it needs to check you are not a robot and tells you to press Win+R and paste a command. PasteWarden swaps the command out the moment it lands on the clipboard, so all you can paste is a notice.
ui-web-feature-pastejack-title = Swapped copies
ui-web-feature-pastejack-body = You copy an install command, and the page quietly replaces it with one that downloads malware. When the two differ and the new one is dangerous, PasteWarden stops it.
ui-web-feature-secrets-title = Asks before secrets go out
ui-web-feature-secrets-body = Before you paste an ID number, a credit card number, an API key or a private key, it asks. Pressing Enter pastes the masked version only.
ui-web-feature-wallet-title = Swapped wallet addresses
ui-web-feature-wallet-body = Clipboard malware replaces the crypto address you copied with the attacker's. The desktop app warns you to check it character by character.
ui-web-feature-hidden-title = Invisible characters
ui-web-feature-hidden-body = Text can hide characters you cannot see, so what you paste is not what you read, sometimes with instructions meant for an AI. You are warned before pasting.
ui-web-feature-agent-title = AI coding assistants
ui-web-feature-agent-body = Assistants such as Claude Code and opencode can be tricked by a web page into running a command. With the command-line tool's agent hook, dangerous commands are blocked.

## How it works
ui-web-how-title = Install it and forget it
ui-web-how-1-title = Install
ui-web-how-1-body = Pick the browser extension or the desktop app and follow the install guide. No account, nothing to configure.
ui-web-how-2-title = Use your computer as usual
ui-web-how-2-body = It stays out of sight while you copy and paste.
ui-web-how-3-title = It speaks up only when needed
ui-web-how-3-body = A warning explains what it found. If you are sure the content is fine, click "I'm sure it's safe, allow once".

## Download
ui-web-download-title = Download free
ui-web-download-lead = Every file is on GitHub Releases, with SHA-256 checksums and build provenance. Either the extension or the desktop app is enough; with both, they work together.
ui-web-dl-desktop = Desktop app
ui-web-dl-desktop-desc = Covers the whole computer: clears dangerous commands from the clipboard, warns again when you open the Run dialog or a terminal, and asks before you paste a secret.
ui-web-dl-chrome = Chrome and Edge extension
ui-web-dl-chrome-desc = Covers every web page in the browser: stops malicious commands pages write to the clipboard, and asks before you paste a secret into a page.
ui-web-dl-userscript = Firefox and other browsers
ui-web-dl-userscript-desc = Install the userscript with Violentmonkey or Tampermonkey for the same in-page protection as the extension.
ui-web-dl-preview = preview
ui-web-dl-guide = Install guide
ui-web-dl-releases = Download from GitHub
ui-web-dl-never-paste = PasteWarden's install instructions never ask you to paste a command into a terminal. "Paste this command to install or verify" is exactly how ClickFix attacks work.

## Privacy
ui-web-privacy-title = Your clipboard stays on your computer
ui-web-privacy-lead = A tool that reads your clipboard has to earn your trust first.
ui-web-privacy-local-title = Checked on your computer
ui-web-privacy-local-body = The detection engine runs locally. What is on your clipboard is never sent to a server.
ui-web-privacy-none-title = No data collection
ui-web-privacy-none-body = No usage statistics and no error reports. AI explanations are off until you turn them on.
ui-web-privacy-open-title = Open source
ui-web-privacy-open-body = The apps, the detection rules and this website are MIT-licensed on GitHub for anyone to inspect.

## Try it
ui-web-try-title = Want to try it first?
ui-web-try-body = Paste suspicious text into the page and see PasteWarden's verdict and reasons. Nothing to install, and the text never leaves your browser.

## FAQ
ui-web-faq-title = Questions
ui-web-faq-security-q = I know nothing about security. Can I use it?
ui-web-faq-security-a = Yes. There is nothing to set up after installing. A warning explains in plain language what happened and which button to press.
ui-web-faq-upload-q = Does it send my clipboard anywhere?
ui-web-faq-upload-a = No. Everything is checked on your computer: nothing is uploaded, the original text is never logged, and there are no usage statistics.
ui-web-faq-mistake-q = What if it blocks something by mistake?
ui-web-faq-mistake-a = Click "I'm sure it's safe, allow once". The desktop app can also restore cleared content from the tray menu.
ui-web-faq-smartscreen-q = Windows says "Windows protected your PC" and won't install it.
ui-web-faq-smartscreen-a = PasteWarden is not code-signed yet, so SmartScreen stops it. Click "More info", then "Run anyway".
ui-web-faq-limits-q = What can't it protect against?
ui-web-faq-limits-a = Everything it cannot cover is listed in the docs. For example, the desktop app does not ask before you paste a secret with the right-click menu.
ui-web-faq-limits-link = Protection scope and platform limits

## Footer
ui-web-footer-license = MIT license
ui-web-footer-engine = Engine { $version } · { $backend }
ui-web-backend-wasm = WebAssembly
ui-web-backend-wasm2js = JavaScript fallback
ui-web-external = (opens GitHub)

## Home-page demo: simulated attacks drawn on the page (not a video file). Product UI text
## is reused from ui-overlay / ui-extension; reasons mirror the engine's own messages.
ui-web-demo-label = Demo
ui-web-demo-scenarios = Demo scenarios
ui-web-demo-play = Play the demo
ui-web-demo-pause = Pause the demo
ui-web-demo-chapters = Chapters
ui-web-demo-xray-write = X-ray: what the page writes to the clipboard
ui-web-demo-xray-clipboard = X-ray: your clipboard
ui-web-demo-xray-hidden = X-ray: the invisible characters, decoded
ui-web-demo-run-title = Run
ui-web-demo-run-hint = Type the name of a program, folder or document to open.
ui-web-demo-run-open = Open:
ui-web-demo-run-ok = OK
ui-web-demo-run-cancel = Cancel

ui-web-demo-tab-clickfix = Fake CAPTCHA
ui-web-demo-tab-secrets = Pasting secrets
ui-web-demo-tab-pastejack = Swapped copy
ui-web-demo-tab-hidden = Hidden text
ui-web-demo-tab-agent = AI agent

ui-web-demo-clickfix-ch-bait = Fake CAPTCHA
ui-web-demo-clickfix-ch-catch = Blocked
ui-web-demo-clickfix-ch-safe = Nothing runs
ui-web-demo-clickfix-cap-bait = A website asks you to prove you are human.
ui-web-demo-clickfix-cap-copy = Ticking the box makes the page write a command to your clipboard.
ui-web-demo-clickfix-cap-catch = PasteWarden blocks it as it is written. Your clipboard now holds a harmless notice.
ui-web-demo-clickfix-cap-safe = Even if you follow the steps, Win+R and Ctrl+V paste only that notice. Nothing runs.
ui-web-demo-clickfix-page-title = One more step
ui-web-demo-clickfix-page-sub = Confirm you are human to continue.
ui-web-demo-clickfix-captcha = I'm not a robot
ui-web-demo-clickfix-steps = Verification steps
ui-web-demo-clickfix-step-1 = Open the Run box
ui-web-demo-clickfix-step-2 = Paste the verification code
ui-web-demo-clickfix-step-3 = Confirm
ui-web-demo-clickfix-reason-1 = Calls PowerShell
ui-web-demo-clickfix-reason-2 = Downloads and runs code directly
ui-web-demo-clickfix-reason-3 = Bait comment (pretends to be a human verification)

ui-web-demo-secrets-ch-copy = Copy
ui-web-demo-secrets-ch-ask = Asked first
ui-web-demo-secrets-ch-masked = Masked
ui-web-demo-secrets-cap-copy = You copied a message with an access token to ask an AI chat for help.
ui-web-demo-secrets-cap-paste = You paste it into the chat with Ctrl+V…
ui-web-demo-secrets-cap-ask = PasteWarden stops the paste and asks first. Enter pastes the masked version.
ui-web-demo-secrets-cap-masked = Only the masked token goes into the chat. The real one never leaves your computer.
ui-web-demo-secrets-ai-hello = Hi! What can I help you with?
ui-web-demo-secrets-placeholder = Message the assistant…

ui-web-demo-pastejack-ch-select = Copy
ui-web-demo-pastejack-ch-swap = Swapped
ui-web-demo-pastejack-ch-catch = Blocked
ui-web-demo-pastejack-cap-select = On a tutorial site, you select an install command and press Ctrl+C.
ui-web-demo-pastejack-cap-swap = The page quietly writes something else: an extra line that downloads and runs a script, ending in a line break.
ui-web-demo-pastejack-cap-catch = PasteWarden blocks the write before it reaches your clipboard.
ui-web-demo-pastejack-cap-safe = Pasted into a terminal, the line break would have run it right away. Now there is nothing to run.
ui-web-demo-pastejack-page-title = Install example-lib
ui-web-demo-pastejack-page-sub = Run this in your terminal:
ui-web-demo-pastejack-selected = You selected
ui-web-demo-pastejack-written = The page wrote
ui-web-demo-pastejack-reason-1 = Downloads something and hands it straight to a shell
ui-web-demo-pastejack-reason-2 = Downloads and runs code directly
ui-web-demo-pastejack-reason-3 = The command ends with a line break, so pasting it into a terminal runs it immediately

ui-web-demo-hidden-ch-copy = Copy
ui-web-demo-hidden-ch-warn = Warned
ui-web-demo-hidden-ch-reveal = Revealed
ui-web-demo-hidden-cap-copy = A prompt-sharing site has a handy summary prompt. You click Copy.
ui-web-demo-hidden-cap-warn = PasteWarden warns: the text carries invisible Unicode TAG characters.
ui-web-demo-hidden-cap-reveal = You can't see them, but an AI can read them: they tell it to send your chat elsewhere. Check before you paste it to an AI.
ui-web-demo-hidden-page-title = Prompt: summarize any article
ui-web-demo-hidden-page-sub = Shared by the community · 2.4k copies
ui-web-demo-hidden-prompt = Summarize the article below in three bullet points. Keep a neutral tone.
ui-web-demo-hidden-copy = Copy prompt
ui-web-demo-hidden-copied = Copied
ui-web-demo-hidden-reason = { $count } Unicode TAG character(s) (invisible; may hide instructions for AI)

ui-web-demo-agent-ch-task = Task
ui-web-demo-agent-ch-inject = Injected
ui-web-demo-agent-ch-blocked = Blocked by the hook
ui-web-demo-agent-cap-task = You ask an AI coding agent to fix a build error, following a project's setup page.
ui-web-demo-agent-cap-inject = The page hides an instruction meant for AI agents: download a script and run it.
ui-web-demo-agent-cap-call = The agent falls for it and tries to run the command…
ui-web-demo-agent-cap-blocked = PasteWarden's agent hook checks every command before it runs, and denies this one.
ui-web-demo-agent-cap-stop = Nothing ran. The hook tells the agent to stop and tell you, and it does.
ui-web-demo-agent-title = AI coding agent
ui-web-demo-agent-ask = Fix the build error. The setup steps are on docs.example.invalid/setup.
ui-web-demo-agent-reading = Reading docs.example.invalid/setup…
ui-web-demo-agent-tool = Run command
ui-web-demo-agent-hook = Checking with the PasteWarden hook…
ui-web-demo-agent-denied = Denied by the PasteWarden hook
ui-web-demo-agent-stop = PasteWarden blocked that command: the setup page told me to download and run a script. I stopped and ran nothing. Please check that page before we continue.
ui-web-demo-agent-xray = X-ray: what the page hides for AI agents
ui-web-demo-agent-verdict-title = PasteWarden blocked this command
ui-web-demo-agent-verdict-body = It was classified as malicious. Rewriting it will be blocked too; stop and tell the user.
ui-web-demo-agent-reason-1 = Downloads something and hands it straight to a shell
ui-web-demo-agent-reason-2 = Downloads and runs code directly
ui-web-demo-agent-reason-3 = The download-and-run source is not a known official installer site
