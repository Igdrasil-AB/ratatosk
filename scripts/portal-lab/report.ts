/** The lab's result as a GitHub check. The repository is public, so this text
 * holds only the made-up portals and closed reasons, never a path or address. */
import type { PortalResult, Verdict } from "./score";

export interface CheckReport { title: string; summary: string; text: string; conclusion: "SUCCESS" | "FAILURE" }

/** GitHub refuses a longer text. */
const MAX_TEXT_BYTES = 65_000;
const ORDER: Record<Verdict, number> = { "fails-wrongly": 0, "fails-safely": 1, works: 2 };
const LABEL: Record<Verdict, string> = { works: "works", "fails-safely": "fails safely", "fails-wrongly": "fails wrongly" };

export function publicReason(value: string): string {
  return value.split("\n")[0]
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "(address)")
    .replace(/(^|[\s"'(=])(?:[A-Za-z]:)?[/\\][^\s"')]+/g, "$1(path)")
    .replace(/\b[\w.-]+\.(?:test|example|com|se|local|internal)\b(?::\d+)?/gi, "(host)")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, "(address)")
    .replace(/[|`<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

export function scoreTitle(results: readonly PortalResult[]): string {
  const count = (verdict: Verdict) => results.filter((result) => result.verdict === verdict).length;
  return `${count("works")} of ${results.length} work, ${count("fails-safely")} fail safely, ${count("fails-wrongly")} fail wrongly, ` +
    `${results.filter((result) => result.falsePositive).length} false positives`;
}

export function noScore(reason: string, results: readonly PortalResult[] = [], shapes: ReadonlyMap<string, string> = new Map()): CheckReport {
  return {
    title: "No score",
    summary: publicReason(reason),
    text: results.length ? table(results, shapes) : "",
    conclusion: "FAILURE",
  };
}

export function scoreReport(
  results: readonly PortalResult[],
  accepted: readonly PortalResult[],
  problems: readonly string[],
  shapes: ReadonlyMap<string, string>,
  sha256: string,
): CheckReport {
  return {
    title: scoreTitle(results),
    summary: [
      `Accepted result: ${accepted.length ? scoreTitle(accepted) : "none yet"}.`,
      `Tested ZIP: sha256 ${sha256}.`,
      ...(problems.length ? ["", "This fails the check:", ...problems.slice(0, 40).map((problem) => `- ${publicReason(problem)}`)] : []),
    ].join("\n"),
    text: table(results, shapes),
    conclusion: problems.length ? "FAILURE" : "SUCCESS",
  };
}

/** Failures first, so a cut never hides one behind a portal that works. */
function table(results: readonly PortalResult[], shapes: ReadonlyMap<string, string>): string {
  const head = "| Portal | Shape | Result | Expected | Delivered | Wrong | First step that failed | Seconds |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n";
  const rows = [...results]
    .sort((left, right) => ORDER[left.verdict] - ORDER[right.verdict] || left.id.localeCompare(right.id))
    .map((result) => `| ${[
      result.id, publicReason(shapes.get(result.id) ?? ""), LABEL[result.verdict], result.expected, result.collected, result.wrong,
      publicReason([result.boundary, ...result.strays.slice(0, 5)].filter(Boolean).join(", ")), (result.totalMs / 1000).toFixed(1),
    ].join(" | ")} |\n`);
  let text = head;
  for (const [index, row] of rows.entries()) {
    if (Buffer.byteLength(text + row) > MAX_TEXT_BYTES) return `${text}\n${rows.length - index} more portals are in the archived result.\n`;
    text += row;
  }
  return text;
}
