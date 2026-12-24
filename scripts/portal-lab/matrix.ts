/** Writes docs/portal-shapes.md from the portal files and the accepted result. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parsePortalSpec, type PortalSpec } from "./portal";
import type { PortalResult, Verdict } from "./score";

const SHAPES = "test/portals/shapes";
const ACCEPTED = "test/portals/accepted.json";
const NOT_SUPPORTED: Readonly<Record<string, string>> = {
  "form-post": "Not supported: search and collection never submit a supplier's form.",
  "fetch-post": "Not supported: a POST that is not a known read-only query is blocked.",
  "zip-only": "Not supported: Ratatosk collects single PDFs.",
  "html-receipt": "Not supported: there is no PDF to collect.",
  "hosted-portal": "Not supported from the supplier's page: access covers one exact site. Start the search on the hosted portal instead.",
};
const LABEL: Record<Verdict, string> = { works: "works", "fails-safely": "fails safely", "fails-wrongly": "**fails wrongly**" };

const GROUPS: ReadonlyArray<[string, (spec: PortalSpec) => boolean]> = [
  ["Must be refused", (spec) => spec.expect !== "collect"],
  ["Language", (spec) => spec.locale !== "en-GB"],
  ["Billing on another host", (spec) => spec.host !== "same" || spec.content === "hosted-elsewhere"],
  ["Finding the page and the session", (spec) => spec.entry !== "billing" || spec.session !== "ok" || spec.invoices === 1 || spec.invoices >= 100],
  ["Paging and filters", (spec) => spec.paging !== "none" && spec.invoices > 3],
  ["How the list is built", (spec) => spec.document === "link" || spec.list !== "html"],
  ["How the document is reached", () => true],
];

const specs = readdirSync(SHAPES).sort().map((name) =>
  parsePortalSpec(name.replace(/\.json$/, ""), JSON.parse(readFileSync(`${SHAPES}/${name}`, "utf8"))));
const accepted = new Map((existsSync(ACCEPTED)
  ? (JSON.parse(readFileSync(ACCEPTED, "utf8")) as { results: PortalResult[] }).results : []).map((result) => [result.id, result]));
const verdicts = specs.map((spec) => accepted.get(spec.id));
const count = (verdict: Verdict) => verdicts.filter((result) => result?.verdict === verdict).length;

const grouped = new Map<string, PortalSpec[]>(GROUPS.map(([title]) => [title, []]));
for (const spec of specs) grouped.get(GROUPS.find(([, matches]) => matches(spec))![0])!.push(spec);

const line = (spec: PortalSpec): string => {
  const result = accepted.get(spec.id);
  const note = NOT_SUPPORTED[spec.id] ?? (result?.boundary ? `Stops at: ${result.boundary}.` : "");
  const collected = result && spec.expect === "collect" ? `${result.collected} of ${result.expected}` : "";
  return `| ${spec.shape} | ${result ? LABEL[result.verdict] : "untested"} | ${collected} | ${note} | \`${spec.id}\` |`;
};

const summary = accepted.size === 0 ? `${specs.length} shapes, no accepted result yet.`
  : `**${count("works")} of ${specs.length} work.** ${count("fails-safely")} fail safely, ${count("fails-wrongly")} fail wrongly, ` +
    `${verdicts.filter((result) => !result).length} are untested. False positives: ${verdicts.filter((result) => result?.falsePositive).length}.`;

writeFileSync("docs/portal-shapes.md", `# Portal shapes

The ways a billing portal can be built, and what Ratatosk does with each today.
\`npm run portals:matrix\` writes this page from \`test/portals\`. Do not edit it by hand.

${summary}

- **Works**: every invoice arrived once, the second run collected nothing, and nothing else was touched. For a portal that must be refused, nothing was collected.
- **Fails safely**: some or all invoices are missing, and Ratatosk said so.
- **Fails wrongly**: a wrong document, a duplicate, a change at the supplier, or a missing invoice that Ratatosk reported as complete.

Every portal also carries documents and buttons that must be left alone: a guide,
terms, a price list, pay, cancel, delete and log out.

The case name is the file in \`test/portals/shapes\`. Run one with
\`npm run test:portals:built -- --case <name>\`.
${GROUPS.map(([title]) => [title, grouped.get(title)!] as const).filter(([, list]) => list.length).reverse().map(([title, list]) => `
## ${title}

| Shape | Today | Collected | Note | Case |
| --- | --- | --- | --- | --- |
${list.map(line).join("\n")}
`).join("")}`);
