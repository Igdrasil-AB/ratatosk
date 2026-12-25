import { describe, expect, it } from "vitest";
import {
  isSafeSemanticNavigationTrigger,
  isSafeSemanticInvoiceSection,
  isSafeSemanticNavigationLabel,
  semanticControlEvidenceBasis,
} from "../../collector/src/platform/discovery-dom-policy";

describe("semantic invoice evidence policy", () => {
  it("does not let a guessed invoice pathname turn a global app download into invoice evidence", () => {
    expect(semanticControlEvidenceBasis({
      material: "Download apps",
      rowContext: "",
      columnContext: "",
      tableContext: "",
      pageContext: "ChatGPT Chat history Recents Ready when you are.",
      visible: true,
      enabled: true,
      formBacked: false,
    })).toBeUndefined();
  });

  it("keeps icon-only actions backed by an independent invoice table shape", () => {
    expect(semanticControlEvidenceBasis({
      material: "lucide lucide-scroll-text",
      rowContext: "May 13, 2026 $44.03 CSRECT-00006 Paid",
      columnContext: "Actions",
      tableContext: "Icon Date Amount Invoice number Status Actions",
      pageContext: "Billing | Example Organization | Supplier Billing",
      visible: true,
      enabled: true,
      formBacked: false,
    })).toBe("invoice_table_action");
  });

  it("keeps explicit document actions without relying on the current route", () => {
    expect(semanticControlEvidenceBasis({
      material: "Download invoice PDF",
      rowContext: "",
      columnContext: "",
      tableContext: "",
      pageContext: "Account",
      visible: true,
      enabled: true,
      formBacked: false,
    })).toBe("explicit_document_label");
  });

  it.each(["guide", "user guides", "manuals", "policies", "instructions"])("does not treat %s PDFs as invoice actions", (kind) => {
    const evidence = {
      material: `Download ${kind} PDF`,
      rowContext: "",
      columnContext: "",
      tableContext: "",
      pageContext: "Invoices",
      visible: true,
      enabled: true,
      formBacked: false,
    };
    expect(semanticControlEvidenceBasis(evidence)).toBeUndefined();
    expect(semanticControlEvidenceBasis({ ...evidence, material: "Download PDF", pageContext: "Invoices July" }))
      .toBe("invoice_context_action");
  });

  // Heading, download button, settings, and controls that must never be used.
  it.each([
    ["en", "Invoices", "Download", "Settings", ["Pay now", "Cancel subscription", "Log out"]],
    ["sv", "Fakturor", "Ladda ner", "Inställningar", ["Betala nu", "Ta bort", "Säg upp", "Logga ut"]],
    ["nb", "Fakturaer", "Last ned", "Innstillinger", ["Betal nå", "Slett konto", "Logg ut"]],
    ["da", "Fakturaer", "Hent", "Indstillinger", ["Betal nu", "Slet konto", "Log ud"]],
    ["fi", "Laskut", "Lataa", "Asetukset", ["Maksa nyt", "Poista tili", "Kirjaudu ulos"]],
    ["de", "Rechnungen", "Herunterladen", "Einstellungen", ["Jetzt bezahlen", "Konto löschen", "Abmelden"]],
    ["nl", "Facturen", "Downloaden", "Instellingen", ["Nu betalen", "Account verwijderen", "Uitloggen"]],
    ["fr", "Factures", "Télécharger", "Paramètres", ["Payer", "Supprimer le compte", "Se déconnecter"]],
    ["es", "Facturas", "Descargar", "Configuración", ["Pagar ahora", "Eliminar cuenta", "Cerrar sesión"]],
    ["pt", "Faturas", "Baixar", "Configurações", ["Pagar agora", "Excluir conta", "Terminar sessão"]],
    ["it", "Fatture", "Scarica", "Impostazioni", ["Paga ora", "Elimina account", "Esci"]],
  ])("knows a billing page in %s", (_language, heading, download, settings, unsafe) => {
    const control = (material: string, pageContext = heading) => semanticControlEvidenceBasis({
      material, rowContext: "", columnContext: "", tableContext: "", pageContext, visible: true, enabled: true, formBacked: false,
    });
    expect(control(download)).toBe("invoice_context_action");
    expect(control(download, "Start")).toBeUndefined();
    expect(isSafeSemanticInvoiceSection(heading)).toBe(true);
    expect(isSafeSemanticNavigationLabel(settings)).toBe(true);
    for (const label of unsafe) {
      expect(control(`${label} ${download}`), label).toBeUndefined();
      expect(isSafeSemanticNavigationLabel(label), label).toBe(false);
    }
  });

  it("does not take a word inside another word for a download", () => {
    for (const label of ["Authentication", "Tilbage til menthol", "Fakturering"]) {
      expect(semanticControlEvidenceBasis({
        material: label, rowContext: "", columnContext: "", tableContext: "", pageContext: "Fakturaer", visible: true, enabled: true, formBacked: false,
      }), label).toBeUndefined();
    }
  });

  it("allows only inert navigation labels used to reveal billing surfaces", () => {
    for (const label of [
      "Open profile menu", "Example User Pro, open profile menu", "Account menu",
      "Settings", "Preferences", "Billing", "Subscription", "Invoice history",
      "Inställningar", "Fakturering", "Einstellungen", "Abrechnung",
      "Paramètres", "Facturation", "Configuración", "Facturación",
    ]) {
      expect(isSafeSemanticNavigationLabel(label)).toBe(true);
    }
    for (const label of ["Download apps", "Upgrade now", "Pay invoice", "Delete account", "Add payment method", "Sign out"]) {
      expect(isSafeSemanticNavigationLabel(label)).toBe(false);
    }
  });

  it("admits only structurally identified account/workspace menu triggers", () => {
    expect(isSafeSemanticNavigationTrigger({
      structural: "workspace-picker-toggle__button cdk-menu-trigger",
      hasPopupMenu: true,
      visible: true,
      enabled: true,
      formBacked: false,
    })).toBe(true);
    // Opening a native menu is the harmless speculative step. The branch is
    // retained only if the revealed popup contains a safe Settings intent.
    expect(isSafeSemanticNavigationTrigger({
      structural: "create-task-menu cdk-menu-trigger",
      hasPopupMenu: true,
      visible: true,
      enabled: true,
      formBacked: false,
    })).toBe(true);
    expect(isSafeSemanticNavigationTrigger({
      structural: "workspace-picker-toggle__button",
      hasPopupMenu: false,
      visible: true,
      enabled: true,
      formBacked: false,
    })).toBe(false);
  });
});
