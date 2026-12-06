# Lost Mysteries of WPI

A mobile-first main page for a campus puzzle trail. Visitors see their account progress immediately, followed by a compact list of five planned puzzle stops and expandable QR-location hints. The homepage reads account progress through the `get-player-progress` Supabase Edge Function.

## Run locally

Open `index.html` in a browser. The site uses plain HTML, CSS, and JavaScript, so there is no build step.

## Publish with GitHub Pages

This repository is named `Xunn3714.github.io`. In the repository's **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/(root)`, then save. With those settings, pushes to `main` publish the root `index.html` at `https://xunn3714.github.io/`.

## Team integration

The current location list comes from the project one-pager and can be edited in the JavaScript section of `index.html` once final stops are decided. Add an optional `hint` string to any location entry to customize its QR-code hint, for example `{id: 'innovation', name: 'Innovation Studio', hint: 'Your custom QR-code hint goes here.'}`. Entries without a `hint` keep the default building-based message. Puzzle pages and QR-code routes can link back to the `#locations` section.

The `ak.html`, `fuller.html`, `innovation.html`, `library.html`, and `unity.html` pages have direct login and home links. Logging in from a puzzle page returns the player to that puzzle unless its queued completion has just synced, in which case the player returns to the homepage. The homepage does not link to puzzle pages, so their URLs can be distributed through QR codes. The Innovation Studio crossword saves an unfinished grid only in the current browser's local storage. The Unity Hall page uses `gompei-goat.png` and randomizes each picture tile's rotation on every visit.

The homepage displays progress returned by `get-player-progress` and does not let visitors mark locations themselves. All five puzzle pages queue a solved puzzle locally and sync it through `complete-puzzle`. Visitors who are not logged in see a login prompt before the puzzle. Once a puzzle is solved, a dialog confirms completion and offers a button back to the main page. After account progress is saved, the dialog requests the earned digit from `get-player-progress`. If a visitor continues as a guest, they must log in before the server can reveal their digit.

## Final prize data

The homepage expects `get-player-progress` to return `hidden_digits` as a five-element array in this order: Innovation Studio, Fuller Lab, Unity Hall, Gordon Library, Atwater Kent. Unsolved entries must be `null`; earned entries must be one-character strings from `"0"` to `"9"`. For example, a player who has only solved Fuller Lab would receive `[null, "5", null, null, null]`. The response may also include `prize.bank_number` once all five puzzles are complete. The **Gain Your Final Prize!** button appears only when the account has all five completed locations and all five digits. Its dialog can be reopened after **GO!** closes it.

The five-digit mailbox code and Bank number are not stored in this public GitHub Pages repository. The backend owner should add Supabase Edge Function secrets such as `MAILBOX_CODE` (exactly five digits, including a possible leading zero) and `PRIZE_BANK_NUMBER`. The `get-player-progress` function should read those values, return only the digits that the authenticated player has earned, and return `prize.bank_number` only after all five puzzles are complete. On event day, change the secret values in Supabase rather than editing or publishing this site's code. The frontend is ready for those response fields, but the Edge Function source and its configuration are not in this repository; the backend owner must add them before real digits can appear. Until a valid Bank number is returned, the dialog shows `[number]`.

