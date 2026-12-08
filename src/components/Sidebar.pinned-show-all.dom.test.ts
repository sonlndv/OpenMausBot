// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialState, type Bot } from "@/state/store";
import { forgetSidebarCollapsedFoldersForTests, forgetSidebarShowAllForTests, SIDEBAR_SHOW_ALL_KEY } from "@/lib/sidebar-preferences";

vi.mock("./DesktopCapabilities", () => ({ useDesktopCapabilities: () => ({}) }));
vi.mock("@/lib/interface-mode", async (original) => ({ ...await original<typeof import("@/lib/interface-mode")>(), useAdvancedMode: () => true }));

const { BotThreadList, botRowProps } = await import("./Sidebar");
const { SidebarBotActivity } = await import("./SidebarBotActivity");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const loose = Array.from({ length: 9 }, (_, index) => ({ threadId: `loose-${index}`, title: `Loose chat ${index}`, createdAt: 100 + index }));
const filed = [
  { threadId: "filed-pinned", title: "Filed pinned", createdAt: 1_000, projectId: "folder", pinned: true },
  { threadId: "filed-plain", title: "Filed plain", createdAt: 1_001, projectId: "folder" },
];
const bot: Bot = {
  id: "maus", threadId: "loose-8", name: "Maus", title: "", description: "", notifications: true,
  color: "green", unread: false, messages: [], modelSelection: { instanceId: "fake", model: "test" },
  projects: [{ id: "folder", name: "Taxes" }],
  tasks: [...loose, ...filed],
};
const withArchive = { ...bot, tasks: bot.tasks!.map((task) => task.threadId === "loose-0" ? { ...task, archivedAt: 200 } : task) };
const crowded: Bot = {
  ...bot,
  threadId: "loose-12",
  tasks: [
    ...Array.from({ length: 13 }, (_, index) => ({ threadId: `loose-${index}`, title: `Loose chat ${index}`, createdAt: 100 + index, unread: true, pinned: index < 2 })),
    ...filed.map((task) => task.threadId === "filed-plain" ? { ...task, archivedAt: 1 } : task),
  ],
};

let host: HTMLElement;
let root: Root;
const render = async (candidate: Bot = bot, query = "") => act(async () => {
  root.render(createElement(BotThreadList, { ...botRowProps(initialState, vi.fn(), candidate, { density: "comfortable", query, onMenu: vi.fn() }), selected: true }));
});
const mount = async (candidate: Bot = bot, query = "") => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await render(candidate, query);
};
const unmount = async () => {
  await act(async () => { root.unmount(); });
  host.remove();
};
const button = (label: string) => [...host.querySelectorAll("button")]
  .find((element) => element.textContent?.trim() === label || element.getAttribute("aria-label") === label);
const click = async (label: string) => {
  const target = button(label);
  expect(target, label).toBeTruthy();
  await act(async () => { target!.click(); });
};
const saved = () => JSON.parse(localStorage.getItem(SIDEBAR_SHOW_ALL_KEY) ?? "[]");

beforeEach(() => {
  localStorage.clear();
  forgetSidebarShowAllForTests();
  forgetSidebarCollapsedFoldersForTests();
});
afterEach(() => { document.body.innerHTML = ""; });

describe("a bot's Show all threads with archived history", () => {
  it("stays on after the list unmounts (bot collapsed or app reloaded) until Show fewer", async () => {
    await mount(withArchive);
    expect(host.textContent).not.toContain("Loose chat 0");
    await click("Show all 11 threads");
    expect(host.textContent).toContain("Loose chat 0");
    await unmount();

    forgetSidebarShowAllForTests(); // read it back from storage, as a reload would
    expect(saved()).toEqual(["maus"]);
    await mount(withArchive);
    expect(host.textContent).toContain("Loose chat 0");
    expect(button("Show all 11 threads")).toBeUndefined();

    await click("Show fewer threads");
    expect(host.textContent).not.toContain("Loose chat 0");
    expect(button("Show all 11 threads")).toBeTruthy();
    expect(saved()).toEqual([]);
    await unmount();
  });

  it("reads a change another window saved while no list was showing", async () => {
    await mount(withArchive);
    await click("Show all 11 threads");
    await unmount();

    localStorage.setItem(SIDEBAR_SHOW_ALL_KEY, "[]"); // another window picked Show fewer meanwhile
    await mount(withArchive);
    expect(host.textContent).not.toContain("Loose chat 0");
    expect(button("Show all 11 threads")).toBeTruthy();
    await unmount();
  });
});

describe("a bot's ungrouped threads", () => {
  const looseRows = () => [...host.querySelectorAll('[data-sidebar-thread-row^="loose-"]')];

  it("keeps every loose thread in a five-row scroll area, without hiding any behind Show all", async () => {
    const ordinary: Bot = {
      ...bot,
      threadId: "loose-14",
      tasks: Array.from({ length: 15 }, (_, index) => ({ threadId: `loose-${index}`, title: `Loose chat ${index}`, createdAt: 100 + index })),
    };
    const boxes = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const rows = this.closest("[data-sidebar-thread-viewport]")?.querySelectorAll("[data-thread-list-item]");
      const index = rows ? Array.from(rows).indexOf(this) : -1;
      return new DOMRect(0, Math.max(0, index) * 28, 180, index < 0 ? 0 : 26);
    });
    try {
      await mount(ordinary);
      const viewport = host.querySelector<HTMLElement>("[data-sidebar-thread-viewport]")!;
      expect(viewport.style.maxHeight).toBe(`${4 * 28 + 26}px`);
      expect(viewport.querySelectorAll("[data-sidebar-thread-row]")).toHaveLength(15);
      expect(button("Show all 15 threads")).toBeUndefined();
    } finally {
      boxes.mockRestore();
      await unmount();
    }
  });

  it("keeps archived history available separately, in place for Show all, search and bulk selection", async () => {
    await mount(crowded);
    expect(looseRows()).toHaveLength(13);
    expect(host.textContent).toContain("Filed pinned");
    expect(host.textContent).not.toContain("Filed plain");
    await click("Expand Archived threads");
    expect(host.querySelector("[data-sidebar-archived-threads]")?.textContent).toContain("Filed plain");
    await click("Show all 15 threads");
    expect(host.querySelector("[data-sidebar-project]")?.textContent).toContain("Filed plain");
    expect(host.querySelectorAll("[data-sidebar-thread-row]")).toHaveLength(15);
    await click("Show fewer threads");
    await render(crowded, "Filed plain");
    expect(host.querySelector("[data-sidebar-project]")?.textContent).toContain("Filed plain");
    expect(looseRows()).toHaveLength(0);
    await render(crowded);
    await click("Select threads");
    expect(host.querySelectorAll("[data-sidebar-thread-row]")).toHaveLength(15);
    await click("Done");
    await unmount();
  });
});

describe("a bot's main thread", () => {
  const rows = () => [...host.querySelectorAll("[data-sidebar-thread-row]")].map((row) => row.getAttribute("data-sidebar-thread-row"));

  it("keeps a designated thread reachable in normal order without showing history", async () => {
    await mount({ ...bot, mainThreadId: "loose-0" });
    expect(button("Show all 11 threads")).toBeUndefined();
    expect(rows()).toEqual(["filed-pinned", "filed-plain", ...loose.map((task) => task.threadId).reverse()]);
    expect(host.querySelector("[data-main-thread-mark]")).toBeNull();
    await unmount();
  });

  it("leaves the thread in its folder below pinned threads", async () => {
    await mount({ ...bot, mainThreadId: "filed-plain" });
    expect(rows().slice(0, 2)).toEqual(["filed-pinned", "filed-plain"]);
    expect(rows().filter((id) => id === "filed-plain")).toHaveLength(1);
    await click("Collapse Taxes threads");
    expect(rows()).not.toContain("filed-plain");
    expect(rows()[0]).toBe("filed-pinned");
    await unmount();
  });

  it("ranks folders using their pinned threads even when one is designated main", async () => {
    const folders = () => [...host.querySelectorAll("[data-sidebar-folder-row]")].map((row) => row.getAttribute("data-sidebar-folder-row"));
    await mount({ ...bot, mainThreadId: "later-pinned",
      projects: [...bot.projects!, { id: "later", name: "Later" }],
      tasks: [...bot.tasks!, { threadId: "later-pinned", title: "Later pinned", createdAt: 2_000, projectId: "later", pinned: true }],
    });
    expect(folders()).toEqual(["later", "folder"]);
    await unmount();
  });

  it("hides the badge on a collapsed web bot too", () => {
    const html = renderToStaticMarkup(createElement(SidebarBotActivity, {
      bot: { ...bot, mainThreadId: "filed-pinned" }, rowThreadId: bot.threadId, density: "comfortable", pendingQueued: {}, dispatch: vi.fn(),
    }));
    expect(html).toContain("Filed pinned");
    expect(html).not.toContain("data-main-thread-mark");
  });
});

describe("a collapsed folder", () => {
  it("keeps showing its pinned threads and hides the rest", async () => {
    await mount();
    expect(host.textContent).toContain("Filed plain");
    await click("Collapse Taxes threads");
    expect(host.textContent).toContain("Filed pinned");
    expect(host.textContent).not.toContain("Filed plain");
    await unmount();
  });
});

describe("a collapsed bot's pinned thread", () => {
  it("is marked pinned, not unread, when nothing is going on in it", () => {
    const html = renderToStaticMarkup(createElement(SidebarBotActivity, {
      bot, rowThreadId: bot.threadId, density: "comfortable", pendingQueued: {}, dispatch: vi.fn(),
    }));
    expect(html).toContain('aria-label="Maus: Filed pinned · Pinned"');
    expect(html).not.toContain("Unread");
  });
});
