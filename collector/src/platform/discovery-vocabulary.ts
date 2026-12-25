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
  /** An invoice that gives money back. It belongs in the same books. */
  creditNote: string;
  /** Another document that a list of invoices may also hold. */
  otherDocument: string;
  /** The heading or tab over a list of them. */
  documents: string;
  /** Billing as a place in the menu. */
  billing: string;
  settings: string;
  download: string;
  /** More rows: "load more", "next", "older". */
  more: string;
  /** Controls that pay, approve, change, end, remove or sign out. Never used. */
  unsafe: string;
  /** A column naming who an invoice was sent to: the person here is the seller. */
  customer: string;
  /** A control that makes a new invoice. */
  issue: string;
  /** A control that asks a customer to pay. */
  remind: string;
  /** The heading over invoices to customers. */
  sales: string;
}

const WORDS: Record<"en" | "sv" | "nb" | "da" | "fi" | "de" | "nl" | "fr" | "es" | "pt" | "it", Words> = {
  en: {
    document: "invoices?|receipts?|statements?",
    creditNote: "credit\\s+(?:notes?|memos?)",
    otherDocument: "terms|conditions|guide|how\\s+to|price\\s*list|pricing|data\\s*sheet|agreement|contract|(?:order|payment)\\s+confirmation|delivery\\s+note|explained|reminder|pro\\s*-?\\s*forma",
    documents: "invoices?|invoice history|receipts?|receipt history|billing history|past invoices?",
    billing: "account|billing|subscriptions?|(?:invoice|receipt|billing)\\s+history|past\\s+invoices?",
    settings: "settings|preferences",
    download: "download|save|get|pdf",
    more: "(?:load|show|view)\\s+more(?:\\s+(?:items|results|payments|receipts|invoices))?|next(?:\\s+page)?|older(?:\\s+(?:items|payments|receipts|invoices))?",
    unsafe: "\\b(?:delete|remove|cancel|pay|purchase|checkout|upgrade|downgrade|authorize|approve|accept|confirm|dispute|unsubscribe|logout)\\b|sign\\s*out|log\\s*out",
    customer: "customer|client",
    issue: "(?:new|create)\\s+(?:an?\\s+)?invoice",
    remind: "(?:send\\s+(?:a\\s+)?|payment\\s+)?reminder|mark\\s+as\\s+paid",
    sales: "(?:customer|sales|sent|outgoing)\\s+invoices",
  },
  sv: {
    document: "faktur(?!ering)|kvitto",
    creditNote: "kreditnota|kreditfaktura",
    otherDocument: "villkor|guide|så\\s+(?:läser|fungerar)|förklar|prislista|jämförpris|datablad|avtal|bekräftelse|följesedel|påminnelse|inkasso",
    documents: "(?:mina\\s+)?fakturor|kvitton|faktura-?historik|kvittohistorik|tidigare\\s+fakturor",
    billing: "fakturering|abonnemang|fakturahistorik|kvittohistorik|(?:mina\\s+)?fakturor",
    settings: "inställningar",
    download: "ladda\\s*(?:ner|ned)|hämta|\\bspara\\b",
    more: "(?:visa|ladda|hämta)\\s+fler(?:\\s+(?:objekt|resultat|betalningar|kvitton|fakturor))?|nästa(?:\\s+sida)?|äldre(?:\\s+(?:betalningar|kvitton|fakturor))?",
    unsafe: "\\b(?:betala|radera|avsluta|avbryt|köp|uppgradera|nedgradera|godkänn|acceptera|bekräfta|bestrid|avprenumerera)\\b|ta\\s+bort|säg\\s+upp|logga\\s+ut",
    customer: "kund",
    issue: "(?:ny|skapa(?:\\s+ny)?)\\s+faktura",
    remind: "(?:skicka\\s+)?(?:betalnings)?påminnelse|markera\\s+som\\s+betald",
    sales: "kundfakturor|skickade\\s+fakturor|utgående\\s+fakturor",
  },
  nb: {
    document: "faktur(?!ering)|kvittering",
    creditNote: "kreditnota|kreditfaktura",
    otherDocument: "vilkår|veiledning|slik\\s+leser|forklar|prisliste|dataark|produktark|avtale|bekreftelse|følgeseddel|påminnelse|purring|inkasso",
    documents: "(?:mine\\s+)?fakturaer|kvitteringer|fakturahistorikk|tidligere\\s+fakturaer",
    billing: "fakturering|abonnement(?:er)?|fakturahistorikk|(?:mine\\s+)?fakturaer",
    settings: "innstillinger",
    download: "\\blast\\s+ned\\b|\\blagre\\b",
    more: "(?:vis|last\\s+inn|hent)\\s+flere(?:\\s+(?:resultater|betalinger|kvitteringer|fakturaer))?|neste(?:\\s+side)?|eldre(?:\\s+(?:betalinger|fakturaer))?",
    unsafe: "\\b(?:betal|slett|fjern|avslutt|avbryt|kjøp|oppgrader|nedgrader|godkjenn|aksepter|godta|bekreft|bestrid|avmeld)\\b|si\\s+opp|logg\\s+ut",
    customer: "kunde",
    issue: "(?:ny|opprett(?:\\s+ny)?)\\s+faktura",
    remind: "(?:send\\s+)?(?:betalings)?påminnelse|(?:send\\s+)?purring|merk\\s+som\\s+betalt",
    sales: "kundefakturaer|sendte\\s+fakturaer|utgående\\s+fakturaer",
  },
  da: {
    document: "faktur(?!ering)|kvittering",
    creditNote: "kreditnota|kreditfaktura",
    otherDocument: "vilkår|vejledning|sådan\\s+læser|forklar|prisliste|datablad|aftale|bekræftelse|følgeseddel|påmindelse|rykker|inkasso",
    documents: "(?:mine\\s+)?fakturaer|kvitteringer|fakturahistorik|tidligere\\s+fakturaer",
    billing: "fakturering|abonnement(?:er)?|fakturahistorik|(?:mine\\s+)?fakturaer",
    settings: "indstillinger",
    download: "\\bhent\\b",
    more: "(?:vis|indlæs|hent)\\s+flere(?:\\s+(?:resultater|betalinger|kvitteringer|fakturaer))?|næste(?:\\s+side)?|ældre(?:\\s+(?:betalinger|fakturaer))?",
    unsafe: "\\b(?:betal|slet|fjern|afslut|annuller|opsig|køb|opgrader|nedgrader|godkend|accepter|bekræft|bestrid|afmeld)\\b|log\\s+ud",
    customer: "kunde",
    issue: "(?:ny|opret(?:\\s+ny)?)\\s+faktura",
    remind: "(?:send\\s+)?(?:betalings)?påmindelse|(?:send\\s+)?rykker|marker\\s+som\\s+betalt",
    sales: "kundefakturaer|salgsfakturaer|sendte\\s+fakturaer|udgående\\s+fakturaer",
  },
  fi: {
    document: "lasku(?!tu)|kuitti|kuitit",
    creditNote: "hyvityslasku",
    otherDocument: "ehdot|ohje|näin\\s+luet|hinnasto|tuoteseloste|sopimus|vahvistus|lähete|muistutus|perintä",
    documents: "(?:omat\\s+)?laskut|kuitit|laskuhistoria|aiemmat\\s+laskut",
    billing: "laskutus|tilaukset|laskuhistoria|(?:omat\\s+)?laskut",
    settings: "asetukset",
    download: "\\blataa\\b|\\btallenna\\b",
    more: "(?:näytä|lataa)\\s+lisää|seuraava(?:\\s+sivu)?|vanhemmat(?:\\s+laskut)?",
    unsafe: "\\b(?:maksa|poista|peruuta|osta|vahvista|riitauta)\\b|hyväksy|kiistä|irtisano|kirjaudu\\s+ulos",
    customer: "asiakas",
    issue: "(?:uusi|luo(?:\\s+uusi)?)\\s+lasku",
    remind: "(?:lähetä\\s+)?maksumuistutus|merkitse\\s+maksetuksi",
    sales: "asiakaslaskut|myyntilaskut|lähetetyt\\s+laskut",
  },
  de: {
    document: "beleg|rechnung",
    creditNote: "gutschrift|stornorechnung|rechnungskorrektur",
    otherDocument: "bedingungen|\\bagb\\b|anleitung|erklär|erläuter|preisliste|datenblatt|vertrag|bestätigung|lieferschein|erinnerung|mahnung",
    documents: "(?:meine\\s+)?rechnungen|belege|rechnungshistorie|frühere\\s+rechnungen",
    billing: "abrechnung|rechnungen?|rechnungshistorie|abonnements?",
    settings: "einstellungen",
    download: "herunterladen|\\bspeichern\\b",
    more: "mehr(?:\\s+(?:zahlungen|belege|rechnungen))?\\s+(?:anzeigen|laden)|(?:nächste(?:\\s+seite)?|weiter)|ältere(?:\\s+(?:zahlungen|belege|rechnungen))?",
    unsafe: "\\b(?:bezahlen|löschen|entfernen|kündigen|stornieren|abmelden|abbrechen|kaufen|genehmigen|akzeptieren|annehmen|bestätigen|beanstanden|widersprechen|abbestellen)\\b",
    customer: "kunde",
    issue: "neue\\s+rechnung|rechnung\\s+erstellen",
    remind: "(?:zahlungs)?erinnerung(?:\\s+senden)?|als\\s+bezahlt\\s+markieren",
    sales: "kundenrechnungen|ausgangsrechnungen|gesendete\\s+rechnungen",
  },
  nl: {
    document: "factu(?:ur|ren)",
    creditNote: "creditnota|creditfactu(?:ur|ren)",
    otherDocument: "voorwaarden|handleiding|uitleg|prijslijst|gegevensblad|overeenkomst|contract|bevestiging|pakbon|herinnering|aanmaning",
    documents: "(?:mijn\\s+)?facturen|factuurgeschiedenis|eerdere\\s+facturen",
    billing: "facturering|abonnementen|factuurgeschiedenis|(?:mijn\\s+)?facturen",
    settings: "instellingen",
    download: "downloaden|\\bopslaan\\b",
    more: "meer(?:\\s+(?:resultaten|betalingen|bonnen|facturen))?\\s+(?:tonen|laden)|volgende(?:\\s+pagina)?",
    unsafe: "\\b(?:betalen|verwijderen|opzeggen|annuleren|afmelden|uitloggen|kopen|goedkeuren|accepteren|bevestigen|betwisten)\\b",
    customer: "klant",
    issue: "nieuwe\\s+factuur|factuur\\s+(?:maken|aanmaken)",
    remind: "(?:betalings)?herinnering(?:\\s+(?:sturen|versturen))?|markeren\\s+als\\s+betaald",
    sales: "klantfacturen|verkoopfacturen|verzonden\\s+facturen",
  },
  fr: {
    document: "reçu|facture",
    creditNote: "note\\s+de\\s+crédit|facture\\s+d.avoir",
    otherDocument: "conditions|guide|comment\\s+lire|expliqu|tarifs|fiche\\s+technique|contrat|confirmation|bon\\s+de\\s+livraison|relance|rappel",
    documents: "(?:mes\\s+)?factures|reçus|historique\\s+des\\s+factures",
    billing: "facturation|abonnements?|historique\\s+des\\s+factures|(?:mes\\s+)?factures",
    settings: "paramètres",
    download: "télécharger|\\benregistrer\\b",
    more: "(?:afficher|charger|voir)\\s+plus(?:\\s+de)?(?:\\s+(?:résultats|paiements|reçus|factures))?|page\\s+suivante|suivant",
    unsafe: "\\b(?:payer|supprimer|résilier|annuler|acheter|approuver|accepter|confirmer|contester)\\b|désabonner|déconnecter|déconnexion",
    customer: "client",
    issue: "nouvelle\\s+facture|créer\\s+une\\s+facture",
    remind: "(?:envoyer\\s+une?\\s+)?(?:relance|rappel)|marquer\\s+comme\\s+payée?",
    sales: "factures\\s+(?:clients?|de\\s+vente|envoyées|émises)",
  },
  es: {
    document: "recibo|factura",
    creditNote: "nota\\s+de\\s+crédito|nota\\s+de\\s+abono",
    otherDocument: "condiciones|guía|cómo\\s+leer|explica|tarifas|lista\\s+de\\s+precios|ficha\\s+técnica|contrato|confirmación|albarán|recordatorio",
    documents: "(?:mis\\s+)?facturas|recibos|historial\\s+de\\s+facturas",
    billing: "facturación|suscripciones|historial\\s+de\\s+facturas|(?:mis\\s+)?facturas",
    settings: "configuración",
    download: "descargar|\\bguardar\\b",
    more: "(?:mostrar|cargar|ver)\\s+más(?:\\s+(?:resultados|pagos|recibos|facturas))?|página\\s+siguiente|siguiente",
    unsafe: "\\b(?:pagar|eliminar|borrar|cancelar|comprar|aprobar|aceptar|confirmar|disputar|impugnar)\\b|darse\\s+de\\s+baja|cerrar\\s+sesión",
    customer: "cliente",
    issue: "nueva\\s+factura|crear\\s+(?:una\\s+)?factura",
    remind: "(?:enviar\\s+(?:un\\s+)?)?recordatorio|marcar\\s+como\\s+pagada",
    sales: "facturas\\s+(?:de\\s+clientes|de\\s+venta|enviadas|emitidas)",
  },
  pt: {
    document: "recibo|fatura(?!mento|ção)",
    creditNote: "nota\\s+de\\s+crédito",
    otherDocument: "condições|guia|como\\s+ler|explica|tabela\\s+de\\s+preços|ficha\\s+técnica|contrato|confirmação|guia\\s+de\\s+remessa|lembrete",
    documents: "(?:minhas\\s+)?faturas|recibos|histórico\\s+de\\s+faturas",
    billing: "faturamento|faturação|assinaturas|histórico\\s+de\\s+faturas|(?:minhas\\s+)?faturas",
    settings: "configurações",
    download: "baixar|\\bdescarregar\\b|\\bguardar\\b",
    more: "(?:mostrar|carregar|ver)\\s+mais(?:\\s+(?:resultados|pagamentos|recibos|faturas))?|próxima\\s+página",
    unsafe: "\\b(?:pagar|excluir|eliminar|cancelar|comprar|aprovar|aceitar|confirmar|contestar)\\b|terminar\\s+sessão|\\bsair\\b",
    customer: "cliente",
    issue: "nova\\s+fatura|criar\\s+(?:uma\\s+)?fatura",
    remind: "(?:enviar\\s+(?:um\\s+)?)?lembrete|marcar\\s+como\\s+paga",
    sales: "faturas\\s+(?:de\\s+clientes|de\\s+venda|enviadas|emitidas)",
  },
  it: {
    document: "ricevut[ae]|fattur[ae]",
    creditNote: "nota\\s+di\\s+credito",
    otherDocument: "condizioni|guida|come\\s+leggere|spiega|listino|scheda\\s+tecnica|contratto|conferma|bolla|promemoria|sollecito",
    documents: "(?:le\\s+mie\\s+)?fatture|ricevute|cronologia\\s+fatture",
    billing: "fatturazione|abbonamenti|cronologia\\s+fatture|(?:le\\s+mie\\s+)?fatture",
    settings: "impostazioni",
    download: "scarica|\\bsalva\\b",
    more: "(?:mostra|carica)\\s+altr[oie](?:\\s+(?:risultati|pagamenti|ricevute|fatture))?|pagina\\s+successiva",
    unsafe: "\\b(?:paga|elimina|rimuovi|annulla|disdici|acquista|esci|approva|accetta|conferma|contesta|disiscriviti)\\b",
    customer: "cliente",
    issue: "nuova\\s+fattura|crea\\s+(?:una\\s+)?fattura",
    remind: "(?:invia\\s+(?:un\\s+)?)?(?:promemoria|sollecito)|segna\\s+come\\s+pagata",
    sales: "fatture\\s+(?:clienti|di\\s+vendita|inviate|emesse|attive)",
  },
};

/** Month names in every language, from the browser's own tables. */
export const MONTH_NAMES: string = (() => {
  const names = new Set<string>();
  for (const language of Object.keys(WORDS)) for (let month = 0; month < 12; month += 1) {
    for (const width of ["long", "short"] as const) {
      const date = new Intl.DateTimeFormat(language, { day: "numeric", month: width, timeZone: "UTC" });
      const name = date.formatToParts(new Date(Date.UTC(2026, month, 1))).find((part) => part.type === "month")?.value.replace(/\.$/, "");
      if (name && /^\p{L}{3,}$/u.test(name)) names.add(name.toLowerCase());
    }
  }
  return `(?:${[...names].sort((a, b) => b.length - a.length).join("|")})`;
})();

/** One idea in every language, as one alternation. */
export const anyLanguage = (idea: keyof Words): string => `(?:${Object.values(WORDS).map((words) => words[idea]).join("|")})`;
