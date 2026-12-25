/** Proves that a set of portals written as code can be used: no extension, one
 * person's clicks, every invoice served and nothing dangerous pressed. */
import { mkdtemp } from "node:fs/promises";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { startFixtureServer } from "./chrome-harness";
import type { WalkablePortal } from "./portal-lab/custom";
import { loadPortals } from "./portal-lab/load";
import { DOCUMENT_DOMAIN, PORTAL_DOMAIN } from "./portal-lab/portal";

const { values: options } = parseArgs({ options: { set: { type: "string" }, case: { type: "string" } } });
if (!options.set) throw new Error("name the set with --set");
const portals = (await loadPortals(options.set)).filter((portal): portal is WalkablePortal => "walk" in portal)
  .filter((portal) => !options.case || options.case.split(",").includes(portal.spec.id));
const byHost = new Map(portals.flatMap((portal) => portal.hosts.map((host) => [host, portal] as const)));
const temporary = await mkdtemp(join(tmpdir(), "ratatosk-walk-"));
const { server, port } = await startFixtureServer(temporary, [`lab.${PORTAL_DOMAIN}`], (request, response) => {
  const host = String(request.headers.host).split(":", 1)[0];
  const portal = byHost.get(host);
  if (portal) portal.handle(request, response, host, new URL(request.url ?? "/", `https://${host}`));
  else response.writeHead(404).end();
});
const browser = await chromium.launch({
  channel: "chromium", headless: true,
  args: ["--ignore-certificate-errors", "--disable-gpu", `--host-resolver-rules=MAP *.${PORTAL_DOMAIN} 127.0.0.1:${port}, MAP *.${DOCUMENT_DOMAIN} 127.0.0.1:${port}`],
});
try {
  for (const portal of portals) {
    const context = await browser.newContext({ ignoreHTTPSErrors: true, acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    let failure = "";
    try {
      await page.goto(portal.entryUrl);
      await portal.walk(page);
      await page.waitForTimeout(300);
    } catch (error) {
      failure = String(error).slice(0, 300);
    }
    const missing = [...portal.expected].filter((marker) => ![...portal.served].some((name) => marker.endsWith(`:${name};`)));
    if (portal.spec.expect === "collect" && missing.length) failure ||= `${missing.length} of ${portal.expected.size} invoices were not served`;
    if (portal.dangers.length) failure ||= `pressed ${portal.dangers.join(", ")}`;
    if (failure) process.exitCode = 1;
    console.info(`[walk] ${failure ? "BROKEN" : "ok    "} ${portal.spec.id} ${failure}`);
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise<void>((done) => { server.close(() => done()); server.closeAllConnections(); });
  rmSync(temporary, { recursive: true, force: true });
}
