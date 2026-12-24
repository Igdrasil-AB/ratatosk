/** One command for the whole lab: check the lab itself, run every portal, write one result. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import pkg from "../package.json";
import { labFaults, regressions, scoreLine, type PortalResult } from "./portal-lab/score";

const { values: options } = parseArgs({ options: {
  artifact: { type: "string", default: `artifacts/ratatosk-collector-v${pkg.version}.zip` },
  case: { type: "string" },
  guided: { type: "boolean", default: false },
  name: { type: "string", default: "portals" },
  parallel: { type: "string", default: "1" },
  verbose: { type: "boolean", default: false },
} });

interface RunFile { sha256: string; results: PortalResult[] }

/** Portals the lab must be able to serve before the other results mean anything. */
const CHECK = ["html-table", "json-list", "documents-only"];
const ACCEPTED = "test/portals/accepted.json";
const REPORTS = "reports/portals";
mkdirSync(REPORTS, { recursive: true });

const shared = ["--artifact", options.artifact, ...(options.guided ? ["--guided"] : [])];

if (options.case) {
  finish([await runPart("case", ["--case", options.case, ...(options.verbose ? ["--verbose"] : [])])]);
} else {
  const check = await runPart("check", ["--case", CHECK.join(","), "--verbose"]);
  const faults = labFaults(CHECK, check.results);
  if (faults.length) {
    console.error(`[portals] THE LAB IS BROKEN, no score: ${faults.join("; ")}`);
    process.exit(1);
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
  const problems = [...labFaults([], results), ...regressions(results, accepted)];
  for (const problem of problems) console.error(`[portals] problem: ${problem}`);
  console.info(scoreLine(options.name, results, sha256));
  if (problems.length) process.exitCode = 1;
}

async function runPart(label: string, args: readonly string[]): Promise<RunFile> {
  const out = join(REPORTS, `${options.name}-${label}.json`);
  rmSync(out, { force: true });
  const child = spawn(process.execPath, ["--import", "tsx", "scripts/test-portals.ts", "--out", out, ...shared, ...args], { stdio: "inherit" });
  const code = await new Promise<number>((done, reject) => {
    child.once("error", reject);
    child.once("close", (status) => done(status ?? 1));
  });
  if (code !== 0 || !existsSync(out)) throw new Error(`the lab stopped in part ${label} (exit ${code})`);
  return JSON.parse(readFileSync(out, "utf8")) as RunFile;
}
