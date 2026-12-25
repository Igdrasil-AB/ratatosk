import { parse } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { pageFrameAt } from "../../collector/src/platform/discovery";
import { DISCOVERY_DOM_POLICY } from "../../collector/src/platform/discovery-dom-policy";

/** F is a link in the page frame, B is a link in the page body. */
const CASES: Array<[string, string]> = [
  ["footer of the page", "<body><a>B</a><footer><a>F</a></footer><a>B</a></body>"],
  ["header of the page", "<header><div><a>F</a></div></header><div><a>B</a></div>"],
  ["footer of an article", "<article><header><a>B</a></header><footer><a>B</a></footer></article><footer><a>F</a></footer>"],
  ["footer of a section inside main", "<main><section><footer><a>B</a></footer></section></main>"],
  ["footer of the page, inside main", "<main><header><a>B</a></header><table><tr><td><a>B</a></td></tr></table><div><footer><div><a>F</a></div></footer></div></main><a>B</a>"],
  ["footer of a card in a list", "<main><ul><li><footer><a>B</a></footer></li></ul><footer><a>F</a></footer></main>"],
  ["menu, wherever it is", "<nav><ul><li><a>F</a></li></ul></nav><main><nav><a>F</a></nav><a>B</a></main>"],
  ["sidebar", "<aside><section><a>F</a></section></aside><section><a>B</a></section>"],
  ["frame marked with a role", '<div role="contentinfo"><div><a>F</a></div><a>F</a></div><div><a>B</a></div><div class="x" role="banner"><a>F</a></div>'],
  ["role on a list", '<ul role="navigation"><li><a>F</a></li></ul><ul><li><a>B</a></li></ul>'],
  ["role on another element", '<span role="navigation"><a>F</a></span><form role="complementary"><a>F</a></form><a>B</a>'],
];

describe("page frame", () => {
  it.each(CASES)("%s: the selector and the HTML walker agree", (_name, html) => {
    const inFrame = pageFrameAt(html);
    const walked = [...html.matchAll(/<a>/g)].map((match) => inFrame(match.index) ? "F" : "B");
    const links = parse(html).querySelectorAll("a");
    const expected = links.map((link) => link.textContent);
    expect(links.map((link) => link.closest(DISCOVERY_DOM_POLICY.pageFrameSelector) ? "F" : "B")).toEqual(expected);
    expect(walked).toEqual(expected);
  });
});
