---
title: tab-sync-cost - Each edit written and sent at most twice, however many tabs
tags: [spec, storage]
date: 2026-12-26
status: done
---

# tab-sync-cost

Vocabulary: [GLOSSARY](../../../GLOSSARY.md) (Project, Shared Project). Follows [cross-tab-sync](../cross-tab-sync/spec.md).

## Problem Statement

With N tabs holding a document, an edit in one is written N times to IndexedDB, and sent N times to the server when the Project is shared. A tab that opens a document makes every tab answer, and every tab answer each answer. And a Project deleted in one tab while another marks it as just edited comes back in the list, empty.

## Solution

- **A keeper per document.** Among the tabs holding a document, one is its keeper: the tab holding a Web Lock named after it. A tab stores and sends its own edits; the keeper also stores everyone else's, and one connected tab sends them. Two writes and two sends at most, whatever the number of tabs.
- **Sending has its own lock**, held only while the tab is connected and in sync. The keeper may be offline or refused while another tab is connected: that one sends for all.
- **Nothing is lost when a tab goes away.** Any other tab skipping an edit relies on its author or the keeper. An author that closes before its write is covered by the keeper. When the keeper closes or crashes, the browser gives the lock to another tab, which stores and sends its whole state once if it had skipped anything.
- **Joining.** Only the keeper answers a tab that opens a document, and nobody answers when both hold the same. A new keeper asks all the tabs once, for what was missed while there was none; those in step stay silent.
- **Deletion wins.** The tab that deleted a Project deletes it again if a change made meanwhile in another tab brings the same entry back. The entry is told by its creation date: a Project joined again through its Share link has a new one and stays.

Nothing changes in the stored format or in the server.

## Acceptance Criteria

- [x] With four tabs on a Shared Project, an edit is stored and sent by its author and the keeper only.
- [x] The keeper closed: another tab takes over, and what it had skipped is stored and sent.
- [x] The keeper offline while other tabs are connected: an edit whose tab closes still reaches the server.
- [x] A tab joining several others in step gets no answer; one that is behind gets one, from the keeper.
- [x] A Project deleted in one tab and touched, renamed or shared at the same time in another stays deleted in both, document included.
- [x] Without Web Locks (a page on plain HTTP) every tab stores and sends everything, as before.
- [x] A tab still running the previous version works beside the new ones.

## Out of Scope

- One connection to the server for all tabs: each keeps its own, for Presence.
- The updates a tab receives from the server still go to the other tabs, which may be offline.
- If the deleting page closes within the same instant as the other tab's edit, the edit still wins, with its content, as decided in deleted-project-note-overflow.
- A Project over the server's size limit: each tab learns it at its own next edit, or when it becomes the one that sends.
