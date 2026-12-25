/** Runs one part of the portal lab in one Chromium. `run-portals.ts` is the command to use. */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import type { BrowserContext, Page, Worker } from "playwright-core";
import pkg from "../package.json";
import { activeTabId, extensionDownloads, launchExtension, sendExtensionMessage, sendRawExtensionMessage, startFixtureServer } from "./chrome-harness";
import { unpackArtifact } from "./portal-lab/artifact";
import { loadPortals } from "./portal-lab/load";
import { DOCUMENT_DOMAIN, handleStripe, PORTAL_DOMAIN, STRIPE_HOSTS, type Portal } from "./portal-lab/portal";
import { countWrong, judge, strays, type Observation, type PortalResult } from "./portal-lab/score";

const { values: options } = parseArgs({ options: {
  artifact: { type: "string", default: `artifacts/ratatosk-collector-v${pkg.version}.zip` },
  case: { type: "string" },
  set: { type: "string", default: "shapes" },
  shard: { type: "string", default: "1/1" },
  guided: { type: "boolean", default: false },
  out: { type: "string", default: "reports/portals/part.json" },
  verbose: { type: "boolean", default: false },
} });

const CONNECT_LIMIT_MS = 90_000;
const wanted = options.case?.split(",");
const [shard, shards] = options.shard.split("/").map(Number);
const portals = (await loadPortals(options.set)).filter((portal, index) => wanted ? wanted.includes(portal.spec.id) : index % shards === shard - 1);
if (!portals.length || (wanted && portals.length !== wanted.length)) throw new Error("no such portal");
const byHost = new Map(portals.flatMap((portal) => portal.hosts.map((host) => [host, portal] as const)));

const temporary = await mkdtemp(join(tmpdir(), "ratatosk-portals-"));
const hosts = [...byHost.keys()];
const { server, port } = await startFixtureServer(temporary, [`lab.${PORTAL_DOMAIN}`], (request, response) => {
  const host = String(request.headers.host).split(":", 1)[0];
  const url = new URL(request.url ?? "/", `https://${host}`);
  if (STRIPE_HOSTS.includes(host)) return handleStripe(portals, response, url);
  const portal = byHost.get(host);
  if (!portal) return void response.writeHead(404).end();
  portal.handle(request, response, host, url);
});
let context: BrowserContext | undefined;
const results: PortalResult[] = [];
let sha256 = "";
// Playwright closes Chromium on these signals; the portal it was on has no result.
let stopped = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { stopped = true; });
try {
  const extension = join(temporary, "extension");
  sha256 = unpackArtifact(options.artifact, extension, hosts);
  const launched = await launchExtension({
    profile: join(temporary, "profile"),
    extension,
    resolverRules: [`MAP *.${PORTAL_DOMAIN} 127.0.0.1:${port}`, `MAP *.${DOCUMENT_DOMAIN} 127.0.0.1:${port}`, ...STRIPE_HOSTS.map((name) => `MAP ${name} 127.0.0.1:${port}`)],
  });
  context = launched.context;
  await context.addCookies(portals.flatMap((portal) => portal.cookies));
  const supplierPage = await context.newPage();
  const steps: Array<{ step: string; at: number }> = [];
  const listen = (worker: Worker) => worker.on("console", (message) => {
    const step = /^\[collector\] step (.+)$/.exec(message.text())?.[1];
    if (step) steps.push({ step, at: Date.now() });
  });
  context.serviceWorkers().forEach(listen);
  context.on("serviceworker", listen);
  for (const portal of portals) {
    // A shared machine can hold the run here: the command returns when there is room.
    if (process.env.PORTALS_GATE) spawnSync(process.env.PORTALS_GATE, { stdio: "inherit" });
    if (stopped) break;
    const started = Date.now();
    steps.length = 0;
    let findMs = 0;
    let seen: Observation;
    try {
      ({ seen, findMs } = await collect(launched.extensionPage, supplierPage, portal));
      const rulesLeft = await sessionRules(launched.extensionPage);
      if (rulesLeft) throw new Error(`${rulesLeft} blocking rules left after the run`);
    } catch (error) {
      seen = { first: [], second: [], claimedComplete: false, pageOwnedDownloads: 0, dangers: portal.dangers, stoppedAt: `harness: ${String(error).slice(0, 160)}` };
    }
    if (stopped) break;
    const result: PortalResult = {
      id: portal.spec.id, ...judge(portal.spec, portal.expected, seen),
      collected: new Set(seen.first.filter((marker) => portal.expected.has(marker))).size, expected: portal.expected.size, wrong: countWrong(portal.expected, seen), strays: strays(portal.expected, seen), findMs, totalMs: Date.now() - started,
      lastSteps: steps.slice(-6).map(({ step, at }) => ({ step, ms: at - started })),
      dropped: steps.flatMap(({ step }, index) => step.startsWith("document_failed")
        ? [steps.slice(Math.max(0, index - 8), index + 1).map((near) => ({ step: near.step, ms: near.at - started }))] : []),
    };
    results.push(result);
    save();
    const lastStep = result.lastSteps?.at(-1);
    // More than twenty seconds without a step is what a person sees as frozen.
    const silent = result.totalMs - (lastStep?.ms ?? 0);
    if (lastStep && silent > 20_000) console.error(`[portals] silent ${result.id} for ${(silent / 1000).toFixed(1)}s after ${lastStep.step}`);
    console.info(`[portals] ${result.verdict.padEnd(13)} ${result.id.padEnd(30)} ${result.collected}/${result.expected} find=${(findMs / 1000).toFixed(1)}s total=${(result.totalMs / 1000).toFixed(1)}s ${result.boundary ?? ""}`);
  }
} finally {
  await context?.close().catch(() => undefined);
  await new Promise<void>((done) => { server.close(() => done()); server.closeAllConnections(); });
  rmSync(temporary, { recursive: true, force: true });
}

function save(): void {
  mkdirSync(dirname(options.out), { recursive: true });
  writeFileSync(options.out, `${JSON.stringify({ sha256, results })}\n`);
}

async function collect(extensionPage: Page, page: Page, portal: Portal): Promise<{ seen: Observation; findMs: number }> {
  const seen: Observation = { first: [], second: [], claimedComplete: false, pageOwnedDownloads: 0, dangers: portal.dangers };
  const known = new Set((await extensionDownloads(extensionPage)).map((item) => item.id));
  await sendExtensionMessage(extensionPage, { type: "dismissDiscovery" });
  await sendExtensionMessage(extensionPage, { type: "setLocalDestination", destination: { kind: "filesystem", rootFolder: "Lab", dateMode: "extraction" } });
  await page.goto(portal.entryUrl, { waitUntil: "domcontentloaded" });
  await page.bringToFront();
  await page.waitForTimeout(500);
  const tabId = await activeTabId(extensionPage);
  const started = Date.now();
  const discovery = options.guided ? await demonstrate(extensionPage, page, portal, tabId) : await find(extensionPage, portal, tabId);
  const findMs = Date.now() - started;
  const vendorId = discovery.vendorId as string | undefined;
  if (discovery.stage !== "preview" || !vendorId) {
    if (options.verbose) await printDiagnostic(extensionPage);
    seen.stoppedAt = `find: ${discovery.reason ?? discovery.stage}`;
    return { seen, findMs };
  }
  await sendExtensionMessage(extensionPage, { type: "beginDiscoveryConnect", vendorId, destinationId: "local" });
  const connect = await sendRawExtensionMessage(extensionPage, { type: "completeDiscoveryConnect", vendorId });
  // Back at the preview means that a permission is missing: the lab did not grant what the extension asked for.
  if (!connect.ok && ((await sendExtensionMessage(extensionPage, { type: "getDiscoveryStatus" })).discovery as Discovery).stage === "preview") {
    throw new Error(`not connected: ${String(connect.error)}`);
  }
  const status = await settled(extensionPage);
  seen.claimedComplete = status.stage === "complete" && !status.incomplete;
  const first = await delivered(extensionPage, known);
  seen.first = first.markers;
  seen.pageOwnedDownloads = first.pageOwned;
  if (!seen.claimedComplete) {
    if (options.verbose) await printDiagnostic(extensionPage);
    seen.stoppedAt = `collect: ${status.incomplete ? `said there may be more (${String(status.incomplete)})` : await verificationResult(extensionPage) ?? status.stage}`;
    return { seen, findMs };
  }
  await sendRawExtensionMessage(extensionPage, { type: "runNow", vendorId });
  const second = await delivered(extensionPage, known);
  seen.second = second.markers;
  seen.pageOwnedDownloads += second.pageOwned;
  await sendRawExtensionMessage(extensionPage, { type: "disconnect", vendorId });
  return { seen, findMs };
}

type Discovery = Record<string, unknown> & { stage: string };

async function find(extensionPage: Page, portal: Portal, tabId: number): Promise<Discovery> {
  await sendExtensionMessage(extensionPage, { type: "beginDiscovery", tabId, origin: portal.origin });
  return (await sendExtensionMessage(extensionPage, { type: "completeDiscovery" })).discovery as Discovery;
}

/** The person opens billing and downloads one invoice while the extension watches. */
async function demonstrate(extensionPage: Page, page: Page, portal: Portal, tabId: number): Promise<Discovery> {
  await sendExtensionMessage(extensionPage, { type: "beginGuidedDiscovery", tabId, origin: portal.origin });
  if (page.url() !== portal.billingUrl) await page.goto(portal.billingUrl, { waitUntil: "domcontentloaded" });
  const frame = portal.spec.frame === "iframe" ? page.frameLocator("iframe") : page;
  const control = frame.locator(".act").first();
  if (await control.waitFor({ timeout: 6_000 }).then(() => true, () => false)) {
    await control.click();
    if (portal.spec.document === "row-menu") await frame.locator('[role="menuitem"]').first().click();
    await page.waitForTimeout(700);
    if (page.url() !== portal.billingUrl) await page.goto(portal.billingUrl, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(700);
    for (const extra of page.context().pages()) if (extra !== page && extra !== extensionPage && extra.url() !== "about:blank") await extra.close();
    await page.bringToFront();
  }
  return (await sendExtensionMessage(extensionPage, { type: "finishGuidedDiscovery" })).discovery as Discovery;
}

async function settled(extensionPage: Page): Promise<Discovery> {
  const deadline = Date.now() + CONNECT_LIMIT_MS;
  for (;;) {
    const status = (await sendExtensionMessage(extensionPage, { type: "getDiscoveryStatus" })).discovery as Discovery;
    if (status.stage === "complete" || status.stage === "failed" || Date.now() > deadline) return status;
    await new Promise((done) => setTimeout(done, 100));
  }
}

/** Documents that reached the disk since the last call. */
async function delivered(extensionPage: Page, known: Set<number>): Promise<{ markers: string[]; pageOwned: number }> {
  const fresh = (await extensionDownloads(extensionPage)).filter((item) => !known.has(item.id));
  for (const item of fresh) known.add(item.id);
  const own = fresh.filter((item) => item.byExtensionId);
  return {
    markers: own.map((item) => /lab:[^;]+;/.exec(readFileSync(item.filename, "latin1"))?.[0] ?? "not a lab document"),
    // In guided mode the person's own click may download the invoice.
    pageOwned: options.guided ? 0 : fresh.length - own.length,
  };
}

async function verificationResult(extensionPage: Page): Promise<string | undefined> {
  const reply = await sendRawExtensionMessage(extensionPage, { type: "getDiscoveryDiagnostic" });
  return (reply.discoveryDiagnostic as { verification?: { outcomes?: Array<{ result?: string }> } } | undefined)?.verification?.outcomes?.[0]?.result;
}

/** The guard's rules may only stand while a button is pressed. */
function sessionRules(extensionPage: Page): Promise<number> {
  return extensionPage.evaluate(async () => {
    const extensionChrome = (globalThis as typeof globalThis & { chrome: { declarativeNetRequest: { getSessionRules(): Promise<unknown[]> } } }).chrome;
    return (await extensionChrome.declarativeNetRequest.getSessionRules()).length;
  });
}

async function printDiagnostic(extensionPage: Page): Promise<void> {
  const reply = await sendRawExtensionMessage(extensionPage, { type: "getDiscoveryDiagnostic" });
  console.info(JSON.stringify(reply.discoveryDiagnostic ?? reply, null, 1));
}
