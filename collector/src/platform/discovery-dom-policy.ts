import { UNSAFE_ADDRESS_WORDS } from "./semantic-action-observer";
import { EXPLORATION_ROUTE_POLICY } from "./discovery-explorer";
import { anyLanguage, MONTH_NAMES } from "./discovery-vocabulary";

/**
 * Closed, packaged semantic policy shared by discovery and verification.
 *
 * The injected page functions receive this data explicitly because Chrome
 * serializes the function body without module closures. Keep this object free
 * of supplier names, selectors supplied by pages, and executable strings.
 */
const CURRENCY = "(?:USD|EUR|SEK|NOK|DKK|GBP|CHF|kr\\.?)";
const DOCUMENT = anyLanguage("document");
const SETTINGS_NAVIGATION = anyLanguage("settings");
const BILLING_NAVIGATION = anyLanguage("billing");

export const DISCOVERY_DOM_POLICY = {
  accessibleNameOrder: [
    "aria-labelledby",
    "aria-label",
    "associated-label",
    "title",
    "alt",
    "value",
    "visible-text",
  ] as const,
  controlSelector: [
    "button",
    "a[href]",
    "a:not([href])",
    '[role="button"]',
    '[role="menuitem"]',
    'input[type="button"]',
    'input[type="submit"]',
    "[data-href]",
    "[data-url]",
  ].join(","),
  sectionSelector: [
    '[role="tab"]',
    '[role="tablist"] button',
    '[role="tablist"] a',
    "button[aria-controls]",
    "a[aria-controls]",
    '[data-test*="tab" i]',
    '[data-testid*="tab" i]',
  ].join(","),
  rowSelector: [
    "tr",
    '[role="row"]',
    "li",
    '[role="listitem"]',
    "article",
    '[class*="invoice" i][class*="row" i]',
    '[class*="receipt" i][class*="row" i]',
    '[class*="statement" i][class*="row" i]',
  ].join(","),
  cellSelector: [
    ":scope > td",
    ":scope > th",
    ':scope > [role="cell"]',
    ':scope > [role="gridcell"]',
    ':scope > [role="columnheader"]',
    ':scope > [class*="cell" i]',
  ].join(","),
  headerRowSelector: 'thead tr,[role="row"],[class*="header" i][class*="row" i]',
  headerCellSelector: [
    ":scope > th",
    ':scope > [role="columnheader"]',
    ':scope > [class*="col" i]',
    ':scope > [class*="cell" i]',
  ].join(","),
  contextSelector: 'tr,[role="row"],li,[role="listitem"],article,section',
  tableSelector: 'table,[role="table"],[role="grid"]',
  // The frame around a page. Its heading says nothing about the price lists and
  // guides linked from here, so a control here must name an invoice itself.
  pageFrameSelector: [
    "nav",
    "aside",
    '[role="navigation"]',
    '[role="complementary"]',
    '[role="banner"]',
    '[role="contentinfo"]',
    "header:not(main *,article *,section *)",
    // Many sites keep their footer inside <main>. Only a card has one of its own.
    "footer:not(article *,section *,li *)",
  ].join(","),
  explicitActionPattern: anyLanguage("download"),
  /** A label that says "download" and no more: beside "Call details" in the same row, this is the invoice. */
  onlyActionPattern: `^(?:${anyLanguage("download")}|[^\\p{L}])+$`,
  /** What a row shows about one invoice. Two of these, or one beside the word invoice. */
  datePattern: `(?<![\\d.])(?:\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\s?\\d{1,2}[-/.]\\s?\\d{2,4})(?!\\d)|(?<!\\p{L})${MONTH_NAMES}\\.?,?\\s+(?:\\d{1,2},?\\s+)?\\d{4}(?!\\d)|\\d{1,2}\\.?\\s+(?:de\\s+)?${MONTH_NAMES}(?!\\p{L})`,
  amountPattern: `(?:[$€£]|(?<!\\p{L})${CURRENCY})\\s*-?\\d[\\d\\s.,]*|-?\\d[\\d\\s.,]*(?:[$€£]|${CURRENCY}(?!\\p{L}))|(?<![\\d.,])-?\\d{1,3}(?:[\\s.,']?\\d{3})*[.,]\\d{2}(?![\\d.,]*\\d|\\s*(?:[kmg]b|%|kwh))`,
  numberPattern: "(?<![\\p{L}\\d])(?:\\p{L}{1,8}[-_/])*\\d[\\d-]{3,}(?![\\p{L}\\d])|(?<![\\p{L}\\d])\\p{L}{1,8}[-_/#]?\\d{3,}(?![\\p{L}\\d])",
  /** Every link. In a recipe it means: take only links whose own row names one invoice. */
  rowLinkSelector: 'a[href]:not([href^="#"])',
  /** A piece of a row that says what the document is: "Faktura", "Invoice 10023", not "How to read your invoice". */
  invoiceNamePattern: `^\\s*(?:${DOCUMENT}|${anyLanguage("creditNote")})\\p{L}{0,2}(?!\\p{L})`,
  otherDocumentPattern: anyLanguage("otherDocument"),
  unsafeAddressWords: UNSAFE_ADDRESS_WORDS,
  /** What a link in an invoice's row may not say about itself. */
  unsafeRowLinkPattern: `${anyLanguage("unsafe")}|${anyLanguage("remind")}`,
  unsafeSegmentPattern: EXPLORATION_ROUTE_POLICY.unsafeSegment,
  invoiceDocumentContextPattern: `(?:${DOCUMENT}|transactions?|\\binv[_-][a-z0-9]+|\\brcpt[_-][a-z0-9]+|billing\\s+history|payment\\s+history|past\\s+(?:payments|charges))`,
  // ponytail: a valid invoice named "guide" will be skipped; add reviewed row-level evidence if that appears.
  unrelatedDocumentPattern: "(?:^|[\\s._/-])(?:guides?|manuals?|help|polic(?:y|ies)|privacy|terms|instructions?)(?:$|[\\s._/-])",
  documentIconPattern: "(?:^|[\\s_-])(?:download|file-down|file-text|receipt|scroll-text|document|invoice|pdf)(?:$|[\\s_-])",
  invoiceContextPattern: `(?:billing|${DOCUMENT})`,
  invoiceRowPattern: `(?:${DOCUMENT}|\\b\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}\\b|\\b(?:USD|EUR|SEK|NOK|DKK|GBP|CHF)\\b)`,
  actionColumnPattern: "^(?:actions?|documents?|downloads?|invoices?|receipts?)$",
  documentNumberPattern: "(?:invoice|receipt|statement|reference|document).*(?:number|no\\.?|#|id)|^(?:number|no\\.?|invoice|receipt|statement)$",
  unsafeLabelPattern: anyLanguage("unsafe"),
  unsafePathPattern: "(?:^|/)(?:logout|signout|delete|cancel|checkout|purchase|upgrade|downgrade|authorize|oauth)(?:/|$)",
  invoiceSectionPattern: `^${anyLanguage("documents")}$`,
  semanticNavigationPattern: `^(?:(?:[^,]{1,80},\\s*)?(?:open\\s+)?(?:profile|account)(?:\\s+menu)?|${SETTINGS_NAVIGATION}|${BILLING_NAVIGATION})$`,
  profileNavigationPattern: "(?:(?:open\\s+)?profile(?:\\s+menu)?|account\\s+menu)$",
  settingsNavigationPattern: `^${SETTINGS_NAVIGATION}$`,
  billingNavigationPattern: `^${BILLING_NAVIGATION}$`,
  semanticNavigationTriggerPattern: "(?:(?:workspace|organization|account|company|team|profile|personal).{0,80}(?:picker|switcher|menu|toggle|avatar)|(?:picker|switcher|menu|toggle|avatar).{0,80}(?:workspace|organization|account|company|team|profile|personal))",
  navigationTriggerMountMs: 20_000,
  stableMs: 350,
} as const;

export interface SemanticControlEvidence {
  material: string;
  rowContext: string;
  columnContext: string;
  tableContext: string;
  pageContext: string;
  visible: boolean;
  enabled: boolean;
  formBacked: boolean;
}

export type SemanticControlEvidenceBasis =
  | "explicit_document_label"
  | "invoice_context_action"
  | "invoice_table_action";

/**
 * Return the closed structural reason that admits an invoice action.
 *
 * `pageContext` must contain only independently rendered page evidence such as
 * the title and headings. A speculative pathname is a search hypothesis, not
 * proof that a global "Download" button belongs to an invoice.
 */
export function semanticControlEvidenceBasis(
  evidence: SemanticControlEvidence,
  policy: typeof DISCOVERY_DOM_POLICY = DISCOVERY_DOM_POLICY,
): SemanticControlEvidenceBasis | undefined {
  if (!evidence.visible || !evidence.enabled || evidence.formBacked) return undefined;
  const material = bounded(evidence.material, 320);
  const row = bounded(evidence.rowContext, 500);
  const column = bounded(evidence.columnContext, 120);
  const table = bounded(evidence.tableContext, 500);
  const page = bounded(evidence.pageContext, 240);
  if (!material || new RegExp(policy.unsafeLabelPattern, "i").test(material) ||
    new RegExp(policy.unrelatedDocumentPattern, "i").test(material)) return undefined;

  const explicit = new RegExp(policy.explicitActionPattern, "i").test(material);
  const invoiceDocumentContext = new RegExp(policy.invoiceDocumentContextPattern, "i");
  if (explicit && invoiceDocumentContext.test(material)) return "explicit_document_label";
  if (explicit && invoiceDocumentContext.test(`${row} ${table} ${page}`)) {
    return "invoice_context_action";
  }

  const contextualIcon = new RegExp(policy.documentIconPattern, "i").test(material) &&
    new RegExp(policy.actionColumnPattern, "i").test(column) &&
    (
      new RegExp(policy.invoiceRowPattern, "i").test(row) ||
      new RegExp(policy.invoiceContextPattern, "i").test(table)
    ) &&
    new RegExp(policy.invoiceContextPattern, "i").test(`${table} ${page}`);
  return contextualIcon ? "invoice_table_action" : undefined;
}

/** Browser-independent contract used by synthetic shape tests. */
export function isSemanticControlEvidenceEligible(
  evidence: SemanticControlEvidence,
  policy: typeof DISCOVERY_DOM_POLICY = DISCOVERY_DOM_POLICY,
): boolean {
  return semanticControlEvidenceBasis(evidence, policy) !== undefined;
}

export function isSafeSemanticInvoiceSection(
  value: string,
  policy: typeof DISCOVERY_DOM_POLICY = DISCOVERY_DOM_POLICY,
): boolean {
  return new RegExp(policy.invoiceSectionPattern, "i").test(bounded(value, 120));
}

export function isSafeSemanticNavigationLabel(
  value: string,
  policy: typeof DISCOVERY_DOM_POLICY = DISCOVERY_DOM_POLICY,
): boolean {
  const label = bounded(value, 120);
  return Boolean(
    label &&
    !new RegExp(policy.unsafeLabelPattern, "i").test(label) &&
    new RegExp(policy.semanticNavigationPattern, "i").test(label),
  );
}

export interface SemanticNavigationTriggerEvidence {
  structural: string;
  hasPopupMenu: boolean;
  visible: boolean;
  enabled: boolean;
  formBacked: boolean;
}

/** Opening a native menu is a reversible speculative reveal. It becomes route
 * evidence only if the revealed popup contains a packaged Settings intent. */
export function isSafeSemanticNavigationTrigger(
  evidence: SemanticNavigationTriggerEvidence,
  policy: typeof DISCOVERY_DOM_POLICY = DISCOVERY_DOM_POLICY,
): boolean {
  return evidence.hasPopupMenu && evidence.visible && evidence.enabled && !evidence.formBacked;
}

function bounded(value: string, maximum: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maximum);
}
