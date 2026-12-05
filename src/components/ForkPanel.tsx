import type { ForkPanelState } from "@/state/fork-panel";
import { focusChatPane } from "@/state/workspace-chat-context";
import { groupDisplayName } from "@/lib/group-name";
import { ArrowLeft, X } from "lucide-react";
import { memo, useEffect, useLayoutEffect, useRef } from "react";
import { useViewerEmail } from "@/lib/default-bot";
import { rememberRoomThread } from "@/lib/last-room-thread";
import { cn } from "@/lib/cn";
import { useCanWriteIn } from "@/lib/cloud-guest";
import { useInboxPanel } from "@/state/inbox";
import type { AppState, Bot, Group, GroupTask, Task } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { t } from "@/lib/i18n";
import { ChatView } from "./ChatView";
import { GroupView } from "./GroupView";
import { ThreadPanelHeading } from "./room-feed/ThreadPanelHeading";
import { useRoomFeed, useRoomFeedHere } from "./room-feed/use-room-feed";
import { useThreadTurnStart } from "./room-feed/thread-turn-start";
import { useRoomWorkStatuses } from "./room-feed/use-room-work";
import { FEED_MIN_WIDTH } from "./room-feed/feed-fit";
import { PANEL_MIN_WIDTH, readPanelWidth, useComputerPanelResize } from "./computer-panel-resize";

const PANEL_WIDTH_KEY = "omb-thread-panel-width";
const PANEL_DEFAULT_WIDTH = 440;
const BESIDE_INBOX_DEFAULT_MAX = 400;
const NO_BOTS: readonly Bot[] = [];

/** A fork or room thread. A full detail occupies the chat area without replacing its source conversation. */
export function ForkPanel({ full = false }: { full?: boolean }) {
  const dispatch = useStoreDispatch();
  const panel = useStoreSelector(state => state.forkPanel);
  const asideRef = useRef<HTMLElement>(null);
  const focusedLoad = useRef<string | undefined>(undefined);
  const beside = useRoomFeedHere();
  const inboxOpen = useInboxPanel().open;
  // Beside the Inbox the thread starts narrower, so the chat keeps the 440 it has beside any other side panel, and a
  // width dragged there is kept apart from the one without the Inbox.
  const resize = useComputerPanelResize({
    key: inboxOpen ? `${PANEL_WIDTH_KEY}-beside-inbox` : PANEL_WIDTH_KEY,
    defaultWidth: inboxOpen ? Math.min(readPanelWidth(PANEL_WIDTH_KEY, PANEL_DEFAULT_WIDTH), BESIDE_INBOX_DEFAULT_MAX) : PANEL_DEFAULT_WIDTH,
    chatMin: panel?.kind === "group" ? FEED_MIN_WIDTH : undefined,
  });
  const width = resize.panelWidth;
  useLayoutEffect(() => {
    const aside = asideRef.current;
    if (!panel?.focusComposer || !aside) return;
    if (focusedLoad.current === panel.loadId && document.activeElement !== aside) return;
    focusedLoad.current = panel.loadId;
    focusChatPane(aside);
  }, [panel?.focusComposer, panel?.loadId, panel?.loading]);
  const owner = useStoreSelector<PanelOwner>(state => panel ? panelOwner(state, panel) : {}, sameFields);
  const { group, groupTask, bot } = owner;
  const bots = useStoreSelector(state => group ? state.bots : NO_BOTS);
  const roomShown = useStoreSelector(state => !full && state.activeView === "chat" && state.selectedId === group?.id);
  const viewer = useViewerEmail();
  const feedRoomId = useRoomFeed(group) ? group?.id : undefined;
  const threadId = panel?.threadId;
  useEffect(() => {
    if (feedRoomId && threadId) rememberRoomThread(viewer, feedRoomId, threadId);
  }, [viewer, feedRoomId, threadId]);
  const roomAccess = group && bots.some(bot => bot.yourAccess === "view" && group.memberIds.includes(bot.id)) ? "view" : undefined;
  const canWrite = useCanWriteIn(panel?.threadId ?? "", roomAccess);
  const work = useRoomWorkStatuses(beside && groupTask && !groupTask.origin && !group?.dm ? group?.id : null, bots);
  if (!panel) return null;
  const task = owner.botTask ?? groupTask;
  const fork = !beside || Boolean(task?.origin);
  const label = fork ? t("chat.forkPanel") : t("room.thread.panel");
  const close = () => {
    if (feedRoomId) rememberRoomThread(viewer, feedRoomId, null);
    dispatch({ type: "closeForkPanel" });
  };
  const roomThread = beside && !fork && Boolean(group);
  const inPlace = full;
  return (
    <aside ref={asideRef} tabIndex={panel.focusComposer ? -1 : undefined} aria-label={label} data-thread-panel={panel.threadId}
      data-feed-area={roomThread ? "" : undefined} data-thread-in-place={inPlace ? "" : undefined}
      style={beside && !inPlace ? { width, ["--side-panel-w" as string]: `${width}px` } : undefined}
      className={cn("relative flex h-full flex-col bg-app", inPlace ? "min-w-0 flex-1" : beside
        ? "shrink-0 border-s-[0.5px] border-edge md:animate-panel-beside-in motion-reduce:animate-none"
        : "w-[min(48vw,640px)] min-w-[360px] border-s border-hairline")}>
      {beside && <div hidden={inPlace}
        ref={resize.separatorRef}
        role="separator"
        aria-orientation="vertical"
        aria-label={t("room.thread.resize")}
        aria-valuemin={PANEL_MIN_WIDTH}
        aria-valuemax={resize.maxWidth}
        aria-valuenow={resize.separatorWidth ?? undefined}
        tabIndex={0}
        onKeyDown={resize.onSeparatorKeyDown}
        onPointerDown={resize.onResizeStart}
        onPointerMove={resize.onResizeMove}
        onPointerUp={resize.onResizeEnd}
        onPointerCancel={resize.onResizeEnd}
        className="absolute inset-y-0 start-0 z-30 w-1.5 cursor-col-resize hover:bg-accent/40 focus-visible:bg-accent/60"
      />}
      {beside ? (
        <header className="flex shrink-0 items-center gap-2 py-2.5 ps-4 pe-3 max-md:ps-14">
          {inPlace && roomThread && group && <button type="button" aria-label={t("room.thread.backToFeed", { name: groupDisplayName(group) })} title={t("room.thread.backToFeed", { name: groupDisplayName(group) })}
            data-thread-back="" className="ui-icon-button shrink-0" onClick={close}><ArrowLeft size={16} aria-hidden="true" /></button>}
          {!fork && group && groupTask && canWrite === true ? <ThreadPanelHeading group={group} task={groupTask} messages={panel.messages} working={Boolean(groupTask.working || groupTask.busyBotId)} work={work.get(panel.threadId)} onClose={close}
            roomShown={roomShown} /> : <div className="min-w-0 flex-1">
            <h2 dir="auto" title={task?.title} className="truncate text-[15px] font-semibold leading-5 text-ink">{task?.title ?? label}</h2>
            <p dir="auto" className="truncate text-[12px] leading-4 text-ink-secondary">{group ? groupDisplayName(group) : bot?.name}</p>
          </div>}
          {(!inPlace || !roomThread) && <button type="button" aria-label={fork ? t("chat.closeForkPanel") : t("room.thread.close")} title={fork ? t("chat.closeForkPanel") : t("room.thread.close")}
            className="ui-icon-button shrink-0" onClick={close}><X size={16} aria-hidden="true" /></button>}
        </header>
      ) : (
        <div className="flex items-center justify-between border-b border-hairline px-4 py-2 text-sm font-medium text-ink max-md:ps-14">
          <h2 dir="auto" className="min-w-0 text-start [overflow-wrap:anywhere]">{task?.title ?? t("chat.forkPanel")}</h2>
          <button type="button" aria-label={t("chat.closeForkPanel")} className="rounded p-1 text-ink-secondary hover:bg-raised hover:text-ink"
            onClick={close}><X size={16} /></button>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <PanelBody panel={panel} owner={owner} bare={beside} />
      </div>
    </aside>
  );
}

interface PanelOwner {
  bot?: Bot;
  botTask?: Task;
  group?: Group;
  groupTask?: GroupTask;
}

function panelOwner(state: AppState, panel: ForkPanelState): PanelOwner {
  const bot = panel.kind === "bot" ? state.bots.find((candidate) => candidate.id === panel.ownerId) : undefined;
  const group = panel.kind === "group" ? state.groups.find((candidate) => candidate.id === panel.ownerId) : undefined;
  const botTask = bot?.tasks?.find((candidate) => candidate.threadId === panel.threadId);
  const groupTask = group?.tasks?.find((candidate) => candidate.threadId === panel.threadId);
  return { bot, group, botTask, groupTask };
}

/** A tiled pane supplies its own frame and keeps its room controls, even on servers with room feeds. */
export function PanelChat({ panel }: { panel: ForkPanelState }) {
  const owner = useStoreSelector(state => panelOwner(state, panel), sameFields);
  useLayoutEffect(() => {
    const frame = document.activeElement;
    if (!panel.loading && frame instanceof HTMLElement && frame.dataset.paneId === panel.threadId) focusChatPane(frame);
  }, [panel.loading, panel.threadId]);
  return <PanelBody panel={panel} owner={owner} tiled />;
}

const PanelBody = memo(function PanelBody({ panel, owner, bare = false, tiled = false }: {
  panel: ForkPanelState; owner: PanelOwner; bare?: boolean; tiled?: boolean;
}) {
  const dispatch = useStoreDispatch();
  const { bot, botTask, group } = owner;
  const roomThread = owner.groupTask ?? (group?.threadId === panel.threadId ? group : undefined);
  const turnStartedAt = useThreadTurnStart(group, roomThread);

  if (panel.loading) return <p className="p-4 text-sm text-ink-secondary">{t("chat.loadingFork")}</p>;
  if (panel.loadFailed) return <div className="flex items-center gap-3 p-4 text-sm text-ink-secondary">
    <span>{t("chat.forkUnavailable")}</span>
    <button type="button" className="rounded px-2 py-1 text-ink hover:bg-raised"
      onClick={() => dispatch({ type: "openForkPanel", kind: panel.kind, ownerId: panel.ownerId, threadId: panel.threadId,
        focusComposer: panel.focusComposer, split: tiled ? "beside" : undefined })}>
      {t("chat.retry")}
    </button>
  </div>;
  if (bot && (botTask || bot.threadId === panel.threadId)) {
    const openedBot = { ...bot, threadId: panel.threadId, messages: panel.messages, activeLeafId: panel.activeLeafId, hasMore: false };
    return <ChatView key={panel.threadId} bot={openedBot} inForkPanel />;
  }
  if (group && roomThread) {
    const openedGroup = { ...group, threadId: panel.threadId, messages: panel.messages, hasMore: false,
      working: roomThread.working ?? false, busyBotId: roomThread.busyBotId ?? null,
      turnStartedAt, pinnedCwd: roomThread.pinnedCwd, pinnedMessageId: roomThread.pinnedMessageId };
    return <GroupView key={panel.threadId} group={openedGroup} inForkPanel bare={bare} />;
  }
  return <p className="p-4 text-sm text-ink-secondary">{t("chat.forkUnavailable")}</p>;
});
