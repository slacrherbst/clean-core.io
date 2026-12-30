/**
 * The entries of the business glossary (`glossary.ts` reads and explains them). One row per term:
 *
 *   term | several (empty: regular, `=`: the same) | area | kind | other English names; … | German words; … 
 *
 * A German word marked `~` has a second meaning: it is only read as this term in a program of the same area. The
 * SAP tables of a term are not repeated here: `objects.ts` names what a table holds, and the entry finds them by its term.
 */
export const GLOSSARY_ROWS = `
# --- purchase to pay ---
purchase requisition||p2p|document|purchase request; requisition|Bestellanforderung; BANF; Banfposition; Bedarfsmeldung; Beschaffungsantrag
purchase order||p2p|document|PO|Bestellung; Bestellschein
purchase order item||p2p|document|PO line|Bestellposition; Bestellzeile
order confirmation||p2p|document|supplier confirmation; order acknowledgement|Auftragsbestätigung; Bestellbestätigung
request for quotation|requests for quotation|p2p|document|RFQ|Angebotsanfrage; Ausschreibung
outline agreement||p2p|document|framework contract; blanket agreement|Rahmenvertrag; Rahmenvereinbarung; Kontrakt
scheduling agreement||p2p|document|delivery schedule|Lieferplan
schedule line||p2p|object||Einteilung; Lieferplaneinteilung
call-off||p2p|document|release order|Abruf; Lieferabruf; Abrufbestellung
source list||p2p|object|approved source list|Orderbuch
quota arrangement||p2p|object|source split|Quotierung; Quotenvereinbarung
purchasing info record||p2p|object|info record|Einkaufsinfosatz; Infosatz; Infosätze
release strategy|release strategies|p2p|object|approval strategy|Freigabestrategie
approval level||p2p|object|release level|Freigabestufe; Genehmigungsstufe
goods receipt||p2p|activity|GR|Wareneingang; ~WE
goods receipt slip||p2p|document|GR slip|Wareneingangsschein; Wareneingangsbeleg
service entry sheet||p2p|document|service confirmation|Leistungserfassungsblatt; Leistungserfassung; Leistungsnachweis
service acceptance||p2p|activity|acceptance of services|Leistungsabnahme; ~Abnahme
supplier invoice||p2p|document|vendor invoice; incoming invoice|Eingangsrechnung; Lieferantenrechnung; Kreditorenrechnung; Rechnungseingang
invoice verification|=|p2p|activity|invoice matching|Rechnungsprüfung; Dreiwegeabgleich
evaluated receipt settlement||p2p|activity|self-billing|Gutschriftverfahren; Gutschriftsverfahren
supplier evaluation||p2p|activity|vendor rating; supplier rating|Lieferantenbeurteilung; Lieferantenbewertung
supplier return||p2p|activity|return to vendor|Lieferantenretoure; Lieferantenrücksendung
subcontracting|=|p2p|activity|external processing|Lohnbearbeitung; Fremdbearbeitung; Fremdvergabe
consignment stock|=|p2p|object||Konsignationsbestand; Konsignationslager; Konsibestand
subsequent settlement||p2p|activity|supplier rebate settlement|Nachträgliche Abrechnung; Bonusabrechnung
rebate agreement||p2p|document|bonus agreement|Bonusabsprache; Bonusvereinbarung; Bonusvertrag; Bonusverträge
price variance||p2p|measure|price difference|Preisabweichung
quantity variance||p2p|measure|quantity difference|Mengenabweichung
over-delivery|over-deliveries|p2p|status|excess delivery|Überlieferung
under-delivery|under-deliveries|p2p|status|short delivery|Unterlieferung; Minderlieferung
final delivery indicator||p2p|status|delivery completed|Endlieferungskennzeichen; Endlieferkennzeichen; Endlieferung
delivery deadline||p2p|measure||Lieferfrist
buyer||p2p|role|purchaser|Einkäufer; Disponent Einkauf
purchasing group||p2p|object|buyer group|Einkäufergruppe; Einkaufsgruppe
purchasing organization||p2p|object||Einkaufsorganisation; EKORG
requester||p2p|role|requisitioner|Anforderer; Bedarfsträger; Besteller
cost approver||p2p|role||Kostenstellenverantwortlicher
account assignment||p2p|object||Kontierung; Kontierungszeile
minimum order value||p2p|measure||Mindestbestellwert
minimum order quantity|minimum order quantities|p2p|measure||Mindestbestellmenge
planned delivery time||p2p|measure|lead time|Planlieferzeit; Wiederbeschaffungszeit
supplier||p2p|object|vendor; creditor|Lieferant; Kreditor
# --- SRM and Ariba style procurement ---
shopping cart||src|document|cart; basket|Einkaufswagen; Einkaufswägen; Warenkorb; Warenkörbe
catalog item||src|object|catalogue item|Katalogartikel; Katalogposition
supplier catalog||src|object|punchout catalog|Lieferantenkatalog; Warenkatalog
sourcing event||src|activity|e-auction; reverse auction|Vergabeverfahren; Auktion
bid|bids|src|document|supplier quotation|Gebot
award||src|activity|contract award|Zuschlagserteilung; ~Vergabe
bid comparison||src|activity|price comparison list|Preisspiegel; Angebotsvergleich
central contract||src|document|global outline agreement|Zentralkontrakt; Konzernvertrag
supplier registration||src|activity|supplier onboarding|Lieferantenregistrierung; Lieferantenanlage
supplier qualification||src|activity||Lieferantenqualifizierung
purchasing card||src|object|procurement card|Einkaufskarte
guided buying|=|src|activity|self-service procurement|Bedarfsanforderung
spend category|spend categories|src|object|commodity code|
approval workflow||src|activity|approval process|Genehmigungsverfahren; Freigabeverfahren; Freigabeworkflow
advance shipping notice||src|document|ASN; ship notice|Lieferavis; Lieferavise; Versandavis; Lieferankündigung
invoice coding||src|activity||Rechnungskontierung; Vorkontierung
# --- order to cash ---
sales order||o2c|document|customer order|Kundenauftrag; Verkaufsauftrag; Terminauftrag; KD-Auftrag
sales order item||o2c|document|order item|Auftragsposition; Auftragspositionen
inquiry|inquiries|o2c|document|customer inquiry|Kundenanfrage
quotation||o2c|document|quote; offer|Kundenangebot; Verkaufsangebot
customer contract||o2c|document||Kundenkontrakt; Kundenvertrag; Mengenkontrakt; Wertkontrakt
rush order||o2c|document|express order|Sofortauftrag; Eilauftrag; Eilaufträge
cash sale||o2c|document|counter sale|Barverkauf; Thekenverkauf
backorder||o2c|status|open order quantity|Rückstandsauftrag; Lieferrückstand; Auftragsrückstand
credit memo||o2c|document|credit note|Gutschrift
credit memo request||o2c|document||Gutschriftsanforderung; Gutschriftanforderung
debit memo||o2c|document|debit note|Lastschriftanzeige; Belastungsanzeige; Nachbelastung
debit memo request||o2c|document||Lastschriftsanforderung; Belastungsanforderung
customer return||o2c|activity|sales return|Kundenretoure; Kundenrücksendung; Retourenauftrag
delivery|deliveries|o2c|document|outbound delivery|Auslieferung
delivery note||o2c|document|packing slip|Lieferschein
goods issue||o2c|activity|GI|Warenausgang
billing document||o2c|document|customer invoice|Faktura; Fakturen; Ausgangsrechnung; Kundenrechnung; Fakturabeleg
billing block||o2c|status||Fakturasperre; Fakturierungssperre
delivery block||o2c|status|shipping block|Liefersperre; Lieferstopp
order block||o2c|status||Auftragssperre
billing plan||o2c|object|payment plan|Fakturierungsplan; Fakturaplan
collective invoice||o2c|document|summary invoice|Sammelrechnung; Sammelfaktura
pro forma invoice||o2c|document||Proformarechnung; Proformafaktura
down payment||o2c|document|advance payment; prepayment|Anzahlung; Vorauszahlung
down payment request||o2c|document||Anzahlungsanforderung; Anzahlungsrechnung
final invoice||o2c|document||Schlussrechnung; Endrechnung
partial invoice||o2c|document||Teilrechnung; Abschlagsrechnung
partial delivery|partial deliveries|o2c|activity||Teillieferung; Teillieferungen
complete delivery|complete deliveries|o2c|activity||Komplettlieferung; Volllieferung
price condition||o2c|object|pricing condition|Preiskondition; Kondition; Konditionen; Konditionssatz; Konditionssätze
pricing procedure||o2c|object||Kalkulationsschema
list price||o2c|measure||Listenpreis; Bruttopreis
net price||o2c|measure||Nettopreis
special price||o2c|measure||Sonderpreis; Aktionspreis
customer discount||o2c|measure||Kundenrabatt
quantity discount||o2c|measure|volume discount|Mengenrabatt; Staffelrabatt
price scale||o2c|object|tiered price|Preisstaffel; Staffelpreis
freight surcharge||o2c|measure|freight charge|Frachtzuschlag
minimum quantity surcharge||o2c|measure|small order surcharge|Mindermengenzuschlag
customer rebate||o2c|object|sales bonus|Kundenbonus; Bonus; Boni; Jahresbonus
commission||o2c|measure|sales commission|~Provision; ~Provisionen; Vertreterprovision
sales representative||o2c|role|sales agent; representative|Vertreter; Handelsvertreter; Außendienstmitarbeiter
field sales||o2c|role||Außendienst
inside sales||o2c|role|sales back office|Innendienst
sold-to party|sold-to parties|o2c|role|ordering customer; ordering party|Auftraggeber; Besteller Kunde
ship-to party|ship-to parties|o2c|role|goods recipient|Warenempfänger; Lieferempfänger
bill-to party|bill-to parties|o2c|role||Rechnungsempfänger
payer||o2c|role||Regulierer; Zahler
sales organization||o2c|object||Verkaufsorganisation; VKORG
distribution channel||o2c|object||Vertriebsweg
sales area||o2c|object||Vertriebsbereich
sales office||o2c|object||Verkaufsbüro
sales territory|sales territories|o2c|object|sales district|Verkaufsgebiet; Vertriebsgebiet
availability check||o2c|activity|available to promise|Verfügbarkeitsprüfung
credit limit||o2c|measure||Kreditlimit; Kreditgrenze; Kreditrahmen
credit check||o2c|activity||Kreditprüfung; Bonitätsprüfung; Bonität
credit block||o2c|status|credit hold|Kreditsperre
credit exposure||o2c|measure||~Obligo; Kreditengagement
credit controller||o2c|role|credit manager|Kreditmanager; Kreditsachbearbeiter
requested delivery date||o2c|measure||Wunschlieferdatum; Kundenwunschtermin; Wunschtermin
order cut-off time||o2c|measure||Bestellschluss; Annahmeschluss
shipping condition||o2c|object||Versandbedingung
shipping point||o2c|object||Versandstelle
delivery priority|delivery priorities|o2c|object||Lieferpriorität
free-of-charge delivery|free-of-charge deliveries|o2c|activity|free delivery|Gratislieferung; Naturalrabatt; Dreingabe
third-party order||o2c|document|drop shipment|Streckenauftrag; Streckengeschäft; Direktlieferung
sales forecast||o2c|measure||Absatzprognose; Verkaufsprognose; Absatzplanung
complaint||o2c|document|claim|Reklamation; Beschwerde; Beanstandung
subscription||o2c|document||Abonnement; Abo; Abos
subscriber||o2c|role||Abonnent
sales promotion||o2c|activity|promotion|Verkaufsaktion; Werbeaktion
output message||o2c|object|output|Ausgabenachricht
# --- receivables and payables ---
open item||r2r|document|uncleared item|Offener Posten; Offenposten; ~OP
receivable||r2r|object|accounts receivable|Forderung; Außenstände; Außenstand
payable||r2r|object|accounts payable; liability|Verbindlichkeit
dunning level||o2c|status|reminder level|Mahnstufe
dunning notice||o2c|document|payment reminder; dunning letter|Mahnschreiben; Mahnbrief; Zahlungserinnerung
dunning run||o2c|activity||Mahnlauf
dunning block||o2c|status||Mahnsperre
dunning fee||o2c|measure||Mahngebühr
default interest|=|o2c|measure|late payment interest|Verzugszins; Verzugszinsen
overdue item||o2c|status|past due item|Überfälliger Posten
bad debt||r2r|measure|doubtful receivable|Uneinbringliche Forderung; Zweifelhafte Forderung; Dubiose
bad debt allowance||r2r|measure|valuation allowance|Einzelwertberichtigung; Pauschalwertberichtigung; Wertberichtigung
write-off||r2r|activity|charge-off|Ausbuchung; Abschreibung Forderung
clearing||r2r|activity|settlement of open items|~Ausgleich
clearing document||r2r|document||Ausgleichsbeleg
payment on account|payments on account|r2r|document|unapplied payment|Akontozahlung; Akonto
residual item||r2r|document|remaining open amount|Restposten
payment difference||r2r|measure||Zahlungsdifferenz
cash discount||r2r|measure|early payment discount|Skonto
instalment||r2r|object|partial payment|~Rate; Raten; Teilzahlung; Ratenzahlung
instalment plan||r2r|object||Ratenplan; Zahlungsplan
payment terms|=|r2r|object|terms of payment|Zahlungsbedingung; Zahlungsbedingungen; Zahlungskondition
payment target||r2r|measure|net due period|Zahlungsziel
payment block||r2r|status|payment hold|Zahlsperre; Zahlungssperre
direct debit||r2r|activity|SEPA direct debit|Lastschrift; Bankeinzug; Abbuchung; Lastschrifteinzug
returned direct debit||r2r|status|chargeback|Rücklastschrift; Lastschriftrückgabe
direct debit mandate||r2r|document|SEPA mandate|Mandat; Einzugsermächtigung; Lastschriftmandat; SEPA-Mandat
one-time account||r2r|object|one-time vendor; one-time customer|CpD; CPD-Konto; Einmalkunde; Einmallieferant
account statement||r2r|document|customer statement|Kontoauszug; Saldenbestätigung
# --- accounting and closing ---
accounting document||r2r|document|journal entry|Buchhaltungsbeleg; FI-Beleg; Buchungsbeleg
journal entry|journal entries|r2r|document||Buchungssatz; Buchungssätze; Journalbuchung
parked document||r2r|status||Vorerfasster Beleg; Vorerfassung
recurring entry|recurring entries|r2r|document||Dauerbuchung; Dauerbuchungen; Dauerbeleg
reversal||r2r|activity|cancellation posting|Storno; Stornobuchung; Rückbuchung
G/L account||r2r|object|general ledger account|Sachkonto; Hauptbuchkonto
chart of accounts|charts of accounts|r2r|object||Kontenplan
reconciliation account||r2r|object|control account|Abstimmkonto; Mitbuchkonto
clearing account||r2r|object|interim account|Verrechnungskonto; Zwischenkonto
GR/IR clearing account||r2r|object||WE/RE-Konto; WERE-Konto
general ledger||r2r|object||Hauptbuch
subledger||r2r|object||Nebenbuch
trial balance||r2r|document|balance list|Saldenliste; Summen- und Saldenliste
balance sheet||r2r|document||Bilanz
profit and loss statement||r2r|document|income statement|Gewinn- und Verlustrechnung; GuV
month-end closing||r2r|activity|period-end closing|Monatsabschluss; Periodenabschluss; Ultimo
year-end closing||r2r|activity|annual closing|Jahresabschluss
balance carryforward||r2r|activity|opening balance|Saldovortrag; Saldenvortrag; Vortrag
posting period||r2r|object|accounting period|Buchungsperiode; Abrechnungsperiode
fiscal year||r2r|object|financial year|Geschäftsjahr; Wirtschaftsjahr
accrual||r2r|activity|deferral|Rechnungsabgrenzung
provision||r2r|object|reserve for liabilities|Rückstellung; Rückstellungen
intercompany reconciliation||r2r|activity|intercompany matching|Intercompany-Abstimmung; Konzernabstimmung; Saldenabstimmung
intercompany billing|=|r2r|activity|internal billing|Konzernverrechnung; Interne Verrechnung; Leistungsverrechnung
trading partner||r2r|object|affiliated company|Partnergesellschaft; Konzerngesellschaft
company code||r2r|object|legal entity|Buchungskreis
profit center||r2r|object||Profitcenter; Ergebniseinheit
cost center||r2r|object||Kostenstelle
cost element||r2r|object||Kostenart
internal order||r2r|object||Innenauftrag; CO-Auftrag
cost allocation||r2r|activity|assessment; distribution of costs|Kostenumlage; Umlage; Kostenverteilung
overhead surcharge||r2r|measure|overhead rate|Gemeinkostenzuschlag; Gemeinkosten
activity price||r2r|measure|activity rate|~Tarif; Leistungstarif
hourly rate||hr|measure|rate per hour|Stundensatz; Stundenlohn; Stundensätze
planned costs|=|r2r|measure|plan costs|Plankosten
actual costs|=|r2r|measure||Istkosten
target costs|=|r2r|measure||Sollkosten
commitment||r2r|measure|purchase commitment|Obligo Einkauf; Bestellobligo; Mittelbindung
budget||r2r|measure||Etat
budget overrun||r2r|status|budget exceeded|Budgetüberschreitung; Budgetüberzug
contribution margin||r2r|measure||Deckungsbeitrag
cost of goods sold|=|r2r|measure|cost of sales|Umsatzkosten; Herstellkosten des Umsatzes
revenue||r2r|measure|sales revenue|Erlös; Erlöse; Umsatzerlös; Umsatzerlöse
exchange rate difference||r2r|measure|currency gain or loss|Kursdifferenz; Währungsdifferenz
foreign currency valuation||r2r|activity||Fremdwährungsbewertung
exchange rate||r2r|measure||Wechselkurs; Umrechnungskurs
group reporting|=|r2r|activity|consolidation|Konzernabschluss; Konsolidierung
petty cash|=|r2r|object|cash journal|Handkasse; Kassenbuch
accountant||r2r|role|bookkeeper|Buchhalter
accounts payable clerk||r2r|role||Kreditorenbuchhalter; Kreditorenbuchhaltung
accounts receivable clerk||r2r|role||Debitorenbuchhalter; Debitorenbuchhaltung
# --- fixed assets ---
fixed asset||aa|object|asset|Anlagegut; Anlagevermögen; Wirtschaftsgut; Sachanlage
asset under construction|assets under construction|aa|object|AuC|Anlage im Bau; AiB
low-value asset||aa|object||Geringwertiges Wirtschaftsgut; GWG
asset acquisition||aa|activity|asset purchase|Anlagenzugang; Anlagenkauf
asset retirement||aa|activity|asset disposal|Anlagenabgang; Verschrottung Anlage
asset transfer||aa|activity||Anlagenumbuchung; Anlagentransfer
asset class|asset classes|aa|object||Anlagenklasse
depreciation|=|aa|measure|amortisation|Abschreibung; Abschreibungen; AfA; Absetzung
special depreciation|=|aa|measure||Sonderabschreibung; Sonder-AfA
impairment||aa|measure|write-down|Außerplanmäßige Abschreibung; Wertminderung
useful life|useful lives|aa|measure|service life|Nutzungsdauer
net book value||aa|measure|carrying amount|Restbuchwert; Buchwert
acquisition cost||aa|measure|purchase cost|Anschaffungskosten; Anschaffungswert; AHK
residual value||aa|measure|scrap value|Restwert; Schrottwert
depreciation area||aa|object||Bewertungsbereich
investment request||aa|document|capital expenditure request|Investitionsantrag; Investitionsanforderung
# --- treasury ---
payment run||tr|activity|payment program run|Zahllauf; Zahlungslauf
payment proposal||tr|document||Zahlungsvorschlag; Zahlvorschlag
payment method||tr|object||Zahlweg; Zahlart; Zahlungsweg; Zahlungsart
payment file||tr|document|payment medium|Zahlungsdatei; Zahlungsträger; Zahlungsdatenträger
incoming payment||tr|document|receipt of payment|Zahlungseingang; Geldeingang
outgoing payment||tr|document||Zahlungsausgang; Auszahlung
urgent payment||tr|document|express transfer|Eilzahlung; Blitzüberweisung
bank transfer||tr|activity|wire transfer|Überweisung
bank statement||tr|document|electronic bank statement|Kontoauszug Bank; Bankauszug; ~Auszug; Auszüge
bank reconciliation||tr|activity||Bankabstimmung; Kontenabstimmung
bank account||tr|object||Bankkonto; Hausbankkonto
bank details|=|tr|object|banking details|Bankverbindung; Bankdaten
house bank||tr|object||Hausbank
bank charge||tr|measure|bank fee|Bankgebühr; Bankspesen; Kontoführungsgebühr
check||tr|document|cheque|Scheck; Schecks
check stop||tr|activity|stopped check|Schecksperre; Schecksperrung
liquidity forecast||tr|document|cash forecast|Liquiditätsvorschau; Liquiditätsplanung; Finanzdisposition
cash position||tr|measure||Liquiditätsstatus; Tagesfinanzstatus
cash pooling|=|tr|activity|cash concentration|Kontenclearing; Cash-Pooling
bank guarantee||tr|document|surety bond|Bürgschaft; Bankbürgschaft; Avalkredit; Aval
letter of credit|letters of credit|tr|document|documentary credit|Akkreditiv; Akkreditive
loan||tr|object|credit facility|Darlehen; Kredit
hedge||tr|activity|hedging transaction|Kurssicherung; Sicherungsgeschäft
forward exchange contract||tr|document|currency forward|Devisentermingeschäft; Termingeschäft
interest rate||tr|measure||Zinssatz
interest calculation||tr|activity||Zinsberechnung; Verzinsung
second signature||tr|activity|dual control; four-eyes check|Zweitunterschrift; Vieraugenprinzip; Vier-Augen-Prinzip
# --- tax and foreign trade ---
input tax|=|tax|measure|recoverable VAT|Vorsteuer
output tax|=|tax|measure|sales tax|Umsatzsteuer; Mehrwertsteuer
VAT return||tax|document|advance VAT return|Umsatzsteuervoranmeldung; Umsatzsteuererklärung; Voranmeldung
VAT number||tax|object|VAT registration number|Umsatzsteueridentifikationsnummer; UStId; USt-IdNr
EC sales list||tax|document|recapitulative statement|Zusammenfassende Meldung
withholding tax||tax|measure||Quellensteuer; Abzugsteuer
reverse charge|=|tax|activity|reverse charge procedure|Steuerschuldumkehr
litigation|=|tax|status|legal dispute|Rechtsstreit; Rechtsstreitigkeit
tax exemption||tax|status|tax free|Steuerbefreiung; Steuerfreiheit
tax audit||tax|activity||Betriebsprüfung; Steuerprüfung; Außenprüfung
tax office||tax|role|tax authority|Finanzamt
retention period||tax|measure||Aufbewahrungsfrist; Aufbewahrungsdauer
legal hold||tax|status|litigation hold|Löschsperre
export declaration||ft|document||Ausfuhranmeldung; Exportanmeldung
import declaration||ft|document|customs entry|Einfuhranmeldung; Zollanmeldung
export control||ft|activity|trade compliance check|Exportkontrolle; Ausfuhrkontrolle
export licence||ft|document|export permit|Ausfuhrgenehmigung; Exportgenehmigung
sanctions list check||ft|activity|restricted party screening|Sanktionslistenprüfung; Boykottlistenprüfung
sanctions list||ft|object|denied party list|Sanktionsliste; Boykottliste
dual-use good||ft|object||Dual-Use-Gut
embargo|embargoes|ft|status|trade ban|Handelsverbot; Lieferverbot
certificate of origin|certificates of origin|ft|document||Ursprungszeugnis; Ursprungsnachweis
country of origin|countries of origin|ft|object||Ursprungsland; Herkunftsland
supplier declaration||ft|document|long-term supplier declaration|Lieferantenerklärung; Langzeitlieferantenerklärung
preferential origin|=|ft|status|trade preference|Präferenz; Präferenzkalkulation
customs tariff number||ft|object|commodity code; HS code|Zolltarifnummer; Statistische Warennummer
customs duty|customs duties|ft|measure|import duty|Zollabgabe; Zollgebühr
customs value||ft|measure||Zollwert
customs warehouse||ft|object|bonded warehouse|Zolllager; Zollager
Intrastat declaration||ft|document|intra-EU trade report|Intrastat; Intrastatmeldung
intra-community delivery|intra-community deliveries|ft|document|intra-EU supply|Innergemeinschaftliche Lieferung
entry certificate||ft|document|proof of arrival|Gelangensbestätigung
terms of delivery|=|ft|object|incoterms|Lieferbedingung; Lieferbedingungen; Lieferkondition
# --- plan to produce ---
production order||pp|document|manufacturing order; shop order|Fertigungsauftrag; Werkstattauftrag; Produktionsauftrag; Fertigungsaufträge; ~FA
process order||pp|document||Prozessauftrag
planned order||pp|document||Planauftrag; Planaufträge
planned independent requirement||pp|object|demand forecast entry|Planprimärbedarf; Primärbedarf
dependent requirement||pp|object|dependent demand|Sekundärbedarf
material requirements planning|=|pp|activity|MRP; planning run|Bedarfsplanung; Materialbedarfsplanung; Dispositionslauf; Planungslauf; ~Disposition
MRP controller||pp|role|material planner|Disponent; Materialdisponent
exception message||pp|object|MRP exception|Ausnahmemeldung
reorder point||pp|measure|reorder level|Meldebestand; Bestellpunkt
safety stock|=|pp|measure|buffer stock|Sicherheitsbestand; Mindestbestand; Eiserner Bestand
range of coverage|=|pp|measure|days of supply|Reichweite; Bestandsreichweite
lot size||pp|measure|batch size|Losgröße; Fertigungslos
frozen period||pp|measure|frozen zone; planning time fence|Fixierungshorizont; Frozen Zone
planning horizon||pp|measure||Planungshorizont
bill of material|bills of material|pp|object|BOM|Stückliste
component||pp|object|BOM component|Einsatzmaterial; Einbauteil
component shortage||pp|status|missing part|Fehlteil; Fehlteile; Fehlmenge; Unterdeckung; Fehlbestand
routing||pp|object|work plan|Arbeitsplan; Arbeitspläne
operation||pp|object|work step|Arbeitsgang; Arbeitsgänge; Arbeitsvorgang; Arbeitsvorgänge
work center||pp|object|workstation|Arbeitsplatz Fertigung; Maschinenplatz
machine||pp|object||Maschine; Maschinen
machine downtime|=|pp|measure|machine stoppage|Stillstandszeit; Maschinenstillstand; Ausfallzeit; Stillstand
setup time||pp|measure|changeover time|Rüstzeit; Rüstvorgang
processing time||pp|measure|run time|Bearbeitungszeit; Durchlaufzeit; Vorgabezeit
capacity|capacities|pp|measure||Kapazität; Kapazitäten
capacity utilization|=|pp|measure|workload|Kapazitätsauslastung; Auslastung
capacity overload||pp|status|overload|Kapazitätsüberlast; Überlast
production confirmation||pp|activity|order confirmation in production; time ticket|Fertigungsrückmeldung; Produktionsrückmeldung
yield|=|pp|measure|good quantity|Gutmenge; Ausbeute
scrap|=|pp|measure|reject quantity|Ausschussmenge; Schrott
scrap rate||pp|measure||Ausschussquote; Ausschussrate; Ausschussanteil
rework|=|pp|activity||Nacharbeit; Nacharbeiten
rework order||pp|document||Nacharbeitsauftrag
component withdrawal||pp|activity|material issue|Materialentnahme; Entnahme; Entnahmen; Materialbereitstellung
backflush|=|pp|activity|retrograde issue|Retrograde Entnahme
by-product||pp|object||Nebenprodukt; Kuppelprodukt
route card||pp|document|shop floor traveller|Laufkarte; Begleitkarte; Werkstattpapier; Werkstattpapiere
picking list||pp|document|pull list|Entnahmeliste; Entnahmeschein; Pickliste; Kommissionierliste; Materialentnahmeschein
wage slip||pp|document|time ticket|Lohnschein; Lohnscheine
kanban||pp|object|pull card|Kanbankarte; Kanbanbehälter
control cycle||pp|object||Regelkreis
finished product||pp|object|finished good|Fertigerzeugnis; Fertigprodukt; Fertigware; Enderzeugnis
semi-finished product||pp|object||Halbfabrikat; Halbfertigerzeugnis; Halbzeug
raw material||pp|object||Rohstoff; Rohmaterial; Rohstoffe
trading good||pp|object|merchandise|Handelsware
engineering change||pp|document|change number|Änderungsnummer; Änderungsdienst; Technische Änderung
standard cost estimate||pp|activity|product costing|Plankalkulation; Erzeugniskalkulation; Produktkalkulation
standard price||pp|measure||Standardpreis; Verrechnungspreis
moving average price||pp|measure||Gleitender Durchschnittspreis; GLD-Preis
production supervisor||pp|role|shift supervisor; foreman|Meister; Schichtführer; Fertigungsleiter; Produktionsleiter
shift schedule||pp|object|shift model|Schichtplan; Schichtmodell
# --- warehouse and transport ---
transfer order||wm|document|warehouse task|Transportauftrag; Transportaufträge; ~TA; Lagerauftrag; Lageraufgabe
transfer requirement||wm|document||Transportbedarf
storage bin||wm|object|bin location|Lagerplatz; Lagerfach; Stellplatz; Lagerplätze
storage type||wm|object||Lagertyp
storage location||wm|object||Lagerort
putaway|=|wm|activity|stock placement|Einlagerung; Einlagerungen
stock removal||wm|activity|retrieval|Auslagerung; Auslagerungen
picking|=|wm|activity|order picking|Kommissionierung; Kommissionierungen; Kommi
packing|=|wm|activity|packaging|Verpackung; Verpacken
replenishment|=|wm|activity|refill|Nachschub; Lagernachschub
stock transfer||wm|activity|stock movement|Umlagerung; Bestandsumlagerung
stock transport order||wm|document|STO|Umlagerungsbestellung
goods movement||wm|activity|material movement|Warenbewegung; Materialbewegung; Lagerbewegung
stock posting||wm|activity||Bestandsbuchung
material document||wm|document||Materialbeleg
stock count||wm|activity|physical inventory; stocktaking|Inventur; Bestandsaufnahme; Bestandszählung
inventory difference||wm|measure|count difference|Inventurdifferenz; Bestandsdifferenz; Bestandsabweichung; Zähldifferenz
inventory count sheet||wm|document|count document|Inventurbeleg; Zählliste; Aufnahmeliste
cycle counting|=|wm|activity||Permanente Inventur
handling unit||wm|object|shipping unit|Handlingeinheit; Versandeinheit; Packstück; Packstücke; Ladeeinheit
pallet||wm|object||Palette; Paletten; Europalette
crate||wm|object|case|Kiste; Kisten
carton||wm|object|box|Karton; Kartons
packaging material||wm|object|packing material|Packmittel; Verpackungsmaterial; Leergut
returnable packaging|=|wm|object|empties|Mehrwegverpackung; Mehrwegbehälter; Pfandgut
delivery wave||wm|object|picking wave|Kommissionierwelle; ~Welle; ~Wellen
batch|batches|wm|object|lot|Charge; Chargen; Partie
serial number||wm|object||Serialnummer; Seriennummer; Gerätenummer
shelf life|=|wm|measure|remaining shelf life|Restlaufzeit; Haltbarkeit; Mindesthaltbarkeit
best-before date||wm|measure|expiration date|Mindesthaltbarkeitsdatum; Verfallsdatum; Verfalldatum; Ablaufdatum
blocked stock|=|wm|status||Sperrbestand; Gesperrter Bestand
quality inspection stock|=|wm|status||Qualitätsprüfbestand; Prüfbestand; Q-Bestand
unrestricted stock|=|wm|status|available stock|Freier Bestand; Frei verwendbarer Bestand
stock in transit|=|wm|status||Transitbestand; Unterwegsbestand
slow-moving stock|=|wm|status|dead stock; obsolete stock|Ladenhüter; Langsamdreher; Lagerhüter; Altbestand
overstock|=|wm|status|excess stock|Überbestand; Übermenge
stock value||wm|measure|inventory value|Bestandswert
hazardous material||wm|object|dangerous goods|Gefahrgut; Gefahrstoff; Gefahrstoffe; Gefahrgüter
cold chain||wm|object|temperature control|Kühlkette; Kühlware; Temperaturführung
shipment||wm|document|transport|Transportbeleg; Sendung; Sendungen; Frachtauftrag
loading|=|wm|activity|truck loading|Verladung; Beladung; Verladungen
unloading|=|wm|activity||Entladung; Entladungen
loading point||wm|object|loading dock|Ladestelle; Laderampe; Verladerampe
freight costs|=|wm|measure|freight charges|Transportkosten
freight document||wm|document|waybill|Frachtbrief; Frachtpapier; Frachtpapiere
carrier||wm|role|forwarding agent; haulier|Spediteur; Spedition; Frachtführer; Transporteur; Paketdienst
delivery route||wm|object|tour|Tour; Touren; Tourenplan; Fahrroute
proof of delivery|proofs of delivery|wm|document|POD|Ablieferbeleg; Abliefernachweis; Empfangsbestätigung
tracking number||wm|object|parcel number|Sendungsnummer
dock appointment||wm|object|delivery slot|Zeitfenster; Anlieferfenster; Rampentermin
warehouse worker||wm|role||Lagerist; Lagermitarbeiter; Kommissionierer; Staplerfahrer
reservation||wm|document|material reservation|Materialreservierung
# --- maintenance and service ---
maintenance order||pm|document|work order|Instandhaltungsauftrag; Wartungsauftrag; IH-Auftrag; Reparaturauftrag
maintenance notification||pm|document|malfunction report|Instandhaltungsmeldung; Störmeldung; Störungsmeldung; IH-Meldung
maintenance plan||pm|object|preventive maintenance plan|Wartungsplan; Wartungspläne; Instandhaltungsplan
maintenance item||pm|object||Wartungsposition
technical object||pm|object||Technisches Objekt
functional location||pm|object||Technischer Platz; Technische Plätze
piece of equipment|pieces of equipment|pm|object|device|Betriebsmittel; Gerät; Geräte
malfunction||pm|status|breakdown; failure|Störung; Störungen; Defekt
repair||pm|activity||Reparatur; Reparaturen; Instandsetzung
spare part||pm|object||Ersatzteil
measuring point||pm|object||Messpunkt; Messstelle
meter reading||pm|measure|counter reading|Zählerstand; Zählerstände; Messwert
calibration||pm|activity||Kalibrierung; Eichung
warranty|warranties|pm|object|guarantee|Garantie; Gewährleistung; Garantien
warranty claim||pm|document||Garantieantrag; Garantiefall; Gewährleistungsantrag; Gewährleistungsfall
goodwill|=|pm|measure|goodwill share|Kulanz; Kulanzregelung
service contract||pm|document|maintenance contract|Servicevertrag; Wartungsvertrag; Serviceverträge; Wartungsverträge
service order||pm|document||Serviceauftrag; Kundendienstauftrag
service call||pm|document|service request|Serviceeinsatz; Störungsannahme; Serviceanfrage
technician||pm|role|field engineer|Servicetechniker; Monteur; Kundendiensttechniker
field service|=|pm|activity|customer service|Kundendienst; Außeneinsatz
response time||pm|measure|service level|Reaktionszeit; Servicelevel
on-call duty|=|pm|activity|standby duty|Bereitschaftsdienst; Rufbereitschaft; Bereitschaft
safety permit||pm|document|work permit|Arbeitserlaubnisschein; Erlaubnisschein
# --- quality ---
inspection lot||qm|document|quality lot|Prüflos; Prüflose
usage decision||qm|activity|inspection decision|Verwendungsentscheid; Verwendungsentscheidung
inspection plan||qm|object||Prüfplan; Prüfpläne
inspection characteristic||qm|object||Prüfmerkmal; Prüfmerkmale
inspection result||qm|object|test result|Prüfergebnis; Prüfergebnisse; Prüfwert; Laborwert
sample||qm|object|specimen|Stichprobe; ~Probe; Muster; Prüfmuster
quality certificate||qm|document|certificate of analysis|Qualitätszeugnis; Prüfzeugnis; Werkszeugnis; Analysezertifikat
quality notification||qm|document|defect report|Qualitätsmeldung; Q-Meldung; Mängelrüge; Mängelanzeige
defect||qm|object|fault; nonconformity|Mangel; Mängel; Fehlerbild
corrective action||qm|activity|quality task|Korrekturmaßnahme; Abstellmaßnahme; ~Maßnahme; ~Maßnahmen
first article inspection||qm|activity|initial sample inspection|Erstmusterprüfung; Erstbemusterung
incoming inspection||qm|activity|goods receipt inspection|Wareneingangsprüfung; Eingangsprüfung
goods receipt block||qm|status|quality block|Qualitätssperre
specification limit||qm|measure|tolerance limit|Spezifikationsgrenze; Toleranzgrenze
recall||qm|activity|product recall|Rückrufaktion; Produktrückruf
batch tracing|=|qm|activity|traceability|Chargenrückverfolgung; Rückverfolgung; Rückverfolgbarkeit
quality inspector||qm|role|inspector|Prüfer; Qualitätsprüfer; Prüfstelle
# --- hire to retire ---
employee||hr|role|staff member|Beschäftigter; Arbeitnehmer
personnel number||hr|object|employee number|Personalnummer
new hire||hr|activity|hiring; onboarding|Einstellung Mitarbeiter; Neueintritt; ~Eintritt
leaving date||hr|measure|termination date|Austrittsdatum; ~Austritt
termination||hr|activity|dismissal|Kündigung; Kündigungen; Entlassung
applicant||hr|role|candidate|Bewerber; Kandidat; Kandidaten
job opening||hr|object|vacancy|Stellenausschreibung; Offene Stelle; Vakanz
position in the organization|positions in the organization|hr|object|headcount position|Planstelle; Planstellen
organizational unit||hr|object|org unit|Organisationseinheit; Orgeinheit
line manager||hr|role|supervisor; manager|Vorgesetzte; Vorgesetzter; Führungskraft; Abteilungsleiter
payroll|=|hr|activity|payroll run|Lohnabrechnung; Gehaltsabrechnung; Entgeltabrechnung; Personalabrechnung; Lohn- und Gehaltsabrechnung
payroll result||hr|object||Abrechnungsergebnis; Abrechnungsergebnisse
payslip||hr|document|pay statement|Entgeltnachweis; Gehaltszettel; Lohnzettel; Verdienstnachweis
wage type||hr|object|pay component|Lohnart; Lohnarten
base salary|base salaries|hr|measure|basic pay|Grundgehalt; Basisbezug; Basisbezüge; Tarifgehalt
pay scale group||hr|object|pay grade|Tarifgruppe; Entgeltgruppe
bonus payment||hr|measure|special payment|Prämie; Weihnachtsgeld; Urlaubsgeld
anniversary bonus|anniversary bonuses|hr|measure|service award|Jubiläumszahlung; Jubiläumsgeld
overtime|=|hr|measure|extra hours|Mehrarbeit; Überstunden; Mehrarbeitszeit
shift premium||hr|measure|night and holiday premium|Schichtzulage; Schichtzuschlag; Nachtzuschlag
working time||hr|measure|working hours|Arbeitszeit; Arbeitszeiten
planned working time||hr|measure|target hours|Sollarbeitszeit; Sollzeit; Sollstunden
time account||hr|object|flextime balance|Zeitkonto; Zeitkonten; Gleitzeitkonto; Stundenkonto; Gleitzeit; Zeitsaldo
time sheet||hr|document|activity report|Stundenzettel; Tätigkeitsnachweis; Zeitnachweis; Arbeitszeitblatt
clock-in entry|clock-in entries|hr|object|time event|Zeitereignis; Zeitereignisse; Stempelung; Zeitbuchung
leave entitlement||hr|measure|absence quota|Urlaubsanspruch; Urlaubskontingent
remaining leave|=|hr|measure|leave balance|Resturlaub; Urlaubsrest
leave request||hr|document|vacation request|Urlaubsantrag; Urlaubsanträge
sick leave|=|hr|status|sickness absence|Krankheit; Krankmeldung; Arbeitsunfähigkeit; Krankenstand
continued pay in sickness|=|hr|measure|sick pay|Lohnfortzahlung; Entgeltfortzahlung; Krankengeld
parental leave|=|hr|status|maternity leave|Elternzeit; Mutterschutz
probation period||hr|measure|trial period|Probezeit
notice period||hr|measure||Kündigungsfrist
waiting period||hr|measure|blocking period|Sperrfrist; Karenzzeit; Wartezeit; Wartefrist
training course||hr|activity|course|Schulung; Schulungen; Lehrgang; Weiterbildung; Seminar
qualification||hr|object|skill|Qualifikation; Qualifikationen; Befähigung
business trip||hr|activity|travel|Dienstreise; Dienstreisen; Geschäftsreise
travel expense report||hr|document|travel claim; expense claim|Reisekostenabrechnung; Spesenabrechnung; Reiseabrechnung
daily allowance||hr|measure|per diem|Tagesspesen; Verpflegungspauschale; Verpflegungsmehraufwand; Tagegeld; Tagessatz
mileage allowance||hr|measure|kilometre allowance|Kilometergeld; Kilometerpauschale
social insurance contribution||hr|measure||Sozialversicherungsbeitrag; Sozialversicherung
income tax|income taxes|hr|measure|wage tax|Lohnsteuer; Einkommensteuer
company pension||hr|object|occupational pension|Betriebsrente; Altersvorsorge
wage garnishment||hr|activity|attachment of earnings|Pfändung; Lohnpfändung
works council||hr|role|employee representatives|Betriebsrat
temporary worker||hr|role|agency worker|Leiharbeiter; Leiharbeitnehmer; Zeitarbeiter; Zeitarbeitskraft
company car||hr|object||Firmenwagen; Dienstwagen
# --- project ---
project||ps|object|project definition|Vorhaben
WBS element||ps|object|project element|PSP-Element; Projektstrukturplanelement; PSP
project structure||ps|object|work breakdown structure|Projektstruktur; Projektstrukturplan
network activity|network activities|ps|object|project task|Netzplanvorgang; Netzplanvorgänge
project network||ps|object||Netzplan; Netzpläne
milestone||ps|object|project milestone|Meilenstein; Meilensteine
percentage of completion|percentages of completion|ps|measure|progress|Fertigstellungsgrad; Projektfortschritt; Leistungsstand
milestone billing|=|ps|activity||Meilensteinfakturierung; Teilfakturierung
project settlement||ps|activity|settlement of project costs|Projektabrechnung
settlement rule||ps|object||Abrechnungsvorschrift; Aufteilungsregel
project manager||ps|role|project lead|Projektleiter; Projektleitung; Projektverantwortlicher
contractual penalty|contractual penalties|ps|measure|penalty for late delivery|Vertragsstrafe; Konventionalstrafe; Pönale
retention amount||ps|measure|retainage|Sicherheitseinbehalt; Einbehalt
# --- master data ---
customer master record||md|object|customer master|Kundenstamm; Debitorenstamm; Kundenstammsatz; Kundenstammdaten
supplier master record||md|object|vendor master|Lieferantenstamm; Kreditorenstamm; Lieferantenstammsatz
material master record||md|object|item master; product master|Materialstamm; Artikelstamm; Materialstammsatz; Teilestamm
master data|=|md|object||Stammdaten
business partner||md|object||Geschäftspartner
material group||md|object|product group|Warengruppe; Warengruppen; Materialgruppe; Artikelgruppe
product hierarchy|product hierarchies|md|object||Produkthierarchie
customer group||md|object||Kundengruppe
industry sector||md|object|industry|Branche; Branchen
material status||md|status|product life cycle status|Materialstatus; Artikelstatus; Auslauf; Auslaufartikel
successor material||md|object|replacement product|Nachfolgematerial; Nachfolgeartikel; Nachfolger
duplicate record||md|status|duplicate|Dublette; Dubletten; Duplikat; Duplikate
number range||md|object|number interval|Nummernkreis; Nummernkreise; Nummernkreisintervall
unit of measure|units of measure|md|object|UoM|Maßeinheit; Basismengeneinheit; Mengeneinheit
conversion factor||md|measure||Umrechnungsfaktor
deletion flag||md|status|flag for deletion|Löschvormerkung
characteristic||md|object|attribute|Klassenmerkmal
data protection|=|md|activity|privacy|Datenschutz
advertising consent||md|status|marketing permission|Werbeeinwilligung; Einwilligung; Werbeerlaubnis
contact person|contact persons|md|role|contact|Ansprechpartner; Kontaktperson
address|addresses|md|object||Anschrift; Anschriften; Lieferanschrift
# --- retail ---
store||rt|object|outlet; branch|Filiale; Filialen; ~Markt; Verkaufsstelle
article||rt|object|product; item|Warenartikel
assortment||rt|object|range|Sortiment; Sortimente
sales price||rt|measure|retail price; shelf price|Verkaufspreis; Ladenpreis; Verkaufspreise
markdown||rt|activity|price reduction|Abschrift; Preisabschrift; Preisreduzierung; Preissenkung
point of sale|points of sale|rt|object|POS; cash register|Kassensystem; Registrierkasse
sales receipt||rt|document|till receipt|Kassenbon; Kassenzettel
store order||rt|document|branch order|Filialbestellung; Filialauftrag
distribution center||rt|object|DC|Verteilzentrum; Zentrallager
allocation||rt|activity|stock allocation|Aufteiler; Kontingentierung; Zuteilung; Warenverteilung
loyalty card||rt|object|customer card|Kundenkarte; Bonuskarte
gift voucher||rt|document|gift card|Geschenkgutschein; Gutschein; Gutscheine
trade margin||rt|measure|markup|Handelsspanne; Marge; Margen; Aufschlag
perishable goods|=|rt|object|fresh goods|Frischware; Frischwaren
food donation||rt|activity||Lebensmittelspende; Spende
listing fee||rt|measure||Listungsgebühr
deposit refund||rt|activity|bottle deposit|Pfandrückgabe; Pfand
# --- utilities ---
utility contract||ut|document|supply contract|Versorgungsvertrag; Stromvertrag; Gasvertrag; Energieliefervertrag
contract account||ut|object||Vertragskonto; Vertragskonten
meter||ut|object|metering device|~Zähler; Stromzähler; Gaszähler; Wasserzähler
meter reading order||ut|document||Ableseauftrag; Ableseaufträge
consumption billing|=|ut|activity|usage billing|Verbrauchsabrechnung; Turnusabrechnung
budget billing plan||ut|object|monthly instalment plan|Abschlagsplan; Abschlagszahlung; ~Abschlag; ~Abschläge
point of delivery|points of delivery|ut|object|metering point|Zählpunkt; Zählpunkte; Entnahmestelle
move-in||ut|activity|new connection|~Einzug
move-out||ut|activity|end of supply|Auszug Kunde
supply disconnection||ut|activity|cut-off for non-payment|Versorgungssperre; Stromsperre
grid operator||ut|role|network operator|Netzbetreiber
annual consumption|=|ut|measure|yearly usage|Jahresverbrauch; Energieverbrauch
# --- public sector ---
funds reservation||ps1|document|earmarked funds|Mittelreservierung; Mittelvormerkung
funds center||ps1|object||Finanzstelle
budget item||ps1|object|commitment item|Haushaltsstelle; Haushaltsposition; Finanzposition
public budget||ps1|object|annual budget|Haushaltsplan; ~Haushalt; Haushaltsmittel
grant||ps1|object|funding|Fördermittel; Zuwendung; Förderung; Zuschuss; Zuschüsse
official notice||ps1|document|assessment notice|Bescheid; Bescheide; Gebührenbescheid
payment order||ps1|document|disbursement order|Auszahlungsanordnung; Kassenanordnung; Zahlungsanordnung
citizen||ps1|role|resident|Bürger
public tender||ps1|activity|open tender|Öffentliche Ausschreibung
real estate object||ps1|object|property|Immobilie; Immobilien; Liegenschaft; Mietobjekt
rental contract||ps1|document|lease; tenancy agreement|Mietvertrag; Mietverträge; Leasingvertrag; Leasingverträge
service charge settlement||ps1|activity|utilities settlement|Nebenkostenabrechnung; Betriebskostenabrechnung
# --- everywhere ---
approver||x|role|authorised signatory|Genehmigende; Freigabeberechtigter
clerk||x|role|person in charge|Sachbearbeitung
approval request||x|document||Genehmigungsantrag; Freigabeantrag; Freigabeanforderung
approval limit||x|measure|authorisation limit; value limit|Wertgrenze; Freigabegrenze; Genehmigungsgrenze
escalation||x|activity||Eskalation
reminder||x|document|follow-up letter|Erinnerung; Erinnerungsschreiben; Wiedervorlage
deadline||x|measure|due date|Abgabefrist; Abgabetermin; Einreichungsfrist
due date||x|measure|payment due date|Fälligkeit; Fälligkeitsdatum; Fälligkeitstermin
key date||x|measure|reference date|Bewertungsstichtag
audit trail||x|document|change log|Änderungsprotokoll; Änderungsbeleg; Änderungsbelege; Prüfpfad
key figure||x|measure|KPI|Kennziffer
threshold||x|measure|threshold value|Schwellwert; Schwellenwert
factory calendar||x|object|work calendar|Fabrikkalender; Werkskalender
public holiday||x|object|bank holiday|Gesetzlicher Feiertag
working day||x|measure|business day|Werktag; Werktage; Arbeitstage
customer number||x|object||Kundennummer; Debitorennummer
supplier number||x|object|vendor number|Lieferantennummer; Kreditorennummer
invoice amount||x|measure||Rechnungsbetrag; Rechnungssumme
invoice date||x|measure||Rechnungsdatum
invoice number||x|object||Rechnungsnummer
order quantity|order quantities|x|measure||Auftragsmenge
order value||x|measure||Auftragswert
delivery quantity|delivery quantities|x|measure||Liefermenge
delivery delay||x|measure|late delivery|Lieferverzug; Lieferverzögerung; Terminverzug; Verspätung
on-time delivery rate||x|measure|delivery reliability|Liefertreue; Lieferzuverlässigkeit
shortfall||x|measure|deficit|Mindermenge; Fehlbetrag
one-off||x|status|single case|Einmalig
`;
