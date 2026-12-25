import { afterEach, describe, expect, it, vi } from "vitest";
import { waitForSupplierTabCommit } from "../../collector/src/platform/browser-dom-driver";

afterEach(() => vi.unstubAllGlobals());

function fakeTabs() {
  const listeners = new Set<(tabId: number) => void>();
  const pending: Array<(tab: { status: string; url: string }) => void> = [];
  vi.stubGlobal("chrome", {
    tabs: {
      get: () => new Promise((resolve) => pending.push(resolve)),
      onUpdated: {
        addListener: (listener: (tabId: number) => void) => listeners.add(listener),
        removeListener: (listener: (tabId: number) => void) => listeners.delete(listener),
      },
    },
  });
  const answer = async (tab: { status: string; url: string }) => {
    pending.shift()?.(tab);
    await new Promise((done) => setTimeout(done, 0));
  };
  return { answer, update: () => listeners.forEach((listener) => listener(7)), listeners };
}

describe("waiting for the supplier page", () => {
  it("sees a page that finishes while the tab is being read", async () => {
    const tabs = fakeTabs();
    const commit = waitForSupplierTabCommit(7, "https://vendor.example/billing", 300);
    // Chrome reports the finished page now. The answer on its way is older.
    tabs.update();
    await tabs.answer({ status: "loading", url: "https://vendor.example/billing" });
    await tabs.answer({ status: "complete", url: "https://vendor.example/billing" });
    await expect(commit).resolves.toBeUndefined();
    expect(tabs.listeners.size).toBe(0);
  });

  it("does not take the blank page or another site for the supplier", async () => {
    const tabs = fakeTabs();
    const commit = waitForSupplierTabCommit(7, "https://vendor.example/billing", 60);
    await tabs.answer({ status: "complete", url: "about:blank" });
    tabs.update();
    await tabs.answer({ status: "complete", url: "https://login.example/" });
    await expect(commit).rejects.toThrow("navigation timed out");
  });
});
