/**
 * The words a billing page uses, one row per language and one column per idea.
 *
 * Every label rule is built from this table. The rules used to keep a word list
 * each, and each list knew other languages: Swedish pages were found by their
 * menu and then refused by their heading. A language is supported when its row
 * is complete, which the type demands.
 *
 * Entries are regular expression sources, matched without regard to case.
 */
interface Words {
  /** An invoice or receipt, as a stem that also fits plurals and compounds. */
  document: string;
  /** The heading or tab over a list of them. */
  documents: string;
  /** Billing as a place in the menu. */
  billing: string;
  settings: string;
  download: string;
  /** More rows: "load more", "next", "older". */
  more: string;
  /** Controls that pay, end, remove or sign out. Never used. */
  unsafe: string;

}

const WORDS: Record<"en" | "sv" | "nb" | "da" | "fi" | "de" | "nl" | "fr" | "es" | "pt" | "it", Words> = {
  en: {
    document: "invoices?|receipts?|statements?",
    documents: "invoices?|invoice history|receipts?|receipt history|billing history|past invoices?",
    billing: "account|billing|subscriptions?|(?:invoice|receipt|billing)\\s+history|past\\s+invoices?",
    settings: "settings|preferences",
    download: "download|save|get|pdf",
    more: "(?:load|show|view)\\s+more(?:\\s+(?:items|results|payments|receipts|invoices))?|next(?:\\s+page)?|older(?:\\s+(?:items|payments|receipts|invoices))?",
    unsafe: "\\b(?:delete|remove|cancel|pay|purchase|checkout|upgrade|downgrade|authorize|logout)\\b|sign\\s*out|log\\s*out",
  },
  sv: {
    document: "faktur(?!ering)|kvitto",
    documents: "(?:mina\\s+)?fakturor|kvitton|faktura-?historik|kvittohistorik|tidigare\\s+fakturor",
    billing: "fakturering|abonnemang|fakturahistorik|kvittohistorik|(?:mina\\s+)?fakturor",
    settings: "inställningar",
    download: "ladda\\s*(?:ner|ned)|hämta|\\bspara\\b",
    more: "(?:visa|ladda|hämta)\\s+fler(?:\\s+(?:objekt|resultat|betalningar|kvitton|fakturor))?|nästa(?:\\s+sida)?|äldre(?:\\s+(?:betalningar|kvitton|fakturor))?",
    unsafe: "\\b(?:betala|radera|avsluta|avbryt|köp|uppgradera|nedgradera)\\b|ta\\s+bort|säg\\s+upp|logga\\s+ut",
  },
  nb: {
    document: "faktur(?!ering)|kvittering",
    documents: "(?:mine\\s+)?fakturaer|kvitteringer|fakturahistorikk|tidligere\\s+fakturaer",
    billing: "fakturering|abonnement(?:er)?|fakturahistorikk|(?:mine\\s+)?fakturaer",
    settings: "innstillinger",
    download: "\\blast\\s+ned\\b|\\blagre\\b",
    more: "(?:vis|last\\s+inn|hent)\\s+flere(?:\\s+(?:resultater|betalinger|kvitteringer|fakturaer))?|neste(?:\\s+side)?|eldre(?:\\s+(?:betalinger|fakturaer))?",
    unsafe: "\\b(?:betal|slett|fjern|avslutt|avbryt|kjøp|oppgrader|nedgrader)\\b|si\\s+opp|logg\\s+ut",
  },
  da: {
    document: "faktur(?!ering)|kvittering",
    documents: "(?:mine\\s+)?fakturaer|kvitteringer|fakturahistorik|tidligere\\s+fakturaer",
    billing: "fakturering|abonnement(?:er)?|fakturahistorik|(?:mine\\s+)?fakturaer",
    settings: "indstillinger",
    download: "\\bhent\\b",
    more: "(?:vis|indlæs|hent)\\s+flere(?:\\s+(?:resultater|betalinger|kvitteringer|fakturaer))?|næste(?:\\s+side)?|ældre(?:\\s+(?:betalinger|fakturaer))?",
    unsafe: "\\b(?:betal|slet|fjern|afslut|annuller|opsig|køb|opgrader|nedgrader)\\b|log\\s+ud",
  },
  fi: {
    document: "lasku(?!tu)|kuitti|kuitit",
    documents: "(?:omat\\s+)?laskut|kuitit|laskuhistoria|aiemmat\\s+laskut",
    billing: "laskutus|tilaukset|laskuhistoria|(?:omat\\s+)?laskut",
    settings: "asetukset",
    download: "\\blataa\\b|\\btallenna\\b",
    more: "(?:näytä|lataa)\\s+lisää|seuraava(?:\\s+sivu)?|vanhemmat(?:\\s+laskut)?",
    unsafe: "\\b(?:maksa|poista|peruuta|osta)\\b|irtisano|kirjaudu\\s+ulos",
  },
  de: {
    document: "beleg|rechnung",
    documents: "(?:meine\\s+)?rechnungen|belege|rechnungshistorie|frühere\\s+rechnungen",
    billing: "abrechnung|rechnungen?|rechnungshistorie|abonnements?",
    settings: "einstellungen",
    download: "herunterladen|\\bspeichern\\b",
    more: "mehr(?:\\s+(?:zahlungen|belege|rechnungen))?\\s+(?:anzeigen|laden)|(?:nächste(?:\\s+seite)?|weiter)|ältere(?:\\s+(?:zahlungen|belege|rechnungen))?",
    unsafe: "\\b(?:bezahlen|löschen|entfernen|kündigen|stornieren|abmelden|abbrechen|kaufen)\\b",
  },
  nl: {
    document: "factu(?:ur|ren)",
    documents: "(?:mijn\\s+)?facturen|factuurgeschiedenis|eerdere\\s+facturen",
    billing: "facturering|abonnementen|factuurgeschiedenis|(?:mijn\\s+)?facturen",
    settings: "instellingen",
    download: "downloaden|\\bopslaan\\b",
    more: "meer(?:\\s+(?:resultaten|betalingen|bonnen|facturen))?\\s+(?:tonen|laden)|volgende(?:\\s+pagina)?",
    unsafe: "\\b(?:betalen|verwijderen|opzeggen|annuleren|afmelden|uitloggen|kopen)\\b",
  },
  fr: {
    document: "reçu|facture",
    documents: "(?:mes\\s+)?factures|reçus|historique\\s+des\\s+factures",
    billing: "facturation|abonnements?|historique\\s+des\\s+factures|(?:mes\\s+)?factures",
    settings: "paramètres",
    download: "télécharger|\\benregistrer\\b",
    more: "(?:afficher|charger|voir)\\s+plus(?:\\s+de)?(?:\\s+(?:résultats|paiements|reçus|factures))?|page\\s+suivante|suivant",
    unsafe: "\\b(?:payer|supprimer|résilier|annuler|acheter)\\b|déconnecter|déconnexion",
  },
  es: {
    document: "recibo|factura",
    documents: "(?:mis\\s+)?facturas|recibos|historial\\s+de\\s+facturas",
    billing: "facturación|suscripciones|historial\\s+de\\s+facturas|(?:mis\\s+)?facturas",
    settings: "configuración",
    download: "descargar|\\bguardar\\b",
    more: "(?:mostrar|cargar|ver)\\s+más(?:\\s+(?:resultados|pagos|recibos|facturas))?|página\\s+siguiente|siguiente",
    unsafe: "\\b(?:pagar|eliminar|borrar|cancelar|comprar)\\b|cerrar\\s+sesión",
  },
  pt: {
    document: "recibo|fatura(?!mento|ção)",
    documents: "(?:minhas\\s+)?faturas|recibos|histórico\\s+de\\s+faturas",
    billing: "faturamento|faturação|assinaturas|histórico\\s+de\\s+faturas|(?:minhas\\s+)?faturas",
    settings: "configurações",
    download: "baixar|\\bdescarregar\\b|\\bguardar\\b",
    more: "(?:mostrar|carregar|ver)\\s+mais(?:\\s+(?:resultados|pagamentos|recibos|faturas))?|próxima\\s+página",
    unsafe: "\\b(?:pagar|excluir|eliminar|cancelar|comprar)\\b|terminar\\s+sessão|\\bsair\\b",
  },
  it: {
    document: "ricevut[ae]|fattur[ae]",
    documents: "(?:le\\s+mie\\s+)?fatture|ricevute|cronologia\\s+fatture",
    billing: "fatturazione|abbonamenti|cronologia\\s+fatture|(?:le\\s+mie\\s+)?fatture",
    settings: "impostazioni",
    download: "scarica|\\bsalva\\b",
    more: "(?:mostra|carica)\\s+altr[oie](?:\\s+(?:risultati|pagamenti|ricevute|fatture))?|pagina\\s+successiva",
    unsafe: "\\b(?:paga|elimina|rimuovi|annulla|disdici|acquista|esci)\\b",
  },
};

/** One idea in every language, as one alternation. */
export const anyLanguage = (idea: keyof Words): string => `(?:${Object.values(WORDS).map((words) => words[idea]).join("|")})`;
