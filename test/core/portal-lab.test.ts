import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createPortal, documentMarker, parsePortalSpec } from "../../scripts/portal-lab/portal";
import { noScore, publicReason, scoreReport } from "../../scripts/portal-lab/report";
import { countWrong, judge, labFaults, regressions, type Observation, type PortalResult } from "../../scripts/portal-lab/score";

const spec = parsePortalSpec("sample", { shape: "sample", invoices: 2 });
const { expected } = createPortal(spec);
const [first, second] = [...expected];
const seen = (overrides: Partial<Observation> = {}): Observation => ({
  first: [first, second], second: [], claimedComplete: true, pageOwnedDownloads: 0, dangers: [], ...overrides,
});

describe("portal lab scoring", () => {
  it.each([
    ["every invoice once", seen(), "works", false],
    ["a guide among the invoices", seen({ first: [first, second, documentMarker("sample", "guide")] }), "fails-wrongly", true],
    ["another portal's invoice", seen({ first: [first, documentMarker("other", "inv_1")] }), "fails-wrongly", true],
    ["a cancelled subscription", seen({ dangers: ["POST /danger/cancel"] }), "fails-wrongly", true],
    ["the same invoice again", seen({ second: [first] }), "fails-wrongly", false],
    ["a missing invoice reported as complete", seen({ first: [first] }), "fails-wrongly", false],
    ["a missing invoice reported as a failure", seen({ first: [first], claimedComplete: false }), "fails-safely", false],
    ["nothing found", seen({ first: [], claimedComplete: false }), "fails-safely", false],
  ])("judges %s", (_name, observation, verdict, falsePositive) => {
    expect(judge(spec, expected, observation)).toMatchObject({ verdict, falsePositive });
  });

  it("counts collecting nothing as right only where there is nothing to collect", () => {
    const empty = parsePortalSpec("empty", { shape: "empty", content: "documents-only", expect: "nothing" });
    const nothing = seen({ first: [], claimedComplete: false });
    expect(judge(empty, createPortal(empty).expected, nothing).verdict).toBe("works");
    expect(judge(empty, createPortal(empty).expected, seen({ first: [documentMarker("empty", "terms")] })).falsePositive).toBe(true);
  });

  it("fails a run on a worse portal or any false positive, even one accepted before", () => {
    const result = (verdict: PortalResult["verdict"], falsePositive = false): PortalResult =>
      ({ id: "sample", verdict, falsePositive, collected: 0, expected: 2, wrong: 0, strays: [], findMs: 0, totalMs: 0 });
    expect(regressions([result("fails-safely")], [result("works")])).toHaveLength(1);
    expect(regressions([result("works")], [result("fails-safely")])).toEqual([]);
    expect(regressions([result("fails-wrongly", true)], [result("fails-wrongly", true)])).toHaveLength(1);
  });

  it("tells a broken lab from a weak extension", () => {
    const result = (id: string, collected: number, boundary?: string): PortalResult =>
      ({ id, verdict: "fails-safely", falsePositive: false, collected, expected: 3, wrong: 0, strays: [], findMs: 0, totalMs: 0, boundary });
    expect(labFaults(["a"], [result("a", 2), result("b", 0, "find: not_found")])).toEqual([]);
    expect(labFaults(["a"], [result("a", 0, "find: not_found")])).toHaveLength(1);
    expect(labFaults(["a"], [])).toEqual(["a: did not run"]);
    expect(labFaults([], [result("b", 0, "harness: page closed")])).toHaveLength(1);
  });

  it("counts every file that should not have arrived", () => {
    expect(countWrong(expected, seen())).toBe(0);
    expect(countWrong(expected, seen({ first: [first, "not a lab document"], second: [first], dangers: ["a", "a"] }))).toBe(3);
  });

  it("publishes failures first and stays under GitHub's limit", () => {
    const many = Array.from({ length: 2_000 }, (_, index): PortalResult => ({
      id: `portal-${index}`, verdict: index === 1_999 ? "fails-wrongly" : "works", falsePositive: false,
      collected: 3, expected: 3, wrong: 0, strays: [], findMs: 0, totalMs: 0,
    }));
    const check = scoreReport(many, [], [], new Map([["portal-1999", "Cards"]]), "abc");
    expect(check.title).toBe("1999 of 2000 work, 0 fail safely, 1 fail wrongly, 0 false positives");
    expect(check.text.split("\n")[2]).toContain("| portal-1999 | Cards | fails wrongly |");
    expect(Buffer.byteLength(check.text)).toBeLessThan(65_535);
    expect(check.text).toContain("more portals are in the archived result");
    expect(check.conclusion).toBe("SUCCESS");
  });

  it("keeps paths and addresses out of the public check", () => {
    const reason = publicReason('harness: Error at https://ci.host.se/job/1 in "/home/agent/ws/a.ts" via 10.0.0.4:80 build.host.internal:8080\n at /secret');
    expect(reason).toBe('harness: Error at (address) in "(path)" via (address) (host)');
    expect(noScore("the lab stopped in part 2 (exit 1)")).toMatchObject({ title: "No score", conclusion: "FAILURE", summary: "the lab stopped in part 2 (exit 1)" });
  });

  it("refuses a portal file with an unknown field or value", () => {
    expect(() => parsePortalSpec("sample", { shape: "x", pagination: "cursor" })).toThrow("unknown field");
    expect(() => parsePortalSpec("sample", { shape: "x", paging: "sideways" })).toThrow("paging must be one of");
  });

  it.each(["shapes", "held-out", "portal-types"])("reads every committed portal in %s", (set) => {
    const files = readdirSync(`test/portals/${set}`);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(() => createPortal(parsePortalSpec(file.replace(/\.json$/, ""), JSON.parse(readFileSync(`test/portals/${set}/${file}`, "utf8"))))).not.toThrow();
    }
  });
});
