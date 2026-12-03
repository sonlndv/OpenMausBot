# Keep the current PWA usable as the main thread client

The thread workflow works. On an emulated phone in Simple and Advanced, a writer could create a thread, find it by its title suffix, rename, pin, fork at an earlier message, archive, restore, cancel deletion and delete only the intended conversation. A two-line draft and its attachment stayed in the original thread. After sending, the original contained one copy and its neighbour contained none. The first changes should make the destination unmistakable and return people to where they were working, not replace the shell.

## First fix: a named thread becomes “Untitled chat”

On an Advanced phone, open Cedar's **Amber packet**. In Bots → Tools → Team map → Add → Create department, enter Dispatch, select Cedar and create it. Open Cedar's chat and its Threads picker. Both now say **Untitled chat**, although the original transcript is still there and the server has the same thread ID and title. Selecting Cedar again did not help. A reload restored **Amber packet**. This also happened to Finch's **ASK-ME**. Keep the selected thread's existing title when updating the bot's department. **Accept:** repeat with two named threads. The correct name must remain in the header and picker without reopening or reloading, and sending must affect only the selected thread. [Before](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/other/197-cedar-before.png) · [picker after move](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/other/200-cedar-picker.png) · [server readback](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/other/200-state.json).

## Then fix the everyday paths

1. **Show which phone thread will receive the next action.** Go to Bots → Tess. Two long names ending in North and South look identical beside their action buttons. The header's Threads picker wraps both names but doesn't say which is unread. Go to Bots → Garden room and open the parent, then its child. Both headers and composers say Garden room. There was **no observed wrong-thread send or deletion**. The risk is making a decision without seeing the target. Reuse the picker's title wrapping in the drawer, keep the unread marker beside the full title, and show the selected room thread in the header. For a fork opened directly, add a link naming its source. **Accept:** at 320 and 390px, pin South without opening North; identify the unread row and current room thread by sight and accessible name; navigate from a directly opened fork to its source message. [Drawer](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/threads/simple-bots.png) · [picker](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/threads/advanced-picker-unread.png) · [directly opened fork](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/threads/advanced-room-fork-from-list.png).

2. **Return typing to the editor that had focus.** On iPad in Simple, type in an open room fork, narrow to 507px, widen, then type without tapping. On desktop in Advanced, type in the composer, open search with Ctrl+K, press Escape and type. Both routes left focus on the page body. The original draft survived, but the next characters never entered it. At 507px, Tab could also land on “Actions for Pepper” completely outside the closed drawer. Restore the invoking editor only if it had focus; exclude the closed drawer from keyboard navigation and the accessibility tree. **Accept:** after each path the next word appears exactly once in the original draft; a reader who was not typing is not forced into the editor; every Tab stop is visible. Do not change another client's active thread. [Split View clip](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/wide/ipad-focus-resize.webm) · [desktop clip](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/wide/desktop-palette-focus.webm) · [offscreen focus](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/wide/ipad-focus-offscreen-drawer.png).

3. **Let people check the file before sending and return with one Back.** On the phone, attach `audit-notes.md` and tap its name. Only Remove works. After sending, the same file opens correctly. Browser Back then opens Bots *behind* the still-visible preview. Closing the preview and then Bots costs two recovery taps. This repeated in Simple and Advanced. Make the staged Markdown name open a read-only preview; let the topmost preview handle Back before the underlying workspace. Label the close control for a document, not “Close table.” **Accept:** attach → preview → Back → continue typing, with the file still staged. After sending, open → Back must return to the same conversation with neither Bots nor a keyboard opened by the dismiss action. Verify actual software-keyboard behavior on iOS. [Back clip](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/phone/browser-back.webm).

4. **Preserve the reading position through Split View.** In an expanded long room message, scroll to Note 14. Narrow and widen. The same room remained selected, but the message collapsed to its opening lines; widening did not restore it. Preserve the message's expanded state and reading anchor across layout changes. **Accept:** after narrowing and widening, Note 14 is still in view without tapping Show full message again. The peer's thread and unread work must remain unchanged. [Before](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/wide/ipad-read-before-split.png) · [after](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/wide/ipad-read-after-split.png).

## Other reproducible problems

- **Inbox, phone Simple.** Inbox → Active Threads → Finch selected the right conversation but left it covered by Inbox. Close inbox was a second required tap. Dismiss the narrow overlay when selecting a destination; keep it available on layouts that can show both. Answering a question *did* resolve it and the chosen answer appeared in the originating chat.
- **Duplicate bot, phone Advanced.** Duplicating Fern created a separate Fern copy, but the new conversation greeted the user as Willow. The header and composer correctly named Fern copy. Reopening and restoring the copy did not repair the greeting. Use the new bot's display name for its greeting. Accept when both the original and copy identify themselves correctly after reopening.
- **Automations, phone Simple.** Output → select a completed run → Open transcript → Run logs landed on the generic Automations List, even after settling. Keep the run identifier on the return path. Accept when Run logs opens that run's logs without finding it again. Creating a weekday schedule, pause/resume, edit, Run now and reading the result all worked. [Destination after Run logs](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/other/49b-run-logs-settled.png).
- **Team map, phone Simple and Advanced.** Zoom in, Zoom out and Fit were covered by the composer. Touch targets hit either Send or the message field. Move the existing controls clear of the composer. Accept when all three can be tapped at 390×844 without focusing or sending a message. [Map](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/other/59-map-hit.png).
- **Desktop search, Advanced.** The excerpt for a message with an attachment showed literal `<attached-file path=…>` markup. Render the filename and message instead; search should still open the same message. [Search](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/wide/desktop-search-raw-file.png).
- **Bot memory, phone Simple.** After a note was saved, Details still said “Nothing yet”. Reopening memory showed the saved text. Refresh the summary on return; do not change how the note is stored.
- **Thread rename, phone Simple.** Tapping outside the editor saved the new name. No Save or Cancel was visible. Hardware Escape canceled a subsequent edit. Offer an explicit touch dismissal and retain keyboard support.

## Keep these paths

- The existing Threads picker wrapped the complete titles even at 320px. The deletion confirmation named its target, and cancel left the thread intact.
- A fork opened from its source message returned to that message. This differs from opening a child independently from Bots. A resize in a two-client workspace did not move the other client or clear its unrelated unread mark.
- In iPad emulation, Return inserted a newline and Command+Return sent once to the right thread. Chromium lifecycle suspension and resumption preserved the draft. An incoming message appeared after connectivity was toggled without replacing the draft. This does not prove iOS background survival or offline sending.
- Sent and bot-delivered Markdown could be read and saved. The file checks compared downloaded content with the original, rather than checking only that a download button appeared.
- On a signed disposable Team Cloud, both modes showed the read-only bot conversation and “Ask Owner to chat” instead of a composer. The member could read a teammate's Markdown file. The room menu only offered Copy conversation ID, and the server rejected the member's room-fork request. No access request was sent.

## Coverage and limits

[Observed journeys and steps](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/journeys.csv) · [all inventory rows and their evidence links](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/inventory.csv) · [counts](../../.omb-scratch/verify-evidence/pwa-interaction-2026-12-03/counts.json). IDs in the inventory point to journeys, not to an inferred pass for every mode or device. Some journeys exercise several controls. Some inventory rows name an environment that a browser fixture cannot supply. A settings category opening is not evidence for changing the settings inside it. This is not an exhaustive click certification.

The audit used the production bundle built from checkout `8021cdb9bc80925bdd894a0a6c0563c5e22e9046`, including pre-existing local edits to `AppSettingsRows.tsx`, `Composer.tsx`, `MapComposer.tsx`, `ios-home-screen.ts` and `send-key.ts`. The `src/` patch SHA-256 was `3485cb811e078a5298c003cfbdf8f6719c248165fdefa16e1bd7da28be9dfa27`. Served `index.html` SHA-256 was `ff557692dd13f80b3451590f1b3c912b7bad2653d01f1666a64fbe40e25b3667`. This identifies the tested checkout, **not** the version installed on a user's device. Chromium 155.0.8059.84 drove fresh profiles against disposable fake-engine servers. Ordinary journeys used the full PWA. Signed Team member role checks distinguish the complete production shell from the supplemental component preview in the ledger.

No physical iPhone or iPad, Safari tab, installed Home Screen app, native software keyboard, physical one-handed reach, or spoken screen reader was qualified. Enlarged text, RTL content, reduced motion, hit testing, keyboard traversal and accessible names were checked in Chromium. External provider authorizations, paid infrastructure, fleet operations and native host functions were not exercised. The next qualification should use a disposable HTTPS fixture on physical Apple hardware, not the live workspace. Replay the phone draft/file and iPad reading/focus paths first. Then work through the unlinked eligible rows by role; leave unavailable host commands explicitly separate.

The production PWA and touch-file browser tests passed. The supplemental mobile code-block and signed Team-files recipes passed. Three supplemental automation recipe cases failed. Do not treat webhook, restart or retained-notification behavior as verified on the strength of this run. The observed automation outcomes above came from the current PWA controls. [Audit plan](../design/pwa-interaction-audit.md) · [fixture requirements](README.md).

## Replay the five fixes

From the checkout, use an empty build directory and disposable browser profiles:

```sh
export OMB_WEB_APP_BUILD="$(mktemp -d)"
export OMB_CDP_CHROME="$(command -v chromium)"
pnpm exec vite build --outDir "$OMB_WEB_APP_BUILD"
for replay in pwa-department-titles pwa-phone-thread-choices pwa-split-reading pwa-markdown-preview; do
  node --experimental-strip-types "scripts/testing/$replay.mjs" || exit 1
done
OMB_UI_E2E=1 pnpm exec vitest run scripts/testing/web-app-ui.e2e.test.ts scripts/testing/touch-file-actions.e2e.test.ts
```

The desktop check types immediately after Escape. The phone checks read visible title suffixes, inspect accessible names, follow a fork to its original message, and use browser Back on a staged and a sent file. The iPad check keeps a second client open while the first switches width. It checks the visible words and the focused editor, not just the selected thread ID. These are Chromium checks. A native iOS keyboard still needs a physical device.

The same replays cover the follow-up changes. `pwa-phone-thread-choices` exercises
the folder-first bot list, reads past the fifth thread, saves and cancels a rename,
and opens Inbox destinations on narrow and wide layouts. `pwa-department-titles`
taps Zoom in, Zoom out and Fit with a draft in the Team map. `pwa-markdown-preview`
finds the sent attachment by its visible filename in desktop search and opens the
original message with Enter.
