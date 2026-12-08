import { localizedTaskTitle } from "@/lib/task-title";
import { ChevronRight, Lock, UserRound, Users } from "lucide-react";
import { useEffect, type ComponentProps } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { awayFromMainThread } from "@/state/thread-navigation";
import { WorkspaceThreadPicker } from "./WorkspaceThreadPicker";
import { useComposerFocused } from "@/lib/composer-focus";
import { BotSettingsDialog, preloadOverNetwork } from "./lazy-screens";
import { BotAvatar } from "./Avatar";
import { ELEVATED_FLOAT } from "./elevated";
import { sidebarBotActivityTasks } from "./SidebarBotActivity";
import { sharedChatAudience } from "./TeamPrivateChatsLine";
import { ThreadSwitcherPill, type ArchiveOpenThread } from "./ThreadSwitcherPill";
import { useSelectThreadPane } from "./OpenPaneActions";
import { UndoToast, useUndoToast } from "./UndoToast";
import { MemoryLimitMark } from "./MemoryLimitMark";

/** The factory title a new conversation starts with. */
const UNTITLED = "New thread";
const CHEVRON_MOTION = "duration-[140ms] ease-[cubic-bezier(.22,1,.36,1)]";
const COMPOSER_GLANCE = { x: 0, y: 0.36 } as const;

export type ChatHeadPrivacy = { kind: "private" } | { kind: "ownHelper" } | { kind: "shared"; team: string; onlyPeopleAdded?: boolean; department?: string; plusPeople?: boolean; sharedWith?: string } | null;

const PRIVACY_ICONS = { private: Lock, ownHelper: UserRound, shared: Users } as const;

function privacyLabelOf(privacy: ChatHeadPrivacy): string | null {
  switch (privacy?.kind) {
    case "private": return t("team.privateHeader");
    case "ownHelper": return t("team.ownHelperHeader");
    case "shared": return sharedChatAudience(privacy.team, privacy.onlyPeopleAdded, privacy.sharedWith, privacy.department, privacy.plusPeople);
    default: return null;
  }
}

export function ChatHeadPill({ bot, avatar, privacy, onToggle, threadTitle, switcher = false, memoryAlert }: {
  bot: Bot;
  switcher?: boolean;
  avatar: Pick<ComponentProps<typeof BotAvatar>, "state" | "motion" | "motionKey" | "animated">;
  privacy: ChatHeadPrivacy;
  threadTitle?: string;
  onToggle: (open: boolean) => void;
  memoryAlert?: string | null;
}) {
  const pendingQueued = useStoreSelector((state) => state.pendingQueued);
  const composerFocused = useComposerFocused(bot.threadId);
  const glance = composerFocused && !bot.busy ? COMPOSER_GLANCE : undefined;
  useEffect(() => { if (!switcher) preloadOverNetwork(BotSettingsDialog); }, [switcher]);
  const dispatch = useStoreDispatch();
  const selectPane = useSelectThreadPane();
  const [toast, setToast] = useUndoToast();
  const archive: ArchiveOpenThread = (threadId, next) => {
    if (!selectPane(bot.id, next)) dispatch({ type: "switchTask", botId: bot.id, threadId: next });
    dispatch({ type: "updateTask", botId: bot.id, threadId, patch: { archivedAt: Date.now() } });
    setToast({ text: t("sidebar.threads.hidden"), undo: () => {
      dispatch({ type: "updateTask", botId: bot.id, threadId, patch: { archivedAt: null } });
      if (!selectPane(bot.id, threadId)) dispatch({ type: "switchTask", botId: bot.id, threadId });
    } });
  };
  const memoryMark = memoryAlert && <MemoryLimitMark label={memoryAlert} onOpen={() => onToggle(true)} />;
  const notice = <UndoToast toast={toast} onDone={() => setToast(null)} />;
  const elsewhere = sidebarBotActivityTasks(bot, pendingQueued).filter((task) => task.threadId !== bot.threadId).length;
  const privacyLabel = privacyLabelOf(privacy);
  const PrivacyIcon = privacy ? PRIVACY_ICONS[privacy.kind] : Users;
  const face = <BotAvatar bot={bot} size={28} {...avatar} glance={glance} />;
  const badges = <>
    {privacyLabel && (
      <span data-chathead-privacy={privacy?.kind} title={privacyLabel} className="flex shrink-0 text-ink-tertiary">
        <PrivacyIcon size={13} aria-hidden="true" />
        <span className="sr-only">{privacyLabel}</span>
      </span>
    )}
    {elsewhere > 0 && (
      <span role="img" data-chathead-elsewhere aria-label={t("task.otherActivity", { count: elsewhere })} className="size-1.5 shrink-0 rounded-full bg-accent" />
    )}
  </>;
  if (switcher) return <><ThreadSwitcherPill key={bot.id} bot={bot} avatar={face} badges={badges} onArchive={archive} />{memoryMark}{notice}</>;

  const title = bot.tasks?.find((task) => task.threadId === bot.threadId)?.title;
  // Simple mode calls an untitled conversation what it is, never a "thread".
  const conversation = threadTitle ?? (!awayFromMainThread(bot, false) ? (privacy?.kind === "shared" ? t("task.sharedChat") : null)
    : !title || title === UNTITLED ? t("task.untitledChat") : localizedTaskTitle(title));
  return (
    <div data-chathead-pill className={cn("phone-header-surface flex min-w-0 max-w-full items-center rounded-full text-ink max-md:min-h-11", ELEVATED_FLOAT)}>
      <WorkspaceThreadPicker key={bot.id} owner={bot} onProfile={() => onToggle(true)} onArchive={archive}>
        {face}
        <span dir="auto" className="min-w-0 truncate text-[14px] font-medium leading-5 max-md:text-base max-md:font-semibold">{bot.name}</span>
        {badges}
        {!conversation && (
          // Hidden at rest and folded into the gap, so the pill stays tight; it slides in on hover or keyboard focus.
          <span aria-hidden="true" data-chathead-chevron className={cn("-ml-2 flex w-0 shrink-0 overflow-hidden opacity-0 transition-[width,margin,opacity] group-hover:-ml-0.5 group-hover:w-3 group-hover:opacity-100 group-focus-visible:-ml-0.5 group-focus-visible:w-3 group-focus-visible:opacity-100", CHEVRON_MOTION)}>
            <ChevronRight size={12} className="shrink-0 text-ink-tertiary" />
          </span>
        )}
      </WorkspaceThreadPicker>
      {memoryMark}
      {conversation && <>
        <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-ink-tertiary rtl:-scale-x-100" />
        <WorkspaceThreadPicker key={bot.threadId} owner={bot} title={conversation} onArchive={archive} />
      </>}
      {notice}
    </div>
  );
}
