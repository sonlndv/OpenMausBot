# Audit the PWA people use to manage threads

Goal: make everyday work smoother in the current OpenMausBot PWA. Thread management on the phone comes first. Do not redesign the shell, build a mockup, or change the mobile companion. This is a proposed audit, not a list of known bugs.

## Audit order

### A. Establish what is on screen

- [ ] Use the [isolated fixture](../verification/README.md) and current production renderer. Record the revision, local renderer changes, browser, device or emulation, input method, and interface mode. Never use the live workspace or an existing browser profile.
- [ ] Seed two bots, a room, several similar and long thread titles, an unread reply, an archived thread, and a small attachment. Use disposable data for every mutation. Include a writer and a viewer where access changes the available actions.
- [ ] Start a coverage ledger from the [existing action inventory](../verification/responsive-workspace-actions.md). Reconcile it with controls actually visible in this build. Neither an inventory row nor a [prior device check](../verification/phone-web-app.md) counts as a new pass.

### B. Walk thread management on the phone first

- [ ] Start at the installed app icon when hardware is available. Check pairing on first use and reopening when already paired. In Simple mode, use visible controls before shortcuts. From chat, tap Bots, choose a bot, tap Threads, and open a named thread. Note how the user identifies the bot, current thread, and unread work. Dismiss menus without making a selection as well as by choosing one.
- [ ] Create, find, switch, rename, pin, fork from a particular message, archive, restore, and delete a disposable thread through eligible entries. Check cancellation too. Return and reopen the list to verify that the intended thread changed and its similarly named neighbour did not. Repeat distinct Advanced entries and verify the read-only experience.
- [ ] **Draft test:** Type two lines and attach a file in thread A. Switch to B and back. Open the attachment, use Back, and continue typing. Pass when A has the same draft and attachment, B never showed them, and returning from reading does not raise the keyboard on its own. Send once. Reopen the thread and confirm one copy in A and none in B.
- [ ] **Room test:** Open a room thread and follow a fork to its source. Check the return destination, reading position, and unread marks. With a second fixture client open, resize the first one without selecting anything. Do not count a change to the other client's active thread as navigation by the user.

### C. Walk the rest of the PWA by jobs, not screenshots

- [ ] From chat, find a message, reply to it, use message actions, inspect a long code block or table, and open and close a file. From Inbox, answer a fixture question and verify that it is resolved. Visit room, bot profile, Library, Files, Automations, Tools, Settings, and each other eligible destination found in A. Complete a representative job in each, then cover its remaining distinct actions and dismissal paths from the ledger.
- [ ] For each control, record the **actual labels tapped, expected result, observed result, way back, and evidence**. Include tabs, scrollable menus, empty results, busy or disabled controls, and error recovery. Mark each entry as passed, broken, works with friction, unavailable by design, or untested with a reason. A menu opening is not proof that its command worked.
- [ ] Judge usability separately from correctness. Record the extra taps or backtracking, indistinguishable labels, clipped titles, missed targets, invisible feedback, unexpected focus or scroll changes, and delays that interrupt a task. Count necessary confirmations separately from avoidable taps. Preserve a short clip for motion or keyboard issues and a screenshot for static ones.

### D. Repeat where the experience changes

- [ ] **Phone:** narrow and typical widths, software keyboard open and closed, one-handed reach, large text, portrait and landscape. Check attachment and Send above the keyboard. On installed iPhone, Return should add a line. Check background and resume, and reconnect after losing the fixture connection. Do not expect offline messaging.
- [ ] **iPad:** portrait, landscape, narrow Split View, and touch plus hardware keyboard. Narrow and widen while a file or room thread is open. Check the same draft, readable transcript, focus, and return path. Verify Return for a line break and Command+Return to send once.
- [ ] **Desktop PWA:** mouse path first, then keyboard only. Cover search, thread switching, panels, Escape, and return to typing. Compare with phone to find a missing touch entry, not to require the same layout. Never substitute Electron for the desktop PWA.
- [ ] Check both Simple and Advanced. Exercise changed paths in both reference skins, at enlarged text, with reduced motion and accessible control names. Use a real screen reader or mark spoken interaction untested. Separate physical Home Screen, Safari tab, and Chromium emulation results; record unavailable devices, roles, and external integrations explicitly.

### E. Return findings before touching product code

- [ ] Deliver the coverage ledger and a short ranked list. For each finding include the exact click path, device and mode, user cost, evidence, smallest proposed fix, and a repeatable acceptance step. Keep hypotheses separate from observed defects. Call out paths that already work well and should stay unchanged.
- [ ] Rank wrong-thread actions, lost work, and blocked tasks first. Next rank repeated friction in everyday thread management. Put occasional visual polish last. Use tap counts and evidence from the run, not guesses about usage or speed.
- [ ] Stop for review. If a fix is approved later, replay the same path on the same fixture before and after. Require the reported symptom to disappear without breaking another input method or client. No production edit, deployment, or companion work belongs to this audit.
