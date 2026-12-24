import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createPortal, documentMarker, parsePortalSpec } from "../../scripts/portal-lab/portal";
import { judge, labFaults, regressions, type Observation, type PortalResult } from "../../scripts/portal-lab/score";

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
      ({ id: "sample", verdict, falsePositive, collected: 0, expected: 2, findMs: 0, totalMs: 0 });
    expect(regressions([result("fails-safely")], [result("works")])).toHaveLength(1);
    expect(regressions([result("works")], [result("fails-safely")])).toEqual([]);
    expect(regressions([result("fails-wrongly", true)], [result("fails-wrongly", true)])).toHaveLength(1);
  });

  it("tells a broken lab from a weak extension", () => {
    const result = (id: string, collected: number, boundary?: string): PortalResult =>
      ({ id, verdict: "fails-safely", falsePositive: false, collected, expected: 3, findMs: 0, totalMs: 0, boundary });
    expect(labFaults(["a"], [result("a", 2), result("b", 0, "find: not_found")])).toEqual([]);
    expect(labFaults(["a"], [result("a", 0, "find: not_found")])).toHaveLength(1);
    expect(labFaults(["a"], [])).toEqual(["a: did not run"]);
    expect(labFaults([], [result("b", 0, "harness: page closed")])).toHaveLength(1);
  });

  it("refuses a portal file with an unknown field or value", () => {
    expect(() => parsePortalSpec("sample", { shape: "x", pagination: "cursor" })).toThrow("unknown field");
    expect(() => parsePortalSpec("sample", { shape: "x", paging: "sideways" })).toThrow("paging must be one of");
  });

  it("reads every committed portal", () => {
    const files = readdirSync("test/portals/shapes");
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(() => createPortal(parsePortalSpec(file.replace(/\.json$/, ""), JSON.parse(readFileSync(`test/portals/shapes/${file}`, "utf8"))))).not.toThrow();
    }
  });
});
