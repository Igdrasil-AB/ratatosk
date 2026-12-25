import { afterEach, describe, expect, it } from "vitest";
import { discoverSupplierInTab, SupplierDiscoveryError } from "../../collector/src/platform/discovery";
import { createSimulation, type PortalRoute } from "../support/portal-simulator";

let active: { restore(): void } | undefined;
afterEach(() => active?.restore());

async function search(entry: Partial<PortalRoute>, others: PortalRoute[] = []) {
  const origin = "https://vendor.example";
  const simulation = createSimulation({
    name: "a list in front of the person",
    origin,
    entryPath: "/start",
    routes: [{ path: "/start", hydrateMs: 100, html: "<html><body><h1>Invoices</h1></body></html>", ...entry }, ...others],
  });
  active = simulation;
  simulation.install();
  const found = await discoverSupplierInTab(simulation.entryTabId, origin, { mode: "fast" }).catch((error: unknown) => error);
  return { found, paths: simulation.trace.probes.map((probe) => new URL(probe.url).pathname) };
}

describe("when the page in front of the person already shows the invoices", () => {
  it("guesses no other address and says they could not be opened", async () => {
    const { found, paths } = await search({ invoiceRows: 5 });
    expect(found).toBeInstanceOf(SupplierDiscoveryError);
    expect((found as SupplierDiscoveryError).seen).toBe("cannot_open");
    expect(paths).not.toContain("/billing");
  });

  it("still reads a page that this one links to", async () => {
    const { found, paths } = await search(
      { invoiceRows: 5, navigations: [{ href: "/archive", label: "Billing and invoices" }] },
      [{ path: "/archive", hydrateMs: 100, html: '<html><body><h1>Invoices</h1><a href="/d/july.pdf">Download</a></body></html>' }],
    );
    expect(paths).toContain("/archive");
    expect(found).toHaveProperty("candidates");
  });

  it.each([0, 1])("guesses as before when it shows %i rows", async (invoiceRows) => {
    const { found, paths } = await search({ invoiceRows });
    expect((found as SupplierDiscoveryError).seen).toBeUndefined();
    expect(paths).toContain("/billing");
  });
});
