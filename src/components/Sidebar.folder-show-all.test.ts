import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { initialState, type Bot } from "@/state/store";

vi.mock("./DesktopCapabilities", () => ({ useDesktopCapabilities: () => ({}) }));
vi.mock("@/lib/interface-mode", async (original) => ({ ...await original<typeof import("@/lib/interface-mode")>(), useAdvancedMode: () => true }));

const { BotThreadList, botRowProps } = await import("./Sidebar");

const loose = Array.from({ length: 7 }, (_, index) => ({ threadId: `loose-${index}`, title: `Loose chat ${index}`, createdAt: 100 + index }));
const bot = (filed: NonNullable<Bot["tasks"]>): Bot => ({
  id: "maus", threadId: "loose-6", name: "Maus", title: "", description: "", notifications: true,
  color: "green", unread: false, messages: [], modelSelection: { instanceId: "fake", model: "test" },
  projects: [{ id: "folder", name: "Taxes" }],
  tasks: [...loose, ...filed],
});
const render = (value: Bot, query = "") => renderToStaticMarkup(createElement(BotThreadList, {
  ...botRowProps(initialState, vi.fn(), value, { density: "comfortable", query, onMenu: vi.fn() }), selected: true,
}));

describe("folder and loose threads share one list", () => {
  const older = [
    { threadId: "filed-1", title: "Filed chat 1", createdAt: 1, projectId: "folder" },
    { threadId: "filed-2", title: "Filed chat 2", createdAt: 2, projectId: "folder" },
  ];

  it("lists even the oldest filed chats before newer loose ones, without a history action", () => {
    const html = render(bot(older));
    const ids = [...html.matchAll(/data-sidebar-thread-row="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toEqual(["filed-2", "filed-1", ...loose.map((task) => task.threadId).reverse()]);
    expect(html).not.toContain("Show all");
  });

  it("searches older matches without displaying unrelated loose chats", () => {
    const html = render(bot(older), "Filed");
    expect(html).toContain("Filed chat 1");
    expect(html).toContain("Filed chat 2");
    expect(html).not.toContain("Loose chat");
  });
});
