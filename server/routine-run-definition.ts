import { RESULTS_NEW_THREAD } from "../shared/routines.ts";
import { cloneAttachments } from "./routine-attachments.ts";
import { routineComputer } from "./routine-computer.ts";
import type { Routine, RoutineInput, RoutineManagerOptions, RoutineRun } from "./routines.ts";

export type ResultsThreadAllocation = { botId: string; threadId: string };

/** Applies a saved destination choice to `routine`; returns how a failed save discards a thread the choice just opened. */
export function applyResultsInput(
  options: Pick<RoutineManagerOptions, "resolveResultsThread" | "createResultsThread" | "discardResultsThread" | "isResultsThread">,
  routine: Routine,
  value: RoutineInput["resultsThreadId"],
  fromChatCard: boolean,
): (() => void) | undefined {
  if (routine.target !== "bot") {
    if (value != null) throw Object.assign(new Error("Results threads are only available for bot routines"), { status: 400 });
    delete routine.resultsThreadId;
    return;
  }
  if (value === undefined) return;
  if (value === null) {
    const destination = options.resolveResultsThread?.(routine, true);
    // A confirmed card's explicit default_chat means the bot's default chat, not the personal last-report setting.
    if (fromChatCard && destination?.main) {
      routine.resultsThreadId = destination.threadId;
      return;
    }
    if (!destination || destination.main) {
      delete routine.resultsThreadId;
      return;
    }
    routine.resultsThreadId = destination.threadId;
    return () => options.discardResultsThread?.(routine.botId, destination.threadId);
  }
  if (value === RESULTS_NEW_THREAD) {
    const threadId = options.createResultsThread?.(routine);
    if (!threadId) throw Object.assign(new Error("A new results thread is not available here. Choose another destination."), { status: 400 });
    routine.resultsThreadId = threadId;
    return () => options.discardResultsThread?.(routine.botId, threadId);
  }
  if (typeof value !== "string" || !value.trim() || !options.isResultsThread?.(routine.botId, value.trim())) {
    throw Object.assign(new Error("Choose a visible results thread belonging to this bot"), { status: 400 });
  }
  routine.resultsThreadId = value.trim();
  return;
}

export function resolveRoutineResultsThread(
  routine: Routine,
  resolve: RoutineManagerOptions["resolveResultsThread"],
  allocations: ResultsThreadAllocation[],
  now: number,
  sourceThreadId = routine.sourceThreadId,
): string | undefined {
  if (routine.target !== "bot" || !resolve) return routine.resultsThreadId;
  const destination = resolve({ ...routine, sourceThreadId }, false);
  // Neither a remembered report nor a fallback for an unavailable pin becomes the routine's saved choice.
  if (destination?.previous || destination?.pinnedMissing) return destination.threadId;
  const own = destination?.main ? undefined : destination?.threadId;
  if (own !== routine.resultsThreadId) {
    if (own) allocations.push({ botId: routine.botId, threadId: own });
    if (own) routine.resultsThreadId = own;
    else delete routine.resultsThreadId;
    routine.updatedAt = Math.max(now, routine.updatedAt + 1);
  }
  return destination?.threadId;
}

export function routineRunDefinition(routine: Routine): Pick<RoutineRun,
  "routineName" | "prompt" | "durationMinutes" | "timeoutMinutes" | "attachments" | "target" | "groupId" | "botId" | "runOn" | "access" | "deliver" | "sameConversation" | "computer" | "useLentComputer"> {
  return {
    routineName: routine.name,
    prompt: routine.prompt,
    durationMinutes: routine.durationMinutes,
    ...(routine.timeoutMinutes === undefined ? {} : { timeoutMinutes: routine.timeoutMinutes }),
    attachments: cloneAttachments(routine.attachments),
    target: routine.target,
    groupId: routine.groupId,
    botId: routine.botId,
    runOn: routine.runOn ?? "maus",
    access: routine.access,
    deliver: routine.deliver,
    sameConversation: routine.sameConversation ? true : undefined,
    computer: routineComputer(routine.computer, routine),
    ...runLent(routine),
  };
}

/** The opt-in a run carries, read when it is queued while the routine is on: unchecking it clears queued runs, and
 * turning the routine off cancels them, so the occurrence that uses up a schedule keeps the opt-in it was queued with. */
export function runLent(routine: Pick<Routine, "target" | "enabled" | "useLentComputer"> | undefined): Pick<RoutineRun, "useLentComputer"> {
  return { useLentComputer: routine?.target === "bot" && routine.enabled && routine.useLentComputer === true ? true : undefined };
}

/** The runs of a routine that have not started lose the opt-in the moment it is unchecked; the caller tells their cards. */
export function clearQueuedLent(runs: RoutineRun[], routineId: string): RoutineRun[] {
  const cleared = runs.filter((run) => run.routineId === routineId && run.status === "queued" && run.useLentComputer === true);
  for (const run of cleared) delete run.useLentComputer;
  return cleared;
}
