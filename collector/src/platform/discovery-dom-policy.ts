/**
 * Closed, packaged semantic policy shared by discovery and verification.
 *
 * The injected page functions receive this data explicitly because Chrome
 * serializes the function body without module closures. Keep this object free
 * of supplier names, selectors supplied by pages, and executable strings.
 */
const SETTINGS_NAVIGATION = "(?:settings|preferences|inställningar|einstellungen|paramètres|configuración|configurações|impostazioni|instellingen)";
const BILLING_NAVIGATION = "(?:account|billing|subscriptions?|invoice\\s+history|receipt\\s+history|billing\\s+history|past\\s+invoices?|fakturering|abonnemang|fakturahistorik|kvittohistorik|abrechnung|rechnungen?|rechnungshistorie|abonnements?|facturation|historique\\s+des\\s+factures|facturación|suscripciones|historial\\s+de\\s+facturas|faturamento|faturação|assinaturas|histórico\\s+de\\s+faturas|fatturazione|abbonamenti|cronologia\\s+fatture|facturering|abonnementen|factuurgeschiedenis)";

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
    "footer:not(main *,article *,section *)",
  ].join(","),
  explicitActionPattern: "(?:download|save|get|pdf|ladda\\s*ner|hämta|herunterladen|télécharger|descargar|baixar|scarica|downloaden)",
  invoiceDocumentContextPattern: "(?:invoices?|receipts?|statements?|transactions?|\\binv[_-][a-z0-9]+|\\brcpt[_-][a-z0-9]+|billing\\s+history|payment\\s+history|past\\s+(?:payments|charges)|kvitto|faktura|beleg|rechnung|reçu|facture|recibo|factura|ricevuta|fattura)",
  // ponytail: a valid invoice named "guide" will be skipped; add reviewed row-level evidence if that appears.
  unrelatedDocumentPattern: "(?:^|[\\s._/-])(?:guides?|manuals?|help|polic(?:y|ies)|privacy|terms|instructions?)(?:$|[\\s._/-])",
  documentIconPattern: "(?:^|[\\s_-])(?:download|file-down|file-text|receipt|scroll-text|document|invoice|pdf)(?:$|[\\s_-])",
  invoiceContextPattern: "(?:billing|past\\s+invoices?|invoice\\s+history|receipt\\s+history|statement|receipt|invoice|kvitto|faktura|beleg|rechnung|reçu|facture|recibo|factura|ricevuta|fattura)",
  invoiceRowPattern: "(?:invoice|receipt|statement|kvitto|faktura|beleg|rechnung|reçu|facture|recibo|factura|ricevuta|fattura|\\b\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}\\b|\\b(?:USD|EUR|SEK|NOK|DKK|GBP|CHF)\\b)",
  actionColumnPattern: "^(?:actions?|documents?|downloads?|invoices?|receipts?)$",
  documentNumberPattern: "(?:invoice|receipt|statement|reference|document).*(?:number|no\\.?|#|id)|^(?:number|no\\.?|invoice|receipt|statement)$",
  unsafeLabelPattern: "(?:\\b(?:delete|remove|cancel|pay|purchase|checkout|upgrade|downgrade|authorize|logout)\\b|sign\\s*out|log\\s*out)",
  unsafePathPattern: "(?:^|/)(?:logout|signout|delete|cancel|checkout|purchase|upgrade|downgrade|authorize|oauth)(?:/|$)",
  invoiceSectionPattern: "^(?:invoices?|invoice history|receipts?|receipt history|billing history|past invoices?)$",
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
