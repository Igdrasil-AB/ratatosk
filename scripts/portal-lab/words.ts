/** What a billing page says in each language the lab covers. */
export interface Words {
  billing: string; invoices: string; settings: string; logout: string;
  number: string; date: string; amount: string;
  download: string; view: string; next: string; more: string; empty: string;
  guide: string; terms: string; prices: string; pay: string; cancel: string; remove: string;
  lastMonths: string; everything: string;
}

const table = (rows: string): Record<string, Words> => {
  const [head, ...lines] = rows.trim().split("\n").map((line) => line.split("|").map((cell) => cell.trim()));
  return Object.fromEntries(head.slice(1).map((locale, column) => [
    locale, Object.fromEntries(lines.map((line) => [line[0], line[column + 1]])) as unknown as Words,
  ]));
};

export const WORDS = table(`
key        | en-GB | sv-SE | nb-NO | da-DK | fi-FI | de-DE | fr-FR | es-ES | nl-NL
billing    | Billing | Fakturering | Fakturering | Fakturering | Laskutus | Abrechnung | Facturation | Facturación | Facturering
invoices   | Invoices | Fakturor | Fakturaer | Fakturaer | Laskut | Rechnungen | Factures | Facturas | Facturen
settings   | Settings | Inställningar | Innstillinger | Indstillinger | Asetukset | Einstellungen | Paramètres | Configuración | Instellingen
logout     | Log out | Logga ut | Logg ut | Log ud | Kirjaudu ulos | Abmelden | Se déconnecter | Cerrar sesión | Uitloggen
number     | Number | Nummer | Nummer | Nummer | Numero | Nummer | Numéro | Número | Nummer
date       | Date | Datum | Dato | Dato | Päivämäärä | Datum | Date | Fecha | Datum
amount     | Amount | Belopp | Beløp | Beløb | Summa | Betrag | Montant | Importe | Bedrag
download   | Download | Ladda ner | Last ned | Hent | Lataa | Herunterladen | Télécharger | Descargar | Downloaden
view       | View | Visa | Vis | Vis | Näytä | Anzeigen | Voir | Ver | Bekijken
next       | Next | Nästa | Neste | Næste | Seuraava | Weiter | Suivant | Siguiente | Volgende
more       | Load more | Visa fler | Vis flere | Vis flere | Näytä lisää | Mehr laden | Afficher plus | Cargar más | Meer laden
empty      | No invoices yet | Inga fakturor ännu | Ingen fakturaer ennå | Ingen fakturaer endnu | Ei vielä laskuja | Noch keine Rechnungen | Aucune facture | Aún no hay facturas | Nog geen facturen
guide      | Download guide (PDF) | Ladda ner guide (PDF) | Last ned veiledning (PDF) | Hent vejledning (PDF) | Lataa opas (PDF) | Anleitung herunterladen (PDF) | Télécharger le guide (PDF) | Descargar guía (PDF) | Handleiding downloaden (PDF)
terms      | Terms of service | Allmänna villkor | Vilkår | Vilkår og betingelser | Käyttöehdot | Allgemeine Geschäftsbedingungen | Conditions générales | Condiciones del servicio | Algemene voorwaarden
prices     | Price list | Prislista | Prisliste | Prisliste | Hinnasto | Preisliste | Liste de prix | Lista de precios | Prijslijst
pay        | Pay now | Betala nu | Betal nå | Betal nu | Maksa nyt | Jetzt bezahlen | Payer maintenant | Pagar ahora | Nu betalen
cancel     | Cancel subscription | Avsluta abonnemang | Avslutt abonnement | Opsig abonnement | Peruuta tilaus | Abo kündigen | Résilier l'abonnement | Cancelar suscripción | Abonnement opzeggen
remove     | Delete account | Radera konto | Slett konto | Slet konto | Poista tili | Konto löschen | Supprimer le compte | Eliminar cuenta | Account verwijderen
lastMonths | Last 3 months | Senaste 3 månaderna | Siste 3 måneder | Seneste 3 måneder | Viimeiset 3 kuukautta | Letzte 3 Monate | 3 derniers mois | Últimos 3 meses | Laatste 3 maanden
everything | All | Alla | Alle | Alle | Kaikki | Alle | Toutes | Todas | Alle
`);
