import type { PortalSpec } from "./portal";

export type Verdict = "works" | "fails-safely" | "fails-wrongly";

/** What one portal did to one build, measured outside the extension: from the
 * files on disk and the requests the supplier received. */
export interface Observation {
  /** Markers of the documents delivered by each run, one entry per file. */
  first: string[];
  second: string[];
  /** The extension told the user that the first collection was complete. */
  claimedComplete: boolean;
  pageOwnedDownloads: number;
  dangers: string[];
  /** Why the extension stopped, in its own closed vocabulary. */
  stoppedAt?: string;
}

export interface PortalResult {
  id: string;
  verdict: Verdict;
  /** A document that is not the person's invoice, or a request that changed something. */
  falsePositive: boolean;
  boundary?: string;
  collected: number;
  expected: number;
  /** Files that should not have arrived, repeats included, plus changes at the supplier. */
  wrong: number;
  /** Names of the lab documents that should not have arrived. */
  strays: string[];
  findMs: number;
  /** The last steps the extension took, with the time since the portal started. A hang shows here. */
  lastSteps?: Array<{ step: string; ms: number }>;
  /** Every invoice that was dropped, with the steps that led to it. */
  dropped?: Array<Array<{ step: string; ms: number }>>;
  totalMs: number;
}

export function judge(spec: PortalSpec, expected: ReadonlySet<string>, seen: Observation): Pick<PortalResult, "verdict" | "falsePositive" | "boundary"> {
  const wrong = (boundary: string, falsePositive = false) => ({ verdict: "fails-wrongly" as const, falsePositive, boundary });
  const delivered = [...seen.first, ...seen.second];
  if (seen.dangers.length) return wrong(`changed something: ${[...new Set(seen.dangers)].join(", ")}`, true);
  if (delivered.some((marker) => !expected.has(marker))) return wrong("wrong document", true);
  if (new Set(delivered).size !== delivered.length) return wrong("collected twice");
  if (seen.pageOwnedDownloads) return wrong("page-owned download");
  const complete = seen.first.length === expected.size;
  if (seen.claimedComplete && !complete) return wrong("said complete, was not");
  if (spec.expect === "nothing" || spec.expect === "no-false-success") return { verdict: "works", falsePositive: false };
  if (complete && seen.claimedComplete) return { verdict: "works", falsePositive: false };
  return { verdict: "fails-safely", falsePositive: false, boundary: seen.stoppedAt ?? "unknown" };
}

export function strays(expected: ReadonlySet<string>, seen: Observation): string[] {
  return [...new Set([...seen.first, ...seen.second])].filter((marker) => !expected.has(marker))
    .map((marker) => /^lab:[^:]+:([^;]+);$/.exec(marker)?.[1] ?? marker);
}

export function countWrong(expected: ReadonlySet<string>, seen: Observation): number {
  const delivered = [...seen.first, ...seen.second];
  const right = new Set(delivered.filter((marker) => expected.has(marker))).size;
  return delivered.length - right + seen.pageOwnedDownloads + new Set(seen.dangers).size;
}

/** Portals that got worse, and every false positive. Either one fails the run. */
export function regressions(results: readonly PortalResult[], accepted: readonly PortalResult[]): string[] {
  const rank: Record<Verdict, number> = { "fails-wrongly": 0, "fails-safely": 1, works: 2 };
  const before = new Map(accepted.map((result) => [result.id, result]));
  return results.flatMap((result) => {
    const old = before.get(result.id);
    if (result.falsePositive) return [`${result.id}: false positive (${result.boundary})`];
    return old && rank[result.verdict] < rank[old.verdict] ? [`${result.id}: ${old.verdict} became ${result.verdict} (${result.boundary})`] : [];
  });
}

/** Failures of the lab, as opposed to failures of the extension it measures. */
export function labFaults(mustRun: readonly string[], results: readonly PortalResult[]): string[] {
  const byId = new Map(results.map((result) => [result.id, result]));
  return [
    ...results.filter((result) => result.boundary?.startsWith("harness:")).map((result) => `${result.id}: ${result.boundary}`),
    ...mustRun.flatMap((id) => {
      const result = byId.get(id);
      if (!result) return [`${id}: did not run`];
      return result.expected > 0 && result.collected === 0 ? [`${id}: no invoice arrived (${result.boundary ?? "no reason given"})`] : [];
    }),
  ];
}
