// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { createAppStore } from "@/state/app-store";
import { initialState, reducer, type Action, type AppState, type Message } from "@/state/store";
import { StoreSourceContext, type StoreSource } from "@/state/store-context";
import { useStoreSelector } from "@/state/store-select";
import { useTranscriptViewport } from "./use-transcript-viewport";

function Transcript() {
  const messages = useStoreSelector(state => state.workspacePanes!.panels.source!.messages);
  const view = useTranscriptViewport({ ownerId: "bot", threadId: "source", messages, pinOn: [] });
  return createElement("div", { ref: view.scrollRef }, createElement("div", { ref: view.transcriptRef },
    view.windowedMessages.map(row => createElement("div", { key: row.id, "data-mid": row.id }, createElement("span", null, row.text)))));
}

it("lands on the requested row when an older fork batch arrives after the initial DOM retries would have expired", () => {
  const store = createAppStore<AppState, Action, never>(reducer, initialState);
  const source: StoreSource = { ...store, flushBotPatches: vi.fn(), refreshInstances: vi.fn(), refreshModels: vi.fn() };
  const row = (id: string): Message => ({ id, at: 1, role: "user", kind: "text", text: id });
  const tail = Array.from({ length: 150 }, (_, index) => row(`later-${index}`));
  store.dispatch({ type: "openForkPanel", kind: "bot", ownerId: "bot", threadId: "source", split: "beside", loadId: "visit" });
  store.dispatch({ type: "focusMessage", threadId: "source", messageId: "original" });
  const loaded = (messages: Message[], olderPending: boolean) => store.dispatch({ type: "forkPanelLoaded", threadId: "source", loadId: "visit", activeLeafId: null, messages, olderPending });
  loaded(tail, true);
  const container = document.createElement("div");
  const root = createRoot(container);
  vi.useFakeTimers();
  try {
    flushSync(() => root.render(createElement(StoreSourceContext, { value: source }, createElement(Transcript))));
    vi.advanceTimersByTime(5_000);
    expect(store.getState().focusMessage?.consumed).toBe(false);
    flushSync(() => loaded([row("original"), ...tail], false));
    expect(container.querySelector('[data-mid="original"]')?.textContent).toBe("original");
    expect(store.getState().focusMessage?.consumed).toBe(true);
  } finally {
    flushSync(() => root.unmount());
    vi.useRealTimers();
  }
});
