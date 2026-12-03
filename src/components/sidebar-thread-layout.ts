import { useLayoutEffect, useRef } from "react";
import type { BotProject } from "@/state/store";

export const NO_FOLDERS: BotProject[] = [];

export function orderedThreadFolders(projects: BotProject[], tasks: readonly { projectId?: string }[], query: string) {
  if (query || projects.length < 2) return projects;
  const rank = new Map<string, number>();
  for (const { projectId } of tasks) {
    if (projectId && !rank.has(projectId)) rank.set(projectId, rank.size);
  }
  return [...projects].sort((a, b) => (rank.get(a.id) ?? rank.size) - (rank.get(b.id) ?? rank.size));
}

export function useThreadViewport(canOverflow: boolean) {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frame = viewport.current;
    const content = frame?.firstElementChild;
    if (!canOverflow || !frame || !content) return;
    let fifth: Element | undefined;
    const measure = () => {
      frame.style.maxHeight = fifth ? `${fifth.getBoundingClientRect().bottom - content.getBoundingClientRect().top}px` : "";
    };
    const size = new ResizeObserver(measure);
    const track = () => {
      const rows = content.querySelectorAll("[data-thread-list-item]");
      fifth = rows.length > 5 ? rows[4] : undefined;
      size.disconnect();
      if (fifth) {
        size.observe(content);
        for (let i = 0; i < 5; i++) size.observe(rows[i]!);
      }
      measure();
    };
    track();
    const structure = new MutationObserver(track);
    structure.observe(content, { childList: true, subtree: true });
    return () => { structure.disconnect(); size.disconnect(); frame.style.maxHeight = ""; };
  }, [canOverflow]);
  return viewport;
}
