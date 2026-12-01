---
title: Firefox
description: Using PasteWarden in Firefox.
sidebar:
  order: 2
---

Release builds of Firefox only accept add-ons signed by Mozilla, and PasteWarden's Mozilla signature (AMO unlisted) is not done yet, so Releases currently has **no** Firefox xpi.

## Use the userscript for now

Firefox users should install the [userscript](../userscript/): install Violentmonkey or Tampermonkey, then `paste-warden.user.js`. It gives the same in-page protection as the extension (blocking pages that write to the clipboard, asking before secrets are pasted, pastejacking detection) and updates itself.

To protect places outside the browser (the Run dialog, terminals), also install the [desktop app](../desktop/).

## The signed build, later

Once signing is done, Releases will include an `.xpi`: click it in Firefox and choose **Add**. This page will be updated then.

## Permissions

Firefox may list "Access your data for all websites" as an optional permission. PasteWarden needs it to intercept clipboard writes, so turn it on in the add-on's Permissions tab. The [privacy promise](../../privacy/#extension-permissions) explains why.
