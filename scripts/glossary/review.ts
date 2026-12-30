/**
 * What the review of the collected terms left out (`import-terms.ts`), by hand: a word whose everyday meaning in a
 * customer's program is another one, or that names a class of things the entry is only one of. German keys as names
 * write them (`ae`, `ss`).
 */
const listed = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/).filter(Boolean));

export const NOT_IMPORTED: { terms: ReadonlySet<string>; german: ReadonlySet<string> } = {
  terms: new Set<string>(['open', 'status', 'IBAN', 'BIC', 'EBITDA']),
  german: listed(`
    wechsel linie abschnitt strecke stopp ladung bodensatz ablieferung endbestand kontenpflege belastung hgb ifrs usgaap lifo fefo passiva passivposten
    schuld schulden bruch abstellung abbau ausbau aktivierung abgang produkt ware sachnummer steuerfrei stelle taetigkeit abmeldung neuanmeldung schaetzung
    hochrechnung fortschritt nennwert volumen abstimmung entsperrung kundenkontakt anleitung ueberzeit festlegung titel gesellschaft betrieb firma bereich
    vereinbarung leistung ausdruck folge prozess ablauf bezug korrespondenz fertig ausstehend unerledigt pausiert ruhend endgeliefert auslieferungskomplett
    ausgeliefert versandt annulliert zurueckgestellt stillgelegt ausverkauft wartegeld zusatztext bemerkung eigenschaft kontakt migration stueckzahl
    geschaeft frische rampe kaufoption verkaufsoption schrottbuchung formel rezept erfasser aenderer trackingnummer ereignis uebergabe benutzername
    verwaltung stadt gemeinde kommune aufteilung zuordnungstabelle verarbeitungsschritt teilprozess beteiligter umrechnung rundung archiv einspielen
    absicherung option share antwortzeit nutzung kontostand vorstand sicherheit beistellung interimskonto debibuha kredibuha verteilung zeichnung
    abschlussquote umsatzdatenuebernahme ueberschuss differenzen mieten abzuege ausgleichen einlagern auslagern abladen entladen verladen kommissionieren packen
  `),
};

/** A German word several collected terms claim, and the one that names it best in a customer's program. */
export const PREFERRED: Readonly<Record<string, string>> = {
  aufgabe: 'work item', fremdleistung: 'external service', tarif: 'electricity tariff',
};
