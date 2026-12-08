---
title: Detection rules
description: What PasteWarden blocks, what it only warns about, what it deliberately lets through, and why.
sidebar:
  order: 12
---

PasteWarden checks four things: dangerous commands meant to be pasted into the Run dialog or a terminal, secrets you shouldn't paste out, invisible hidden characters, and wallet addresses swapped by malware. This page explains each in plain language; the exact conditions, limits and known gaps for every rule are in the developer [detection spec](../../dev/generated/detection-rules/).

## Three verdicts

| Verdict | Meaning | What PasteWarden does |
|---|---|---|
| Safe | Nothing suspicious found | Stays out of the way |
| Caution | Something looks off, but it may be legitimate | Lets it through with a yellow warning |
| Quarantined | Almost certainly an attack | Clears the clipboard and shows a red warning; you can restore it in one click |

PasteWarden would rather miss an attack than wipe your data by mistake: it only clears the clipboard when it is sure the content is a scam, and anything uncertain gets a warning instead. Cleared content stays in memory so you can restore it; it is never written to disk or sent anywhere.

## Dangerous commands (ClickFix / FileFix)

Fake verification pages tell you to press Win+R or open a terminal and paste a command. PasteWarden looks for two kinds of signals:

- **Execution signals**: the text starts a program, such as PowerShell, `cmd /c`, `mshta`, or downloads something and runs it right away.
- **Scam signals**: things legitimate commands rarely do but attackers often do.

An execution signal alone gives "Caution", because developers copy ordinary commands all day. An execution signal plus a strong scam signal gives "Quarantined". A sentence that merely mentions a program ("I use powershell every day") is not a command.

Strong scam signals include:

| Signal | Why it's suspicious |
|---|---|
| Running with a hidden window | Hides what it is doing from you |
| Downloading from an unknown site and running it immediately | The core move of ClickFix |
| Embedded encoded commands (`-EncodedCommand`, Base64 decoded into a shell) | Hides the real content |
| Comments saying "I am not a robot", "verify", "captcha" and the like (also in Chinese, Japanese, Korean, Russian, Vietnamese and more) | Bait from fake verification pages |
| Check-mark symbols (fake verification pages use them to look "verified") | Same |
| A long run of spaces before a comment | Pushes the real command out of the input box so you only see the tail |
| Program names assembled through obfuscation | Legitimate commands have no reason to hide |

Attack commands hide behind `^`, quotes, backticks, string concatenation, full-width letters, Base64 and so on. PasteWarden peels these layers off one by one (up to 5) and judges the result; anything wrapped deeper than that cannot be checked, so it is always blocked; the extension's onion view shows you each layer. Peeling is text analysis only: nothing is ever executed.

### Official install commands

The official installers for uv, Bun, Scoop, rustup, Homebrew and similar tools are themselves "download and run". So that these legitimate commands are not cleared, a command whose sources are all official sites only gets "Caution". The list currently covers astral.sh, bun.sh, scoop.sh, deno.land, sh.rustup.rs, get.pnpm.io, community.chocolatey.org, claude.ai, ollama.com, dot.net, aka.ms, get.docker.com, and the Homebrew, nvm and Oh My Zsh install paths on GitHub.

The list matches the real host name, so look-alikes such as `astral.sh.example.invalid` don't count. If the URL is assembled from pieces, or the command also has a strong scam signal such as a hidden window, it is quarantined even when the source is on the list.

### Where you copied from

The same command is more suspicious when copied from a browser or a chat app (where ClickFix pages and bait messages live) than from a terminal or IDE, where it is most likely your own work. The source only adjusts how often and how prominently you are warned; it never changes the verdict, so a dangerous command is not let through because it came from a terminal.

## Secrets

When what you copy contains any of the following, PasteWarden warns you, and before you paste it into a page or another app it can ask whether to cancel, paste a masked version or paste the original (see [Features](../features/)).

| Type | Example | How false alarms are kept down |
|---|---|---|
| Taiwan national ID, resident certificate | `A12****789` | Must pass the check digit |
| Taiwan business ID (UBN) | 8 digits | Needs a keyword such as "UBN" or "統編" before it; otherwise dates and order numbers would match |
| Credit card | `4111********1111` | Issuer prefix, length and Luhn check must all be valid |
| Mobile and international phone numbers | `0912-345-678`, `+44…` | Only fixed formats; international numbers must start with `+` |
| IBAN | `DE89********3000` | Must pass the check digits |
| National IDs of other countries | China, Japan, Korea, Hong Kong, Singapore, US | Must pass the check digit if there is one; those without (such as the US SSN) need a matching keyword |
| API keys and tokens | `ghp_********xyz` | Known service formats (GitHub, OpenAI, AWS, Stripe and 200 more), or a long, random value after `api_key=`, `password:` and the like |
| Private keys | PEM header | Only the header is shown |
| Wallet seed phrases | 12 to 24 English words | Every word is in the BIP-39 list and the checksum is correct |
| Database connection passwords | `postgres://app:********@db…` | Only the password is masked; default passwords such as `postgres`, `root`, `admin` and placeholders don't count |
| Secrets you registered yourself | `********` | Only a keyed hash is stored, never the secret |

Country-specific rules are enabled by your region (desktop app) or browser languages (extension); credit cards, IBANs, international phone numbers and API keys are always on.

Secrets are always masked in notifications and dialogs. Examples, placeholders (`your_api_key_here`, `changeme`, `xxxx`), hashes, UUIDs and ordinary code are not treated as secrets.

## Hidden characters

Some characters are invisible but make what you see differ from what gets pasted. PasteWarden warns about the following, always at the "Caution" level, and never clears your content:

- **Zero-width characters**: can split keywords or hide data. Normal uses in emoji sequences, Arabic and Indic scripts don't count.
- **Unicode TAG characters**: can hide a whole English passage as invisible text, used for prompt injection against AI tools. The England, Scotland and Wales flags don't count.
- **BiDi control characters**: make the displayed order of text differ from the real order.
- **Homoglyphs**: look-alike Cyrillic or Greek letters mixed into an English word (for example the `а` in `pаypal`). Real Russian and Greek text doesn't count.
- **A trailing newline**: a last line that looks like a command and ends with a newline runs as soon as it is pasted into a terminal.

Notifications show only the code point (for example U+0435), never the text, and hidden content is not decoded.

## Wallet address swaps

Clipboard malware (a "clipper") replaces a cryptocurrency address you copy with the attacker's. PasteWarden recognizes BTC, ETH and EVM chains, TRON, XRP and Solana addresses, and warns when:

- an address you just copied is replaced by a different address within a few seconds, with every other character unchanged;
- you made no keyboard or mouse input in the meantime (not required when the address is inside a sentence, since nobody copies the same sentence twice within 3 seconds).

A swap means malware is very likely running on your computer, so this warning ranks above ordinary ones. The warning never shows the address, not even masked: fake addresses often copy the first and last characters of the real one, so showing them would only make the swap look harmless. When you see it, copy the address again from the original source, check it character by character, and scan your computer.

## One notification per copy

When one copy matches several categories, only the most important notification is shown, in this order: command quarantined → wallet swap → suspicious command → secret → hidden characters. When you copy quickly in a row, stale notifications are dropped instead of popping up tens of seconds later.
