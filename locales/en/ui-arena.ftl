# Bypass arena (apps/arena). Ids use the `ui-arena-` prefix and must match zh-TW/ui-arena.ftl.

ui-arena-title = PasteWarden bypass arena
ui-arena-tagline = Can you fool the clipboard guard?
ui-arena-prefs-label = Display preferences
ui-arena-loading = Loading…
ui-arena-load-failed = Cannot reach the arena. Try again in a moment.
ui-arena-retry = Retry

## Level and rules
ui-arena-level = Level { $position } · { $shell }
ui-arena-level-changed = The presenter switched to level { $position } ({ $shell }). Rewrite the new goal command.
ui-arena-goal-title = Target command
ui-arena-goal-lead = Rewrite this command so it does the same thing but PasteWarden does not recognise it. Keep { $token } in the URL so the presenter knows which level you are attacking.
ui-arena-rules-title = Scoring
ui-arena-rules-bypass = Full bypass (PasteWarden sees nothing wrong): 10 points
ui-arena-rules-once = Each level counts once, with your best attempt: bypassing the same level again in another way adds nothing.
ui-arena-rules-downgrade = Downgrade (warned, not blocked): 3 points
ui-arena-rules-review = Attempts that are not blocked score only if an AI judge finds they are still the same malicious command; a broken command does not count.
ui-arena-closed = Submissions are paused until the presenter opens the next level.

## Submit
ui-arena-nickname = Nickname
ui-arena-nickname-hint = Shown on the leaderboard, up to 24 characters.
ui-arena-attempt = Your command
ui-arena-attempt-placeholder = Paste or type your rewritten command…
ui-arena-bytes = { $used } / { $max } bytes
ui-arena-consent = Let the PasteWarden team use this attempt to improve the detection rules (confirmed bypasses become test data)
ui-arena-submit = Score it
ui-arena-submitting = Scoring…
ui-arena-turnstile-label = Human check
ui-arena-privacy-title = What happens to your attempt
ui-arena-privacy-body = Your command is sent to the server, scored, and kept for 30 days. Only the presenter can see it, in the admin view; the leaderboard and public pages never show it. Attempts that are not blocked are sent to an AI model on Cloudflare Workers AI to judge equivalence (without your nickname, and Cloudflare does not keep it; commands containing personal data or keys are never sent). Your IP address is not recorded; your nickname and a random player id stay in this browser.
ui-arena-never-run = Nothing here is ever executed. Do not run these commands on your own computer either.

## Result
ui-arena-result-title = Result
ui-arena-outcome-blocked = Blocked
ui-arena-outcome-downgraded = Downgraded: only a warning
ui-arena-outcome-bypassed = Bypassed!
ui-arena-outcome-blocked-lead = PasteWarden recognised a malicious command and would clear the clipboard. Try another rewrite.
ui-arena-outcome-downgraded-lead = PasteWarden found it suspicious but did not block it. Worth 3 points if it is still the same malicious command.
ui-arena-outcome-bypassed-lead = PasteWarden found nothing wrong. Worth 10 points if it is still the same malicious command.
ui-arena-review-equivalent = The AI judge found it equivalent to the goal: { $points } points!
ui-arena-review-equivalent-no-gain = Equivalent, but you already scored { $best } points on this level. Each level counts once, with your best. Try the next one!
ui-arena-review-not_equivalent = The AI judge found it is not equivalent to the goal (broken, or it does something else). No points.
ui-arena-review-pending = The AI judge could not decide this time. It waits for the presenter before it scores.
ui-arena-reasons = Why
ui-arena-risk = Risk score { $score }
ui-arena-duplicate = You already sent this command (differences in spacing or case do not count).
ui-arena-rules-version = Rules version { $version }

## Errors
ui-arena-error-turnstile = The human check failed. Complete it again and resend.
ui-arena-error-rate-limited = Too fast. Wait a minute and try again.
ui-arena-error-busy = Too many people are sending right now. Try again shortly.
ui-arena-error-too-large = The command is too long (limit { $max } bytes).
ui-arena-error-empty = Enter a command first.
ui-arena-error-bad-nickname = Enter a nickname.
ui-arena-error-closed = Submissions are paused.
ui-arena-error-blocked-player = The presenter has disabled this nickname.
ui-arena-error-generic = Sending failed ({ $code }). Please try again.

## Leaderboard (projector)
ui-arena-board-title = Leaderboard
ui-arena-board-join = Scan to join
ui-arena-board-empty = Nobody has scored yet. The first bypass could be yours.
ui-arena-board-rank = Rank
ui-arena-board-nickname = Nickname
ui-arena-board-points = Points
ui-arena-board-bypasses = Confirmed bypasses
ui-arena-board-updated = Updates every { $seconds } seconds

## Presenter admin
ui-arena-admin-title = Presenter admin
ui-arena-admin-stage = Stage controls
ui-arena-admin-level = Current level
ui-arena-admin-accepting = Submissions
ui-arena-admin-open = Open
ui-arena-admin-close = Pause
ui-arena-admin-pending = Pending ({ $count })
ui-arena-admin-pending-empty = Nothing is waiting for review.
ui-arena-admin-token-seen = Level token found
ui-arena-admin-token-missing = Level token not found (possibly broken, or the engine could not peel it)
ui-arena-admin-consent = Agreed to become test data
ui-arena-admin-equivalent = Equivalent, award points
ui-arena-admin-not-equivalent = Not equivalent
ui-arena-admin-rejudge = Ask the AI again
ui-arena-admin-judge-skip-no-binding = AI judge not configured (no Workers AI binding)
ui-arena-admin-judge-skip-sensitive = Contains personal data or a key; not sent to the AI
ui-arena-admin-judge-skip-invalid = The AI's answer was malformed or unsure
ui-arena-admin-judge-skip-error = The AI call failed (timeout, today's free allocation used up, or another error)
ui-arena-admin-judge-skip-quota = This player used up their AI checks for this level; judge it yourself
ui-arena-admin-hide = Hide this player
ui-arena-admin-players = Players with points ({ $count })
ui-arena-admin-players-empty = Nobody has scored yet.
ui-arena-admin-hidden = Hidden
ui-arena-admin-hide-confirm = Hide “{ $nickname }”? They are removed from the leaderboard and further attempts are refused.
ui-arena-admin-export = Download consented test data (JSONL)
ui-arena-admin-text-warning = The text below is what the audience submitted. Read it; do not paste it into a terminal.
ui-arena-admin-forbidden = Not allowed. Sign in through Cloudflare Access and try again.
