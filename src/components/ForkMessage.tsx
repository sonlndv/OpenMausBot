import { GitFork } from "lucide-react";
import { useMemo, type Dispatch } from "react";
import { ACTION_ICON, type MessageMenuItem } from "./MessageActions";
import { t } from "@/lib/i18n";
import { localizedTaskTitle } from "@/lib/task-title";
import type { ForkOrigin } from "../../shared/wire";
import type { Action, AppState } from "@/state/store";
import { sameItems, useStoreDispatch, useStoreSelector } from "@/state/store-select";

type Owner = { kind: "bot" | "group"; ownerId: string; threadId: string; messageId: string };

export function forkMessageItem(owner: Owner, dispatch: Dispatch<Action>, disabled: boolean): MessageMenuItem {
  return {
    key: "fork-conversation",
    icon: <GitFork {...ACTION_ICON} />,
    label: t("chat.forkConversation"),
    disabled,
    onSelect: () => dispatch({ type: "forkMessage", ...owner }),
  };
}

export function ForkOriginLink({ kind, ownerId, origin, tasks }: {
  kind: Owner["kind"]; ownerId: string; origin: ForkOrigin; tasks?: readonly { threadId: string; title: string }[];
}) {
  const dispatch = useStoreDispatch();
  const source = tasks?.find(task => task.threadId === origin.threadId);
  if (!source) return null;
  return <button type="button" onClick={() => {
    dispatch({ type: "openForkPanel", kind, ownerId, threadId: origin.threadId });
    dispatch({ type: "focusMessage", threadId: origin.threadId, messageId: origin.messageId });
  }} className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded px-1 text-start text-xs text-accent hover:underline focus-visible:outline-focus">
    <GitFork size={14} aria-hidden="true" className="shrink-0" />
    <span className="[overflow-wrap:anywhere]">{t("chat.citation.goToSource")} · <bdi>{localizedTaskTitle(source.title)}</bdi></span>
  </button>;
}

const NO_FORKS: never[] = [];

/** A null message: forks from any message of the thread. */
function forksOf(state: AppState, owner: Omit<Owner, "messageId"> & { messageId: string | null }) {
  const tasks = owner.kind === "bot"
    ? state.bots?.find((bot) => bot.id === owner.ownerId)?.tasks
    : state.groups?.find((group) => group.id === owner.ownerId)?.tasks;
  return tasks?.filter((task) => task.origin?.threadId === owner.threadId && (owner.messageId === null || task.origin.messageId === owner.messageId)) ?? NO_FORKS;
}

/** The messages of a thread that conversations were forked from: one read for the whole transcript. */
export function useForkedMessages(kind: Owner["kind"], ownerId: string, threadId: string): ReadonlySet<string> {
  const ids = useStoreSelector((state) => forksOf(state, { kind, ownerId, threadId, messageId: null }).map((task) => task.origin!.messageId), sameItems);
  return useMemo(() => new Set(ids), [ids]);
}

export function ForkLinks(owner: Owner) {
  const dispatch = useStoreDispatch();
  const forks = useStoreSelector((state) => forksOf(state, owner), sameItems);
  if (!forks.length) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1" data-testid="fork-links">
      {forks.map((fork) => (
        <button key={fork.threadId} type="button"
          className="max-w-full truncate rounded-full border border-hairline px-2 py-0.5 text-[12px] text-ink-secondary hover:bg-raised hover:text-ink touch:min-h-10"
          onClick={() => dispatch({ type: "openForkPanel", kind: owner.kind, ownerId: owner.ownerId, threadId: fork.threadId })}>
          <GitFork size={12} aria-hidden="true" className="me-1 inline" />{t("chat.openFork", { title: fork.title })}
        </button>
      ))}
    </div>
  );
}
