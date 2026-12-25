import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:https";
import type { RequestListener } from "node:http";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page, type Worker } from "playwright-core";

export type ExtensionReply = Record<string, unknown> & { ok?: boolean; error?: string };

export async function startFixtureServer(directory: string, hosts: readonly string[], listener: RequestListener) {
  const keyPath = join(directory, "fixture.key");
  const certPath = join(directory, "fixture.crt");
  execFileSync("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-subj", `/CN=${hosts[0]}`,
    "-addext", `subjectAltName=${hosts.map((host) => `DNS:${host}`).join(",")}`,
    "-keyout", keyPath, "-out", certPath,
  ], { stdio: "ignore" });
  const server = createServer({ key: readFileSync(keyPath), cert: readFileSync(certPath) }, listener);
  await new Promise<void>((done, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", done);
  });
  const address = server.address();
  if (!address || typeof address !== "object") throw new Error("fixture server did not bind");
  return { server, port: address.port };
}

export async function launchExtension(input: {
  profile: string; extension: string; resolverRules: readonly string[];
}): Promise<{ context: BrowserContext; extensionId: string; extensionPage: Page }> {
  const context = await chromium.launchPersistentContext(input.profile, {
    channel: "chromium",
    headless: true,
    ignoreHTTPSErrors: true,
    args: [
      "--ignore-certificate-errors",
      // The pinned ARM64 CI image does not need GPU; its headless GPU process
      // intermittently crashed before any case started.
      "--disable-gpu",
      `--disable-extensions-except=${input.extension}`,
      `--load-extension=${input.extension}`,
      `--host-resolver-rules=${input.resolverRules.join(", ")}`,
    ],
  });
  try {
    const extensionId = new URL((await extensionWorker(context)).url()).host;
    const extensionPage = await context.newPage();
    await extensionPage.goto(`chrome-extension://${extensionId}/collector/src/ui/popup/popup.html`);
    return { context, extensionId, extensionPage };
  } catch (error) {
    await context.close().catch(() => undefined);
    throw error;
  }
}

async function extensionWorker(browser: BrowserContext): Promise<Worker> {
  return browser.serviceWorkers()[0] ?? browser.waitForEvent("serviceworker", { timeout: 15_000 });
}

export async function sendExtensionMessage(extensionPage: Page, message: Record<string, unknown>): Promise<ExtensionReply> {
  const reply = await sendRawExtensionMessage(extensionPage, message);
  if (!reply?.ok) throw new Error(String(reply?.error ?? `message ${message.type} failed`));
  return reply;
}

export function sendRawExtensionMessage(extensionPage: Page, message: Record<string, unknown>): Promise<ExtensionReply> {
  return extensionPage.evaluate(async (input) => {
    const extensionChrome = (globalThis as typeof globalThis & {
      chrome: { runtime: { sendMessage(value: unknown): Promise<Record<string, unknown>> } };
    }).chrome;
    return extensionChrome.runtime.sendMessage(input);
  }, message) as Promise<ExtensionReply>;
}

export async function activeTabId(extensionPage: Page): Promise<number> {
  const id = await extensionPage.evaluate(async () => {
    const extensionChrome = (globalThis as typeof globalThis & {
      chrome: { tabs: { query(input: unknown): Promise<Array<{ id?: number }>> } };
    }).chrome;
    return (await extensionChrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
  });
  if (id === undefined) throw new Error("fixture tab is not active");
  return id;
}

export interface ExtensionDownload { id: number; filename: string; state: string; byExtensionId?: string }

export function extensionDownloads(extensionPage: Page): Promise<ExtensionDownload[]> {
  return extensionPage.evaluate(async () => {
    const extensionChrome = (globalThis as typeof globalThis & {
      chrome: { downloads: { search(query: Record<string, unknown>): Promise<ExtensionDownload[]> } };
    }).chrome;
    return (await extensionChrome.downloads.search({ limit: 0 }))
      .map(({ id, filename, state, byExtensionId }) => ({ id, filename, state, byExtensionId }));
  });
}
