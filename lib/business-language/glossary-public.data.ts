/**
 * Business terms from public sources, written by `scripts/glossary/import-terms.ts` — do not edit; what the review left
 * out stands in `scripts/glossary/review.ts`. One row per term: `term | several | area | German words`, marked as in
 * `glossary.data.ts`; a leading `+` adds German words to a term that stands there. Only terms and word pairs were
 * taken, no sentence; sources and licences: THIRD-PARTY-NOTICES.md.
 */
export const GLOSSARY_PUBLIC_ROWS = `
customer||o2c|Abnehmer
prospect||o2c|Interessenten
sales lead||o2c|Verkaufskontakt
sales opportunity||o2c|Verkaufschance; Absatzchance
sales quotation||o2c|
+sales order||o2c|KdAuf; VK-Auftrag; Verkaufsbeleg
+sales order item||o2c|Kundenauftragsposition; AufPos
+order confirmation||o2c|Auftragsbestätigungen
order entry|=|o2c|Auftragserfassung; Auftragsannahme
order processing|=|o2c|Auftragsabwicklung; Auftragsbearbeitung
order backlog||o2c|Auftragsbestand; Auftragsüberhang
incoming orders|=|o2c|Auftragseingang
incomplete order||o2c|Unvollständigkeit
incompletion log||o2c|Unvollständigkeitsprotokoll
+scheduling agreement||o2c|Lieferplanvertrag
+schedule line||o2c|Einteilungen
call-off order||o2c|Abrufauftrag
sales contract||o2c|Verkaufskontrakt
quantity contract||o2c|
value contract||o2c|
recurring order||o2c|Abo-Auftrag
free goods|=|o2c|Gratisware; Draufgabe
sales document type||o2c|
item category||o2c|Positionstyp
+sold-to party||o2c|~AG
+bill-to party||o2c|~RE
+payer||o2c|~RG
end customer||o2c|Endabnehmer
+one-time account||o2c|CPD-Kunde
partner function||o2c|Partnerrolle; Partnerart
key account||o2c|Großkunde; Schlüsselkunde
+sales representative||o2c|Vertriebsmitarbeiter; ~ADM
inside sales representative||o2c|Vertriebsinnendienst; ~VID; Vertriebssachbearbeiter
account manager||o2c|Kundenbetreuer; Kundenberater
dealer||o2c|Wiederverkäufer; Vertragshändler
+commission||o2c|Vertriebsprovision; Verkaufsprovision
commission settlement||o2c|Provisionsabrechnung
+distribution channel||o2c|~VTW
division||o2c|~Sparte
+sales office||o2c|Vertriebsbüro
sales group||o2c|Verkäufergruppe
+sales territory||o2c|Verkaufsbezirk; Kundenbezirk
customer hierarchy||o2c|Kundenhierarchie
customer material number||o2c|KdMat; Kundenartikelnummer
price list||o2c|
net value||o2c|Nettowert; Nettobetrag
gross amount||o2c|Bruttobetrag; Bruttowert
pricing|=|o2c|Preisfindung; Preisermittlung
condition type||o2c|Konditionsart
+pricing procedure||o2c|Preisfindungsschema
scale price||o2c|Mengenstaffel
special price agreement||o2c|Sonderpreisvereinbarung; Preisabsprache
discount||o2c|Nachlass; Preisnachlass
surcharge||o2c|Preiszuschlag
+rebate agreement||o2c|Absprache; Konditionskontrakt; Rückvergütungsvereinbarung
rebate settlement||o2c|Bonusauszahlung
rebate||o2c|~Rückvergütung
+sales promotion||o2c|Verkaufsförderung
sales deal||o2c|Sonderaktion
marketing campaign||o2c|~Marketingkampagne; ~Werbekampagne
profit margin||o2c|Gewinnspanne
+contribution margin||o2c|~DB; Deckungsbeiträge
sales deduction||o2c|Erlösschmälerung; Erlösminderung
+payment terms||o2c|Zahlungskonditionen; ~ZB
+cash discount||o2c|Skonti; Skontobetrag; Skontoabzug
+due date||o2c|Nettofälligkeit
+payment method||o2c|Zahlungsmittel
delivery terms|=|o2c|Lieferkonditionen
+availability check||o2c|ATP-Prüfung; ~ATP
confirmed quantity||o2c|
+requested delivery date||o2c|Wunschliefertermin; ~WLD
confirmed delivery date||o2c|Zusagetermin
back order processing|=|o2c|Rückstandsbearbeitung; Neuterminierung; Rückstandsauflösung
product allocation||o2c|
sales block||o2c|Verkaufssperre; Vertriebssperre
reason for rejection|reasons for rejection|o2c|Absagegrund; Ablehnungsgrund
order cancellation||o2c|Auftragsstornierung; Auftragsstorno
+delivery||o2c|Warenauslieferung; Kundenlieferung
+complete delivery||o2c|Gesamtlieferung
+over-delivery||o2c|~Mehrlieferung
+delivery note||o2c|~LS; Lieferpapier
shipping notification||o2c|~Avis; Versandanzeige; DESADV
+proof of delivery||o2c|Liefernachweis; Ablieferungsnachweis
consignment sale||o2c|~Konsignationsverkauf; ~Kommissionsverkauf
consignment fill-up||o2c|Konsignationsbeschickung; Konsibeschickung
consignment issue||o2c|Konsignationsentnahme; Konsientnahme
+customer return||o2c|Warenrücksendung
return order||o2c|Rücklieferungsauftrag
return material authorization||o2c|Rücksendegenehmigung; Retourengenehmigung
customer complaint||o2c|
+billing document||o2c|Verkaufsrechnung
billing|=|o2c|Fakturierung; Rechnungsstellung; Rechnungserstellung
billing due list||o2c|Fakturavorrat
billing request||o2c|Fakturaanforderung; Rechnungsanforderung; Fakturierungsanforderung
+collective invoice||o2c|Monatsrechnung
invoice list||o2c|
+partial invoice||o2c|Zwischenrechnung
down payment invoice||o2c|Vorauszahlungsrechnung
+billing plan||o2c|Abrechnungsplan; Rechnungsplan
periodic billing|=|o2c|
resource-related billing|=|o2c|
+credit memo||o2c|Kundengutschrift; ~GS
+debit memo request||o2c|Lastschriftanforderung
invoice cancellation||o2c|Rechnungsstorno; Fakturastorno; Stornorechnung; Rechnungsstornierung
invoice correction||o2c|Rechnungskorrektur
electronic invoice||o2c|eRechnung; XRechnung; ZUGFeRD
billing status||o2c|Fakturastatus; Fakturierungsstatus
delivery status||o2c|Lieferstatus
overall status||o2c|Gesamtstatus
document flow||o2c|Belegfluss
+credit limit||o2c|Kreditlinie
+credit check||o2c|Kreditlimitprüfung
+credit exposure||o2c|Kundenobligo; Kreditobligo; Gesamtobligo
creditworthiness|=|o2c|Kreditwürdigkeit
credit control area||o2c|Kreditkontrollbereich; Kreditsegment
trade credit insurance|=|o2c|Warenkreditversicherung; ~WKV; Kreditversicherung
collections management|=|o2c|Forderungsmanagement; Forderungseinzug
debt collection agency||o2c|Inkassobüro; Inkassounternehmen; Inkasso
promise to pay|promises to pay|o2c|Zahlungsversprechen; Zahlungszusage
dispute case||o2c|Klärungsfall; Streitfall
+payment difference||o2c|Unterzahlung; Differenzbetrag
sales order stock||o2c|Kundenauftragsbestand; KA-Bestand; Kundeneinzelbestand
product catalog||o2c|~Produktkatalog
product bundle||o2c|Produktbündel; Set-Artikel; Verkaufsset
configurable product||o2c|Variantenprodukt
product variant||o2c|~Produktvariante
variant configuration|=|o2c|Variantenkonfiguration; Produktkonfiguration
cross-selling|=|o2c|Cross-Selling; Querverkauf; Zusatzverkauf
material determination|=|o2c|Materialfindung; Produktsubstitution
material listing||o2c|Materialausschluss
sales volume||o2c|Absatz; Absatzmenge; Verkaufsmenge
sales target||o2c|Umsatzziel; Verkaufsziel; Vertriebsziel
market share||o2c|
sales planning|=|o2c|Vertriebsplanung; Umsatzplanung
sales activity||o2c|Vertriebsaktivität; Kundenbesuch; Besuchsbericht
customer agreement||o2c|Kundenvereinbarung
customer status||o2c|Kundenstatus
customer returnables|=|o2c|Leihgut; Leihgutbestand
deposit on packaging|deposits on packaging|o2c|Pfandgeld; Pfandwert
+on-time delivery rate||o2c|OTIF; Lieferservicegrad
+customer master record||o2c|Debitorenstammsatz
intercompany sale||o2c|Intercompany-Verkauf; IC-Verkauf
intercompany invoice||o2c|Intercompany-Faktura; IC-Rechnung
revenue recognition|=|o2c|Erlösrealisierung; Umsatzrealisierung; Erlöserfassung
performance obligation||o2c|Leistungsverpflichtung
deferred revenue|=|o2c|
unbilled revenue|=|o2c|
+supplier||p2p|Zulieferer
+purchase requisition||p2p|Bestellanforderungen; ~SC
requisition item||p2p|Einkaufswagenposition
+request for quotation||p2p|Lieferantenanfrage; Preisanfrage
+bid||p2p|Einkaufsangebot
+purchase order||p2p|Einkaufsbeleg; Einkaufsbestellung
purchase order confirmation||p2p|Lieferantenbestätigung
purchase order change||p2p|
purchase order history||p2p|Bestellentwicklung
framework order||p2p|Rahmenbestellung; Limitbestellung
outline purchase agreement||p2p|Rahmenkontrakt
purchase contract||p2p|Einkaufskontrakt; Lieferantenkontrakt; Einkaufsvertrag; Lieferantenvertrag
+scheduling agreement||p2p|Abrufplan
just-in-time delivery schedule||p2p|Feinabruf; ~FAB; JIT-Abruf
source of supply|sources of supply|p2p|Bezugsquelle; Bezugsquellen; Versorgungsquelle
+source list||p2p|Orderbuchsatz
+quota arrangement||p2p|Lieferquote
+purchasing info record||p2p|EK-Infosatz
preferred supplier||p2p|Vorzugslieferant; Stammlieferant; Hauslieferant; Regellieferant
one-time supplier||p2p|CPD-Lieferant; CPD-Kreditor
subcontractor||p2p|Lohnbearbeiter; Subunternehmer; Unterauftragnehmer; Nachunternehmer
+subcontracting||p2p|Lohnfertigung; ~LB
subcontracting stock||p2p|Beistellbestand; Lieferantenbeistellung; Lohnbearbeitungsbestand; LB-Bestand
provided material||p2p|Beistellmaterial; Materialbeistellung; Beistellteile
purchasing|=|p2p|Beschaffung; Materialbeschaffung
sourcing|=|p2p|Bezugsquellenfindung; Lieferantenauswahl
+purchasing organization||p2p|Einkaufsabteilung
+purchasing group||p2p|~EKG
+buyer||p2p|~Einkaufssachbearbeiter
+release strategy||p2p|Genehmigungsworkflow
release status||p2p|Freigabestatus; Freigabekennzeichen; Genehmigungsstatus
+approval limit||p2p|Unterschriftsgrenze
+account assignment||p2p|Kontierungsobjekt; Kontierungen
account assignment category||p2p|Kontierungstyp
direct material||p2p|Produktionsmaterial; Fertigungsmaterial
indirect material||p2p|Gemeinkostenmaterial; Hilfsmaterial; ~MRO
consumable material||p2p|Verbrauchsmaterial; Verbrauchsgut
low-value item||p2p|C-Teile; C-Artikel; Kleinteile
+goods receipt||p2p|WE-Buchung; Warenannahme
+goods receipt slip||p2p|WE-Schein
+goods receipt block||p2p|WE-Sperrbestand; Wareneingangssperrbestand
+supplier return||p2p|Rücklieferung; Lieferantenrücklieferung
service item||p2p|Dienstleistungsposition; Leistungsposition; Leistungszeile
+service entry sheet||p2p|~LEB; Erfassungsblatt
+service acceptance||p2p|Dienstleistungsabnahme
statement of work|statements of work|p2p|Leistungsbeschreibung; Leistungsverzeichnis; ~LV; Lastenheft
catalog purchase||p2p|Katalogbestellung; OCI-Katalog
free-text item||p2p|Freitextposition; Freitextbestellung; Textposition
+supplier invoice||p2p|~ER
+invoice verification||p2p|~LIV; Logistik-Rechnungsprüfung; Rechnungskontrolle
three-way match||p2p|Dreifachabgleich
blocked invoice||p2p|Rechnungssperre
parked invoice||p2p|
invoice tolerance||p2p|
+price variance||p2p|Einkaufspreisabweichung; Preisdifferenz
+quantity variance||p2p|Mengendifferenz
subsequent debit||p2p|
subsequent credit||p2p|
supplier credit memo||p2p|
+evaluated receipt settlement||p2p|Selbstfakturierung; ~ERS
delivery costs|=|p2p|Bezugsnebenkosten; Beschaffungsnebenkosten
GR/IR reconciliation|=|p2p|
+payment run||p2p|Zahlprogramm; Zahlungsprogramm
+payment proposal||p2p|Zahlungsvorschlagsliste
payment advice note||p2p|Zahlungsavis; Zahlungsankündigung; ~Avis
+outgoing payment||p2p|Ausgangszahlung; ~ZA
+supplier qualification||p2p|Lieferantenfreigabe; Lieferantenzulassung
+supplier registration||p2p|Lieferantenaufnahme
supplier audit||p2p|Lieferantenaudit
purchasing block||p2p|Einkaufssperre; Lieferantensperre; Bestellsperre
+planned delivery time||p2p|Lieferzeit
+minimum order quantity||p2p|~MBM; Mindestmenge
+order quantity||p2p|Bestellmenge
open purchase order quantity||p2p|
purchase order value||p2p|
purchasing volume||p2p|Einkaufsvolumen; Beschaffungsvolumen
final invoice indicator||p2p|Endrechnungskennzeichen
statistical delivery date||p2p|
expediting letter||p2p|Liefermahnung; Lieferantenmahnung; Terminmahnung
expediting|=|p2p|Terminverfolgung; Bestellüberwachung; Terminüberwachung
+consignment stock||p2p|Konsilager
consignment settlement||p2p|Konsignationsabrechnung; Konsiabrechnung
vendor-managed inventory|=|p2p|~VMI
pipeline material||p2p|Pipelinematerial
+stock transport order||p2p|~UB; Umlagerbestellung
intercompany purchase||p2p|Intercompany-Bestellung; IC-Bestellung
tender||p2p|
bidder||p2p|Bieter
bid submission||p2p|Angebotsabgabe
submission deadline||p2p|Angebotsfrist; Angebotsabgabefrist; Submissionstermin
+award||p2p|Auftragsvergabe
+purchasing card||p2p|P-Card; Firmenkreditkarte
+supplier master record||p2p|Lieferantenstammdaten
+supplier declaration||p2p|~LLE
supplier self-assessment||p2p|Lieferantenselbstauskunft; Selbstauskunft
procurement type||p2p|Beschaffungsart
external procurement|=|p2p|Fremdbeschaffung; Fremdbezug; Zukauf
maverick buying|=|p2p|
purchase price||p2p|Einkaufspreis; ~EK; EK-Preis; Bezugspreis
landed cost||p2p|Einstandspreis; Einstandskosten
price unit||p2p|~PE
order unit||p2p|Bestellmengeneinheit; ~BME; Bestelleinheit
supplier price agreement||p2p|Preisvereinbarung; Preisabschluss; Lieferantenkondition
supplier rebate||p2p|Lieferantenbonus; Lieferantenrückvergütung
supply bottleneck||p2p|Lieferengpass; Versorgungsengpass; Engpass
invoice exception||p2p|Rechnungsabweichung; Rechnungsdifferenz
invoicing party||p2p|Rechnungssteller; Fakturasteller
alternative payee||p2p|Zahlungsempfänger
+retention amount||p2p|Gewährleistungseinbehalt
supply chain||p2p|Lieferkette; Versorgungskette
letter of intent|letters of intent|p2p|Absichtserklärung; ~LOI
+company code||r2r|BuKr
controlling area||r2r|Kostenrechnungskreis
business area||r2r|Geschäftsbereich; GsBer
functional area||r2r|Funktionsbereich
segment||r2r|Geschäftssegment; Berichtssegment
+cost center||r2r|Kostenstellen
cost center group||r2r|Kostenstellengruppe; Kostenstellenhierarchie; Standardhierarchie
cost center manager||r2r|KST-Leiter; Kostenstellenleiter
+internal order||r2r|~IA; Innenaufträge
+cost element||r2r|Kostenarten
primary cost element||r2r|
secondary cost element||r2r|
cost object||r2r|Kostenträger
activity type||r2r|Leistungsart; LstAr
+activity price||r2r|~Verrechnungssatz
internal activity allocation||r2r|~ILV
+cost allocation||r2r|Kostenverrechnung
+cost allocation||r2r|Umlagezyklus
cost distribution||r2r|Verteilungszyklus
statistical key figure||r2r|Bezugsgröße; Verteilungsschlüssel
overhead costs|=|r2r|~GK; Regiekosten
direct costs|=|r2r|Einzelkosten
fixed costs|=|r2r|Fixkosten
variable costs|=|r2r|
+overhead surcharge||r2r|Zuschlagssatz; GMKZ
plan-actual comparison||r2r|Plan-Ist-Vergleich; Soll-Ist-Vergleich; ~SIV; ~PIV
variance||r2r|
cost planning|=|r2r|Kostenplanung; Kostenstellenplanung; Budgetplanung
profitability analysis|profitability analyses|r2r|CO-PA; Margenanalyse
market segment||r2r|Ergebnisobjekt
+standard cost estimate||r2r|Produktkostenrechnung
+moving average price||r2r|~GLD; Durchschnittspreis
+cost of goods sold||r2r|~HKU
cost of goods manufactured|=|r2r|Herstellkosten; ~HK; Herstellungskosten
work in process|=|r2r|
order settlement||r2r|Kostenabrechnung
+settlement rule||r2r|Abrechnungsregel
transfer price||r2r|Transferpreis; Konzernverrechnungspreis
+general ledger||r2r|Hauptbuchhaltung; ~HB
+subledger||r2r|Nebenbuchhaltung
ledger||r2r|Kontenbuch
parallel accounting|=|r2r|Parallelbewertung
+G/L account||r2r|Sachkonten; SaKo
+chart of accounts||r2r|KtPl; Kontenrahmen; ~SKR
account group||r2r|
account determination|=|r2r|Kontenfindung; Erlöskontenfindung
balance sheet account||r2r|Bestandskonto; Bilanzkonto
profit and loss account||r2r|Erfolgskonto; GuV-Konto; Aufwandskonto; Ertragskonto
+accounting document||r2r|Rechnungswesenbeleg; Buchhaltungsbelege
+journal entry||r2r|Journaleintrag
line item||r2r|Einzelposten; Belegposition; Belegzeile; ~EP
document type||r2r|BlArt
document number||r2r|
document date||r2r|
posting date||r2r|
posting||r2r|Verbuchung
debit||r2r|Sollbuchung; Sollseite
credit side||r2r|Habenbuchung; Habenseite
account balance||r2r|
+balance carryforward||r2r|Anfangsbestand; Eröffnungssaldo; EB-Wert
closing balance||r2r|Schlusssaldo; Endsaldo
+balance carryforward||r2r|Saldovortragsprogramm
document reversal||r2r|
reversal reason||r2r|
+recurring entry||r2r|Dauerbuchungsurbeleg
adjustment entry||r2r|Korrekturbuchung; Berichtigungsbuchung
+accrual||r2r|Abgrenzungsbuchung
prepaid expense||r2r|ARAP
deferred income|=|r2r|PRAP
+provision||r2r|~RST
+bad debt allowance||r2r|~EWB; ~PWB
+bad debt||r2r|Forderungsausfall
+write-off||r2r|~Forderungsausbuchung
+receivable||r2r|FI-AR; Kundenbuchhaltung
+payable||r2r|FI-AP; Lieferantenbuchhaltung
+receivable||r2r|~FLL
+payable||r2r|Verbindlichkeiten; ~VLL
+open item||r2r|~OPs; OP-Liste
cleared item||r2r|
+clearing||r2r|Postenausgleich; Kontenausgleich; OP-Ausgleich
+residual item||r2r|Restforderung
+overdue item||r2r|Überfälligkeit
aging report||r2r|Altersstruktur; Altersstrukturliste; Fälligkeitsliste; OP-Fälligkeitsraster
dunning|=|r2r|Mahnwesen; Mahnungen; Mahnverfahren
+dunning level||r2r|MaSt
dunning charge||r2r|Mahnspesen
days sales outstanding|=|r2r|Außenstandsdauer; ~DSO; Debitorenlaufzeit; Forderungsreichweite
days payable outstanding|=|r2r|Kreditorenlaufzeit; ~DPO; Verbindlichkeitenreichweite
payment default||r2r|Zahlungsverzug; Zahlungsausfall
payment behavior|=|r2r|Zahlungsverhalten; Zahlungsmoral
+down payment||r2r|Anzahlungen; Vorkasse
down payment clearing|=|r2r|Anzahlungsverrechnung; Anzahlungsauflösung
installment plan||r2r|Ratenzahlungsvereinbarung
+account statement||r2r|Kontenauszug; Saldenmitteilung
balance confirmation||r2r|
+exchange rate||r2r|Devisenkurs
+exchange rate difference||r2r|Kursgewinn; Kursverlust
+foreign currency valuation||r2r|FW-Bewertung; Währungsbewertung
local currency||r2r|Hauswährung; ~HW; Landeswährung; Buchungskreiswährung
group currency||r2r|Konzernwährung
foreign currency||r2r|Fremdwährung; ~FW
document currency||r2r|Transaktionswährung
+fiscal year||r2r|Abrechnungsjahr
+posting period||r2r|Buchungsmonat
fiscal year variant||r2r|Geschäftsjahresvariante
period closing||r2r|Monatsultimo
+year-end closing||r2r|Jahresabschlussarbeiten; Jahresendabschluss
closing activity||r2r|Abschlussarbeit; Abschlussarbeiten; Abschlussaktivität
closing checklist||r2r|Abschlussplan; Abschlusscheckliste
account reconciliation||r2r|Kontenabgleich
annual financial statements|=|r2r|
+profit and loss statement||r2r|Erfolgsrechnung
cash flow statement||r2r|Kapitalflussrechnung; Cashflow-Rechnung
notes to the financial statements|=|r2r|Anhangangaben
management report||r2r|Lagebericht
+trial balance||r2r|SuSa; Rohbilanz
consolidated financial statements|=|r2r|
+group reporting||r2r|Konzernkonsolidierung
intercompany elimination||r2r|Intercompany-Eliminierung; Schuldenkonsolidierung
+intercompany reconciliation||r2r|IC-Abstimmung
consolidation unit||r2r|Konsolidierungseinheit
parent company||r2r|Muttergesellschaft; Konzernmutter; Mutterunternehmen
subsidiary||r2r|Tochtergesellschaft; Tochter; Tochterunternehmen
group of companies|groups of companies|r2r|Unternehmensgruppe
+trading partner||r2r|PartnerGes
equity|=|r2r|Eigenkapital; ~EK
debt capital|=|r2r|Fremdkapital; ~FK
share capital|=|r2r|Stammkapital; Grundkapital
retained earnings|=|r2r|Gewinnvortrag; Gewinnrücklage
net income|=|r2r|Jahresüberschuss; Nettogewinn; Reingewinn
net loss||r2r|Jahresfehlbetrag
operating result||r2r|Betriebsergebnis; EBIT
expense||r2r|
income|=|r2r|Erträge
current assets|=|r2r|Umlaufvermögen; ~UV
working capital|=|r2r|Nettoumlaufvermögen
liquidity|=|r2r|~Liquidität; ~Zahlungsfähigkeit
accounting standard||r2r|Rechnungslegungsvorschrift; Rechnungslegungsstandard
audit||r2r|~Wirtschaftsprüfung; ~Abschlussprüfung
auditor||r2r|Wirtschaftsprüfer; Abschlussprüfer; ~WP
internal audit||r2r|Innenrevision
internal control||r2r|~IKS
+accountant||r2r|Finanzbuchhalter; Bilanzbuchhalter
controller||r2r|Controllerin
+retention period||r2r|Archivierungsfrist; Aufbewahrungspflicht
+petty cash||r2r|Portokasse; Barkasse
+bank account||r2r|Girokonto
+bank statement||r2r|Bankkontoauszug; ELKO; KtoAuszug; CAMT
+incoming payment||r2r|Eingangszahlung; ~ZE
+bank reconciliation||r2r|Bankkontenabstimmung
cash application|=|r2r|Zahlungszuordnung; Zahlungseingangsverarbeitung
+payment on account||r2r|Akontobuchung
lockbox||r2r|Lockbox
+check||r2r|~Verrechnungsscheck
bill of exchange|bills of exchange|r2r|Tratte
+bank transfer||r2r|Banküberweisung; SEPA-Überweisung
+direct debit||r2r|SEPA-Lastschrift; Lastschriftverfahren
return debit note||r2r|Bankrückläufer; Rücklastschriften
+payment order||r2r|Zahlungsanweisung
+payment file||r2r|~DTA; Zahlungsträgerdatei; DTAUS
assignment number||r2r|Zuordnungsnummer
payment reference||r2r|Verwendungszweck; Zahlungsreferenz; Referenznummer
special ledger indicator||r2r|Sonderhauptbuchkennzeichen; SHB-Kennzeichen
material ledger||r2r|Materialledger; ~ML
+stock value||r2r|Lagerwert; Vorratswert
inventory valuation|=|r2r|Bestandsbewertung; Vorratsbewertung; Materialbewertung; Niederstwert
valuation class||r2r|Bewertungsklasse; BKlas
valuation area||r2r|Bewertungskreis
accounting key||r2r|Buchungsschlüssel; BuSchl
+production order||pp|FAUF; Betriebsauftrag; PP-Auftrag
+process order||pp|PI-Auftrag
+planned order||pp|PlAuf
production planning|=|pp|Produktionsplanung; Fertigungsplanung; ~PPS
MRP run||pp|MRP-Lauf; Dispo-Lauf
MRP type||pp|Dispositionsmerkmal; Dispomerkmal
MRP area||pp|Dispositionsbereich; Dispobereich
MRP list||pp|Dispositionsliste; Dispoliste
+planning horizon||pp|Planungszeitraum
requirement quantity||pp|Bedarfe
gross requirement||pp|Bruttobedarf
net requirement||pp|Nettobedarf
independent requirement||pp|
demand planning|=|pp|Nachfrageplanung
forecast||pp|Vorhersage
sales and operations planning|=|pp|
master production schedule||pp|Leitteileplanung; Produktionsprogramm; Produktionsplan; ~MPS
make-to-stock production|=|pp|Lagerfertigung; Vorratsfertigung; Make-to-Stock
make-to-order production|=|pp|Kundeneinzelfertigung; Auftragsfertigung; Einzelfertigung; Make-to-Order
engineer-to-order production|=|pp|Projektfertigung; Engineer-to-Order
assemble-to-order production|=|pp|Assemble-to-Order
repetitive manufacturing|=|pp|Serienfertigung; Fließfertigung
discrete manufacturing|=|pp|Stückfertigung
process manufacturing|=|pp|Prozessfertigung; Chargenfertigung
+kanban||pp|Kanban-Verfahren
kanban card||pp|
supply area||pp|Produktionsversorgungsbereich; ~PVB
+bill of material||pp|Stücklisten; Stüli; Materialstückliste
bill of material item||pp|Stücklistenposition; STL-Position
+component||pp|Bauteil; Einzelteil; Einsatzstoff
assembly||pp|Baugruppe; ~BG; Unterbaugruppe
phantom assembly||pp|Dummy-Baugruppe; Phantombaugruppe
spare parts list||pp|Ersatzteilstückliste; Ersatzteilliste
+routing||pp|~APL; Normalarbeitsplan
master recipe||pp|Planungsrezept; Rezeptur
formula||pp|~Rezepturformel
+operation||pp|~AVO; ~AG; Arbeitsschritt
+work center||pp|Arbeitsplätze
production line||pp|Fertigungslinie; Produktionslinie; Montagelinie
+machine||pp|Produktionsanlage
production version||pp|Fertigungsversion
production tool||pp|Fertigungshilfsmittel; ~FHM; Werkzeug; Vorrichtung
+setup time||pp|Umrüstzeit; Rüsten
+processing time||pp|Durchführungszeit; Maschinenzeit
machine hour||pp|Maschinenstunde; MaschStd
labor hour||pp|Personalstunde; Lohnstunde; Mannstunde; Arbeitsstunde
queue time||pp|Liegezeit; Übergangszeit
production lead time||pp|~DLZ; Eigenfertigungszeit; ~EFZ
cycle time||pp|Taktzeit; Zykluszeit
standard time||pp|Richtzeit
+capacity||pp|Kapazitätsangebot
capacity requirement||pp|Kapazitätsbedarf; Kapazitätsbelastung
+capacity utilization||pp|Auslastungsgrad
capacity planning|=|pp|Kapazitätsplanung; Kapazitätsabgleich; Kapazitätsterminierung
production scheduling|=|pp|Feinplanung; Fertigungssteuerung; Maschinenbelegung; Reihenfolgeplanung
backward scheduling|=|pp|Rückwärtsterminierung
forward scheduling|=|pp|Vorwärtsterminierung
basic start date||pp|Eckstarttermin; Starttermin
basic finish date||pp|Eckendtermin; Endtermin
order release||pp|Fertigungsauftragsfreigabe
shop floor papers|=|pp|Auftragspapiere; Fertigungspapiere; Laufzettel
+production confirmation||pp|~RM; Lohnrückmeldung
partial confirmation||pp|Teilrückmeldung
final confirmation||pp|Endrückmeldung
+backflush||pp|Rückwärtsentnahme
material withdrawal||pp|
material staging|=|pp|Bereitstellung; Produktionsversorgung
+yield||pp|Ausbringung
+scrap||pp|~Verschnitt; ~Abfallmenge
scrap reason||pp|Abweichungsursache
+scrap rate||pp|Fehlerquote
+rework||pp|Nachbearbeitung
co-product||pp|
+finished product||pp|Fertigteil
+semi-finished product||pp|Halberzeugnis; Zwischenprodukt
operating supplies|=|pp|Betriebsstoffe; Hilfsstoffe; ~RHB
trading goods|=|pp|Handelswaren
+batch||pp|~Produktionslos
batch number||pp|Chargennummer; ChargNr; Losnummer
batch determination|=|pp|Chargenfindung; Chargenselektion
batch split||pp|Chargensplit
batch traceability|=|pp|Chargenverwendungsnachweis; Chargenverfolgung
batch record||pp|Chargenprotokoll; Herstellprotokoll; Chargendokumentation
shelf life expiration date||pp|Haltbarkeitsdatum
+shelf life||pp|Mindestrestlaufzeit; Resthaltbarkeit; MRLZ
+serial number||pp|Fabriknummer
+lot size||pp|Losgrößenverfahren
+reorder point||pp|Bestellbestand
maximum stock level||pp|Höchstbestand; Maximalbestand
+range of coverage||pp|Eindeckung; Eindeckzeit
material shortage||pp|Materialengpass; Materialmangel
missing parts list||pp|Fehlteilliste; Fehlteilübersicht
+exception message||pp|Dispositionsausnahme
production order status||pp|Auftragsstatus; Fertigungsauftragsstatus
technically completed order||pp|TABG
planning strategy||pp|Planungsstrategie; Strategiegruppe
collective order||pp|Auftragsnetz
+production supervisor||pp|Fertigungssteuerer; Schichtleiter; Werkmeister
machine operator||pp|Maschinenbediener; Anlagenbediener; Maschinenführer; Werker
+shift schedule||pp|~Schichtprogramm
+factory calendar||pp|Betriebskalender; Arbeitstagekalender
downtime|=|pp|
overall equipment effectiveness|=|pp|Gesamtanlageneffektivität; ~GAE
+engineering change||pp|Änderungsauftrag; Änderungsstammsatz; Konstruktionsänderung
revision level||pp|Revisionsstand; Änderungsstand; Änderungsindex
technical drawing||pp|Konstruktionszeichnung; ZngNr
prototype||pp|Prototyp; Musterteil; Nullserie
assembly work|=|pp|Montage; Zusammenbau; Endmontage
production completion|=|pp|Fertigmeldung
target quantity||pp|
actual quantity||pp|
make-or-buy decision||pp|Make-or-Buy; Eigenfertigungsentscheidung
in-house production|=|pp|Eigenfertigung; Eigenproduktion
setup||pp|Einrichten; Umrüsten
production campaign||pp|Produktionskampagne; Fertigungskampagne
weighing and dispensing|=|pp|Einwaage; Verwiegung; Wägung
mold||pp|Gießform; Gussform; Spritzgießform; Matrize
plant||wm|Produktionsstandort
+storage location||wm|LOrt; Lagerorte
warehouse||wm|Lagerhaus; Lagernummer; Lagerkomplex
+storage bin||wm|LgPla; Regalplatz
+storage type||wm|LgTyp
storage section||wm|Lagerbereich; Kommissionierbereich
high-rack warehouse||wm|Hochregallager; ~HRL
cold storage|=|wm|Kühllager; Tiefkühllager; TK-Lager
external warehouse||wm|Außenlager
+distribution center||wm|Distributionszentrum; ~VZ; Auslieferungslager
inventory||wm|Lagerbestand; Vorräte; Lagerbestände; Vorratsvermögen
stock quantity||wm|
unrestricted-use stock|=|wm|Freibestand
+quality inspection stock||wm|QM-Bestand
+stock in transit||wm|Umlagerungsbestand; Transportbestand
reserved stock|=|wm|
special stock|=|wm|Sonderbestandskennzeichen
+slow-moving stock||wm|Obsoleszenz
negative stock|=|wm|Negativbestand
movement type||wm|Bewegungsart
+material document||wm|Warenbewegungsbeleg
+goods issue||wm|~WA; WA-Buchung; Warenausgänge
goods issue slip||wm|Warenausgangsschein; Materialschein
+stock transfer||wm|Lagerumbuchung
initial stock entry||wm|Anfangsbestandsaufnahme
scrapping|=|wm|~Verschrottung; ~Warenvernichtung
putaway strategy||wm|Einlagerungsstrategie; Einlagerungsregel
stock removal strategy||wm|Auslagerungsstrategie; Entnahmestrategie
+picking||wm|Picken
pick list||wm|Kommissionierschein
picker||wm|
picked quantity||wm|Pickmenge; Kommissioniermenge
picking status||wm|Kommissionierstatus; Pickstatus
+delivery wave||wm|Pickwelle
two-step picking|=|wm|
packer||wm|Verpacker
packing list||wm|Packliste; Packzettel
+packaging material||wm|Packmaterial; Packstoff
+returnable packaging||wm|Mehrwegtransportverpackung; ~MTV
SSCC||wm|~NVE
+pallet||wm|EPAL
container||wm|~Seecontainer; ~Ladungsträger; ~KLT; ~GLT
+carton||wm|Kartonage; Umkarton
parcel||wm|Päckchen
shipping label||wm|Versandlabel; Paketaufkleber; Transportetikett; Paketschein
label||wm|Aufkleber
barcode||wm|Strichcode; EAN-Code
barcode scanner||wm|Handscanner; ~MDE; MDE-Gerät; Barcodescanner
scanning|=|wm|Scannen; Abscannen; Einscannen
physical inventory count||wm|Inventurdurchführung; Stichtagsinventur
physical inventory document||wm|Inventurliste; Zählbeleg
+cycle counting||wm|Stichprobeninventur
recount||wm|Nachzählung; Nachzählen
+inventory difference||wm|Lagerdifferenz
inventory adjustment||wm|Bestandskorrektur; Inventurausbuchung; Bestandsanpassung
inventory freeze||wm|Inventursperre; Bestandssperre
inventory turnover|=|wm|Lagerumschlag; Umschlagshäufigkeit; Lagerumschlagshäufigkeit; ~LUG
warehouse order||wm|
+transfer requirement||wm|~TB; Lageranforderung; Umlagerungsanforderung
+replenishment||wm|~Wiederauffüllung; ~Auffüllung
cross-docking|=|wm|Durchschleusung
staging area||wm|Bereitstellzone; Bereitstellungszone; WA-Zone; Versandzone; Warenausgangszone
receiving area||wm|WE-Zone; Wareneingangszone; Warenannahmebereich
+loading point||wm|Ladetor
forklift||wm|Gabelstapler; Stapler; Flurförderzeug; Hubwagen
warehouse clerk||wm|Fachlagerist; Lagerarbeiter
warehouse manager||wm|Lagerleiter; Lagerverwalter; Lagermeister
warehouse management|=|wm|Lagerverwaltung; Lagerwirtschaft; ~WM; ~EWM; ~LVS; Lagerverwaltungssystem
inventory management|=|wm|Bestandsführung; Bestandsmanagement; MM-IM
stock overview||wm|Bestandsliste; Lagerbestandsliste
ABC analysis|ABC analyses|wm|ABC-Analyse; ABC-Kennzeichen; ABC-Klasse
yard||wm|~Hof; Betriebshof
value-added service||wm|Mehrwertdienst; ~VAS
kitting|=|wm|Set-Bildung; Kit-Bildung; Konfektionierung; Kitting
stock reconciliation|=|wm|Bestandsabgleich; Bestandsvergleich
hazardous goods storage|=|wm|Gefahrstofflager; Gefahrgutlager
storage costs|=|wm|Lagerhaltungskosten; Lagergeld
storage capacity||wm|Lagerkapazität; Lagerfläche
stock keeping unit||wm|Bestandseinheit; Lagerartikel
+incoming inspection||wm|Wareneingangskontrolle; WE-Kontrolle; Eingangskontrolle
goods issue status||wm|Warenausgangsstatus; WA-Status; Warenbewegungsstatus
deconsolidation|=|wm|Dekonsolidierung; Vereinzelung
inbound delivery||wm|Anlieferungen
+shipment||tm|Fuhre
freight order||tm|Speditionsauftrag
freight unit||tm|Transporteinheit
freight booking||tm|Frachtbuchung; Laderaumbuchung
+carrier||tm|Transportunternehmen; Transportdienstleister; ~TDL
freight forwarder||tm|Speditionsunternehmen; Transportorganisator
logistics service provider||tm|Logistikdienstleister; ~LDL
parcel carrier||tm|KEP-Dienst; ~KEP; Kurier; Paketdienstleister
driver||tm|LKW-Fahrer; Kraftfahrer; Berufskraftfahrer
shipper||tm|Versender; Ablader
consignee||tm|
transport planner||tm|Transportdisponent; Tourenplaner; Transportplaner
+shipping point||tm|~VSt
transportation planning point||tm|Transportdispostelle; Transportdispositionsstelle
shipping|=|tm|Versandabwicklung; Expedition
transportation planning|=|tm|Transportplanung; Transportdisposition; Ladungsplanung
route planning|=|tm|Tourenplanung; Routenplanung; Tourenoptimierung
route||tm|Routen; Fahrtroute; Transportweg
+delivery route||tm|Liefertour
stop||tm|Haltepunkt; Abladestopp
leg||tm|Transportabschnitt; Streckenabschnitt
loading date||tm|Ladedatum; Ladetermin; Verladetermin
goods issue date||tm|WA-Datum; Versanddatum; Versandtermin
delivery date||tm|Anlieferdatum; ~LT
pickup date||tm|Abholdatum; Abholtermin
delivery window||tm|Lieferzeitfenster; Anlieferzeitfenster; Rampenzeit
dock appointment scheduling|=|tm|Zeitfensterbuchung; Zeitfenstermanagement; Rampensteuerung
mode of transport|modes of transport|tm|Verkehrsträger; Transportart; Beförderungsart; Versandart; Verkehrszweig
+shipping condition||tm|Versandbedingungen
means of transport|=|tm|Transportmittel; Beförderungsmittel
truck||tm|Lastkraftwagen; Lastwagen
trailer||tm|Auflieger; Sattelauflieger
vehicle resource||tm|Fuhrpark; Fahrzeugressource; Fuhrparkfahrzeug
license plate||tm|Kfz-Kennzeichen
full truckload||tm|Komplettladung; ~FTL; Volladung
less-than-truckload shipment||tm|Teilladung; Stückgut; Sammelgut; ~LTL
bulk cargo|=|tm|Schüttgut; Massengut
load consolidation|=|tm|Ladungskonsolidierung; Sammelladung; Sendungsbündelung
bill of lading|bills of lading|tm|Konnossement; Seefrachtbrief; Ladeschein
consignment note||tm|CMR-Frachtbrief; ~CMR
air waybill||tm|Luftfrachtbrief; ~AWB
shipping documents|=|tm|Versandpapiere; Transportpapiere; Versanddokumente; Begleitpapiere
loading list||tm|Ladeliste; Bordero; Ladungsliste; Verladeliste
+freight costs||tm|Frachten
freight rate||tm|Frachtsatz; Frachttarif; Frachtrate
freight invoice||tm|Spediteurrechnung
freight settlement||tm|Frachtkostenabrechnung; Frachtgutschrift
freight cost document||tm|
freight agreement||tm|Frachtvertrag; Frachtvereinbarung; Transportvertrag
freight tender||tm|Frachtausschreibung; Transportausschreibung; Transportvergabe
toll||tm|Maut; Mautkosten; Mautgebühr; Lkw-Maut
fuel surcharge||tm|Dieselzuschlag; Treibstoffzuschlag; Dieselfloater
demurrage|=|tm|Standgeld; Liegegeld; Demurrage
gross weight||tm|Bruttogewicht
net weight||tm|Nettogewicht
tare weight||tm|Tara; Leergewicht; Eigengewicht
shipping volume||tm|Ladevolumen
loading meter||tm|Lademeter; ~LDM
chargeable weight||tm|Volumengewicht
payload||tm|Nutzlast; Zuladung
transportation zone||tm|Transportzone; Tarifzone; Lieferzone
port of loading|ports of loading|tm|Verladehafen; Ladehafen
port of discharge|ports of discharge|tm|Löschhafen; Entladehafen; Zielhafen
airport of departure|airports of departure|tm|Abflughafen; Abgangsflughafen
point of departure|points of departure|tm|Abgangsort; Versandort; Startort
destination||tm|Bestimmungsort; Zielort; Lieferort
unloading point||tm|Abladestelle; Entladestelle
shipment tracking|=|tm|Sendungsverfolgung; Transportverfolgung
+tracking number||tm|Paketnummer; Sendungsverfolgungsnummer
transport status||tm|Transportstatus; Sendungsstatus
estimated time of arrival|estimated times of arrival|tm|Ankunftszeit
estimated time of departure|estimated times of departure|tm|Abfahrtszeit
transport damage report||tm|Transportschaden; Transportschadenmeldung
transport insurance|=|tm|Transportversicherung; Warentransportversicherung
dangerous goods declaration||tm|Gefahrguterklärung; Gefahrgutdokument; Beförderungspapier
UN number||tm|UN-Nummer; Stoffnummer
dangerous goods officer||tm|Gefahrgutbeauftragter; Gefahrgutbeauftragte
air freight|=|tm|Luftfracht
sea freight|=|tm|Seefracht
road freight|=|tm|Landverkehr; Straßengüterverkehr; Straßentransport
rail freight|=|tm|Bahnfracht; Schienengüterverkehr; Bahntransport
intermodal transport|=|tm|~KV
customer pickup||tm|Selbstabholung; Abholung; Selbstabholer
express shipment||tm|Expresslieferung; Expressversand; Eilsendung; Overnight
return load||tm|Rückladung; Rückfracht
empty run||tm|Leerfahrt; Leerkilometer
delivery instruction||tm|Lieferanweisung; Versandanweisung; Versandinstruktion
weighbridge||tm|Fahrzeugwaage; LKW-Waage; Brückenwaage
weigh ticket||tm|Wiegeschein; Wiegebeleg; Wiegekarte
load securing|=|tm|Ladungssicherung
seal number||tm|Plombennummer; Plombe; Siegelnummer
+employee||hr|Mitarbeiterin; ~MA; Angestellter
employer||hr|Arbeitgeber; ~AG
+applicant||hr|Bewerberin
apprentice||hr|Azubi; Lehrling; Auszubildende
freelancer||hr|Freiberufler
+works council||hr|~BR; Personalrat
human resources officer||hr|Personalsachbearbeiter; Personalreferent; Personaler; HR-Sachbearbeiter
payroll administrator||hr|Lohnbuchhalter; Gehaltsbuchhalter; Entgeltabrechner; Abrechnungssachbearbeiter
+personnel number||hr|Mitarbeiternummer
personnel file||hr|Personalakte
personnel master data|=|hr|Personalstamm; Mitarbeiterstamm
personnel area||hr|Personalbereich; PersBer
personnel subarea||hr|Personalteilbereich
employee group||hr|MAGruppe
employee subgroup||hr|Mitarbeiterkreis; MAKreis
+organizational unit||hr|~OE
organizational chart||hr|Organigramm; Organisationsplan
organizational structure||hr|Organisationsstruktur; Aufbauorganisation
position||hr|
job||hr|Berufsbild
recruitment|=|hr|Personalbeschaffung; Personalgewinnung; Bewerbermanagement
job requisition||hr|Stellenanforderung; Personalanforderung; Einstellungsantrag
job posting||hr|Stellenanzeige; Stellenangebot
job application||hr|Bewerbung; Bewerbungsunterlagen
job interview||hr|Vorstellungsgespräch; Bewerbungsgespräch
+new hire||hr|Neueinstellung; Personaleinstellung
+new hire||hr|Einarbeitung; Mitarbeitereinführung
offboarding|=|hr|Offboarding; Austrittsprozess
personnel action||hr|Personalmaßnahme; Personalmaßnahmen
employee transfer||hr|Versetzung; Stellenwechsel
employee promotion||hr|Beförderung; Aufstieg
termination of employment|terminations of employment|hr|
retirement|=|hr|Ruhestand; Renteneintritt; Pensionierung; Verrentung
employment contract||hr|Arbeitsvertrag; Anstellungsvertrag; Dienstvertrag
fixed-term employment|=|hr|Befristung
part-time work|=|hr|Teilzeit; Teilzeitarbeit
short-time work|=|hr|Kurzarbeit; ~KUG; Kurzarbeitergeld
collective agreement||hr|Tarifvertrag; Kollektivvertrag; Manteltarifvertrag
works agreement||hr|Betriebsvereinbarung; ~BV
+pay scale group||hr|Lohngruppe; Gehaltsgruppe; Gehaltsband
+payroll||hr|Abrechnungslauf
payroll area||hr|Abrechnungskreis
payroll period||hr|Lohnabrechnungszeitraum; Entgeltabrechnungsperiode; Abrechnungsmonat
+payslip||hr|Verdienstabrechnung
+wage type||hr|~LoA
gross pay|=|hr|Bruttolohn; Bruttogehalt; Bruttoentgelt
net pay|=|hr|Nettolohn; Nettogehalt; Nettoentgelt; Auszahlungsbetrag
salary||hr|Gehälter; Monatsgehalt
wage||hr|Löhne; Arbeitslohn
+base salary||hr|Grundlohn
hourly wage||hr|
minimum wage||hr|
piece rate||hr|Akkordlohn; Akkord; Stücklohn
+bonus payment||hr|Leistungsprämie; ~Tantieme; Erfolgsprämie
shift allowance||hr|
pay supplement||hr|Lohnzuschlag; Erschwerniszulage
holiday pay|=|hr|
Christmas bonus||hr|Sonderzahlung; Jahressonderzahlung
severance pay|=|hr|Abfindung
benefit in kind|benefits in kind|hr|Sachbezug
payroll deduction||hr|Lohnabzug; Entgeltabzug
+wage garnishment||hr|Gehaltspfändung
social security contribution||hr|SV-Beitrag; Sozialabgaben; SV-Beiträge
health insurance fund||hr|Krankenkasse; Krankenversicherung; ~KK; Einzugsstelle
pension insurance|=|hr|Rentenversicherung; ~RV
+company pension||hr|~bAV
unemployment insurance|=|hr|Arbeitslosenversicherung
social insurance number||hr|Sozialversicherungsnummer; SV-Nummer; Versicherungsnummer; Rentenversicherungsnummer
time recording|=|hr|Zeiterfassung; Arbeitszeiterfassung; Zeitwirtschaft; Stempeln
time clock||hr|Stechuhr; Zeiterfassungsterminal; Stempeluhr
+time sheet||hr|CATS; Stundennachweis
time evaluation||hr|Zeitabrechnung
+time account||hr|Arbeitszeitkonto
work schedule||hr|Arbeitszeitplan; Arbeitszeitmodell; Dienstplan
flexible working time|=|hr|
break||hr|Arbeitspause
absence||hr|Abwesenheiten; Fehlzeit; Fehlzeiten
attendance||hr|Anwesenheiten
+sick leave||hr|~AU
sick note||hr|Arbeitsunfähigkeitsbescheinigung; Krankenschein; ~eAU; AU-Bescheinigung
annual leave|=|hr|Erholungsurlaub
+leave request||hr|Abwesenheitsantrag; Urlaubsschein
+leave entitlement||hr|Abwesenheitskontingent
+parental leave||hr|Mutterschaftsurlaub
continued pay|=|hr|
+qualification||hr|Fähigkeit; Kompetenz
training|=|hr|Fortbildung; Personalentwicklung
apprenticeship||hr|Berufsausbildung; ~Lehre
performance review||hr|Mitarbeiterbeurteilung; Leistungsbeurteilung; Mitarbeitergespräch; Jahresgespräch
target agreement||hr|Zielvereinbarung; Mitarbeiterziele
reference letter||hr|Arbeitszeugnis; Zwischenzeugnis
succession planning|=|hr|Nachfolgeplanung
headcount|=|hr|Mitarbeiterzahl; Personalbestand; Kopfzahl; Belegschaftsstärke
full-time equivalent||hr|Vollzeitäquivalent; VZÄ; ~FTE; Vollzeitkraft
personnel costs|=|hr|Personalaufwand; Lohnkosten
staff turnover|=|hr|Fluktuation; Personalfluktuation; Fluktuationsrate
personnel planning|=|hr|Personalplanung; Personaleinsatzplanung; ~PEP
employee self-service|=|hr|Mitarbeiter-Self-Service; ~ESS; Mitarbeiterportal
manager self-service|=|hr|Manager-Self-Service; ~MSS; Führungskräfteportal
business trip request||hr|Dienstreiseantrag; Reiseantrag
+daily allowance||hr|Reisekostenpauschale; Diäten
+mileage allowance||hr|Wegstreckenentschädigung
travel approval||hr|Dienstreisegenehmigung
occupational accident||hr|Arbeitsunfall; Betriebsunfall
occupational safety|=|hr|Arbeitssicherheit; Arbeitsschutz; Arbeitsschutzmaßnahme
workplace risk assessment||hr|Gefährdungsbeurteilung
personal protective equipment|=|hr|~PSA
dependent||hr|Angehöriger; Familienangehöriger
marital status||hr|
entry date||hr|Eintrittsdatum; Eintrittstermin
garnishment order||hr|Pfändungsbeschluss
+maintenance order||pm|PM-Auftrag
+maintenance notification||pm|Störmeldungen; PM-Meldung
equipment|=|pm|
+functional location||pm|TechPlatz
+technical object||pm|IH-Objekt
+maintenance plan||pm|WaPlan
maintenance task list||pm|Instandhaltungsarbeitsplan; IH-Anleitung; Wartungsanleitung
maintenance strategy||pm|Wartungsstrategie; Instandhaltungsstrategie
maintenance interval||pm|Wartungsintervall; Wartungszyklus; Wartungsrhythmus
maintenance due date||pm|Wartungstermin; Wartungsfälligkeit
preventive maintenance|=|pm|
corrective maintenance|=|pm|Entstörung
predictive maintenance|=|pm|
inspection round||pm|Inspektionsrunde; Rundgang; Kontrollgang
maintenance|=|pm|~IH; ~PM
+malfunction||pm|Maschinenausfall; Betriebsstörung
mean time between failures|=|pm|MTBF
mean time to repair|=|pm|MTTR
equipment availability|=|pm|Anlagenverfügbarkeit
counter||pm|Betriebsstundenzähler
measurement document||pm|Messbeleg
+spare part||pm|E-Teil
wear part||pm|Verschleißteil
maintenance technician||pm|Instandhalter; Betriebsschlosser; Betriebselektriker; Mechaniker
maintenance planner||pm|Instandhaltungsplaner; Arbeitsvorbereiter; IH-Planer
maintenance planning plant||pm|Instandhaltungsplanungswerk; IH-Planungswerk; Planungswerk
planner group||pm|Planergruppe; IH-Planergruppe
damage code||pm|Schadenscode; Schadensbild; Fehlercode
cause of damage|causes of damage|pm|Schadensursache; Ausfallursache
notification status||pm|Meldungsstatus
priority||pm|~Dringlichkeit
shutdown||pm|Anlagenstillstand; Turnaround
permit to work|permits to work|pm|Arbeitserlaubnis; Arbeitsfreigabe; Arbeitsfreigabeschein
lockout||pm|Freischaltung; Freischalten
+calibration||pm|~Kalibrieren
refurbishment||pm|Aufarbeitung; Überholung; Generalüberholung
lubrication|=|pm|Schmierung; Abschmieren; Schmierplan
maintenance costs|=|pm|Reparaturkosten
safety inspection||pm|Sicherheitsprüfung; TÜV-Prüfung; UVV-Prüfung; DGUV-Prüfung
manufacturer||pm|
year of construction|years of construction|pm|Baujahr
equipment hierarchy||pm|Anlagenstruktur; Equipmenthierarchie
dismantling|=|pm|Demontage
commissioning|=|pm|Inbetriebnahme; ~IBN
decommissioned equipment|=|pm|Stilllegung; Außerbetriebnahme
+service order||cs|Dienstleistungsauftrag
+service call||cs|Servicemeldung; Kundendienstmeldung; Servicefall
+service contract||cs|Dienstleistungsvertrag
service level agreement||cs|Service-Level-Agreement; Servicegradvereinbarung; Dienstgütevereinbarung
resolution time||cs|Lösungszeit; Behebungszeit
service technician||cs|Außendiensttechniker
service agent||cs|Servicemitarbeiter; Callcenter-Mitarbeiter; Kundenservice-Mitarbeiter
+field service||cs|Kundenservice
call center||cs|Callcenter; Servicecenter; Hotline
+field service||cs|Vor-Ort-Service
service visit||cs|Technikereinsatz; Vor-Ort-Einsatz
service dispatching|=|cs|Einsatzplanung; Technikerdisposition; Einsatzsteuerung
installed base||cs|IBase
service report||cs|Servicebericht; Arbeitsbericht; Einsatzbericht; Montagebericht; Servicerückmeldung
repair quotation||cs|Reparaturangebot; Kostenvoranschlag; ~KVA
in-house repair||cs|Inhouse-Reparatur; Werkstattreparatur; Einsendereparatur
loaner||cs|Leihgerät; Ersatzgerät; Leihstellung
+warranty claim||cs|Garantieanspruch
warranty period||cs|Garantiezeit; Garantiefrist; Gewährleistungsfrist; Garantiedauer
goodwill repair||cs|Kulanzleistung; Kulanzreparatur
knowledge article||cs|Lösungsartikel; Wissensartikel; Wissensdatenbank
+escalation||cs|Eskalationsstufe
+subscription||cs|Subskription; Dauerschuldvertrag; Abo-Vertrag
contract renewal||cs|Vertragsverlängerung; Verlängerungsangebot
customer satisfaction|=|cs|Kundenzufriedenheit
service product||cs|Dienstleistungsprodukt; Serviceprodukt
travel time||cs|Fahrzeit; Anfahrt; Anfahrtszeit
flat rate||cs|Pauschale; Pauschalpreis; Festpreis; Pauschalbetrag
usage||cs|
+inspection plan||qm|Qualitätsprüfplan
+inspection characteristic||qm|Stammprüfmerkmal; QMerkmal
inspection method||qm|Prüfmethode; Prüfverfahren; Prüfvorschrift
quality inspection||qm|Qualitätsprüfung; QS-Prüfung; Qualitätskontrolle
+incoming inspection||qm|WE-Prüfung
in-process inspection||qm|Zwischenprüfung; Inprozesskontrolle; ~IPC
final inspection||qm|Endprüfung; Endkontrolle; Warenausgangsprüfung; Ausgangsprüfung
+first article inspection||qm|EMPB; Erstmuster
+sample||qm|Rückstellmuster
sampling procedure||qm|Stichprobenverfahren; Stichprobenplan; Probenahmeverfahren
sample size||qm|Stichprobenumfang; Probenumfang
sampling|=|qm|Probenahme; Probeentnahme; Probenziehung
+inspection result||qm|Ergebniserfassung
+usage decision||qm|~VE
quality score||qm|Qualitätskennzahl; ~QKZ; Qualitätsnote
+quality notification||qm|Mängelmeldung; QM-Meldung; Abweichungsmeldung
+defect||qm|Qualitätsfehler; Produktfehler; Nichtkonformität
defect type||qm|Fehlerart
defect location||qm|Fehlerort
root cause||qm|Fehlerursache; Grundursache
root cause analysis|root cause analyses|qm|Ursachenanalyse; Fehleranalyse
+corrective action||qm|CAPA
preventive action||qm|Vorbeugungsmaßnahme; Vorbeugemaßnahme
immediate action||qm|Sofortmaßnahme; Eindämmungsmaßnahme
8D report||qm|
failure mode and effects analysis|failure mode and effects analyses|qm|FMEA
+quality certificate||qm|Analysenzertifikat; ~CoA
certificate of conformity|certificates of conformity|qm|Konformitätserklärung; Konformitätsbescheinigung; ~CoC; EU-Konformitätserklärung
test report||qm|Prüfbericht; Prüfprotokoll; Messprotokoll
specification||qm|~Spezifikation; ~Produktspezifikation; ~Pflichtenheft
tolerance range||qm|Toleranzbereich; Maßtoleranz
upper specification limit||qm|~OTG
lower specification limit||qm|~UTG
target value||qm|Sollwert
control chart||qm|Regelkarte; Qualitätsregelkarte; ~SPC
test equipment|=|qm|Prüfmittel; Messgerät; Messmittel; ~Lehre
laboratory||qm|Prüflabor
+quality inspector||qm|Qualitätskontrolleur
quality manager||qm|Qualitätsmanager; Qualitätsbeauftragter; ~QMB; QM-Leiter
quality management|=|qm|Qualitätsmanagement; ~QM; Qualitätswesen
quality assurance|=|qm|Qualitätssicherung; ~QS
quarantine stock|=|qm|Quarantänebestand; Quarantäne; Quarantänelager
batch release||qm|Chargenfreigabe
acceptance of a product|=|qm|Warenabnahme; Produktabnahme
rejection||qm|Zurückweisung; Rückweisung; Annahmeverweigerung
quality costs|=|qm|Fehlerkosten; ~NCC
parts per million|=|qm|~PPM
skip lot||qm|Skip-Lot; Dynamisierung; Dynamisierungsregel
safety data sheet||qm|Sicherheitsdatenblatt; ~SDB; SDBL
hazardous substance||qm|
+project||ps|PS-Projekt
+project||ps|Projektdefinition; Projektkopf
+project structure||ps|PSP-Struktur
+WBS element||ps|PSP-Elemente
network||ps|
+network activity||ps|Projektvorgang
project phase||ps|Projektphase; Projektabschnitt
work package||ps|Arbeitspaket; Arbeitspakete
critical path||ps|
project plan||ps|Projektplan; Terminplan; Balkenplan; Gantt-Diagramm
project budget||ps|Projektbudget; Projektmittel
project costs|=|ps|
estimate to complete|estimates to complete|ps|Restkosten; Restaufwand; ~ETC
estimate at completion|estimates at completion|ps|~EAC
+percentage of completion||ps|Leistungsfortschritt; ~POC
earned value||ps|Fertigstellungswert; Leistungswert
progress report||ps|Fortschrittsbericht; Statusbericht; Projektbericht
+project manager||ps|Projektmanager; ~PL
project team member||ps|Projektmitarbeiter; Projektteammitglied; Projektteam
steering committee||ps|Lenkungsausschuss; Lenkungskreis; ~LA
sponsor||ps|Projektsponsor; Projektauftraggeber
customer project||ps|Beratungsprojekt
investment project||ps|Investitionsprojekt; Investitionsvorhaben
project stock|=|ps|
resource assignment||ps|Ressourcenzuordnung; Projektbesetzung; Ressourcenplanung
resource||ps|Ressource; Ressourcen; Einsatzmittel
planned effort|=|ps|Planaufwand; Planstunden
actual effort|=|ps|Istaufwand; Iststunden
billable hours|=|ps|
utilization rate||ps|Auslastungsquote; Fakturaquote
project risk||ps|Projektrisiko; Projektrisiken
change request||ps|Änderungsantrag; ~Nachtrag
contract amendment||ps|Vertragsnachtrag; Nachtragsangebot; Vertragsänderung
project closure||ps|Projektabschluss; Projektende
project status||ps|Projektstatus
results analysis|results analyses|ps|Ergebnisermittlung; Abgrenzungsermittlung
construction site||ps|Baustelle
building permit||ps|Baugenehmigung
bill of quantities|bills of quantities|ps|Bauleistungsverzeichnis; Aufmaß; Mengenermittlung
project start date||ps|Projektbeginn; Projektstart
non-current assets|=|aa|~AV
intangible asset||aa|
asset master record||aa|Anlagenstammsatz; Anlagenstamm
asset number||aa|Inventarnummer
asset subnumber||aa|Anlagenunternummer; Unternummer
+low-value asset||aa|GWGs
leased asset||aa|Leasinganlage; Leasinggegenstand
right-of-use asset||aa|Nutzungsrecht; RoU-Asset
asset capitalization|=|aa|Anlagenaktivierung
capitalization date||aa|Aktivierungsdatum
+asset retirement||aa|Anlagenverkauf
straight-line depreciation|=|aa|
declining-balance depreciation|=|aa|
unplanned depreciation|=|aa|AfaA
depreciation run||aa|Abschreibungslauf; AfA-Lauf; AfA-Buchungslauf
+depreciation area||aa|AfA-Bereich
depreciation key||aa|Abschreibungsschlüssel; AfA-Schlüssel; Abschreibungsmethode
chart of depreciation|charts of depreciation|aa|Bewertungsplan
depreciation start date||aa|AfA-Beginn; Abschreibungsbeginn
+useful life||aa|~ND
+acquisition cost||aa|~AK
+net book value||aa|~RBW
accumulated depreciation|=|aa|
+residual value||aa|Liquidationserlös
replacement value||aa|Wiederbeschaffungswert; Wiederbeschaffungskosten
gain on disposal|gains on disposal|aa|Veräußerungsgewinn; Mehrerlös
loss on disposal|losses on disposal|aa|Veräußerungsverlust; Mindererlös
asset history sheet||aa|Anlagengitter; Anlagenspiegel
asset register||aa|Anlagenverzeichnis; Inventarliste; Anlagenbestandsliste
physical asset inventory||aa|Anlageninventur
capital expenditure|=|aa|Investition; Investitionen; Investitionsausgaben
operating expenditure|=|aa|Betriebsausgaben
appropriation request||aa|IM-Maßnahmenanforderung
investment program||aa|Investitionsprogramm
asset revaluation||aa|Neubewertung; Aufwertung; Zuschreibung
asset accountant||aa|Anlagenbuchhalter
fixed asset accounting|=|aa|Anlagenbuchhaltung; AnBu; FI-AA
lease contract||aa|
lease payment||aa|Leasingrate; Leasingzahlung
real estate|=|aa|
rental object||aa|Mieteinheit; Wohneinheit
+rental contract||aa|Immobilienvertrag
tenant||aa|Leasingnehmer; Pächter
landlord||aa|Vermieter; Leasinggeber; Verpächter
rent||aa|Mietzins; Kaltmiete; Pacht
service charges|=|aa|Betriebskosten; Mietnebenkosten
cash management|=|tr|Liquiditätsmanagement
+cash position||tr|Finanzstatus; Kassenbestand
+liquidity forecast||tr|Liquiditätsprognose; Liquiditätsplan
cash flow||tr|Cashflow; Zahlungsstrom; Geldfluss
cash pool||tr|Cashpool
in-house bank||tr|Inhouse-Bank; Konzernbank
bank account management|=|tr|Bankkontenverwaltung; Kontoverwaltung
signatory||tr|Zeichnungsberechtigter; Unterschriftsberechtigter; Kontobevollmächtigter
value date||tr|Valuta; Valutadatum; Wertstellung; Wertstellungsdatum
+loan||tr|Bankdarlehen
loan contract||tr|Darlehensvertrag; Kreditvertrag
repayment||tr|Tilgung; Rückzahlung; Tilgungsrate
interest|=|tr|Zinsertrag; Zinsaufwand
+interest rate||tr|Zinsfuß
reference interest rate||tr|Referenzzinssatz; Basiszinssatz; EURIBOR
+interest calculation||tr|Zinsrechnung; Zinsstaffel
overdraft||tr|Kontokorrentkredit; Dispokredit; Überziehung; Kontoüberziehung
credit line||tr|Banklinie; Rahmenkredit; Kreditfazilität
fixed-term deposit||tr|Festgeld; Termingeld
money market||tr|Geldmarkt
security||tr|Wertpapier; Wertpapiere
bond||tr|Anleihe; Schuldverschreibung; Rentenpapier
share||tr|Aktie; Aktien; Geschäftsanteil
dividend||tr|Dividende; Ausschüttung
shareholder||tr|Aktionär; Gesellschafter; Anteilseigner
derivative||tr|Derivat; Finanzderivat
foreign exchange transaction||tr|Devisengeschäft; Devisenhandel; FX-Geschäft
+forward exchange contract||tr|~DTG
currency swap||tr|Währungsswap; Devisenswap
interest rate swap||tr|Zinsswap
option||tr|Finanzoption
hedging|=|tr|
currency risk||tr|Währungsrisiko; Wechselkursrisiko
counterparty risk||tr|Kontrahentenrisiko; Ausfallrisiko; Adressausfallrisiko
counterparty||tr|Kontrahent; Gegenpartei
+bank guarantee||tr|Bankgarantie
+letter of credit||tr|Dokumentenakkreditiv
collateral||tr|Kreditsicherheit; Sicherheiten; Pfandrecht
factoring|=|tr|Factoring; Forderungsverkauf; Forderungsabtretung
treasurer||tr|Treasurer; Schatzmeister
cashier||tr|Kassierer; Kassiererin; Kassenverantwortlicher
payment format||tr|Zahlungsformat; Zahlungsträgerformat
payment status||tr|Zahlungsstatus
payment approval||tr|Zahlungsfreigabe
bank charges|=|tr|Bankgebühren; Kontoführungsgebühren
instant payment||tr|Echtzeitüberweisung; Sofortüberweisung
credit card payment||tr|Kreditkartenzahlung; Kartenzahlung
financial instrument||tr|Finanzinstrument; Finanzinstrumente
nominal amount||tr|Nominalbetrag; Nennbetrag; Nominalwert
fair value||tr|Marktwert; Zeitwert; Verkehrswert
maturity date||tr|Laufzeitende; Endfälligkeit
bank balance||tr|Bankguthaben
+petty cash||tr|Kleinkasse
value-added tax|=|tax|
+input tax||tax|~VSt
+output tax||tax|Ausgangssteuer
tax code||tax|Steuerkennzeichen; StKz; Steuerschlüssel
tax rate||tax|Steuersatz; Steuersätze
reduced tax rate||tax|
tax amount||tax|MwSt-Betrag
tax base||tax|Steuerbasis; Bemessungsgrundlage; Steuerbemessungsgrundlage
tax number||tax|StNr; Steuer-ID
+VAT return||tax|UStVA; USt-Voranmeldung
+EC sales list||tax|~ZM
tax liability||tax|Steuerschuld
+reverse charge||tax|Reverse-Charge-Verfahren
intra-Community supply||tax|~igL
intra-Community acquisition||tax|~igE
+entry certificate||tax|Verbringungsnachweis
triangular transaction||tax|Dreiecksgeschäft; Reihengeschäft
+withholding tax||tax|~QSt
+income tax||tax|~ESt
corporate income tax|=|tax|Körperschaftsteuer; KöSt
trade tax|=|tax|Gewerbesteuer; GewSt
deferred tax||tax|
solidarity surcharge|=|tax|Solidaritätszuschlag; Soli; SolZ
church tax|=|tax|Kirchensteuer; KiSt
excise duty||tax|Verbrauchsteuer; Verbrauchsteuern
energy tax|=|tax|Energiesteuer; Mineralölsteuer
electricity tax|=|tax|Stromsteuer
property tax|=|tax|Grundsteuer
+tax office||tax|Steuerbehörde; Finanzbehörde
tax return||tax|Steuererklärung; Steuermeldung
tax assessment notice||tax|Steuerbescheid
tax invoice||tax|
tax determination|=|tax|Steuerfindung; Steuerberechnung
tax jurisdiction code||tax|Steuerstandort
taxable person||tax|Steuerschuldner
permanent establishment||tax|Betriebsstätte
tax classification||tax|Steuerklassifikation; Steuerkategorie
tax period||tax|Voranmeldungszeitraum; Besteuerungszeitraum; Meldezeitraum
tax advisor||tax|Steuerberater; ~StB
tax audit file||tax|GDPdU; GoBD-Export; SAF-T; Datenträgerüberlassung
country-by-country report||tax|Country-by-Country-Report
refund of input tax|refunds of input tax|tax|Vorsteuererstattung; Steuererstattung; Vorsteuervergütung
small business exemption||tax|Kleinunternehmerregelung; Kleinunternehmer
+business partner||md|~GP; Geschäftspartnernummer
business partner role||md|Geschäftspartnerrolle; BP-Rolle
material||md|Artikelnummer
+material master record||md|Produktstamm
material number||md|Teilenummer; Produktnummer
material type||md|Materialart; Produktart; MatArt
+material group||md|~WGR; Produktgruppe
product description||md|Materialkurztext; Artikelbezeichnung; Materialbezeichnung
long text||md|Langtexte
+unit of measure||md|~ME
base unit of measure|base units of measure|md|BasisME
alternative unit of measure|alternative units of measure|md|Alternativmengeneinheit; ~AME
global trade item number||md|EAN-Nummer; ~UPC
global location number||md|~ILN
DUNS number||md|D-U-N-S-Nummer
classification||md|Klassifizierung; Klassifikation; Klassifizierungssystem
+characteristic||md|Merkmale; Attribut
characteristic value||md|Ausprägung
class of characteristics|classes of characteristics|md|Merkmalsklasse; Sachmerkmalleiste
+address||md|Adressen; Postanschrift
+contact person||md|~ASP; ANSP
postal code||md|
country key||md|Länderschlüssel; Ländercode; Länderkennzeichen
region||md|Bundesland; Provinz
language key||md|Sprachenschlüssel; Sprachkennzeichen
currency key||md|Währungsschlüssel; Währungskennzeichen
+industry sector||md|Industriezweig; Branchenschlüssel
legal form||md|Rechtsform; Gesellschaftsform
commercial register number||md|Handelsregisternummer; ~HRB; HR-Nummer
+bank details||md|Kontoverbindung
search term||md|Suchbegriff; Matchcode
+number range||md|Nummernvergabe; NrKr
+deletion flag||md|Löschkennzeichen
central block||md|Zentralsperre; Gesamtsperre
validity period||md|Gültigkeitsdauer
valid-from date||md|Gültig-ab-Datum; Gültigkeitsbeginn; Beginndatum
valid-to date||md|Gültig-bis-Datum; Gültigkeitsende; Endedatum
duplicate check||md|Dublettenprüfung; Dublettencheck; Doppelanlage
data cleansing|=|md|Datenbereinigung; Stammdatenbereinigung
data migration||md|Datenmigration; Datenübernahme; Altdatenübernahme
+master data||md|Stammsatz; Stammsätze
transaction data|=|md|Bewegungsdaten
configuration data|=|md|Customizing; Systemeinstellungen
data steward||md|Stammdatenverantwortlicher; Datenverantwortlicher; Stammdatenpfleger; Stammdatenmanager
mass change||md|Massenänderung; Massenpflege; Massenupdate
+audit trail||md|Änderungshistorie
authorization group||md|
product status||md|Produktstatus
discontinued product||md|Auslaufmaterial; Auslaufteil
successor product||md|Ersatzartikel
product lifecycle management|=|md|Produktlebenszyklusmanagement; ~PLM; Produktlebenszyklus
dimensions|=|md|Abmessungen; Maße; Abmessung
manufacturer part number||md|Herstellerteilenummer; ~HTN
interchangeable part||md|Alternativmaterial; Ausweichmaterial; Substitutionsmaterial
+country of origin||md|~Warenursprung
document info record||md|Dokumentinfosatz
attachment||md|Anhänge; Dateianhang
import||ft|Importe
export||ft|Exporte
importer||ft|Importeur; Einführer
exporter||ft|Exporteur; Ausführer
customs declaration||ft|Zollerklärung; Verzollung
+export declaration||ft|Ausfuhrerklärung; ~ABD; Ausfuhrbegleitdokument
+import declaration||ft|Einfuhrzollanmeldung
customs clearance|=|ft|Zollabfertigung; Zollabwicklung
+customs duty||ft|Zollabgaben; Einfuhrabgaben; Zölle; Einfuhrzoll
import value-added tax|=|ft|Einfuhrumsatzsteuer; EUSt
customs tariff||ft|Zolltarif; TARIC; Gebrauchszolltarif
duty rate||ft|Zollsatz; Zollsätze
+customs tariff number||ft|Warennummer; Warentarifnummer
customs office||ft|Zollamt; Zollbehörde; Zollstelle
customs broker||ft|Zollagent; Zollvertreter; Zolldienstleister; Zollspediteur
EORI number||ft|EORI-Nummer; EORI
movement reference number||ft|~MRN
customs procedure||ft|Zollverfahren; Verfahrenscode
release for free circulation|=|ft|
inward processing|=|ft|~AV
outward processing|=|ft|~PV
transit procedure||ft|Versandverfahren; NCTS
temporary admission|=|ft|
+preferential origin||ft|Präferenzursprung; Präferenzberechtigung
preference calculation||ft|Präferenzermittlung
+certificate of origin||ft|~UZ
movement certificate||ft|Warenverkehrsbescheinigung; ~WVB
free trade agreement||ft|Freihandelsabkommen; Präferenzabkommen
export license||ft|Exportlizenz
import license||ft|Einfuhrgenehmigung; Einfuhrlizenz
dual-use item||ft|Dual-Use
sanctioned party list screening||ft|~SPL
+embargo||ft|Embargoprüfung; Länderembargo
end-use certificate||ft|Endverbleibserklärung; ~EVE; Endverbleibsnachweis
+Intrastat declaration||ft|Intrahandelsstatistik
trade statistics|=|ft|Außenhandelsstatistik; Extrastat
nature of transaction|=|ft|Geschäftsart
foreign trade|=|ft|Außenhandel; Außenwirtschaft
third country||ft|Drittland; Drittländer; Nicht-EU-Land
customs status||ft|Zollstatus
authorised economic operator||ft|~AEO
commercial invoice||ft|Handelsrechnung; Exportrechnung
summary declaration||ft|ESumA
anti-dumping duty||ft|Antidumpingzoll
binding tariff information|=|ft|vZTA
re-export||ft|Wiederausfuhr
tariff quota||ft|Zollkontingent; Einfuhrkontingent
store manager||rt|Filialleiter; Marktleiter; Filialleitung
consumer||rt|Endverbraucher; Konsument; Privatkunde
+assortment||rt|Warensortiment
assortment planning|=|rt|Sortimentsplanung; Sortimentsgestaltung
generic article||rt|Sammelartikel; Grundartikel
size||rt|Größen; Konfektionsgröße
color||rt|
seasonal article||rt|Saisonartikel; Saisonware
shelf|shelves|rt|Verkaufsregal; Regalboden
shelf label||rt|Regaletikett; Preisschild; ~ESL; Preisauszeichnung
planogram||rt|Planogramm; Regalplan; Regalbelegung
+point of sale||rt|Verkaufspunkt; Ladenkasse
+sales receipt||rt|Kassenbeleg
point-of-sale upload||rt|Kassendatenübernahme; POS-Eingang
daily takings|=|rt|Tageseinnahmen; Tagesumsatz; Tageslosung
cash register closing||rt|Kassenabschluss; Kassensturz; Tagesabschluss; Z-Bon
cash difference||rt|Kassendifferenz; Kassenfehlbetrag
+sales price||rt|~VK; ~VKP; Endverbraucherpreis
recommended retail price||rt|~UVP
+trade margin||rt|Kalkulationsaufschlag; Handelsaufschlag
promotional price||rt|Angebotspreis; Werbepreis
loyalty program||rt|Kundenbindungsprogramm; Bonusprogramm; Treueprogramm
loyalty points|=|rt|Bonuspunkte; Treuepunkte
+gift voucher||rt|Geschenkkarte
voucher||rt|
online shop||rt|Onlineshop; Webshop; Internetshop; E-Commerce
online order||rt|Onlinebestellung; Webbestellung; Internetbestellung
click and collect|=|rt|Filialabholung
marketplace||rt|Marktplatz; Onlinemarktplatz
online shopping cart||rt|Webshop-Warenkorb
merchandise category||rt|Warengruppenhierarchie
category manager||rt|Warengruppenmanager; Zentraleinkäufer
allocation of goods|=|rt|
allocation table||rt|Aufteilertabelle
+store order||rt|Marktbestellung
shrinkage|=|rt|Schwund; Inventurverlust; Warenschwund
shoplifting|=|rt|Ladendiebstahl
out-of-stock item||rt|Regallücke; Out-of-Stock
sales per square meter|=|rt|Flächenproduktivität
sales floor area||rt|Verkaufsfläche
average basket value||rt|Durchschnittsbon; Bonwert
private label||rt|Eigenmarke; Handelsmarke
brand||rt|Markenname
franchise||rt|Franchisenehmer; Franchisegeber
wholesaler||rt|Großhändler; Großhandel
retailer||rt|Einzelhändler; Einzelhandel
merchandising|=|rt|Warenpräsentation; Merchandising; Warendarbietung
display||rt|Verkaufsaufsteller; Aufsteller
spoilage|=|rt|Verderb; Warenabschreibung
refund||rt|~Erstattung; ~Rückerstattung; ~Kaufpreiserstattung
exchange of goods|exchanges of goods|rt|Umtausch
open-to-buy|=|rt|Limitplanung; Einkaufslimit; Open-to-Buy
utility meter||ut|Messeinrichtung
smart meter||ut|iMSys
+meter reading||ut|Zählerablesung; Ablesewert
+meter reading order||ut|Ableseanforderung
meter reader||ut|Ableser; Zählerableser
meter reading unit||ut|Ableseeinheit
meter replacement||ut|Zählerwechsel; Gerätewechsel; Turnuswechsel; Zählertausch
meter installation||ut|Zählereinbau; Geräteeinbau; Zählermontage
energy consumption|=|ut|Stromverbrauch; Gasverbrauch
estimated consumption|=|ut|Verbrauchsschätzung
+annual consumption||ut|Jahresverbrauchsprognose; ~JVP
load profile||ut|Lastprofil; Standardlastprofil; ~SLP; Lastgang; ~RLM
+utility contract||ut|Stromliefervertrag
premise||ut|Verbrauchsstelle; Lieferstelle; Abnahmestelle
connection object||ut|Anschlussobjekt; Hausanschluss; Netzanschluss
utility installation||ut|Versorgungsanlage; Kundenanlage
+point of delivery||ut|Messlokation; Marktlokation; MaLo; MeLo; Zählpunktbezeichnung
+contract account||ut|Kundenkonto
contract accounting|=|ut|Vertragskontokorrent; FI-CA; Vertragskontokorrentbuchhaltung
utility bill||ut|Stromrechnung; Energierechnung; Jahresabrechnung; Jahresverbrauchsabrechnung
final bill||ut|Schlussabrechnung
+move-in||ut|Lieferbeginn; Einzugsbeleg
+move-out||ut|Lieferende; Auszugsbeleg
supplier switch||ut|Lieferantenwechsel; Versorgerwechsel; Anbieterwechsel
disconnection||ut|Versorgungsunterbrechung; Liefersperrung; Sperrauftrag
reconnection||ut|Wiederinbetriebnahme
electricity tariff||ut|Stromtarif; Energietarif; Tariftyp; Tarifart; Versorgungstarif
basic charge||ut|Grundpreis; Grundgebühr
energy unit price||ut|Arbeitspreis
demand charge||ut|Leistungspreis; Leistungsentgelt
grid usage fee||ut|Netznutzungsentgelt; Netzentgelt; ~NNE; Netzentgelte
concession fee||ut|Konzessionsabgabe; ~KA
+grid operator||ut|Verteilnetzbetreiber; ~VNB; ~NB
transmission system operator||ut|Übertragungsnetzbetreiber; ÜNB
energy supplier||ut|Energieversorger; ~EVU; Stromlieferant; Versorger; Energielieferant; Stadtwerke
metering point operator||ut|Messstellenbetreiber; ~MSB
balancing group||ut|Bilanzkreis; Bilanzierungsgebiet
energy data management|=|ut|Energiedatenmanagement; ~EDM
energy settlement||ut|Bilanzierung; Bilanzkreisabrechnung
market communication|=|ut|Marktkommunikation; MaKo; GPKE; UTILMD; MSCONS
feed-in||ut|Einspeisung; Stromeinspeisung; Einspeiser
feed-in tariff||ut|Einspeisevergütung; EEG-Vergütung
renewable energy||ut|Ökostrom; ~EEG
solar power system||ut|Photovoltaikanlage; PV-Anlage; Solaranlage; ~PV
charging station||ut|Ladestation; Ladesäule; Ladepunkt
district heating|=|ut|Fernwärme; Nahwärme
electricity|=|ut|Elektrizität; Elektrizitätsversorgung
natural gas|=|ut|Erdgas
drinking water|=|ut|Trinkwasser; Frischwasser
waste water|=|ut|Abwasser; Schmutzwasser
calorific value||ut|Brennwert; Heizwert
power outage||ut|Stromausfall; Netzausfall; Versorgungsstörung
basic supply|=|ut|Grundversorgung; Ersatzversorgung
billing period||ut|Abrechnungszeitraum; Verbrauchszeitraum
energy levy||ut|EEG-Umlage; KWK-Umlage; Offshore-Netzumlage
waste container||ut|Abfallbehälter; Mülltonne
waste collection|=|ut|Müllabfuhr; Abfallsammlung; Abfuhr; Entsorgungstour
waste disposal|=|ut|Abfallentsorgung; Müllentsorgung
recycling|=|ut|Wiederverwertung; Verwertung
+public budget||ps1|Etatplan
+budget item||ps1|Haushaltstitel
+funds center||ps1|Budgetstelle
fund||ps1|Fonds; Sondervermögen
+grant||ps1|Subvention
grant application||ps1|Förderantrag; Zuwendungsantrag
notice of grant award|notices of grant award|ps1|Zuwendungsbescheid; Förderbescheid; Bewilligungsbescheid
grantee||ps1|Zuwendungsempfänger; Fördermittelempfänger
grantor||ps1|Zuwendungsgeber; Fördermittelgeber; Fördergeber
proof of use of funds|proofs of use of funds|ps1|~Verwendungsnachweis
funds commitment||ps1|
budget availability control||ps1|Verfügbarkeitskontrolle; Budgetprüfung; ~AVK; Mittelprüfung
+budget overrun||ps1|Haushaltsüberschreitung
budget transfer||ps1|Mittelumschichtung; Budgetumbuchung; Mittelumbuchung
supplementary budget||ps1|Nachtragshaushalt; Budgetnachtrag; ~Nachtrag
budget release||ps1|Mittelfreigabe; Budgetfreigabe
budget carryover||ps1|Haushaltsrest; Ausgaberest; Budgetübertrag; Mittelübertragung
commitment appropriation||ps1|Verpflichtungsermächtigung; VErm
fiscal law|=|ps1|Haushaltsrecht; Haushaltsordnung; ~BHO; ~LHO
cameral accounting|=|ps1|Kameralistik
double-entry accounting|=|ps1|~Doppik
authority||ps1|Behörde; Dienststelle
municipality||ps1|Landkreis
+citizen||ps1|Bürgerin
civil servant||ps1|Beamter; Beamte; Beamtin
+official notice||ps1|Verwaltungsakt
objection to a decision|objections to a decision|ps1|Widerspruch; Einspruch; Widerspruchsverfahren
fee||ps1|~Verwaltungsgebühr
public charges|=|ps1|Abgaben
fine||ps1|Bußgeld; Ordnungswidrigkeit; Verwarnungsgeld
public procurement|=|ps1|
open procedure||ps1|~OV
restricted procedure||ps1|
negotiated procedure||ps1|Verhandlungsverfahren; Verhandlungsvergabe
direct award||ps1|Direktvergabe; Direktauftrag
procurement threshold||ps1|EU-Schwellenwert
award criterion|award criteria|ps1|Zuschlagskriterium; Zuschlagskriterien; Vergabekriterium
suitability criterion|suitability criteria|ps1|Eignungskriterium; Eignungskriterien; Eignungsprüfung
contract notice||ps1|Auftragsbekanntmachung; Vergabebekanntmachung
social benefit||ps1|Sozialleistung; Leistungsbezug; Transferleistung; Sozialhilfe
benefit application||ps1|Leistungsantrag
electronic file||ps1|eAkte
case worker||ps1|Fallmanager
audit office||ps1|Rechnungshof; Rechnungsprüfungsamt; ~RPA
collection of public claims|=|ps1|Vollstreckung; Beitreibung; Zwangsvollstreckung
+payment order||ps1|Annahmeanordnung
public cash office||ps1|Amtskasse; Stadtkasse; Gemeindekasse; Bundeskasse
school||ps1|Schule; Bildungseinrichtung
student record||ps1|Studentenakte; Studierendenakte
tuition fee||ps1|Studiengebühr; Semesterbeitrag
approval||x|Bewilligung; Zustimmung
approved request||x|
rejected request||x|
workflow||x|Arbeitsablauf; Workflows
work item||x|Workitem; Workflow-Aufgabe
inbox||x|Arbeitsvorrat; Posteingang; Eingangskorb; Aufgabenliste
deputy||x|Vertreterregelung
person responsible|persons responsible|x|Bearbeiter
user||x|Anwender
administrator||x|Administrator; Systemverwalter
key user||x|Keyuser; Schlüsselanwender; Hauptanwender
managing director||x|Geschäftsführer; ~GF
chief financial officer||x|Finanzvorstand; ~CFO
stakeholder||x|Interessengruppe; Stakeholder
company||x|
head office||x|Hauptsitz; Hauptverwaltung; Konzernzentrale
branch office||x|Niederlassung; Zweigstelle; Außenstelle; Zweigniederlassung
location||x|Standorte
department||x|Fachabteilung; Fachbereich; Ressort
document||x|Vorgangsbeleg; Unterlage
document header||x|Kopfdaten; Kopfsatz
document item||x|Positionsdaten
contract||x|
contract term||x|Vertragslaufzeit; Vertragsdauer
contract start date||x|Vertragsbeginn
contract end date||x|Vertragsende; Vertragsablauf
contract cancellation||x|Vertragskündigung; Vertragsauflösung
power of attorney|powers of attorney|x|Prokura; Handlungsvollmacht
signature||x|Signatur
dual control principle|=|x|
segregation of duties|=|x|Funktionstrennung; ~SoD; Aufgabentrennung
authorization||x|Berechtigungen; Zugriffsrecht; Berechtigungsprüfung
user role||x|Benutzerrolle; Berechtigungsrolle
compliance|=|x|Regelkonformität; Regeltreue
risk||x|
risk management|=|x|Risikomanagement; Risikosteuerung
+key figure||x|Messgröße
report||x|
dashboard||x|Übersichtsseite
form||x|Formulare; Vordruck
+output message||x|Nachrichtenfindung
electronic data interchange|=|x|EDIFACT
interface||x|
data upload||x|Datenimport
data download||x|Datenexport
data archiving|=|x|
batch job||x|Hintergrundjob; Batchjob; Hintergrundverarbeitung
test run||x|Simulationslauf; Probelauf
update run||x|Produktivlauf; Echtbetrieb
error log||x|Fehlerliste; Verarbeitungsprotokoll
error||x|Fehlermeldung; Fehlerfall
warning||x|Warnmeldung
completed|=|x|Erledigungskennzeichen
in process|=|x|
on hold|=|x|
cancelled|=|x|Stornokennzeichen; Stornokz
blocked|=|x|Sperrkennzeichen
active|=|x|Aktivkennzeichen
inactive|=|x|
draft||x|Entwürfe
processing block||x|Bearbeitungssperre
+key date||x|Stichdatum
creation date||x|Anlagedatum; Erstellungsdatum; Erfassungsdatum
change date||x|Änderungsdatum
record creator||x|Ersteller
last editor||x|
period||x|Zeitperiode; Zeitspanne
calendar week||x|Kalenderwoche; ~KW
quarter||x|Quartale; Vierteljahr
quantity||x|
amount||x|
total amount||x|Gesamtwert; Endbetrag
subtotal||x|Teilsumme
price||x|
cost||x|
profit||x|
percentage||x|Prozentsatz
average||x|Mittelwert
difference||x|
rounding difference||x|Rundungsdifferenz; Rundungsbetrag
weight||x|
reason code||x|Grundschlüssel; Ursachencode
service||x|
goods|=|x|Waren; Güter
order||x|~Auftragsnummer
delivery completion||x|
business transaction||x|Geschäftsvorfall; Geschäftsvorgang
business process||x|Geschäftsprozess; Geschäftsprozesse
process step||x|Prozessschritt
+approval level||x|Freigabeebene
user notification||x|Info-Mail; E-Mail-Benachrichtigung
+reminder||x|Wiedervorlagetermin
plausibility check||x|Plausibilitätsprüfung; Validierung; Konsistenzprüfung
selection||x|Selektionskriterien
mapping||x|Umsetztabelle
manual entry||x|Handeingabe
template||x|Kopiervorlage
reference||x|Referenz; Bezugsbeleg; Referenzbeleg; Vorgängerbeleg
follow-on document||x|Folgebeleg; Nachfolgebeleg
external reference||x|Kundenreferenz; ~Kundenbestellnummer
+data protection||x|DSGVO; Datenschutzgrundverordnung
personal data|=|x|~PII
data protection officer||x|Datenschutzbeauftragter; ~DSB
consent||x|Einverständnis; Einwilligungserklärung
data deletion|=|x|
trade secret||x|Geschäftsgeheimnis; Betriebsgeheimnis
non-disclosure agreement||x|Geheimhaltungsvereinbarung; Vertraulichkeitsvereinbarung; ~NDA
minutes|=|x|Besprechungsprotokoll; Sitzungsprotokoll
appointment||x|Verabredung; Besprechung; Besprechungstermin
insurance||x|Versicherung; Versicherungen
insurance policy||x|Versicherungspolice; Versicherungsschein; Versicherungsvertrag
insurance claim||x|Schadensfall; Schadensmeldung; Versicherungsfall; Schadenmeldung
insurance premium||x|Versicherungsprämie; Versicherungsbeitrag
compensation|=|x|Schadenersatz; Entschädigung; Schadensersatz
insolvency||x|Insolvenz; Konkurs; Insolvenzverfahren
patent||x|Schutzrecht; Patente
license||x|Lizenz; Lizenzen; Lizenzvertrag
royalty||x|Lizenzgebühr; ~Tantieme; Nutzungsgebühr
carbon footprint||x|Treibhausgasemissionen
emission||x|Emissionen
emission allowance||x|Emissionszertifikat; Emissionsberechtigung
sustainability report||x|Nachhaltigkeitsbericht; CSRD-Bericht; ESG-Bericht
supply chain due diligence|=|x|Lieferkettensorgfaltspflicht; LkSG
waste|=|x|Abfälle; Müll
waste transfer note||x|Entsorgungsnachweis; Begleitschein; Übernahmeschein
environmental protection|=|x|Umweltschutz; Umweltmanagement
incident||x|Vorfall; Zwischenfall
office supplies|=|x|Büromaterial; Bürobedarf
IT asset||x|IT-Gerät; EDV-Ausstattung
keyword||x|Schlagwort; Stichwort
general setting||x|Grundeinstellung
payment||r2r|~Bezahlung
cost component split||r2r|Kostenschichtung; Elementeschema; Kostenelement
financial statement version||r2r|Bilanzstruktur
currency translation||r2r|Währungsumrechnung
dunning area||r2r|Mahnbereich
dunning procedure||r2r|Mahnschema
tolerance group||r2r|
collection strategy||r2r|Inkassostrategie; Mahnstrategie
debt-to-equity ratio||r2r|Verschuldungsgrad
return on investment|returns on investment|r2r|Kapitalrendite; ~ROI; Rentabilität
break-even point||r2r|Gewinnschwelle; Break-even
inventory reserve||r2r|Reichweitenabschlag; Gängigkeitsabschlag; Bestandsabwertung
clearing reset||r2r|Ausgleichsrücknahme
unrealized gain or loss|unrealized gains or losses|r2r|Bewertungsdifferenz
opening balance sheet||r2r|Eröffnungsbilanz
period lock||r2r|Periodensperre; Buchungsperiodensperre
goods receipt pending|=|p2p|
invoice pending|=|p2p|
duplicate invoice||p2p|Doppelerfassung; Doppelzahlung
requirement tracking number||p2p|Bedarfsnummer
supplier account statement||p2p|Lieferantenkontoauszug; Kreditorenauszug
purchase order type||p2p|Bestellart; Einkaufsbelegart
contract release||p2p|Kontraktabruf
+sourcing event||p2p|Einkaufsauktion; Lieferantenauktion
savings|=|p2p|Einsparung; Einsparungen; Einkaufserfolg
supplier portal||p2p|Lieferantenportal
goods receipt tolerance||p2p|Überlieferungstoleranz; Unterlieferungstoleranz
return reason||o2c|Retourengrund
open order||o2c|
shipped order||o2c|
customer price agreement||o2c|Kundenpreis
customer purchase order number||o2c|
shipping charge||o2c|Versandkosten; Versandkostenpauschale; Lieferpauschale
customer portal||o2c|Kundenportal
conversion rate||o2c|Angebotserfolgsquote
customer lifetime value|=|o2c|Kundenwert; Kundenlebenszeitwert
lost customer||o2c|Kundenabwanderung
production costs|=|pp|Produktionskosten
production output||pp|Produktionsmenge; Ausstoß; Produktionsleistung
production variance||pp|Fertigungsabweichung; Produktionsabweichung; Auftragsabweichung
operation sequence||pp|Arbeitsfolge; Vorgangsfolge
outside operation||pp|Fremdvorgang
where-used list||pp|~Verwendungsnachweis; Teileverwendungsnachweis
digital work instruction||pp|Arbeitsanweisung; Arbeitsunterlage
production order split||pp|Auftragssplit; Auftragsteilung
return to stock|returns to stock|wm|Rücklagerung; Wiedereinlagerung
fixed storage bin||wm|Festplatz; Fixplatz
chaotic storage|=|wm|
empty bin||wm|Leerplatz; Leerplätze
picking error||wm|Kommissionierfehler; Fehlgriff
pallet exchange|=|wm|Palettentausch; Palettenkonto
side job||hr|Nebentätigkeit; Nebenjob; Minijob
remote work|=|hr|Homeoffice; Telearbeit
shift||hr|Frühschicht; Spätschicht; Nachtschicht
salary increase||hr|Gehaltserhöhung; Lohnerhöhung; Tariferhöhung
salary advance||hr|Vorschuss; Lohnvorschuss; Reisevorschuss
sickness rate||hr|Krankenquote; Fehlzeitenquote
job evaluation||hr|Stellenbewertung; Eingruppierung
retroactive payroll|=|hr|Rückrechnung; Nachverrechnung; Rückabrechnung
wage tax certificate||hr|Lohnsteuerbescheinigung
scheduled service visit||cs|Wartungsbesuch
first-time fix||cs|Erstlösung; Erstlösungsquote
master data request||md|Neuanlageantrag
product image||md|Produktbild; Artikelbild; Produktfoto
holiday calendar||x|Feiertagskalender
letter||x|Anschreiben
receipt||x|Zahlungsbeleg; Quittungsbeleg
handover||x|Übergabeprotokoll
exception||x|Sonderfall; Ausnahmefall
`;
