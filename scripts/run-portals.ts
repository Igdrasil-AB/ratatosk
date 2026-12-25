/** One command for the whole lab: check the lab itself, run every portal, write one result. */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import pkg from "../package.json";
import { noScore, scoreReport, scoreTitle, type CheckReport } from "./portal-lab/report";
import { labFaults, regressions, type PortalResult } from "./portal-lab/score";

const { values: options } = parseArgs({ options: {
  artifact: { type: "string", default: `artifacts/ratatosk-collector-v${pkg.version}.zip` },
  case: { type: "string" },
  /** `held-out` holds portals the engine was not written against. */
  set: { type: "string", default: "shapes" },
  guided: { type: "boolean", default: false },
  name: { type: "string", default: "portals" },
  parallel: { type: "string", default: "1" },
  verbose: { type: "boolean", default: false },
} });

interface RunFile { sha256: string; results: PortalResult[] }

/** Portals the lab must be able to serve before the other results mean anything. */
const CHECK = ["html-table", "json-list", "documents-only"];
const ACCEPTED = `test/portals/accepted${options.set === "shapes" ? "" : `-${options.set}`}${options.guided ? "-guided" : ""}.json`;
const REPORTS = "reports/portals";
mkdirSync(REPORTS, { recursive: true });

const shared = ["--artifact", options.artifact, "--set", options.set, ...(options.guided ? ["--guided"] : [])];

const SHAPES = `test/portals/${options.set}`;
const shapes = new Map(readdirSync(SHAPES).map((file) =>
  [basename(file, ".json"), (JSON.parse(readFileSync(join(SHAPES, file), "utf8")) as { shape: string }).shape]));

// Stopping the run ends its Chromium and still scores the portals that are done.
const running = new Set<ChildProcess>();
let stopped = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => {
  stopped = true;
  for (const child of running) child.kill("SIGTERM");
});

// Written first, so a run that is killed still says that it has no score.
report(noScore("The lab started but did not finish."));
try {
  await main();
} catch (error) {
  report(noScore(error instanceof Error ? error.message : "The lab stopped."));
  throw error;
}

async function main(): Promise<void> {
  if (options.case) return finish([await runPart("case", ["--case", options.case, ...(options.verbose ? ["--verbose"] : [])])]);
  // A portal without a control to click cannot be shown, so this check is for automatic runs.
  const check = options.guided || options.set !== "shapes" ? undefined : await runPart("check", ["--case", CHECK.join(","), "--verbose"]);
  const faults = check ? labFaults(CHECK, check.results) : [];
  if (check && faults.length) {
    console.error(`[portals] THE LAB IS BROKEN, no score: ${faults.join("; ")}`);
    report(noScore(`The lab is broken. ${faults.join("; ")}`, check.results, shapes));
    process.exitCode = 1;
    return;
  }
  const width = Math.max(1, Math.min(8, Number(options.parallel) || 1));
  finish(await Promise.all(Array.from({ length: width }, (_, index) =>
    runPart(String(index + 1), ["--shard", `${index + 1}/${width}`]))));
}

function finish(parts: readonly RunFile[]): void {
  const results = parts.flatMap((part) => part.results).sort((left, right) => left.id.localeCompare(right.id));
  const sha256 = parts[0].sha256;
  writeFileSync(`reports/${options.name}.json`, `${JSON.stringify({ artifact: basename(options.artifact), sha256, guided: options.guided, results }, null, 2)}\n`);
  const accepted = existsSync(ACCEPTED) ? (JSON.parse(readFileSync(ACCEPTED, "utf8")) as RunFile).results : [];
  const problems = [...(stopped ? [`stopped after ${results.length} of ${shapes.size} portals`] : []), ...labFaults([], results), ...regressions(results, accepted)];
  for (const problem of problems) console.error(`[portals] problem: ${problem}`);
  console.info(`[portals] SCORE ${options.name}: ${scoreTitle(results)}, zip ${sha256.slice(0, 12)}`);
  report(scoreReport(results, accepted, problems, shapes, sha256));
  if (problems.length) process.exitCode = 1;
}

/** Jenkins publishes these files as the GitHub check with the run's name. */
function report(check: CheckReport): void {
  const directory = join("reports/checks", options.name);
  mkdirSync(directory, { recursive: true });
  for (const [field, value] of Object.entries(check)) writeFileSync(join(directory, `${field}.txt`), value);
}

async function runPart(label: string, args: readonly string[]): Promise<RunFile> {
  const out = join(REPORTS, `${options.name}-${label}.json`);
  rmSync(out, { force: true });
  const child = spawn(process.execPath, ["--import", "tsx", "scripts/test-portals.ts", "--out", out, ...shared, ...args], { stdio: ["ignore", "inherit", "pipe"] });
  running.add(child);
  let errors = "";
  child.stderr.on("data", (chunk: Buffer) => { process.stderr.write(chunk); errors = (errors + chunk).slice(-20_000); });
  const code = await new Promise<number>((done, reject) => {
    child.once("error", reject);
    child.once("close", (status) => done(status ?? 1));
  });
  running.delete(child);
  if (stopped && existsSync(out)) return JSON.parse(readFileSync(out, "utf8")) as RunFile;
  if (code !== 0 || !existsSync(out)) {
    const reason = errors.split("\n").find((line) => /^\s*(?:\w*Error|browserType\.)\b/.test(line)) ?? `exit ${code}`;
    throw new Error(`The lab stopped in part ${label}: ${reason.trim()}`);
  }
  return JSON.parse(readFileSync(out, "utf8")) as RunFile;
}
