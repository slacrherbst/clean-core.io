/**
 * Business terms from public sources, written by `scripts/glossary/import-terms.ts` — do not edit; what the review left
 * out stands in `scripts/glossary/review.ts`. Same rows as `glossary.data.ts`; a leading `+` adds German words to a term
 * that stands there. Only terms and word pairs were taken, no sentence; sources and licences: THIRD-PARTY-NOTICES.md.
 */
export const GLOSSARY_PUBLIC_ROWS = `
customer||o2c|object||Abnehmer
prospect||o2c|object|sales prospect; potential customer|Interessenten
sales lead||o2c|object|lead|Verkaufskontakt
sales opportunity||o2c|object|opportunity|Verkaufschance; Absatzchance
sales quotation||o2c|document||
+sales order||o2c|document||KdAuf; VK-Auftrag; Verkaufsbeleg
+sales order item||o2c|object||Kundenauftragsposition; AufPos
+order confirmation||o2c|document||Auftragsbestätigungen
order entry|=|o2c|activity|order capture; order taking|Auftragserfassung; Auftragsannahme
order processing|=|o2c|activity||Auftragsabwicklung; Auftragsbearbeitung
order backlog||o2c|status|backlog of orders|Auftragsbestand; Auftragsüberhang
incoming orders|=|o2c|measure|order intake; orders received|Auftragseingang
incomplete order||o2c|status|incomplete sales document|Unvollständigkeit
incompletion log||o2c|document|missing data log|Unvollständigkeitsprotokoll
+scheduling agreement||o2c|document||Lieferplanvertrag
+schedule line||o2c|object||Einteilungen
call-off order||o2c|document|blanket release|Abrufauftrag
sales contract||o2c|document|outline agreement with a customer|Verkaufskontrakt
quantity contract||o2c|document||
value contract||o2c|document||
recurring order||o2c|document|subscription order|Abo-Auftrag
free goods|=|o2c|object|goods free of charge; bonus goods|Gratisware; Draufgabe
sales document type||o2c|object|order type|
item category||o2c|object||Positionstyp
+sold-to party||o2c|role||~AG
+bill-to party||o2c|role||~RE
+payer||o2c|role||~RG
end customer||o2c|role|end user; final customer|Endabnehmer
+one-time account||o2c|role||CPD-Kunde
partner function||o2c|role|party role|Partnerrolle; Partnerart
key account||o2c|object|major customer|Großkunde; Schlüsselkunde
+sales representative||o2c|role||Vertriebsmitarbeiter; ~ADM
inside sales representative||o2c|role|order desk clerk; sales clerk|Vertriebsinnendienst; ~VID; Vertriebssachbearbeiter
account manager||o2c|role|customer manager|Kundenbetreuer; Kundenberater
dealer||o2c|role|reseller; distributor|Wiederverkäufer; Vertragshändler
+commission||o2c|measure||Vertriebsprovision; Verkaufsprovision
commission settlement||o2c|activity|incentive settlement|Provisionsabrechnung
+distribution channel||o2c|object||~VTW
division||o2c|object|product division|~Sparte
+sales office||o2c|object||Vertriebsbüro
sales group||o2c|object||Verkäufergruppe
+sales territory||o2c|object||Verkaufsbezirk; Kundenbezirk
customer hierarchy||o2c|object||Kundenhierarchie
customer material number||o2c|object|customer part number; buyer's item number|KdMat; Kundenartikelnummer
price list||o2c|object||
net value||o2c|measure|net amount|Nettowert; Nettobetrag
gross amount||o2c|measure|gross value|Bruttobetrag; Bruttowert
pricing|=|o2c|activity|price determination; price calculation|Preisfindung; Preisermittlung
condition type||o2c|object||Konditionsart
+pricing procedure||o2c|object||Preisfindungsschema
scale price||o2c|object|quantity scale|Mengenstaffel
special price agreement||o2c|object||Sonderpreisvereinbarung; Preisabsprache
discount||o2c|measure|allowance|Nachlass; Preisnachlass
surcharge||o2c|measure|extra charge|Preiszuschlag
+rebate agreement||o2c|object||Absprache; Konditionskontrakt; Rückvergütungsvereinbarung
rebate settlement||o2c|activity|bonus settlement|Bonusauszahlung
rebate||o2c|measure|volume bonus|~Rückvergütung
+sales promotion||o2c|object||Verkaufsförderung
sales deal||o2c|object||Sonderaktion
marketing campaign||o2c|object|campaign|~Marketingkampagne; ~Werbekampagne
profit margin||o2c|measure|margin; gross margin|Gewinnspanne
+contribution margin||o2c|measure||~DB; Deckungsbeiträge
sales deduction||o2c|measure|revenue deduction|Erlösschmälerung; Erlösminderung
+payment terms||o2c|object||Zahlungskonditionen; ~ZB
+cash discount||o2c|measure||Skonti; Skontobetrag; Skontoabzug
+due date||o2c|status||Nettofälligkeit
+payment method||o2c|object||Zahlungsmittel
delivery terms|=|o2c|object||Lieferkonditionen
+availability check||o2c|activity||ATP-Prüfung; ~ATP
confirmed quantity||o2c|measure||
+requested delivery date||o2c|status||Wunschliefertermin; ~WLD
confirmed delivery date||o2c|status|promised delivery date; committed date|Zusagetermin
back order processing|=|o2c|activity|BOP; rescheduling|Rückstandsbearbeitung; Neuterminierung; Rückstandsauflösung
product allocation||o2c|object|quota|
sales block||o2c|status||Verkaufssperre; Vertriebssperre
reason for rejection|reasons for rejection|o2c|status|rejection reason|Absagegrund; Ablehnungsgrund
order cancellation||o2c|activity|cancellation of an order|Auftragsstornierung; Auftragsstorno
+delivery||o2c|document||Warenauslieferung; Kundenlieferung
+complete delivery||o2c|status||Gesamtlieferung
+over-delivery||o2c|measure||~Mehrlieferung
+delivery note||o2c|document||~LS; Lieferpapier
shipping notification||o2c|document|dispatch advice; despatch advice|~Avis; Versandanzeige; DESADV
+proof of delivery||o2c|document||Liefernachweis; Ablieferungsnachweis
consignment sale||o2c|object|consignment order|~Konsignationsverkauf; ~Kommissionsverkauf
consignment fill-up||o2c|document|consignment replenishment|Konsignationsbeschickung; Konsibeschickung
consignment issue||o2c|document|consignment withdrawal|Konsignationsentnahme; Konsientnahme
+customer return||o2c|document||Warenrücksendung
return order||o2c|document|returns order|Rücklieferungsauftrag
return material authorization||o2c|document|RMA; return authorization|Rücksendegenehmigung; Retourengenehmigung
customer complaint||o2c|document||
+billing document||o2c|document||Verkaufsrechnung
billing|=|o2c|activity|invoicing; invoice creation|Fakturierung; Rechnungsstellung; Rechnungserstellung
billing due list||o2c|document|invoicing worklist|Fakturavorrat
billing request||o2c|document|billing document request; invoice request|Fakturaanforderung; Rechnungsanforderung; Fakturierungsanforderung
+collective invoice||o2c|document||Monatsrechnung
invoice list||o2c|document||
+partial invoice||o2c|document||Zwischenrechnung
down payment invoice||o2c|document|advance payment invoice; prepayment invoice|Vorauszahlungsrechnung
+billing plan||o2c|object||Abrechnungsplan; Rechnungsplan
periodic billing|=|o2c|activity|recurring billing|
resource-related billing|=|o2c|activity|time and material billing|
+credit memo||o2c|document||Kundengutschrift; ~GS
+debit memo request||o2c|document||Lastschriftanforderung
invoice cancellation||o2c|document|cancelled invoice; invoice reversal|Rechnungsstorno; Fakturastorno; Stornorechnung; Rechnungsstornierung
invoice correction||o2c|document|corrected invoice|Rechnungskorrektur
electronic invoice||o2c|document|e-invoice; eInvoice|eRechnung; XRechnung; ZUGFeRD
billing status||o2c|status|invoicing status|Fakturastatus; Fakturierungsstatus
delivery status||o2c|status||Lieferstatus
overall status||o2c|status||Gesamtstatus
document flow||o2c|object||Belegfluss
+credit limit||o2c|measure||Kreditlinie
+credit check||o2c|activity||Kreditlimitprüfung
+credit exposure||o2c|measure||Kundenobligo; Kreditobligo; Gesamtobligo
creditworthiness|=|o2c|status|credit standing; solvency rating|Kreditwürdigkeit
credit control area||o2c|object|credit segment|Kreditkontrollbereich; Kreditsegment
trade credit insurance|=|o2c|object|credit insurance|Warenkreditversicherung; ~WKV; Kreditversicherung
collections management|=|o2c|activity|collection of receivables; debt collection|Forderungsmanagement; Forderungseinzug
debt collection agency||o2c|object|collection agency|Inkassobüro; Inkassounternehmen; Inkasso
promise to pay|promises to pay|o2c|object||Zahlungsversprechen; Zahlungszusage
dispute case||o2c|object|invoice dispute; deduction dispute|Klärungsfall; Streitfall
+payment difference||o2c|measure||Unterzahlung; Differenzbetrag
sales order stock||o2c|object|make-to-order stock|Kundenauftragsbestand; KA-Bestand; Kundeneinzelbestand
product catalog||o2c|object|product catalogue; catalogue|~Produktkatalog
product bundle||o2c|object|sales bundle; sales set|Produktbündel; Set-Artikel; Verkaufsset
configurable product||o2c|object|configurable material; variant product|Variantenprodukt
product variant||o2c|object|variant|~Produktvariante
variant configuration|=|o2c|activity|product configuration|Variantenkonfiguration; Produktkonfiguration
cross-selling|=|o2c|activity||Cross-Selling; Querverkauf; Zusatzverkauf
material determination|=|o2c|activity|product substitution at order entry|Materialfindung; Produktsubstitution
material listing||o2c|object|product listing; listing and exclusion|Materialausschluss
sales volume||o2c|measure|quantity sold|Absatz; Absatzmenge; Verkaufsmenge
sales target||o2c|measure|sales quota|Umsatzziel; Verkaufsziel; Vertriebsziel
market share||o2c|measure||
sales planning|=|o2c|activity||Vertriebsplanung; Umsatzplanung
sales activity||o2c|object|customer contact; customer visit|Vertriebsaktivität; Kundenbesuch; Besuchsbericht
customer agreement||o2c|document|frame agreement with a customer|Kundenvereinbarung
customer status||o2c|status||Kundenstatus
customer returnables|=|o2c|object||Leihgut; Leihgutbestand
deposit on packaging|deposits on packaging|o2c|object|packaging deposit|Pfandgeld; Pfandwert
+on-time delivery rate||o2c|measure||OTIF; Lieferservicegrad
+customer master record||o2c|object||Debitorenstammsatz
intercompany sale||o2c|object|intercompany sales order|Intercompany-Verkauf; IC-Verkauf
intercompany invoice||o2c|document|internal invoice|Intercompany-Faktura; IC-Rechnung
revenue recognition|=|o2c|object||Erlösrealisierung; Umsatzrealisierung; Erlöserfassung
performance obligation||o2c|object|POB|Leistungsverpflichtung
deferred revenue|=|o2c|measure|unearned revenue|
unbilled revenue|=|o2c|measure|unbilled receivable|
+supplier||p2p|object||Zulieferer
+purchase requisition||p2p|document||Bestellanforderungen; ~SC
requisition item||p2p|object|purchase requisition line; shopping cart item|Einkaufswagenposition
+request for quotation||p2p|document||Lieferantenanfrage; Preisanfrage
+bid||p2p|document||Einkaufsangebot
+purchase order||p2p|document||Einkaufsbeleg; Einkaufsbestellung
purchase order confirmation||p2p|document|order response|Lieferantenbestätigung
purchase order change||p2p|document|order change; change order|
purchase order history||p2p|status|PO history|Bestellentwicklung
framework order||p2p|document|blanket purchase order; blanket order|Rahmenbestellung; Limitbestellung
outline purchase agreement||p2p|document|framework agreement; frame contract|Rahmenkontrakt
purchase contract||p2p|document|supplier contract|Einkaufskontrakt; Lieferantenkontrakt; Einkaufsvertrag; Lieferantenvertrag
+scheduling agreement||p2p|document||Abrufplan
just-in-time delivery schedule||p2p|document|JIT schedule; JIT call|Feinabruf; ~FAB; JIT-Abruf
source of supply|sources of supply|p2p|object|supply source|Bezugsquelle; Bezugsquellen; Versorgungsquelle
+source list||p2p|object||Orderbuchsatz
+quota arrangement||p2p|object||Lieferquote
+purchasing info record||p2p|object||EK-Infosatz
preferred supplier||p2p|role|regular supplier; approved supplier|Vorzugslieferant; Stammlieferant; Hauslieferant; Regellieferant
one-time supplier||p2p|role||CPD-Lieferant; CPD-Kreditor
subcontractor||p2p|role|contract manufacturer|Lohnbearbeiter; Subunternehmer; Unterauftragnehmer; Nachunternehmer
+subcontracting||p2p|object||Lohnfertigung; ~LB
subcontracting stock||p2p|object|material provided to supplier|Beistellbestand; Lieferantenbeistellung; Lohnbearbeitungsbestand; LB-Bestand
provided material||p2p|object|material provision; customer-supplied material|Beistellmaterial; Materialbeistellung; Beistellteile
purchasing|=|p2p|activity|procurement; buying|Beschaffung; Materialbeschaffung
sourcing|=|p2p|activity|supplier selection; strategic sourcing|Bezugsquellenfindung; Lieferantenauswahl
+purchasing organization||p2p|object||Einkaufsabteilung
+purchasing group||p2p|object||~EKG
+buyer||p2p|role||~Einkaufssachbearbeiter
+release strategy||p2p|object||Genehmigungsworkflow
release status||p2p|status|approval status|Freigabestatus; Freigabekennzeichen; Genehmigungsstatus
+approval limit||p2p|measure||Unterschriftsgrenze
+account assignment||p2p|object||Kontierungsobjekt; Kontierungen
account assignment category||p2p|object||Kontierungstyp
direct material||p2p|object|production material|Produktionsmaterial; Fertigungsmaterial
indirect material||p2p|object|MRO material; non-production material|Gemeinkostenmaterial; Hilfsmaterial; ~MRO
consumable material||p2p|object|consumables|Verbrauchsmaterial; Verbrauchsgut
low-value item||p2p|object|C-parts; C item|C-Teile; C-Artikel; Kleinteile
+goods receipt||p2p|activity||WE-Buchung; Warenannahme
+goods receipt slip||p2p|document||WE-Schein
+goods receipt block||p2p|status||WE-Sperrbestand; Wareneingangssperrbestand
+supplier return||p2p|document||Rücklieferung; Lieferantenrücklieferung
service item||p2p|object|service line|Dienstleistungsposition; Leistungsposition; Leistungszeile
+service entry sheet||p2p|document||~LEB; Erfassungsblatt
+service acceptance||p2p|activity||Dienstleistungsabnahme
statement of work|statements of work|p2p|document|service specification|Leistungsbeschreibung; Leistungsverzeichnis; ~LV; Lastenheft
catalog purchase||p2p|object|catalogue ordering|Katalogbestellung; OCI-Katalog
free-text item||p2p|object|free text purchase|Freitextposition; Freitextbestellung; Textposition
+supplier invoice||p2p|document||~ER
+invoice verification||p2p|activity||~LIV; Logistik-Rechnungsprüfung; Rechnungskontrolle
three-way match||p2p|activity||Dreifachabgleich
blocked invoice||p2p|status|invoice on hold|Rechnungssperre
parked invoice||p2p|document|preliminary invoice|
invoice tolerance||p2p|object||
+price variance||p2p|measure||Einkaufspreisabweichung; Preisdifferenz
+quantity variance||p2p|measure||Mengendifferenz
subsequent debit||p2p|document||
subsequent credit||p2p|document||
supplier credit memo||p2p|document|vendor credit note|
+evaluated receipt settlement||p2p|activity||Selbstfakturierung; ~ERS
delivery costs|=|p2p|object|unplanned delivery costs|Bezugsnebenkosten; Beschaffungsnebenkosten
GR/IR reconciliation|=|p2p|activity|GR/IR account maintenance|
+payment run||p2p|activity||Zahlprogramm; Zahlungsprogramm
+payment proposal||p2p|document||Zahlungsvorschlagsliste
payment advice note||p2p|document|remittance advice; payment notice|Zahlungsavis; Zahlungsankündigung; ~Avis
+outgoing payment||p2p|activity||Ausgangszahlung; ~ZA
+supplier qualification||p2p|activity||Lieferantenfreigabe; Lieferantenzulassung
+supplier registration||p2p|activity||Lieferantenaufnahme
supplier audit||p2p|activity|vendor audit|Lieferantenaudit
purchasing block||p2p|status|supplier block|Einkaufssperre; Lieferantensperre; Bestellsperre
+planned delivery time||p2p|measure||Lieferzeit
+minimum order quantity||p2p|measure||~MBM; Mindestmenge
+order quantity||p2p|measure||Bestellmenge
open purchase order quantity||p2p|measure|quantity still to be delivered|
purchase order value||p2p|measure||
purchasing volume||p2p|measure|spend; purchase spend|Einkaufsvolumen; Beschaffungsvolumen
final invoice indicator||p2p|status||Endrechnungskennzeichen
statistical delivery date||p2p|status||
expediting letter||p2p|document|order reminder to supplier; delivery reminder|Liefermahnung; Lieferantenmahnung; Terminmahnung
expediting|=|p2p|activity|order tracking; order monitoring|Terminverfolgung; Bestellüberwachung; Terminüberwachung
+consignment stock||p2p|object||Konsilager
consignment settlement||p2p|document||Konsignationsabrechnung; Konsiabrechnung
vendor-managed inventory|=|p2p|object|VMI; supplier-managed inventory|~VMI
pipeline material||p2p|object||Pipelinematerial
+stock transport order||p2p|object||~UB; Umlagerbestellung
intercompany purchase||p2p|object|intercompany procurement|Intercompany-Bestellung; IC-Bestellung
tender||p2p|document|bid invitation; invitation to tender; call for tenders|
bidder||p2p|role|tenderer|Bieter
bid submission||p2p|document|submitted tender|Angebotsabgabe
submission deadline||p2p|status|bid closing date; quotation deadline|Angebotsfrist; Angebotsabgabefrist; Submissionstermin
+award||p2p|activity||Auftragsvergabe
+purchasing card||p2p|document||P-Card; Firmenkreditkarte
+supplier master record||p2p|object||Lieferantenstammdaten
+supplier declaration||p2p|document||~LLE
supplier self-assessment||p2p|document|supplier questionnaire|Lieferantenselbstauskunft; Selbstauskunft
procurement type||p2p|status|make or buy indicator|Beschaffungsart
external procurement|=|p2p|object|outside purchase|Fremdbeschaffung; Fremdbezug; Zukauf
maverick buying|=|p2p|object|off-contract spend|
purchase price||p2p|measure|buying price; cost price|Einkaufspreis; ~EK; EK-Preis; Bezugspreis
landed cost||p2p|measure|delivered cost; landed price|Einstandspreis; Einstandskosten
price unit||p2p|object||~PE
order unit||p2p|object|purchase order unit|Bestellmengeneinheit; ~BME; Bestelleinheit
supplier price agreement||p2p|document|price agreement with supplier|Preisvereinbarung; Preisabschluss; Lieferantenkondition
supplier rebate||p2p|object|vendor rebate; supplier bonus|Lieferantenbonus; Lieferantenrückvergütung
supply bottleneck||p2p|object|supply shortage|Lieferengpass; Versorgungsengpass; Engpass
invoice exception||p2p|object|invoice discrepancy|Rechnungsabweichung; Rechnungsdifferenz
invoicing party||p2p|role|bill issuer|Rechnungssteller; Fakturasteller
alternative payee||p2p|role|payee|Zahlungsempfänger
+retention amount||p2p|measure||Gewährleistungseinbehalt
supply chain||p2p|object||Lieferkette; Versorgungskette
letter of intent|letters of intent|p2p|document|LOI|Absichtserklärung; ~LOI
+company code||r2r|object||BuKr
controlling area||r2r|object||Kostenrechnungskreis
business area||r2r|object||Geschäftsbereich; GsBer
functional area||r2r|object||Funktionsbereich
segment||r2r|object|reporting segment|Geschäftssegment; Berichtssegment
+cost center||r2r|object||Kostenstellen
cost center group||r2r|object|cost center hierarchy; standard hierarchy|Kostenstellengruppe; Kostenstellenhierarchie; Standardhierarchie
cost center manager||r2r|role|person responsible for a cost center|KST-Leiter; Kostenstellenleiter
+internal order||r2r|object||~IA; Innenaufträge
+cost element||r2r|object||Kostenarten
primary cost element||r2r|object||
secondary cost element||r2r|object||
cost object||r2r|object|cost object controlling|Kostenträger
activity type||r2r|object|service type for internal charging|Leistungsart; LstAr
+activity price||r2r|measure||~Verrechnungssatz
internal activity allocation||r2r|activity|internal charging|~ILV
+cost allocation||r2r|activity||Kostenverrechnung
+cost allocation||r2r|activity||Umlagezyklus
cost distribution||r2r|activity|distribution cycle|Verteilungszyklus
statistical key figure||r2r|object|allocation base|Bezugsgröße; Verteilungsschlüssel
overhead costs|=|r2r|measure|overheads; indirect costs|~GK; Regiekosten
direct costs|=|r2r|measure||Einzelkosten
fixed costs|=|r2r|measure||Fixkosten
variable costs|=|r2r|measure||
+overhead surcharge||r2r|measure||Zuschlagssatz; GMKZ
plan-actual comparison||r2r|document|budget vs actual; target-actual comparison|Plan-Ist-Vergleich; Soll-Ist-Vergleich; ~SIV; ~PIV
variance||r2r|measure|deviation|
cost planning|=|r2r|activity|cost center planning|Kostenplanung; Kostenstellenplanung; Budgetplanung
profitability analysis|profitability analyses|r2r|object|market segment analysis; CO-PA; margin analysis|CO-PA; Margenanalyse
market segment||r2r|object|profitability segment|Ergebnisobjekt
+standard cost estimate||r2r|activity||Produktkostenrechnung
+moving average price||r2r|measure||~GLD; Durchschnittspreis
+cost of goods sold||r2r|measure||~HKU
cost of goods manufactured|=|r2r|measure|manufacturing costs|Herstellkosten; ~HK; Herstellungskosten
work in process|=|r2r|measure|WIP; work in progress; unfinished goods value|
order settlement||r2r|activity|settlement of costs|Kostenabrechnung
+settlement rule||r2r|object||Abrechnungsregel
transfer price||r2r|measure|intercompany price|Transferpreis; Konzernverrechnungspreis
+general ledger||r2r|object||Hauptbuchhaltung; ~HB
+subledger||r2r|object||Nebenbuchhaltung
ledger||r2r|object|book of accounts|Kontenbuch
parallel accounting|=|r2r|object|parallel valuation|Parallelbewertung
+G/L account||r2r|object||Sachkonten; SaKo
+chart of accounts||r2r|object||KtPl; Kontenrahmen; ~SKR
account group||r2r|object||
account determination|=|r2r|activity|automatic posting assignment|Kontenfindung; Erlöskontenfindung
balance sheet account||r2r|object||Bestandskonto; Bilanzkonto
profit and loss account||r2r|object|P&L account; income statement account|Erfolgskonto; GuV-Konto; Aufwandskonto; Ertragskonto
+accounting document||r2r|document||Rechnungswesenbeleg; Buchhaltungsbelege
+journal entry||r2r|document||Journaleintrag
line item||r2r|object|posting line|Einzelposten; Belegposition; Belegzeile; ~EP
document type||r2r|object|voucher type|BlArt
document number||r2r|object|voucher number|
document date||r2r|status||
posting date||r2r|status|booking date|
posting||r2r|activity|booking; entry in the books|Verbuchung
debit||r2r|object|debit side|Sollbuchung; Sollseite
credit side||r2r|object|credit posting|Habenbuchung; Habenseite
account balance||r2r|measure|balance|
+balance carryforward||r2r|measure||Anfangsbestand; Eröffnungssaldo; EB-Wert
closing balance||r2r|measure|ending balance|Schlusssaldo; Endsaldo
+balance carryforward||r2r|activity||Saldovortragsprogramm
document reversal||r2r|activity||
reversal reason||r2r|status||
+recurring entry||r2r|document||Dauerbuchungsurbeleg
adjustment entry||r2r|document|correcting entry|Korrekturbuchung; Berichtigungsbuchung
+accrual||r2r|activity||Abgrenzungsbuchung
prepaid expense||r2r|measure|deferred expense|ARAP
deferred income|=|r2r|measure|passive accrual|PRAP
+provision||r2r|measure||~RST
+bad debt allowance||r2r|measure||~EWB; ~PWB
+bad debt||r2r|status||Forderungsausfall
+write-off||r2r|activity||~Forderungsausbuchung
+receivable||r2r|object||FI-AR; Kundenbuchhaltung
+payable||r2r|object||FI-AP; Lieferantenbuchhaltung
+receivable||r2r|measure||~FLL
+payable||r2r|measure||Verbindlichkeiten; ~VLL
+open item||r2r|object||~OPs; OP-Liste
cleared item||r2r|status|settled item|
+clearing||r2r|activity||Postenausgleich; Kontenausgleich; OP-Ausgleich
+residual item||r2r|object||Restforderung
+overdue item||r2r|status||Überfälligkeit
aging report||r2r|document|aged receivables list; due date list|Altersstruktur; Altersstrukturliste; Fälligkeitsliste; OP-Fälligkeitsraster
dunning|=|r2r|activity|payment reminder process|Mahnwesen; Mahnungen; Mahnverfahren
+dunning level||r2r|status||MaSt
dunning charge||r2r|measure|reminder fee|Mahnspesen
days sales outstanding|=|r2r|measure|DSO|Außenstandsdauer; ~DSO; Debitorenlaufzeit; Forderungsreichweite
days payable outstanding|=|r2r|measure|DPO|Kreditorenlaufzeit; ~DPO; Verbindlichkeitenreichweite
payment default||r2r|status|late payment|Zahlungsverzug; Zahlungsausfall
payment behavior|=|r2r|object|payment history|Zahlungsverhalten; Zahlungsmoral
+down payment||r2r|measure||Anzahlungen; Vorkasse
down payment clearing|=|r2r|activity||Anzahlungsverrechnung; Anzahlungsauflösung
installment plan||r2r|document||Ratenzahlungsvereinbarung
+account statement||r2r|document||Kontenauszug; Saldenmitteilung
balance confirmation||r2r|document|confirmation of balance|
+exchange rate||r2r|measure||Devisenkurs
+exchange rate difference||r2r|measure||Kursgewinn; Kursverlust
+foreign currency valuation||r2r|activity||FW-Bewertung; Währungsbewertung
local currency||r2r|object|company code currency; house currency|Hauswährung; ~HW; Landeswährung; Buchungskreiswährung
group currency||r2r|object||Konzernwährung
foreign currency||r2r|object||Fremdwährung; ~FW
document currency||r2r|object|transaction currency|Transaktionswährung
+fiscal year||r2r|object||Abrechnungsjahr
+posting period||r2r|object||Buchungsmonat
fiscal year variant||r2r|object||Geschäftsjahresvariante
period closing||r2r|activity|monthly close; period-end close|Monatsultimo
+year-end closing||r2r|activity||Jahresabschlussarbeiten; Jahresendabschluss
closing activity||r2r|object|closing task|Abschlussarbeit; Abschlussarbeiten; Abschlussaktivität
closing checklist||r2r|document|closing schedule; closing cockpit|Abschlussplan; Abschlusscheckliste
account reconciliation||r2r|activity|reconciliation|Kontenabgleich
annual financial statements|=|r2r|document|annual accounts|
+profit and loss statement||r2r|document||Erfolgsrechnung
cash flow statement||r2r|document||Kapitalflussrechnung; Cashflow-Rechnung
notes to the financial statements|=|r2r|document|disclosures|Anhangangaben
management report||r2r|document|directors' report|Lagebericht
+trial balance||r2r|document||SuSa; Rohbilanz
consolidated financial statements|=|r2r|document|group accounts|
+group reporting||r2r|activity||Konzernkonsolidierung
intercompany elimination||r2r|activity|elimination of internal transactions|Intercompany-Eliminierung; Schuldenkonsolidierung
+intercompany reconciliation||r2r|activity||IC-Abstimmung
consolidation unit||r2r|object|subsidiary in the group accounts|Konsolidierungseinheit
parent company||r2r|object||Muttergesellschaft; Konzernmutter; Mutterunternehmen
subsidiary||r2r|object|affiliate|Tochtergesellschaft; Tochter; Tochterunternehmen
group of companies|groups of companies|r2r|object|corporate group|Unternehmensgruppe
+trading partner||r2r|role||PartnerGes
equity|=|r2r|measure|shareholders' equity|Eigenkapital; ~EK
debt capital|=|r2r|measure|borrowed capital|Fremdkapital; ~FK
share capital|=|r2r|measure|subscribed capital; capital stock|Stammkapital; Grundkapital
retained earnings|=|r2r|measure|profit carried forward|Gewinnvortrag; Gewinnrücklage
net income|=|r2r|measure|profit for the year; net profit|Jahresüberschuss; Nettogewinn; Reingewinn
net loss||r2r|measure|loss for the year|Jahresfehlbetrag
operating result||r2r|measure|EBIT; operating profit|Betriebsergebnis; EBIT
expense||r2r|measure|expenditure charged to profit|
income|=|r2r|measure||Erträge
current assets|=|r2r|measure||Umlaufvermögen; ~UV
working capital|=|r2r|measure|net working capital|Nettoumlaufvermögen
liquidity|=|r2r|measure|solvency|~Liquidität; ~Zahlungsfähigkeit
accounting standard||r2r|object|accounting principle; GAAP|Rechnungslegungsvorschrift; Rechnungslegungsstandard
audit||r2r|activity|financial audit|~Wirtschaftsprüfung; ~Abschlussprüfung
auditor||r2r|role|external auditor; certified public accountant|Wirtschaftsprüfer; Abschlussprüfer; ~WP
internal audit||r2r|activity|internal auditing|Innenrevision
internal control||r2r|object|control; ICS|~IKS
+accountant||r2r|role||Finanzbuchhalter; Bilanzbuchhalter
controller||r2r|role|management accountant|Controllerin
+retention period||r2r|object||Archivierungsfrist; Aufbewahrungspflicht
+petty cash||r2r|object||Portokasse; Barkasse
+bank account||r2r|object||Girokonto
+bank statement||r2r|document||Bankkontoauszug; ELKO; KtoAuszug; CAMT
+incoming payment||r2r|activity||Eingangszahlung; ~ZE
+bank reconciliation||r2r|activity||Bankkontenabstimmung
cash application|=|r2r|activity|payment allocation|Zahlungszuordnung; Zahlungseingangsverarbeitung
+payment on account||r2r|activity||Akontobuchung
lockbox||r2r|object||Lockbox
+check||r2r|object||~Verrechnungsscheck
bill of exchange|bills of exchange|r2r|object||Tratte
+bank transfer||r2r|object||Banküberweisung; SEPA-Überweisung
+direct debit||r2r|object||SEPA-Lastschrift; Lastschriftverfahren
return debit note||r2r|document|payment return|Bankrückläufer; Rücklastschriften
+payment order||r2r|document||Zahlungsanweisung
+payment file||r2r|object||~DTA; Zahlungsträgerdatei; DTAUS
assignment number||r2r|object|assignment field|Zuordnungsnummer
payment reference||r2r|object|remittance information; reference number|Verwendungszweck; Zahlungsreferenz; Referenznummer
special ledger indicator||r2r|status|special G/L indicator|Sonderhauptbuchkennzeichen; SHB-Kennzeichen
material ledger||r2r|object||Materialledger; ~ML
+stock value||r2r|measure||Lagerwert; Vorratswert
inventory valuation|=|r2r|activity|stock valuation|Bestandsbewertung; Vorratsbewertung; Materialbewertung; Niederstwert
valuation class||r2r|object||Bewertungsklasse; BKlas
valuation area||r2r|object||Bewertungskreis
accounting key||r2r|object|posting key|Buchungsschlüssel; BuSchl
+production order||pp|document||FAUF; Betriebsauftrag; PP-Auftrag
+process order||pp|document||PI-Auftrag
+planned order||pp|document||PlAuf
production planning|=|pp|activity|manufacturing planning; PP|Produktionsplanung; Fertigungsplanung; ~PPS
MRP run||pp|activity||MRP-Lauf; Dispo-Lauf
MRP type||pp|object|planning method|Dispositionsmerkmal; Dispomerkmal
MRP area||pp|object||Dispositionsbereich; Dispobereich
MRP list||pp|document|stock/requirements list|Dispositionsliste; Dispoliste
+planning horizon||pp|object||Planungszeitraum
requirement quantity||pp|measure|demand; required quantity|Bedarfe
gross requirement||pp|measure|gross demand|Bruttobedarf
net requirement||pp|measure|net demand|Nettobedarf
independent requirement||pp|object|PIR|
demand planning|=|pp|activity|demand forecast planning|Nachfrageplanung
forecast||pp|document|prediction|Vorhersage
sales and operations planning|=|pp|activity|S&OP|
master production schedule||pp|document|MPS|Leitteileplanung; Produktionsprogramm; Produktionsplan; ~MPS
make-to-stock production|=|pp|activity|MTS|Lagerfertigung; Vorratsfertigung; Make-to-Stock
make-to-order production|=|pp|activity|MTO; build to order|Kundeneinzelfertigung; Auftragsfertigung; Einzelfertigung; Make-to-Order
engineer-to-order production|=|pp|activity|ETO|Projektfertigung; Engineer-to-Order
assemble-to-order production|=|pp|activity|ATO|Assemble-to-Order
repetitive manufacturing|=|pp|activity|flow production|Serienfertigung; Fließfertigung
discrete manufacturing|=|pp|activity||Stückfertigung
process manufacturing|=|pp|activity|batch manufacturing|Prozessfertigung; Chargenfertigung
+kanban||pp|object||Kanban-Verfahren
kanban card||pp|object|kanban label|
supply area||pp|object|production supply area; production staging area|Produktionsversorgungsbereich; ~PVB
+bill of material||pp|object||Stücklisten; Stüli; Materialstückliste
bill of material item||pp|object|BOM item; component line|Stücklistenposition; STL-Position
+component||pp|object||Bauteil; Einzelteil; Einsatzstoff
assembly||pp|object|subassembly; assembly group|Baugruppe; ~BG; Unterbaugruppe
phantom assembly||pp|object||Dummy-Baugruppe; Phantombaugruppe
spare parts list||pp|object|service parts list|Ersatzteilstückliste; Ersatzteilliste
+routing||pp|object||~APL; Normalarbeitsplan
master recipe||pp|object|recipe|Planungsrezept; Rezeptur
formula||pp|object|mixing formula|~Rezepturformel
+operation||pp|object||~AVO; ~AG; Arbeitsschritt
+work center||pp|object||Arbeitsplätze
production line||pp|object|assembly line; manufacturing line|Fertigungslinie; Produktionslinie; Montagelinie
+machine||pp|object||Produktionsanlage
production version||pp|object||Fertigungsversion
production tool||pp|object|production resource/tool; PRT; tool|Fertigungshilfsmittel; ~FHM; Werkzeug; Vorrichtung
+setup time||pp|measure||Umrüstzeit; Rüsten
+processing time||pp|measure||Durchführungszeit; Maschinenzeit
machine hour||pp|measure|machine time|Maschinenstunde; MaschStd
labor hour||pp|measure|labour hour; man-hour|Personalstunde; Lohnstunde; Mannstunde; Arbeitsstunde
queue time||pp|measure|waiting time|Liegezeit; Übergangszeit
production lead time||pp|measure|throughput time; in-house production time|~DLZ; Eigenfertigungszeit; ~EFZ
cycle time||pp|measure|takt time|Taktzeit; Zykluszeit
standard time||pp|measure|target time|Richtzeit
+capacity||pp|measure||Kapazitätsangebot
capacity requirement||pp|measure|capacity load|Kapazitätsbedarf; Kapazitätsbelastung
+capacity utilization||pp|measure||Auslastungsgrad
capacity planning|=|pp|activity|capacity requirements planning; CRP|Kapazitätsplanung; Kapazitätsabgleich; Kapazitätsterminierung
production scheduling|=|pp|activity|detailed scheduling; sequencing|Feinplanung; Fertigungssteuerung; Maschinenbelegung; Reihenfolgeplanung
backward scheduling|=|pp|activity||Rückwärtsterminierung
forward scheduling|=|pp|activity||Vorwärtsterminierung
basic start date||pp|status|planned start date|Eckstarttermin; Starttermin
basic finish date||pp|status|planned finish date|Eckendtermin; Endtermin
order release||pp|activity|release of a production order|Fertigungsauftragsfreigabe
shop floor papers|=|pp|document|job papers; order papers; job traveler|Auftragspapiere; Fertigungspapiere; Laufzettel
+production confirmation||pp|activity||~RM; Lohnrückmeldung
partial confirmation||pp|status|partial completion|Teilrückmeldung
final confirmation||pp|status|final completion|Endrückmeldung
+backflush||pp|object||Rückwärtsentnahme
material withdrawal||pp|document|goods issue for production|
material staging|=|pp|activity|line feeding|Bereitstellung; Produktionsversorgung
+yield||pp|measure||Ausbringung
+scrap||pp|measure||~Verschnitt; ~Abfallmenge
scrap reason||pp|status|reason for variance|Abweichungsursache
+scrap rate||pp|measure||Fehlerquote
+rework||pp|object||Nachbearbeitung
co-product||pp|object|joint product|
+finished product||pp|object||Fertigteil
+semi-finished product||pp|object||Halberzeugnis; Zwischenprodukt
operating supplies|=|pp|object|factory supplies; auxiliary material|Betriebsstoffe; Hilfsstoffe; ~RHB
trading goods|=|pp|object|resale goods|Handelswaren
+batch||pp|object||~Produktionslos
batch number||pp|object|lot number|Chargennummer; ChargNr; Losnummer
batch determination|=|pp|activity|batch selection; lot selection|Chargenfindung; Chargenselektion
batch split||pp|activity|lot split|Chargensplit
batch traceability|=|pp|activity|where-used list for batches; lot tracing|Chargenverwendungsnachweis; Chargenverfolgung
batch record||pp|document|electronic batch record; EBR|Chargenprotokoll; Herstellprotokoll; Chargendokumentation
shelf life expiration date||pp|status|expiry date; SLED|Haltbarkeitsdatum
+shelf life||pp|measure||Mindestrestlaufzeit; Resthaltbarkeit; MRLZ
+serial number||pp|object||Fabriknummer
+lot size||pp|object||Losgrößenverfahren
+reorder point||pp|measure||Bestellbestand
maximum stock level||pp|measure|stock ceiling|Höchstbestand; Maximalbestand
+range of coverage||pp|measure||Eindeckung; Eindeckzeit
material shortage||pp|status|stockout|Materialengpass; Materialmangel
missing parts list||pp|document|shortage list|Fehlteilliste; Fehlteilübersicht
+exception message||pp|object||Dispositionsausnahme
production order status||pp|status||Auftragsstatus; Fertigungsauftragsstatus
technically completed order||pp|status|technical completion; TECO|TABG
planning strategy||pp|status|strategy group|Planungsstrategie; Strategiegruppe
collective order||pp|object|order network|Auftragsnetz
+production supervisor||pp|role||Fertigungssteuerer; Schichtleiter; Werkmeister
machine operator||pp|role|operator|Maschinenbediener; Anlagenbediener; Maschinenführer; Werker
+shift schedule||pp|object||~Schichtprogramm
+factory calendar||pp|object||Betriebskalender; Arbeitstagekalender
downtime|=|pp|status|standstill|
overall equipment effectiveness|=|pp|measure|OEE|Gesamtanlageneffektivität; ~GAE
+engineering change||pp|object||Änderungsauftrag; Änderungsstammsatz; Konstruktionsänderung
revision level||pp|object|revision; version of a part|Revisionsstand; Änderungsstand; Änderungsindex
technical drawing||pp|document|engineering drawing|Konstruktionszeichnung; ZngNr
prototype||pp|object|sample part|Prototyp; Musterteil; Nullserie
assembly work|=|pp|activity|mounting|Montage; Zusammenbau; Endmontage
production completion|=|pp|activity|goods receipt from production|Fertigmeldung
target quantity||pp|measure|planned quantity|
actual quantity||pp|measure||
make-or-buy decision||pp|object||Make-or-Buy; Eigenfertigungsentscheidung
in-house production|=|pp|activity|own manufacture|Eigenfertigung; Eigenproduktion
setup||pp|activity|machine setup; changeover|Einrichten; Umrüsten
production campaign||pp|object|run of similar products|Produktionskampagne; Fertigungskampagne
weighing and dispensing|=|pp|object||Einwaage; Verwiegung; Wägung
mold||pp|object|mould; die|Gießform; Gussform; Spritzgießform; Matrize
plant||wm|object|site; production site|Produktionsstandort
+storage location||wm|object||LOrt; Lagerorte
warehouse||wm|object|depot|Lagerhaus; Lagernummer; Lagerkomplex
+storage bin||wm|object||LgPla; Regalplatz
+storage type||wm|object||LgTyp
storage section||wm|object|picking area|Lagerbereich; Kommissionierbereich
high-rack warehouse||wm|object|high-bay warehouse|Hochregallager; ~HRL
cold storage|=|wm|object|refrigerated warehouse|Kühllager; Tiefkühllager; TK-Lager
external warehouse||wm|object|third-party warehouse; 3PL warehouse|Außenlager
+distribution center||wm|object||Distributionszentrum; ~VZ; Auslieferungslager
inventory||wm|object|stock; stock on hand|Lagerbestand; Vorräte; Lagerbestände; Vorratsvermögen
stock quantity||wm|measure|quantity on hand|
unrestricted-use stock|=|wm|status|free stock|Freibestand
+quality inspection stock||wm|status||QM-Bestand
+stock in transit||wm|status||Umlagerungsbestand; Transportbestand
reserved stock|=|wm|status||
special stock|=|wm|status||Sonderbestandskennzeichen
+slow-moving stock||wm|status||Obsoleszenz
negative stock|=|wm|status||Negativbestand
movement type||wm|object|stock movement type|Bewegungsart
+material document||wm|document||Warenbewegungsbeleg
+goods issue||wm|activity||~WA; WA-Buchung; Warenausgänge
goods issue slip||wm|document|material withdrawal slip|Warenausgangsschein; Materialschein
+stock transfer||wm|activity||Lagerumbuchung
initial stock entry||wm|activity|opening stock entry|Anfangsbestandsaufnahme
scrapping|=|wm|activity|disposal of stock|~Verschrottung; ~Warenvernichtung
putaway strategy||wm|object|storage strategy|Einlagerungsstrategie; Einlagerungsregel
stock removal strategy||wm|object|picking strategy|Auslagerungsstrategie; Entnahmestrategie
+picking||wm|activity||Picken
pick list||wm|document||Kommissionierschein
picker||wm|role|order picker|
picked quantity||wm|measure||Pickmenge; Kommissioniermenge
picking status||wm|status||Kommissionierstatus; Pickstatus
+delivery wave||wm|object||Pickwelle
two-step picking|=|wm|activity|batch picking|
packer||wm|role|packing clerk|Verpacker
packing list||wm|document||Packliste; Packzettel
+packaging material||wm|object||Packmaterial; Packstoff
+returnable packaging||wm|object||Mehrwegtransportverpackung; ~MTV
SSCC||wm|object|serial shipping container code; NVE|~NVE
+pallet||wm|object||EPAL
container||wm|object|shipping container|~Seecontainer; ~Ladungsträger; ~KLT; ~GLT
+carton||wm|object||Kartonage; Umkarton
parcel||wm|object|package|Päckchen
shipping label||wm|object|transport label|Versandlabel; Paketaufkleber; Transportetikett; Paketschein
label||wm|object|sticker|Aufkleber
barcode||wm|object||Strichcode; EAN-Code
barcode scanner||wm|object|handheld scanner; mobile data terminal|Handscanner; ~MDE; MDE-Gerät; Barcodescanner
scanning|=|wm|activity||Scannen; Abscannen; Einscannen
physical inventory count||wm|activity||Inventurdurchführung; Stichtagsinventur
physical inventory document||wm|document|count sheet; inventory count list|Inventurliste; Zählbeleg
+cycle counting||wm|activity||Stichprobeninventur
recount||wm|activity|second count|Nachzählung; Nachzählen
+inventory difference||wm|measure||Lagerdifferenz
inventory adjustment||wm|activity|stock correction|Bestandskorrektur; Inventurausbuchung; Bestandsanpassung
inventory freeze||wm|status||Inventursperre; Bestandssperre
inventory turnover|=|wm|measure|stock turn|Lagerumschlag; Umschlagshäufigkeit; Lagerumschlagshäufigkeit; ~LUG
warehouse order||wm|object||
+transfer requirement||wm|object||~TB; Lageranforderung; Umlagerungsanforderung
+replenishment||wm|object||~Wiederauffüllung; ~Auffüllung
cross-docking|=|wm|activity||Durchschleusung
staging area||wm|object|goods issue zone; shipping area|Bereitstellzone; Bereitstellungszone; WA-Zone; Versandzone; Warenausgangszone
receiving area||wm|object|goods receipt zone|WE-Zone; Wareneingangszone; Warenannahmebereich
+loading point||wm|object||Ladetor
forklift||wm|object|fork-lift truck; industrial truck|Gabelstapler; Stapler; Flurförderzeug; Hubwagen
warehouse clerk||wm|role|warehouse operative|Fachlagerist; Lagerarbeiter
warehouse manager||wm|role|warehouse supervisor|Lagerleiter; Lagerverwalter; Lagermeister
warehouse management|=|wm|activity|WM; EWM; stock management|Lagerverwaltung; Lagerwirtschaft; ~WM; ~EWM; ~LVS; Lagerverwaltungssystem
inventory management|=|wm|activity|stock control|Bestandsführung; Bestandsmanagement; MM-IM
stock overview||wm|object|stock report|Bestandsliste; Lagerbestandsliste
ABC analysis|ABC analyses|wm|object|ABC classification; ABC indicator|ABC-Analyse; ABC-Kennzeichen; ABC-Klasse
yard||wm|object||~Hof; Betriebshof
value-added service||wm|object|VAS|Mehrwertdienst; ~VAS
kitting|=|wm|object|kit assembly; kit to stock|Set-Bildung; Kit-Bildung; Konfektionierung; Kitting
stock reconciliation|=|wm|activity|inventory reconciliation|Bestandsabgleich; Bestandsvergleich
hazardous goods storage|=|wm|object|hazardous substance store|Gefahrstofflager; Gefahrgutlager
storage costs|=|wm|measure|warehousing costs|Lagerhaltungskosten; Lagergeld
storage capacity||wm|measure|warehouse capacity|Lagerkapazität; Lagerfläche
stock keeping unit||wm|object|SKU|Bestandseinheit; Lagerartikel
+incoming inspection||wm|activity||Wareneingangskontrolle; WE-Kontrolle; Eingangskontrolle
goods issue status||wm|status|goods movement status|Warenausgangsstatus; WA-Status; Warenbewegungsstatus
deconsolidation|=|wm|activity|breaking bulk|Dekonsolidierung; Vereinzelung
inbound delivery||wm|document|incoming delivery; expected delivery|Anlieferungen
+shipment||tm|document||Fuhre
freight order||tm|document|transport order; carrier order; forwarding order|Speditionsauftrag
freight unit||tm|document|transport unit|Transporteinheit
freight booking||tm|document|cargo booking|Frachtbuchung; Laderaumbuchung
+carrier||tm|role||Transportunternehmen; Transportdienstleister; ~TDL
freight forwarder||tm|role|forwarder|Speditionsunternehmen; Transportorganisator
logistics service provider||tm|role|3PL; third-party logistics provider|Logistikdienstleister; ~LDL
parcel carrier||tm|role|courier; courier service|KEP-Dienst; ~KEP; Kurier; Paketdienstleister
driver||tm|role|truck driver|LKW-Fahrer; Kraftfahrer; Berufskraftfahrer
shipper||tm|role|consignor; sender|Versender; Ablader
consignee||tm|role|receiver of goods|
transport planner||tm|role|transportation planner; dispatcher|Transportdisponent; Tourenplaner; Transportplaner
+shipping point||tm|object||~VSt
transportation planning point||tm|object|transport planning office|Transportdispostelle; Transportdispositionsstelle
shipping|=|tm|activity|dispatch; despatch|Versandabwicklung; Expedition
transportation planning|=|tm|activity|load planning; dispatching|Transportplanung; Transportdisposition; Ladungsplanung
route planning|=|tm|activity|tour planning; vehicle routing|Tourenplanung; Routenplanung; Tourenoptimierung
route||tm|object|transport route|Routen; Fahrtroute; Transportweg
+delivery route||tm|object||Liefertour
stop||tm|object|stopover; delivery stop|Haltepunkt; Abladestopp
leg||tm|object|transport leg; stage|Transportabschnitt; Streckenabschnitt
loading date||tm|status||Ladedatum; Ladetermin; Verladetermin
goods issue date||tm|status|planned goods issue date; ship date|WA-Datum; Versanddatum; Versandtermin
delivery date||tm|status|arrival date|Anlieferdatum; ~LT
pickup date||tm|status|collection date|Abholdatum; Abholtermin
delivery window||tm|object|time slot; delivery time slot|Lieferzeitfenster; Anlieferzeitfenster; Rampenzeit
dock appointment scheduling|=|tm|activity|time slot booking|Zeitfensterbuchung; Zeitfenstermanagement; Rampensteuerung
mode of transport|modes of transport|tm|object|transport mode; shipping type|Verkehrsträger; Transportart; Beförderungsart; Versandart; Verkehrszweig
+shipping condition||tm|object||Versandbedingungen
means of transport|=|tm|object|vehicle|Transportmittel; Beförderungsmittel
truck||tm|object|lorry|Lastkraftwagen; Lastwagen
trailer||tm|object|semi-trailer|Auflieger; Sattelauflieger
vehicle resource||tm|object|vehicle fleet; fleet vehicle|Fuhrpark; Fahrzeugressource; Fuhrparkfahrzeug
license plate||tm|object|number plate; vehicle registration number|Kfz-Kennzeichen
full truckload||tm|object|FTL; full load|Komplettladung; ~FTL; Volladung
less-than-truckload shipment||tm|object|LTL; part load; groupage|Teilladung; Stückgut; Sammelgut; ~LTL
bulk cargo|=|tm|object|bulk goods; loose cargo|Schüttgut; Massengut
load consolidation|=|tm|activity|freight consolidation|Ladungskonsolidierung; Sammelladung; Sendungsbündelung
bill of lading|bills of lading|tm|document|BOL; B/L|Konnossement; Seefrachtbrief; Ladeschein
consignment note||tm|document|CMR note|CMR-Frachtbrief; ~CMR
air waybill||tm|document|AWB|Luftfrachtbrief; ~AWB
shipping documents|=|tm|document|transport documents; shipping papers|Versandpapiere; Transportpapiere; Versanddokumente; Begleitpapiere
loading list||tm|document|manifest; load list|Ladeliste; Bordero; Ladungsliste; Verladeliste
+freight costs||tm|measure||Frachten
freight rate||tm|measure|transport tariff; rate table|Frachtsatz; Frachttarif; Frachtrate
freight invoice||tm|document|carrier invoice|Spediteurrechnung
freight settlement||tm|activity|shipment cost settlement|Frachtkostenabrechnung; Frachtgutschrift
freight cost document||tm|document|shipment cost document|
freight agreement||tm|document|transport contract; freight contract|Frachtvertrag; Frachtvereinbarung; Transportvertrag
freight tender||tm|document|carrier tendering; spot tender|Frachtausschreibung; Transportausschreibung; Transportvergabe
toll||tm|measure|road charge|Maut; Mautkosten; Mautgebühr; Lkw-Maut
fuel surcharge||tm|measure|diesel surcharge|Dieselzuschlag; Treibstoffzuschlag; Dieselfloater
demurrage|=|tm|measure|detention charge; waiting charge|Standgeld; Liegegeld; Demurrage
gross weight||tm|measure||Bruttogewicht
net weight||tm|measure||Nettogewicht
tare weight||tm|measure|tare|Tara; Leergewicht; Eigengewicht
shipping volume||tm|measure|cargo volume|Ladevolumen
loading meter||tm|measure|loading metre|Lademeter; ~LDM
chargeable weight||tm|measure|dimensional weight; volumetric weight|Volumengewicht
payload||tm|measure|maximum load|Nutzlast; Zuladung
transportation zone||tm|object|shipping zone|Transportzone; Tarifzone; Lieferzone
port of loading|ports of loading|tm|object|loading port|Verladehafen; Ladehafen
port of discharge|ports of discharge|tm|object|port of destination|Löschhafen; Entladehafen; Zielhafen
airport of departure|airports of departure|tm|object||Abflughafen; Abgangsflughafen
point of departure|points of departure|tm|object|place of dispatch|Abgangsort; Versandort; Startort
destination||tm|object|place of delivery|Bestimmungsort; Zielort; Lieferort
unloading point||tm|object|offload point|Abladestelle; Entladestelle
shipment tracking|=|tm|activity|track and trace; tracking|Sendungsverfolgung; Transportverfolgung
+tracking number||tm|object||Paketnummer; Sendungsverfolgungsnummer
transport status||tm|status|shipment status|Transportstatus; Sendungsstatus
estimated time of arrival|estimated times of arrival|tm|status|ETA|Ankunftszeit
estimated time of departure|estimated times of departure|tm|status|ETD|Abfahrtszeit
transport damage report||tm|document|damage claim report|Transportschaden; Transportschadenmeldung
transport insurance|=|tm|object|cargo insurance|Transportversicherung; Warentransportversicherung
dangerous goods declaration||tm|document|dangerous goods note|Gefahrguterklärung; Gefahrgutdokument; Beförderungspapier
UN number||tm|object|UN dangerous goods number|UN-Nummer; Stoffnummer
dangerous goods officer||tm|role|dangerous goods safety adviser|Gefahrgutbeauftragter; Gefahrgutbeauftragte
air freight|=|tm|object|air cargo|Luftfracht
sea freight|=|tm|object|ocean freight|Seefracht
road freight|=|tm|object||Landverkehr; Straßengüterverkehr; Straßentransport
rail freight|=|tm|object||Bahnfracht; Schienengüterverkehr; Bahntransport
intermodal transport|=|tm|object|combined transport; multimodal transport|~KV
customer pickup||tm|object|collection by customer; self-collection|Selbstabholung; Abholung; Selbstabholer
express shipment||tm|object|overnight delivery|Expresslieferung; Expressversand; Eilsendung; Overnight
return load||tm|object|backhaul|Rückladung; Rückfracht
empty run||tm|object|deadhead trip|Leerfahrt; Leerkilometer
delivery instruction||tm|document|shipping instruction|Lieferanweisung; Versandanweisung; Versandinstruktion
weighbridge||tm|object|truck scale|Fahrzeugwaage; LKW-Waage; Brückenwaage
weigh ticket||tm|document|weighing slip; weighing note|Wiegeschein; Wiegebeleg; Wiegekarte
load securing|=|tm|activity|cargo securing|Ladungssicherung
seal number||tm|status|container seal|Plombennummer; Plombe; Siegelnummer
+employee||hr|role||Mitarbeiterin; ~MA; Angestellter
employer||hr|role||Arbeitgeber; ~AG
manager||hr|role|superior|
+applicant||hr|role||Bewerberin
apprentice||hr|role|trainee|Azubi; Lehrling; Auszubildende
freelancer||hr|role|contractor; external worker|Freiberufler
+works council||hr|role||~BR; Personalrat
human resources officer||hr|role|HR officer; HR clerk; HR administrator|Personalsachbearbeiter; Personalreferent; Personaler; HR-Sachbearbeiter
payroll administrator||hr|role|payroll clerk|Lohnbuchhalter; Gehaltsbuchhalter; Entgeltabrechner; Abrechnungssachbearbeiter
+personnel number||hr|object||Mitarbeiternummer
personnel file||hr|object|employee file; personnel record|Personalakte
personnel master data|=|hr|object|HR master data; employee master data|Personalstamm; Mitarbeiterstamm
personnel area||hr|object||Personalbereich; PersBer
personnel subarea||hr|object||Personalteilbereich
employee group||hr|object||MAGruppe
employee subgroup||hr|object||Mitarbeiterkreis; MAKreis
+organizational unit||hr|object||~OE
organizational chart||hr|object|org chart; organisation chart|Organigramm; Organisationsplan
organizational structure||hr|object|organisational structure; reporting structure|Organisationsstruktur; Aufbauorganisation
position||hr|object|post|
job||hr|object|occupation; job profile|Berufsbild
recruitment|=|hr|activity|recruiting; hiring process|Personalbeschaffung; Personalgewinnung; Bewerbermanagement
job requisition||hr|document|hiring request|Stellenanforderung; Personalanforderung; Einstellungsantrag
job posting||hr|document|job advertisement; vacancy notice|Stellenanzeige; Stellenangebot
job application||hr|document|application|Bewerbung; Bewerbungsunterlagen
job interview||hr|activity||Vorstellungsgespräch; Bewerbungsgespräch
+new hire||hr|activity||Neueinstellung; Personaleinstellung
+new hire||hr|activity||Einarbeitung; Mitarbeitereinführung
offboarding|=|hr|activity|exit process|Offboarding; Austrittsprozess
personnel action||hr|activity|HR action; personnel change|Personalmaßnahme; Personalmaßnahmen
employee transfer||hr|activity|internal transfer; job change|Versetzung; Stellenwechsel
employee promotion||hr|activity|career advancement|Beförderung; Aufstieg
termination of employment|terminations of employment|hr|activity|leaving; separation|
retirement|=|hr|object|pension entry|Ruhestand; Renteneintritt; Pensionierung; Verrentung
employment contract||hr|document|contract of employment; work contract|Arbeitsvertrag; Anstellungsvertrag; Dienstvertrag
fixed-term employment|=|hr|object|temporary contract|Befristung
part-time work|=|hr|object||Teilzeit; Teilzeitarbeit
short-time work|=|hr|object||Kurzarbeit; ~KUG; Kurzarbeitergeld
collective agreement||hr|object|collective bargaining agreement; union agreement|Tarifvertrag; Kollektivvertrag; Manteltarifvertrag
works agreement||hr|object|company agreement|Betriebsvereinbarung; ~BV
+pay scale group||hr|object||Lohngruppe; Gehaltsgruppe; Gehaltsband
+payroll||hr|activity||Abrechnungslauf
payroll area||hr|object|payroll group|Abrechnungskreis
payroll period||hr|object|pay period|Lohnabrechnungszeitraum; Entgeltabrechnungsperiode; Abrechnungsmonat
+payslip||hr|document||Verdienstabrechnung
+wage type||hr|object||~LoA
gross pay|=|hr|measure|gross salary; gross wage|Bruttolohn; Bruttogehalt; Bruttoentgelt
net pay|=|hr|measure|net salary; take-home pay|Nettolohn; Nettogehalt; Nettoentgelt; Auszahlungsbetrag
salary||hr|measure||Gehälter; Monatsgehalt
wage||hr|measure||Löhne; Arbeitslohn
+base salary||hr|measure||Grundlohn
hourly wage||hr|measure|hourly rate of pay|Stundenlohn
minimum wage||hr|measure||
piece rate||hr|measure|piecework pay|Akkordlohn; Akkord; Stücklohn
+bonus payment||hr|measure||Leistungsprämie; ~Tantieme; Erfolgsprämie
shift allowance||hr|measure||
pay supplement||hr|measure||Lohnzuschlag; Erschwerniszulage
holiday pay|=|hr|measure|vacation bonus|
Christmas bonus||hr|measure|thirteenth month pay|Sonderzahlung; Jahressonderzahlung
severance pay|=|hr|measure|redundancy payment|Abfindung
benefit in kind|benefits in kind|hr|measure|fringe benefit; non-cash benefit|Sachbezug
payroll deduction||hr|measure|salary deduction|Lohnabzug; Entgeltabzug
+wage garnishment||hr|object||Gehaltspfändung
social security contribution||hr|measure||SV-Beitrag; Sozialabgaben; SV-Beiträge
health insurance fund||hr|object|health insurer|Krankenkasse; Krankenversicherung; ~KK; Einzugsstelle
pension insurance|=|hr|object|statutory pension scheme|Rentenversicherung; ~RV
+company pension||hr|object||~bAV
unemployment insurance|=|hr|object||Arbeitslosenversicherung
social insurance number||hr|object|social security number|Sozialversicherungsnummer; SV-Nummer; Versicherungsnummer; Rentenversicherungsnummer
time recording|=|hr|activity|time tracking; time and attendance; clocking|Zeiterfassung; Arbeitszeiterfassung; Zeitwirtschaft; Stempeln
time clock||hr|object|time terminal|Stechuhr; Zeiterfassungsterminal; Stempeluhr
+time sheet||hr|document||CATS; Stundennachweis
time evaluation||hr|activity||Zeitabrechnung
+time account||hr|object||Arbeitszeitkonto
work schedule||hr|object|working time model; roster|Arbeitszeitplan; Arbeitszeitmodell; Dienstplan
flexible working time|=|hr|object|flextime; flexitime|
break||hr|object|rest break|Arbeitspause
absence||hr|object|time off; absence record|Abwesenheiten; Fehlzeit; Fehlzeiten
attendance||hr|object|presence|Anwesenheiten
+sick leave||hr|status||~AU
sick note||hr|document|medical certificate|Arbeitsunfähigkeitsbescheinigung; Krankenschein; ~eAU; AU-Bescheinigung
annual leave|=|hr|object|vacation; holiday|Erholungsurlaub
+leave request||hr|document||Abwesenheitsantrag; Urlaubsschein
+leave entitlement||hr|measure||Abwesenheitskontingent
+parental leave||hr|object||Mutterschaftsurlaub
continued pay|=|hr|measure||
+qualification||hr|object||Fähigkeit; Kompetenz
training|=|hr|object|further education|Fortbildung; Personalentwicklung
apprenticeship||hr|object|vocational training|Berufsausbildung; ~Lehre
performance review||hr|document|appraisal; performance appraisal|Mitarbeiterbeurteilung; Leistungsbeurteilung; Mitarbeitergespräch; Jahresgespräch
target agreement||hr|document|goal agreement; objectives|Zielvereinbarung; Mitarbeiterziele
reference letter||hr|document|employer's reference; work certificate|Arbeitszeugnis; Zwischenzeugnis
succession planning|=|hr|activity||Nachfolgeplanung
headcount|=|hr|measure|number of employees; workforce size|Mitarbeiterzahl; Personalbestand; Kopfzahl; Belegschaftsstärke
full-time equivalent||hr|measure|FTE|Vollzeitäquivalent; VZÄ; ~FTE; Vollzeitkraft
personnel costs|=|hr|measure|staff costs; labor costs|Personalaufwand; Lohnkosten
staff turnover|=|hr|measure|employee turnover; attrition|Fluktuation; Personalfluktuation; Fluktuationsrate
personnel planning|=|hr|activity|workforce planning|Personalplanung; Personaleinsatzplanung; ~PEP
employee self-service|=|hr|object|ESS|Mitarbeiter-Self-Service; ~ESS; Mitarbeiterportal
manager self-service|=|hr|object|MSS|Manager-Self-Service; ~MSS; Führungskräfteportal
business trip request||hr|document|travel request|Dienstreiseantrag; Reiseantrag
+daily allowance||hr|measure||Reisekostenpauschale; Diäten
+mileage allowance||hr|measure||Wegstreckenentschädigung
travel approval||hr|activity|trip approval|Dienstreisegenehmigung
occupational accident||hr|object|work accident; accident at work|Arbeitsunfall; Betriebsunfall
occupational safety|=|hr|object|health and safety at work; workplace safety|Arbeitssicherheit; Arbeitsschutz; Arbeitsschutzmaßnahme
workplace risk assessment||hr|document|workplace hazard assessment|Gefährdungsbeurteilung
personal protective equipment|=|hr|object|PPE|~PSA
dependent||hr|role|family member|Angehöriger; Familienangehöriger
marital status||hr|object||
entry date||hr|status|hire date; start of employment|Eintrittsdatum; Eintrittstermin
garnishment order||hr|object|attachment order|Pfändungsbeschluss
+maintenance order||pm|document||PM-Auftrag
+maintenance notification||pm|document||Störmeldungen; PM-Meldung
equipment|=|pm|object|machine record|
+functional location||pm|object||TechPlatz
+technical object||pm|object||IH-Objekt
+maintenance plan||pm|object||WaPlan
maintenance task list||pm|object|work instructions; maintenance checklist|Instandhaltungsarbeitsplan; IH-Anleitung; Wartungsanleitung
maintenance strategy||pm|object|service interval package|Wartungsstrategie; Instandhaltungsstrategie
maintenance interval||pm|status|service interval; maintenance cycle|Wartungsintervall; Wartungszyklus; Wartungsrhythmus
maintenance due date||pm|status|next service date|Wartungstermin; Wartungsfälligkeit
preventive maintenance|=|pm|activity|planned maintenance|
corrective maintenance|=|pm|activity|unplanned maintenance; repair work|Entstörung
predictive maintenance|=|pm|activity|condition-based maintenance|
inspection round||pm|activity|patrol; maintenance round|Inspektionsrunde; Rundgang; Kontrollgang
maintenance|=|pm|activity|plant maintenance; servicing; upkeep|~IH; ~PM
+malfunction||pm|status||Maschinenausfall; Betriebsstörung
mean time between failures|=|pm|measure|MTBF|MTBF
mean time to repair|=|pm|measure|MTTR|MTTR
equipment availability|=|pm|status|machine availability; uptime|Anlagenverfügbarkeit
counter||pm|object|meter on equipment; operating hours counter|Betriebsstundenzähler
measurement document||pm|document|meter reading record|Messbeleg
+spare part||pm|object||E-Teil
wear part||pm|object|consumable part|Verschleißteil
maintenance technician||pm|role|mechanic; fitter; service engineer in plant|Instandhalter; Betriebsschlosser; Betriebselektriker; Mechaniker
maintenance planner||pm|role|maintenance scheduler|Instandhaltungsplaner; Arbeitsvorbereiter; IH-Planer
maintenance planning plant||pm|object|planning plant|Instandhaltungsplanungswerk; IH-Planungswerk; Planungswerk
planner group||pm|object||Planergruppe; IH-Planergruppe
damage code||pm|object|fault code; object damage|Schadenscode; Schadensbild; Fehlercode
cause of damage|causes of damage|pm|object|failure cause|Schadensursache; Ausfallursache
notification status||pm|status||Meldungsstatus
priority||pm|status|urgency|~Dringlichkeit
shutdown||pm|activity|turnaround; plant shutdown; outage|Anlagenstillstand; Turnaround
permit to work|permits to work|pm|document||Arbeitserlaubnis; Arbeitsfreigabe; Arbeitsfreigabeschein
lockout||pm|activity|lockout-tagout; isolation of equipment|Freischaltung; Freischalten
+calibration||pm|activity||~Kalibrieren
refurbishment||pm|object|overhaul; reconditioning|Aufarbeitung; Überholung; Generalüberholung
lubrication|=|pm|object|greasing|Schmierung; Abschmieren; Schmierplan
maintenance costs|=|pm|measure|repair costs|Reparaturkosten
safety inspection||pm|document|statutory inspection; periodic safety inspection|Sicherheitsprüfung; TÜV-Prüfung; UVV-Prüfung; DGUV-Prüfung
manufacturer||pm|object|maker; producer|
year of construction|years of construction|pm|object|year of manufacture|Baujahr
equipment hierarchy||pm|object|asset structure|Anlagenstruktur; Equipmenthierarchie
dismantling|=|pm|activity|removal of equipment|Demontage
commissioning|=|pm|activity|start-up; putting into operation|Inbetriebnahme; ~IBN
decommissioned equipment|=|pm|status|equipment out of service|Stilllegung; Außerbetriebnahme
+service order||cs|document||Dienstleistungsauftrag
+service call||cs|document||Servicemeldung; Kundendienstmeldung; Servicefall
+service contract||cs|document||Dienstleistungsvertrag
service level agreement||cs|document|SLA|Service-Level-Agreement; Servicegradvereinbarung; Dienstgütevereinbarung
resolution time||cs|measure|repair time|Lösungszeit; Behebungszeit
service technician||cs|role|field service engineer; service engineer|Außendiensttechniker
service agent||cs|role|call center agent; support agent|Servicemitarbeiter; Callcenter-Mitarbeiter; Kundenservice-Mitarbeiter
+field service||cs|object||Kundenservice
call center||cs|object|contact center; customer interaction center|Callcenter; Servicecenter; Hotline
+field service||cs|activity||Vor-Ort-Service
service visit||cs|activity|technician visit|Technikereinsatz; Vor-Ort-Einsatz
service dispatching|=|cs|activity|resource planning for technicians|Einsatzplanung; Technikerdisposition; Einsatzsteuerung
installed base||cs|object|install base; installation at the customer|IBase
service report||cs|document|work report|Servicebericht; Arbeitsbericht; Einsatzbericht; Montagebericht; Servicerückmeldung
repair quotation||cs|document|cost estimate for repair|Reparaturangebot; Kostenvoranschlag; ~KVA
in-house repair||cs|document|depot repair; workshop repair|Inhouse-Reparatur; Werkstattreparatur; Einsendereparatur
loaner||cs|object|loan device; replacement unit|Leihgerät; Ersatzgerät; Leihstellung
+warranty claim||cs|document||Garantieanspruch
warranty period||cs|object|guarantee period|Garantiezeit; Garantiefrist; Gewährleistungsfrist; Garantiedauer
goodwill repair||cs|status|goodwill gesture|Kulanzleistung; Kulanzreparatur
knowledge article||cs|object|solution article; FAQ entry|Lösungsartikel; Wissensartikel; Wissensdatenbank
+escalation||cs|activity||Eskalationsstufe
+subscription||cs|object||Subskription; Dauerschuldvertrag; Abo-Vertrag
contract renewal||cs|activity|extension of a contract|Vertragsverlängerung; Verlängerungsangebot
customer satisfaction|=|cs|measure|satisfaction score; CSAT|Kundenzufriedenheit
service product||cs|object|service offering|Dienstleistungsprodukt; Serviceprodukt
travel time||cs|object|driving time of technician|Fahrzeit; Anfahrt; Anfahrtszeit
flat rate||cs|measure|fixed fee; lump sum|Pauschale; Pauschalpreis; Festpreis; Pauschalbetrag
usage||cs|measure|consumption by customer|
+inspection plan||qm|object||Qualitätsprüfplan
+inspection characteristic||qm|object||Stammprüfmerkmal; QMerkmal
inspection method||qm|object|test method|Prüfmethode; Prüfverfahren; Prüfvorschrift
quality inspection||qm|activity|quality check; testing of goods|Qualitätsprüfung; QS-Prüfung; Qualitätskontrolle
+incoming inspection||qm|activity||WE-Prüfung
in-process inspection||qm|activity|inspection during production|Zwischenprüfung; Inprozesskontrolle; ~IPC
final inspection||qm|activity|outgoing inspection|Endprüfung; Endkontrolle; Warenausgangsprüfung; Ausgangsprüfung
+first article inspection||qm|activity||EMPB; Erstmuster
+sample||qm|object||Rückstellmuster
sampling procedure||qm|object|sampling scheme; sampling plan|Stichprobenverfahren; Stichprobenplan; Probenahmeverfahren
sample size||qm|measure||Stichprobenumfang; Probenumfang
sampling|=|qm|activity|sample taking|Probenahme; Probeentnahme; Probenziehung
+inspection result||qm|document||Ergebniserfassung
+usage decision||qm|activity||~VE
quality score||qm|status|quality index|Qualitätskennzahl; ~QKZ; Qualitätsnote
+quality notification||qm|document||Mängelmeldung; QM-Meldung; Abweichungsmeldung
+defect||qm|object||Qualitätsfehler; Produktfehler; Nichtkonformität
defect type||qm|object|fault type; defect code|Fehlerart
defect location||qm|object|fault location|Fehlerort
root cause||qm|object|cause of defect|Fehlerursache; Grundursache
root cause analysis|root cause analyses|qm|activity|failure analysis|Ursachenanalyse; Fehleranalyse
+corrective action||qm|activity||CAPA
preventive action||qm|activity||Vorbeugungsmaßnahme; Vorbeugemaßnahme
immediate action||qm|activity|containment action|Sofortmaßnahme; Eindämmungsmaßnahme
8D report||qm|document|eight disciplines report|
failure mode and effects analysis|failure mode and effects analyses|qm|object|FMEA|FMEA
+quality certificate||qm|document||Analysenzertifikat; ~CoA
certificate of conformity|certificates of conformity|qm|document|COC; declaration of conformity|Konformitätserklärung; Konformitätsbescheinigung; ~CoC; EU-Konformitätserklärung
test report||qm|document|inspection report|Prüfbericht; Prüfprotokoll; Messprotokoll
specification||qm|object|product specification; spec|~Spezifikation; ~Produktspezifikation; ~Pflichtenheft
tolerance range||qm|measure|tolerance; permitted deviation|Toleranzbereich; Maßtoleranz
upper specification limit||qm|measure|upper tolerance limit|~OTG
lower specification limit||qm|measure|lower tolerance limit|~UTG
target value||qm|measure|nominal value; setpoint|Sollwert
control chart||qm|object|SPC chart|Regelkarte; Qualitätsregelkarte; ~SPC
test equipment|=|qm|object|measuring device; gauge|Prüfmittel; Messgerät; Messmittel; ~Lehre
laboratory||qm|object|test lab|Prüflabor
+quality inspector||qm|role||Qualitätskontrolleur
quality manager||qm|role||Qualitätsmanager; Qualitätsbeauftragter; ~QMB; QM-Leiter
quality management|=|qm|activity|QM|Qualitätsmanagement; ~QM; Qualitätswesen
quality assurance|=|qm|activity|QA|Qualitätssicherung; ~QS
quarantine stock|=|qm|status|goods on quality hold|Quarantänebestand; Quarantäne; Quarantänelager
batch release||qm|activity|product release; lot release|Chargenfreigabe
acceptance of a product|=|qm|activity|product acceptance|Warenabnahme; Produktabnahme
rejection||qm|status|refusal of goods|Zurückweisung; Rückweisung; Annahmeverweigerung
quality costs|=|qm|measure|cost of poor quality; non-conformance costs|Fehlerkosten; ~NCC
parts per million|=|qm|measure|PPM; defects per million|~PPM
skip lot||qm|object|reduced inspection|Skip-Lot; Dynamisierung; Dynamisierungsregel
safety data sheet||qm|object|SDS; MSDS|Sicherheitsdatenblatt; ~SDB; SDBL
hazardous substance||qm|object|dangerous substance|
+project||ps|object||PS-Projekt
+project||ps|object||Projektdefinition; Projektkopf
+project structure||ps|object||PSP-Struktur
+WBS element||ps|object||PSP-Elemente
network||ps|object||
+network activity||ps|object||Projektvorgang
project phase||ps|object|project stage|Projektphase; Projektabschnitt
work package||ps|object|task package|Arbeitspaket; Arbeitspakete
critical path||ps|object||
project plan||ps|document|project schedule; Gantt chart|Projektplan; Terminplan; Balkenplan; Gantt-Diagramm
project budget||ps|measure|approved project funds|Projektbudget; Projektmittel
project costs|=|ps|measure||
estimate to complete|estimates to complete|ps|measure|ETC; cost to complete|Restkosten; Restaufwand; ~ETC
estimate at completion|estimates at completion|ps|measure|EAC; forecast total cost|~EAC
+percentage of completion||ps|measure||Leistungsfortschritt; ~POC
earned value||ps|measure|budgeted cost of work performed|Fertigstellungswert; Leistungswert
progress report||ps|document|status report; project report|Fortschrittsbericht; Statusbericht; Projektbericht
+project manager||ps|role||Projektmanager; ~PL
project team member||ps|role|project staff|Projektmitarbeiter; Projektteammitglied; Projektteam
steering committee||ps|role|project board|Lenkungsausschuss; Lenkungskreis; ~LA
sponsor||ps|role|project sponsor|Projektsponsor; Projektauftraggeber
customer project||ps|object|commercial project; client project|Beratungsprojekt
investment project||ps|object|capital project|Investitionsprojekt; Investitionsvorhaben
project stock|=|ps|object||
resource assignment||ps|activity|staffing; resource allocation|Ressourcenzuordnung; Projektbesetzung; Ressourcenplanung
resource||ps|object|human or material resource|Ressource; Ressourcen; Einsatzmittel
planned effort|=|ps|measure|planned work; estimated hours|Planaufwand; Planstunden
actual effort|=|ps|measure|actual hours; recorded hours|Istaufwand; Iststunden
billable hours|=|ps|measure|chargeable hours|
utilization rate||ps|measure|consultant utilization|Auslastungsquote; Fakturaquote
project risk||ps|object|risk in a project|Projektrisiko; Projektrisiken
change request||ps|document|project change request; CR|Änderungsantrag; ~Nachtrag
contract amendment||ps|document|supplementary claim; variation order|Vertragsnachtrag; Nachtragsangebot; Vertragsänderung
project closure||ps|activity|project completion|Projektabschluss; Projektende
project status||ps|status||Projektstatus
results analysis|results analyses|ps|activity|accrual for long-running orders|Ergebnisermittlung; Abgrenzungsermittlung
construction site||ps|object|building site|Baustelle
building permit||ps|object|construction permit|Baugenehmigung
bill of quantities|bills of quantities|ps|document|BOQ|Bauleistungsverzeichnis; Aufmaß; Mengenermittlung
project start date||ps|status|kick-off date|Projektbeginn; Projektstart
non-current assets|=|aa|object||~AV
intangible asset||aa|object||
asset master record||aa|object|asset master|Anlagenstammsatz; Anlagenstamm
asset number||aa|object|inventory number of an asset|Inventarnummer
asset subnumber||aa|object||Anlagenunternummer; Unternummer
+low-value asset||aa|object||GWGs
leased asset||aa|object|rented asset|Leasinganlage; Leasinggegenstand
right-of-use asset||aa|object|ROU asset|Nutzungsrecht; RoU-Asset
asset capitalization|=|aa|activity|capitalisation|Anlagenaktivierung
capitalization date||aa|status|in-service date|Aktivierungsdatum
+asset retirement||aa|activity||Anlagenverkauf
straight-line depreciation|=|aa|measure||
declining-balance depreciation|=|aa|measure||
unplanned depreciation|=|aa|measure|extraordinary write-down|AfaA
depreciation run||aa|activity|depreciation posting run|Abschreibungslauf; AfA-Lauf; AfA-Buchungslauf
+depreciation area||aa|object||AfA-Bereich
depreciation key||aa|object|depreciation method|Abschreibungsschlüssel; AfA-Schlüssel; Abschreibungsmethode
chart of depreciation|charts of depreciation|aa|object||Bewertungsplan
depreciation start date||aa|status||AfA-Beginn; Abschreibungsbeginn
+useful life||aa|measure||~ND
+acquisition cost||aa|measure||~AK
+net book value||aa|measure||~RBW
accumulated depreciation|=|aa|measure||
+residual value||aa|measure||Liquidationserlös
replacement value||aa|measure|replacement cost|Wiederbeschaffungswert; Wiederbeschaffungskosten
gain on disposal|gains on disposal|aa|measure|profit from sale of an asset|Veräußerungsgewinn; Mehrerlös
loss on disposal|losses on disposal|aa|measure|loss from sale of an asset|Veräußerungsverlust; Mindererlös
asset history sheet||aa|document|statement of changes in fixed assets; asset register movements|Anlagengitter; Anlagenspiegel
asset register||aa|document|inventory list of assets|Anlagenverzeichnis; Inventarliste; Anlagenbestandsliste
physical asset inventory||aa|activity|asset count|Anlageninventur
capital expenditure|=|aa|measure|CAPEX; investment|Investition; Investitionen; Investitionsausgaben
operating expenditure|=|aa|measure|OPEX; running costs|Betriebsausgaben
appropriation request||aa|document|capital request|IM-Maßnahmenanforderung
investment program||aa|object|capital budget program|Investitionsprogramm
asset revaluation||aa|activity|revaluation|Neubewertung; Aufwertung; Zuschreibung
asset accountant||aa|role|fixed asset accountant|Anlagenbuchhalter
fixed asset accounting|=|aa|object|asset accounting|Anlagenbuchhaltung; AnBu; FI-AA
lease contract||aa|document|leasing contract|
lease payment||aa|measure|leasing rate|Leasingrate; Leasingzahlung
real estate|=|aa|object|land and buildings|
rental object||aa|object|rental unit|Mieteinheit; Wohneinheit
+rental contract||aa|document||Immobilienvertrag
tenant||aa|role|lessee|Leasingnehmer; Pächter
landlord||aa|role|lessor|Vermieter; Leasinggeber; Verpächter
rent||aa|measure||Mietzins; Kaltmiete; Pacht
service charges|=|aa|measure|ancillary costs; operating costs of a building|Betriebskosten; Mietnebenkosten
cash management|=|tr|activity|cash and liquidity management|Liquiditätsmanagement
+cash position||tr|document||Finanzstatus; Kassenbestand
+liquidity forecast||tr|document||Liquiditätsprognose; Liquiditätsplan
cash flow||tr|measure||Cashflow; Zahlungsstrom; Geldfluss
cash pool||tr|object||Cashpool
in-house bank||tr|object|internal bank|Inhouse-Bank; Konzernbank
bank account management|=|tr|object|BAM|Bankkontenverwaltung; Kontoverwaltung
signatory||tr|object|authorized signer|Zeichnungsberechtigter; Unterschriftsberechtigter; Kontobevollmächtigter
value date||tr|status||Valuta; Valutadatum; Wertstellung; Wertstellungsdatum
+loan||tr|object||Bankdarlehen
loan contract||tr|document|credit agreement|Darlehensvertrag; Kreditvertrag
repayment||tr|measure|redemption; amortization of a loan|Tilgung; Rückzahlung; Tilgungsrate
interest|=|tr|measure||Zinsertrag; Zinsaufwand
+interest rate||tr|measure||Zinsfuß
reference interest rate||tr|measure|base rate; EURIBOR|Referenzzinssatz; Basiszinssatz; EURIBOR
+interest calculation||tr|activity||Zinsrechnung; Zinsstaffel
overdraft||tr|object|bank overdraft|Kontokorrentkredit; Dispokredit; Überziehung; Kontoüberziehung
credit line||tr|object|bank credit facility|Banklinie; Rahmenkredit; Kreditfazilität
fixed-term deposit||tr|object|time deposit|Festgeld; Termingeld
money market||tr|object||Geldmarkt
security||tr|object|financial security|Wertpapier; Wertpapiere
bond||tr|object||Anleihe; Schuldverschreibung; Rentenpapier
share||tr|object|stock in a company; equity share|Aktie; Aktien; Geschäftsanteil
dividend||tr|measure|profit distribution|Dividende; Ausschüttung
shareholder||tr|role|stockholder|Aktionär; Gesellschafter; Anteilseigner
derivative||tr|object|derivative financial instrument|Derivat; Finanzderivat
foreign exchange transaction||tr|object|FX transaction; FX deal|Devisengeschäft; Devisenhandel; FX-Geschäft
+forward exchange contract||tr|object||~DTG
currency swap||tr|object|FX swap|Währungsswap; Devisenswap
interest rate swap||tr|object|IRS|Zinsswap
option||tr|object|financial option|Finanzoption
hedging|=|tr|activity||
currency risk||tr|measure|foreign exchange risk; FX exposure|Währungsrisiko; Wechselkursrisiko
counterparty risk||tr|measure|default risk|Kontrahentenrisiko; Ausfallrisiko; Adressausfallrisiko
counterparty||tr|role|contracting party in a deal|Kontrahent; Gegenpartei
+bank guarantee||tr|object||Bankgarantie
+letter of credit||tr|document||Dokumentenakkreditiv
collateral||tr|object|loan security|Kreditsicherheit; Sicherheiten; Pfandrecht
factoring|=|tr|object|sale of receivables|Factoring; Forderungsverkauf; Forderungsabtretung
treasurer||tr|role||Treasurer; Schatzmeister
cashier||tr|role||Kassierer; Kassiererin; Kassenverantwortlicher
payment format||tr|object|bank file format; ISO 20022|Zahlungsformat; Zahlungsträgerformat
payment status||tr|status||Zahlungsstatus
payment approval||tr|activity|payment release; dual signature|Zahlungsfreigabe
bank charges|=|tr|measure|bank fees|Bankgebühren; Kontoführungsgebühren
instant payment||tr|object|real-time transfer|Echtzeitüberweisung; Sofortüberweisung
credit card payment||tr|object|card payment|Kreditkartenzahlung; Kartenzahlung
financial instrument||tr|object||Finanzinstrument; Finanzinstrumente
nominal amount||tr|measure|principal; face value|Nominalbetrag; Nennbetrag; Nominalwert
fair value||tr|measure|market value|Marktwert; Zeitwert; Verkehrswert
maturity date||tr|status|date of maturity|Laufzeitende; Endfälligkeit
bank balance||tr|measure|cash at bank|Bankguthaben
+petty cash||tr|object||Kleinkasse
value-added tax|=|tax|measure|VAT; turnover tax; GST|
+input tax||tax|measure||~VSt
+output tax||tax|measure||Ausgangssteuer
tax code||tax|object|VAT code; sales tax code|Steuerkennzeichen; StKz; Steuerschlüssel
tax rate||tax|measure||Steuersatz; Steuersätze
reduced tax rate||tax|measure|reduced VAT rate|
tax amount||tax|measure|amount of tax|MwSt-Betrag
tax base||tax|measure|taxable amount|Steuerbasis; Bemessungsgrundlage; Steuerbemessungsgrundlage
tax number||tax|object|tax identification number; TIN|StNr; Steuer-ID
+VAT return||tax|document||UStVA; USt-Voranmeldung
+EC sales list||tax|document||~ZM
tax liability||tax|status|tax payable|Steuerschuld
+reverse charge||tax|object||Reverse-Charge-Verfahren
intra-Community supply||tax|object|EU delivery|~igL
intra-Community acquisition||tax|object|EU purchase|~igE
+entry certificate||tax|document||Verbringungsnachweis
triangular transaction||tax|object|chain transaction; triangular deal|Dreiecksgeschäft; Reihengeschäft
+withholding tax||tax|measure||~QSt
+income tax||tax|measure||~ESt
corporate income tax|=|tax|measure|corporation tax|Körperschaftsteuer; KöSt
trade tax|=|tax|measure|local business tax|Gewerbesteuer; GewSt
deferred tax||tax|measure||
solidarity surcharge|=|tax|measure||Solidaritätszuschlag; Soli; SolZ
church tax|=|tax|measure||Kirchensteuer; KiSt
excise duty||tax|measure|excise tax|Verbrauchsteuer; Verbrauchsteuern
energy tax|=|tax|measure|fuel tax; mineral oil tax|Energiesteuer; Mineralölsteuer
electricity tax|=|tax|measure||Stromsteuer
property tax|=|tax|measure|land tax|Grundsteuer
+tax office||tax|object||Steuerbehörde; Finanzbehörde
tax return||tax|document|tax declaration|Steuererklärung; Steuermeldung
tax assessment notice||tax|document|tax bill|Steuerbescheid
tax invoice||tax|document|VAT invoice|
tax determination|=|tax|activity|tax calculation|Steuerfindung; Steuerberechnung
tax jurisdiction code||tax|object|tax jurisdiction|Steuerstandort
taxable person||tax|role|taxpayer; tax payer|Steuerschuldner
permanent establishment||tax|object|fixed establishment; taxable presence|Betriebsstätte
tax classification||tax|status|tax category|Steuerklassifikation; Steuerkategorie
tax period||tax|status|reporting period for tax|Voranmeldungszeitraum; Besteuerungszeitraum; Meldezeitraum
tax advisor||tax|role|tax consultant|Steuerberater; ~StB
tax audit file||tax|object|SAF-T; data for tax audit|GDPdU; GoBD-Export; SAF-T; Datenträgerüberlassung
country-by-country report||tax|object|CbCR|Country-by-Country-Report
refund of input tax|refunds of input tax|tax|measure|VAT refund|Vorsteuererstattung; Steuererstattung; Vorsteuervergütung
small business exemption||tax|object|small business scheme|Kleinunternehmerregelung; Kleinunternehmer
+business partner||md|object||~GP; Geschäftspartnernummer
business partner role||md|object||Geschäftspartnerrolle; BP-Rolle
material||md|object|good|Artikelnummer
+material master record||md|object||Produktstamm
material number||md|object|product number; item number; part number|Teilenummer; Produktnummer
material type||md|object|product type|Materialart; Produktart; MatArt
+material group||md|object||~WGR; Produktgruppe
product description||md|object|material description; short text|Materialkurztext; Artikelbezeichnung; Materialbezeichnung
long text||md|object|detailed description; note|Langtexte
+unit of measure||md|object||~ME
base unit of measure|base units of measure|md|object|stock keeping unit of measure|BasisME
alternative unit of measure|alternative units of measure|md|object||Alternativmengeneinheit; ~AME
global trade item number||md|object|GTIN; EAN; UPC; international article number|EAN-Nummer; ~UPC
global location number||md|object|GLN|~ILN
DUNS number||md|object||D-U-N-S-Nummer
classification||md|object|product classification|Klassifizierung; Klassifikation; Klassifizierungssystem
+characteristic||md|object||Merkmale; Attribut
characteristic value||md|object|attribute value|Ausprägung
class of characteristics|classes of characteristics|md|object|characteristics class|Merkmalsklasse; Sachmerkmalleiste
+address||md|object||Adressen; Postanschrift
+contact person||md|object||~ASP; ANSP
postal code||md|object|ZIP code; postcode|
country key||md|object|country code|Länderschlüssel; Ländercode; Länderkennzeichen
region||md|object|state; province|Bundesland; Provinz
language key||md|object|language code|Sprachenschlüssel; Sprachkennzeichen
currency key||md|object|currency code; currency|Währungsschlüssel; Währungskennzeichen
+industry sector||md|object||Industriezweig; Branchenschlüssel
legal form||md|object||Rechtsform; Gesellschaftsform
commercial register number||md|object|company registration number|Handelsregisternummer; ~HRB; HR-Nummer
+bank details||md|object||Kontoverbindung
search term||md|object|matchcode; short name|Suchbegriff; Matchcode
+number range||md|object||Nummernvergabe; NrKr
+deletion flag||md|status||Löschkennzeichen
central block||md|status|general lock; central posting block|Zentralsperre; Gesamtsperre
validity period||md|status|effective period|Gültigkeitsdauer
valid-from date||md|status|effective date; start date of validity|Gültig-ab-Datum; Gültigkeitsbeginn; Beginndatum
valid-to date||md|status|end of validity|Gültig-bis-Datum; Gültigkeitsende; Endedatum
duplicate check||md|activity||Dublettenprüfung; Dublettencheck; Doppelanlage
data cleansing|=|md|activity|data cleaning|Datenbereinigung; Stammdatenbereinigung
data migration||md|activity|data transfer to a new system|Datenmigration; Datenübernahme; Altdatenübernahme
+master data||md|object||Stammsatz; Stammsätze
transaction data|=|md|object|movement data|Bewegungsdaten
configuration data|=|md|object|system settings; customizing|Customizing; Systemeinstellungen
data steward||md|role|master data manager; data owner|Stammdatenverantwortlicher; Datenverantwortlicher; Stammdatenpfleger; Stammdatenmanager
mass change||md|activity|mass maintenance; bulk update|Massenänderung; Massenpflege; Massenupdate
+audit trail||md|document||Änderungshistorie
authorization group||md|object|access group|
product status||md|status|lifecycle status|Produktstatus
discontinued product||md|status|phase-out product; end-of-life product|Auslaufmaterial; Auslaufteil
successor product||md|object|follow-up material|Ersatzartikel
product lifecycle management|=|md|activity|PLM|Produktlebenszyklusmanagement; ~PLM; Produktlebenszyklus
dimensions|=|md|object|measurements|Abmessungen; Maße; Abmessung
manufacturer part number||md|object|MPN|Herstellerteilenummer; ~HTN
interchangeable part||md|object|alternative item; substitute material|Alternativmaterial; Ausweichmaterial; Substitutionsmaterial
+country of origin||md|object||~Warenursprung
document info record||md|object|document master|Dokumentinfosatz
attachment||md|object|attached file|Anhänge; Dateianhang
import||ft|activity|importation|Importe
export||ft|activity|exportation|Exporte
importer||ft|role||Importeur; Einführer
exporter||ft|role||Exporteur; Ausführer
customs declaration||ft|document||Zollerklärung; Verzollung
+export declaration||ft|document||Ausfuhrerklärung; ~ABD; Ausfuhrbegleitdokument
+import declaration||ft|document||Einfuhrzollanmeldung
customs clearance|=|ft|activity|clearance of goods|Zollabfertigung; Zollabwicklung
+customs duty||ft|measure||Zollabgaben; Einfuhrabgaben; Zölle; Einfuhrzoll
import value-added tax|=|ft|measure|import VAT|Einfuhrumsatzsteuer; EUSt
customs tariff||ft|object||Zolltarif; TARIC; Gebrauchszolltarif
duty rate||ft|measure|rate of duty|Zollsatz; Zollsätze
+customs tariff number||ft|object||Warennummer; Warentarifnummer
customs office||ft|object|customs authority|Zollamt; Zollbehörde; Zollstelle
customs broker||ft|role|customs agent; customs representative|Zollagent; Zollvertreter; Zolldienstleister; Zollspediteur
EORI number||ft|object|EORI|EORI-Nummer; EORI
movement reference number||ft|object|MRN|~MRN
customs procedure||ft|object|customs procedure code|Zollverfahren; Verfahrenscode
release for free circulation|=|ft|object||
inward processing|=|ft|object||~AV
outward processing|=|ft|object||~PV
transit procedure||ft|object|customs transit|Versandverfahren; NCTS
temporary admission|=|ft|object|temporary import; ATA carnet|
+preferential origin||ft|status||Präferenzursprung; Präferenzberechtigung
preference calculation||ft|activity|origin calculation|Präferenzermittlung
+certificate of origin||ft|document||~UZ
movement certificate||ft|document|EUR.1 certificate|Warenverkehrsbescheinigung; ~WVB
free trade agreement||ft|object|trade agreement|Freihandelsabkommen; Präferenzabkommen
export license||ft|document|export authorisation|Exportlizenz
import license||ft|document|import permit|Einfuhrgenehmigung; Einfuhrlizenz
dual-use item||ft|object||Dual-Use
sanctioned party list screening||ft|activity|denied party screening; SPL screening|~SPL
+embargo||ft|object||Embargoprüfung; Länderembargo
end-use certificate||ft|document|end-user statement|Endverbleibserklärung; ~EVE; Endverbleibsnachweis
+Intrastat declaration||ft|document||Intrahandelsstatistik
trade statistics|=|ft|object|foreign trade statistics|Außenhandelsstatistik; Extrastat
nature of transaction|=|ft|object|business transaction type for trade statistics|Geschäftsart
foreign trade|=|ft|object|international trade|Außenhandel; Außenwirtschaft
third country||ft|object|non-EU country|Drittland; Drittländer; Nicht-EU-Land
customs status||ft|status||Zollstatus
authorised economic operator||ft|role|AEO|~AEO
commercial invoice||ft|document|export invoice|Handelsrechnung; Exportrechnung
summary declaration||ft|document|entry summary declaration; ENS|ESumA
anti-dumping duty||ft|measure||Antidumpingzoll
binding tariff information|=|ft|status|BTI|vZTA
re-export||ft|object|re-exportation|Wiederausfuhr
tariff quota||ft|measure||Zollkontingent; Einfuhrkontingent
store manager||rt|role|shop manager|Filialleiter; Marktleiter; Filialleitung
consumer||rt|role|shopper; private customer|Endverbraucher; Konsument; Privatkunde
+assortment||rt|object||Warensortiment
assortment planning|=|rt|activity|range planning|Sortimentsplanung; Sortimentsgestaltung
generic article||rt|object|style; parent article|Sammelartikel; Grundartikel
size||rt|object|clothing size|Größen; Konfektionsgröße
color||rt|object|colour|
seasonal article||rt|object|season merchandise; fashion season|Saisonartikel; Saisonware
shelf|shelves|rt|object|sales shelf|Verkaufsregal; Regalboden
shelf label||rt|object|price tag; electronic shelf label|Regaletikett; Preisschild; ~ESL; Preisauszeichnung
planogram||rt|object|shelf plan; space plan|Planogramm; Regalplan; Regalbelegung
+point of sale||rt|object||Verkaufspunkt; Ladenkasse
+sales receipt||rt|document||Kassenbeleg
point-of-sale upload||rt|activity|sales data transfer from stores|Kassendatenübernahme; POS-Eingang
daily takings|=|rt|measure|daily sales; day's receipts|Tageseinnahmen; Tagesumsatz; Tageslosung
cash register closing||rt|activity|end-of-day closing|Kassenabschluss; Kassensturz; Tagesabschluss; Z-Bon
cash difference||rt|object|till shortage; till surplus|Kassendifferenz; Kassenfehlbetrag
+sales price||rt|measure||~VK; ~VKP; Endverbraucherpreis
recommended retail price||rt|measure|RRP; suggested retail price|~UVP
+trade margin||rt|measure||Kalkulationsaufschlag; Handelsaufschlag
promotional price||rt|measure|offer price; special offer price|Angebotspreis; Werbepreis
loyalty program||rt|object|customer loyalty scheme|Kundenbindungsprogramm; Bonusprogramm; Treueprogramm
loyalty points|=|rt|object|bonus points|Bonuspunkte; Treuepunkte
+gift voucher||rt|object||Geschenkkarte
voucher||rt|object|coupon|
online shop||rt|object|web shop; e-commerce store|Onlineshop; Webshop; Internetshop; E-Commerce
online order||rt|document|web order; e-commerce order|Onlinebestellung; Webbestellung; Internetbestellung
click and collect|=|rt|object|online order with store pickup|Filialabholung
marketplace||rt|object|online marketplace|Marktplatz; Onlinemarktplatz
online shopping cart||rt|object|website basket|Webshop-Warenkorb
merchandise category||rt|object|merchandise group|Warengruppenhierarchie
category manager||rt|role|merchandise manager; retail buyer|Warengruppenmanager; Zentraleinkäufer
allocation of goods|=|rt|activity|store allocation; push distribution|
allocation table||rt|object||Aufteilertabelle
+store order||rt|document||Marktbestellung
shrinkage|=|rt|measure|inventory shrinkage; stock loss|Schwund; Inventurverlust; Warenschwund
shoplifting|=|rt|object|store theft|Ladendiebstahl
out-of-stock item||rt|status|empty shelf|Regallücke; Out-of-Stock
sales per square meter|=|rt|measure|space productivity|Flächenproduktivität
sales floor area||rt|measure|selling space|Verkaufsfläche
average basket value||rt|measure|average purchase value|Durchschnittsbon; Bonwert
private label||rt|object|store brand; own brand|Eigenmarke; Handelsmarke
brand||rt|object|trademark name|Markenname
franchise||rt|object|franchise business|Franchisenehmer; Franchisegeber
wholesaler||rt|role||Großhändler; Großhandel
retailer||rt|role||Einzelhändler; Einzelhandel
merchandising|=|rt|activity|visual merchandising|Warenpräsentation; Merchandising; Warendarbietung
display||rt|object|sales display; promotional stand|Verkaufsaufsteller; Aufsteller
spoilage|=|rt|status|food waste write-off|Verderb; Warenabschreibung
refund||rt|object|repayment to customer|~Erstattung; ~Rückerstattung; ~Kaufpreiserstattung
exchange of goods|exchanges of goods|rt|object|product exchange|Umtausch
open-to-buy|=|rt|object|OTB; purchasing budget for goods|Limitplanung; Einkaufslimit; Open-to-Buy
utility meter||ut|object|electricity meter|Messeinrichtung
smart meter||ut|object|intelligent metering system|iMSys
+meter reading||ut|measure||Zählerablesung; Ablesewert
+meter reading order||ut|activity||Ableseanforderung
meter reader||ut|role||Ableser; Zählerableser
meter reading unit||ut|object||Ableseeinheit
meter replacement||ut|activity|meter exchange; device replacement|Zählerwechsel; Gerätewechsel; Turnuswechsel; Zählertausch
meter installation||ut|activity|device installation|Zählereinbau; Geräteeinbau; Zählermontage
energy consumption|=|ut|measure|consumption; usage of energy|Stromverbrauch; Gasverbrauch
estimated consumption|=|ut|measure|extrapolated consumption|Verbrauchsschätzung
+annual consumption||ut|measure||Jahresverbrauchsprognose; ~JVP
load profile||ut|object|consumption profile|Lastprofil; Standardlastprofil; ~SLP; Lastgang; ~RLM
+utility contract||ut|object||Stromliefervertrag
premise||ut|object|supply address|Verbrauchsstelle; Lieferstelle; Abnahmestelle
connection object||ut|object|building connection|Anschlussobjekt; Hausanschluss; Netzanschluss
utility installation||ut|object|supply installation|Versorgungsanlage; Kundenanlage
+point of delivery||ut|object||Messlokation; Marktlokation; MaLo; MeLo; Zählpunktbezeichnung
+contract account||ut|object||Kundenkonto
contract accounting|=|ut|object|contract accounts receivable and payable; FI-CA|Vertragskontokorrent; FI-CA; Vertragskontokorrentbuchhaltung
utility bill||ut|document|consumption bill; energy bill|Stromrechnung; Energierechnung; Jahresabrechnung; Jahresverbrauchsabrechnung
final bill||ut|document|closing bill; move-out bill|Schlussabrechnung
+move-in||ut|activity||Lieferbeginn; Einzugsbeleg
+move-out||ut|activity||Lieferende; Auszugsbeleg
supplier switch||ut|activity|change of supplier; switching|Lieferantenwechsel; Versorgerwechsel; Anbieterwechsel
disconnection||ut|activity|supply cut-off; disconnection for non-payment|Versorgungsunterbrechung; Liefersperrung; Sperrauftrag
reconnection||ut|activity||Wiederinbetriebnahme
electricity tariff||ut|object|energy tariff; rate category|Stromtarif; Energietarif; Tariftyp; Tarifart; Versorgungstarif
basic charge||ut|measure|standing charge; base price|Grundpreis; Grundgebühr
energy unit price||ut|measure|energy charge; consumption price|Arbeitspreis
demand charge||ut|measure|capacity charge|Leistungspreis; Leistungsentgelt
grid usage fee||ut|measure|network charge; grid fee|Netznutzungsentgelt; Netzentgelt; ~NNE; Netzentgelte
concession fee||ut|measure|concession levy|Konzessionsabgabe; ~KA
+grid operator||ut|role||Verteilnetzbetreiber; ~VNB; ~NB
transmission system operator||ut|role|TSO|Übertragungsnetzbetreiber; ÜNB
energy supplier||ut|role|electricity supplier; utility company|Energieversorger; ~EVU; Stromlieferant; Versorger; Energielieferant; Stadtwerke
metering point operator||ut|role|meter operator|Messstellenbetreiber; ~MSB
balancing group||ut|object|balance group|Bilanzkreis; Bilanzierungsgebiet
energy data management|=|ut|activity|EDM|Energiedatenmanagement; ~EDM
energy settlement||ut|activity|balancing settlement|Bilanzierung; Bilanzkreisabrechnung
market communication|=|ut|object|intercompany data exchange; market message|Marktkommunikation; MaKo; GPKE; UTILMD; MSCONS
feed-in||ut|object|energy fed into the grid|Einspeisung; Stromeinspeisung; Einspeiser
feed-in tariff||ut|measure|feed-in remuneration|Einspeisevergütung; EEG-Vergütung
renewable energy||ut|object|green energy|Ökostrom; ~EEG
solar power system||ut|object|photovoltaic system|Photovoltaikanlage; PV-Anlage; Solaranlage; ~PV
charging station||ut|object|EV charging point|Ladestation; Ladesäule; Ladepunkt
district heating|=|ut|object||Fernwärme; Nahwärme
electricity|=|ut|object|power; electric energy|Elektrizität; Elektrizitätsversorgung
natural gas|=|ut|object|gas|Erdgas
drinking water|=|ut|object|potable water|Trinkwasser; Frischwasser
waste water|=|ut|object|sewage|Abwasser; Schmutzwasser
calorific value||ut|object|heating value|Brennwert; Heizwert
power outage||ut|object|blackout; supply interruption|Stromausfall; Netzausfall; Versorgungsstörung
basic supply|=|ut|object|default supply|Grundversorgung; Ersatzversorgung
billing period||ut|status|consumption period|Abrechnungszeitraum; Verbrauchszeitraum
energy levy||ut|measure|statutory surcharge|EEG-Umlage; KWK-Umlage; Offshore-Netzumlage
waste container||ut|object|refuse bin|Abfallbehälter; Mülltonne
waste collection|=|ut|activity|refuse collection|Müllabfuhr; Abfallsammlung; Abfuhr; Entsorgungstour
waste disposal|=|ut|activity|disposal|Abfallentsorgung; Müllentsorgung
recycling|=|ut|object|recovery of materials|Wiederverwertung; Verwertung
+public budget||ps1|measure||Etatplan
+budget item||ps1|object||Haushaltstitel
+funds center||ps1|object||Budgetstelle
fund||ps1|object|earmarked fund|Fonds; Sondervermögen
+grant||ps1|object||Subvention
grant application||ps1|document|funding application|Förderantrag; Zuwendungsantrag
notice of grant award|notices of grant award|ps1|document|grant decision|Zuwendungsbescheid; Förderbescheid; Bewilligungsbescheid
grantee||ps1|role|recipient of funds; beneficiary|Zuwendungsempfänger; Fördermittelempfänger
grantor||ps1|role|funding body|Zuwendungsgeber; Fördermittelgeber; Fördergeber
proof of use of funds|proofs of use of funds|ps1|document|statement of expenditure|~Verwendungsnachweis
funds commitment||ps1|object|encumbrance|
budget availability control||ps1|activity|availability control; funds check|Verfügbarkeitskontrolle; Budgetprüfung; ~AVK; Mittelprüfung
+budget overrun||ps1|status||Haushaltsüberschreitung
budget transfer||ps1|activity|reallocation of funds; virement|Mittelumschichtung; Budgetumbuchung; Mittelumbuchung
supplementary budget||ps1|measure|supplement|Nachtragshaushalt; Budgetnachtrag; ~Nachtrag
budget release||ps1|activity|release of funds|Mittelfreigabe; Budgetfreigabe
budget carryover||ps1|measure|carryforward of funds|Haushaltsrest; Ausgaberest; Budgetübertrag; Mittelübertragung
commitment appropriation||ps1|measure|multi-year commitment authority|Verpflichtungsermächtigung; VErm
fiscal law|=|ps1|object|budget law|Haushaltsrecht; Haushaltsordnung; ~BHO; ~LHO
cameral accounting|=|ps1|object|cash-based public accounting|Kameralistik
double-entry accounting|=|ps1|object|double-entry bookkeeping|~Doppik
authority||ps1|object|public body; public office; agency|Behörde; Dienststelle
municipality||ps1|object|town; local authority|Landkreis
+citizen||ps1|role||Bürgerin
civil servant||ps1|role|public official|Beamter; Beamte; Beamtin
+official notice||ps1|document||Verwaltungsakt
objection to a decision|objections to a decision|ps1|document|appeal|Widerspruch; Einspruch; Widerspruchsverfahren
fee||ps1|measure|public fee|~Verwaltungsgebühr
public charges|=|ps1|measure|levies|Abgaben
fine||ps1|measure|penalty; administrative fine|Bußgeld; Ordnungswidrigkeit; Verwarnungsgeld
public procurement|=|ps1|activity|government purchasing|
open procedure||ps1|object|open tender procedure|~OV
restricted procedure||ps1|object|selective tender|
negotiated procedure||ps1|object|competitive procedure with negotiation|Verhandlungsverfahren; Verhandlungsvergabe
direct award||ps1|object|award without competition|Direktvergabe; Direktauftrag
procurement threshold||ps1|measure|EU threshold|EU-Schwellenwert
award criterion|award criteria|ps1|object|evaluation criterion|Zuschlagskriterium; Zuschlagskriterien; Vergabekriterium
suitability criterion|suitability criteria|ps1|object|selection criterion|Eignungskriterium; Eignungskriterien; Eignungsprüfung
contract notice||ps1|document|tender notice|Auftragsbekanntmachung; Vergabebekanntmachung
social benefit||ps1|object|welfare benefit|Sozialleistung; Leistungsbezug; Transferleistung; Sozialhilfe
benefit application||ps1|document|claim for benefits|Leistungsantrag
electronic file||ps1|object|e-file; digital case file|eAkte
case worker||ps1|role|case handler; clerk in charge|Fallmanager
audit office||ps1|object|court of auditors|Rechnungshof; Rechnungsprüfungsamt; ~RPA
collection of public claims|=|ps1|activity|enforcement|Vollstreckung; Beitreibung; Zwangsvollstreckung
+payment order||ps1|document||Annahmeanordnung
public cash office||ps1|object|treasury office|Amtskasse; Stadtkasse; Gemeindekasse; Bundeskasse
school||ps1|object|educational institution|Schule; Bildungseinrichtung
student record||ps1|object|student file|Studentenakte; Studierendenakte
tuition fee||ps1|object|study fee|Studiengebühr; Semesterbeitrag
approval||x|activity||Bewilligung; Zustimmung
approved request||x|status|released request|
rejected request||x|status|declined request|
workflow||x|object||Arbeitsablauf; Workflows
work item||x|object|workflow task; to-do|Workitem; Workflow-Aufgabe
inbox||x|object|task list; worklist|Arbeitsvorrat; Posteingang; Eingangskorb; Aufgabenliste
deputy||x|role|substitute; stand-in|Vertreterregelung
person responsible|persons responsible|x|role|owner; responsible person|Bearbeiter
user||x|role|system user|Anwender
administrator||x|role|system administrator|Administrator; Systemverwalter
key user||x|role|super user|Keyuser; Schlüsselanwender; Hauptanwender
managing director||x|role|CEO; general manager|Geschäftsführer; ~GF
chief financial officer||x|role|CFO; finance director|Finanzvorstand; ~CFO
stakeholder||x|role|interested party|Interessengruppe; Stakeholder
company||x|object|enterprise; firm; business|
head office||x|object|headquarters|Hauptsitz; Hauptverwaltung; Konzernzentrale
branch office||x|object|regional office|Niederlassung; Zweigstelle; Außenstelle; Zweigniederlassung
location||x|object|place|Standorte
department||x|object|section; team|Fachabteilung; Fachbereich; Ressort
document||x|document|record|Vorgangsbeleg; Unterlage
document header||x|object|header data|Kopfdaten; Kopfsatz
document item||x|object|line|Positionsdaten
contract||x|document|agreement|
contract term||x|status|duration of a contract|Vertragslaufzeit; Vertragsdauer
contract start date||x|status||Vertragsbeginn
contract end date||x|status|expiry of a contract|Vertragsende; Vertragsablauf
contract cancellation||x|activity|contract termination|Vertragskündigung; Vertragsauflösung
power of attorney|powers of attorney|x|document|authorization letter|Prokura; Handlungsvollmacht
signature||x|object|electronic signature|Signatur
dual control principle|=|x|object|four-eyes principle|
segregation of duties|=|x|object|separation of duties; SoD|Funktionstrennung; ~SoD; Aufgabentrennung
authorization||x|object|access right; permission|Berechtigungen; Zugriffsrecht; Berechtigungsprüfung
user role||x|object|authorization role|Benutzerrolle; Berechtigungsrolle
compliance|=|x|object|adherence to rules|Regelkonformität; Regeltreue
risk||x|object||
risk management|=|x|activity||Risikomanagement; Risikosteuerung
+key figure||x|measure||Messgröße
report||x|document|evaluation; analysis list|
dashboard||x|document|cockpit; overview page|Übersichtsseite
form||x|document|printed form; output form|Formulare; Vordruck
+output message||x|object||Nachrichtenfindung
electronic data interchange|=|x|object|EDI|EDIFACT
interface||x|object|data interface|
data upload||x|activity|file upload; data import|Datenimport
data download||x|activity|file download; data export|Datenexport
data archiving|=|x|activity|archiving|
batch job||x|object|background job; scheduled job|Hintergrundjob; Batchjob; Hintergrundverarbeitung
test run||x|activity|simulation; trial run|Simulationslauf; Probelauf
update run||x|activity|real run; productive run|Produktivlauf; Echtbetrieb
error log||x|document|message log; processing log|Fehlerliste; Verarbeitungsprotokoll
error||x|status|fault in processing|Fehlermeldung; Fehlerfall
warning||x|status|caution message|Warnmeldung
completed|=|x|status|done; finished; closed|Erledigungskennzeichen
in process|=|x|status|in progress; being processed|
on hold|=|x|status|suspended; paused|
cancelled|=|x|status|canceled; voided|Stornokennzeichen; Stornokz
blocked|=|x|status|locked|Sperrkennzeichen
active|=|x|status|in use|Aktivkennzeichen
inactive|=|x|status|not in use|
draft||x|status|preliminary version|Entwürfe
processing block||x|status|processing lock|Bearbeitungssperre
+key date||x|status||Stichdatum
creation date||x|status|date created|Anlagedatum; Erstellungsdatum; Erfassungsdatum
change date||x|status|last changed on|Änderungsdatum
record creator||x|role|created by; creator; author|Ersteller
last editor||x|role|changed by|
period||x|object|time period|Zeitperiode; Zeitspanne
calendar week||x|object|week number|Kalenderwoche; ~KW
quarter||x|object||Quartale; Vierteljahr
quantity||x|measure||
amount||x|measure|sum; value|
total amount||x|measure|grand total; sum total|Gesamtwert; Endbetrag
subtotal||x|measure||Teilsumme
price||x|measure||
cost||x|measure||
profit||x|measure|earnings; gain|
percentage||x|measure|percent rate|Prozentsatz
average||x|measure||Mittelwert
difference||x|measure|gap; discrepancy|
rounding difference||x|measure||Rundungsdifferenz; Rundungsbetrag
weight||x|measure||
reason code||x|status||Grundschlüssel; Ursachencode
service||x|object|work performed; service rendered|
goods|=|x|object|merchandise in general|Waren; Güter
order||x|object||~Auftragsnummer
delivery completion||x|object|delivered in full|
business transaction||x|object|business event|Geschäftsvorfall; Geschäftsvorgang
business process||x|object||Geschäftsprozess; Geschäftsprozesse
process step||x|object||Prozessschritt
+approval level||x|object||Freigabeebene
user notification||x|activity|alert; email notification|Info-Mail; E-Mail-Benachrichtigung
+reminder||x|activity||Wiedervorlagetermin
plausibility check||x|activity|validation; consistency check|Plausibilitätsprüfung; Validierung; Konsistenzprüfung
selection||x|activity|filter; selection criteria|Selektionskriterien
mapping||x|activity|assignment of values|Umsetztabelle
manual entry||x|activity|manual input|Handeingabe
template||x|object|copy template; model|Kopiervorlage
reference||x|object|reference document|Referenz; Bezugsbeleg; Referenzbeleg; Vorgängerbeleg
follow-on document||x|object|subsequent document; successor document|Folgebeleg; Nachfolgebeleg
external reference||x|object|reference of the partner; your reference|Kundenreferenz; ~Kundenbestellnummer
+data protection||x|object||DSGVO; Datenschutzgrundverordnung
personal data|=|x|object|personally identifiable information|~PII
data protection officer||x|role|DPO|Datenschutzbeauftragter; ~DSB
consent||x|object||Einverständnis; Einwilligungserklärung
data deletion|=|x|activity|erasure|
trade secret||x|object|confidential business information|Geschäftsgeheimnis; Betriebsgeheimnis
non-disclosure agreement||x|document|NDA; confidentiality agreement|Geheimhaltungsvereinbarung; Vertraulichkeitsvereinbarung; ~NDA
minutes|=|x|document|meeting minutes|Besprechungsprotokoll; Sitzungsprotokoll
appointment||x|object|meeting|Verabredung; Besprechung; Besprechungstermin
insurance||x|object||Versicherung; Versicherungen
insurance policy||x|document|policy|Versicherungspolice; Versicherungsschein; Versicherungsvertrag
insurance claim||x|document|claim for damages; loss report|Schadensfall; Schadensmeldung; Versicherungsfall; Schadenmeldung
insurance premium||x|measure||Versicherungsprämie; Versicherungsbeitrag
compensation|=|x|measure|damages; indemnity|Schadenersatz; Entschädigung; Schadensersatz
insolvency||x|object|bankruptcy|Insolvenz; Konkurs; Insolvenzverfahren
patent||x|object||Schutzrecht; Patente
license||x|object|licence; software license|Lizenz; Lizenzen; Lizenzvertrag
royalty||x|measure|license fee|Lizenzgebühr; ~Tantieme; Nutzungsgebühr
carbon footprint||x|measure|CO2 footprint; greenhouse gas emissions|Treibhausgasemissionen
emission||x|object|emissions; air emissions|Emissionen
emission allowance||x|object|emission certificate; carbon credit|Emissionszertifikat; Emissionsberechtigung
sustainability report||x|document|non-financial report; ESG report|Nachhaltigkeitsbericht; CSRD-Bericht; ESG-Bericht
supply chain due diligence|=|x|object|human rights due diligence|Lieferkettensorgfaltspflicht; LkSG
waste|=|x|object|refuse|Abfälle; Müll
waste transfer note||x|document|waste consignment note|Entsorgungsnachweis; Begleitschein; Übernahmeschein
environmental protection|=|x|object||Umweltschutz; Umweltmanagement
incident||x|object|event report|Vorfall; Zwischenfall
office supplies|=|x|object|stationery|Büromaterial; Bürobedarf
IT asset||x|object|computer equipment; hardware|IT-Gerät; EDV-Ausstattung
keyword||x|object|tag|Schlagwort; Stichwort
general setting||x|object||Grundeinstellung
payment||r2r|object|settlement of a bill|~Bezahlung
cost component split||r2r|object|cost breakdown; cost component structure|Kostenschichtung; Elementeschema; Kostenelement
financial statement version||r2r|object|balance sheet structure|Bilanzstruktur
currency translation||r2r|activity|conversion to group currency|Währungsumrechnung
dunning area||r2r|object||Mahnbereich
dunning procedure||r2r|object|reminder procedure|Mahnschema
tolerance group||r2r|object||
collection strategy||r2r|object|receivables strategy|Inkassostrategie; Mahnstrategie
debt-to-equity ratio||r2r|measure|debt ratio; gearing|Verschuldungsgrad
return on investment|returns on investment|r2r|measure|ROI|Kapitalrendite; ~ROI; Rentabilität
break-even point||r2r|measure|profit threshold|Gewinnschwelle; Break-even
inventory reserve||r2r|measure|stock write-down; slow-moving provision|Reichweitenabschlag; Gängigkeitsabschlag; Bestandsabwertung
clearing reset||r2r|object||Ausgleichsrücknahme
unrealized gain or loss|unrealized gains or losses|r2r|measure|valuation difference|Bewertungsdifferenz
opening balance sheet||r2r|object||Eröffnungsbilanz
period lock||r2r|object|closed period; posting period block|Periodensperre; Buchungsperiodensperre
goods receipt pending|=|p2p|status|delivery outstanding|
invoice pending|=|p2p|status|invoice outstanding|
duplicate invoice||p2p|status|double invoice; invoice entered twice|Doppelerfassung; Doppelzahlung
requirement tracking number||p2p|object|tracking number for purchases|Bedarfsnummer
supplier account statement||p2p|document|vendor statement|Lieferantenkontoauszug; Kreditorenauszug
purchase order type||p2p|object|buying document type|Bestellart; Einkaufsbelegart
contract release||p2p|activity|call-off from a contract|Kontraktabruf
+sourcing event||p2p|object||Einkaufsauktion; Lieferantenauktion
savings|=|p2p|measure|purchasing savings|Einsparung; Einsparungen; Einkaufserfolg
supplier portal||p2p|object|vendor portal|Lieferantenportal
goods receipt tolerance||p2p|object|over-delivery tolerance|Überlieferungstoleranz; Unterlieferungstoleranz
return reason||o2c|object|returns reason|Retourengrund
open order||o2c|status|open sales order; unfulfilled order|
shipped order||o2c|status|dispatched order|
customer price agreement||o2c|object|customer-specific price|Kundenpreis
customer purchase order number||o2c|object|customer PO number|
shipping charge||o2c|measure|delivery fee|Versandkosten; Versandkostenpauschale; Lieferpauschale
customer portal||o2c|object|self-service portal for customers|Kundenportal
conversion rate||o2c|measure|win rate; quote-to-order rate|Angebotserfolgsquote
customer lifetime value|=|o2c|measure|CLV|Kundenwert; Kundenlebenszeitwert
lost customer||o2c|status|churned customer|Kundenabwanderung
production costs|=|pp|measure|cost of production|Produktionskosten
production output||pp|measure|output quantity; produced quantity|Produktionsmenge; Ausstoß; Produktionsleistung
production variance||pp|measure|order variance|Fertigungsabweichung; Produktionsabweichung; Auftragsabweichung
operation sequence||pp|object||Arbeitsfolge; Vorgangsfolge
outside operation||pp|object|external operation; subcontracted step|Fremdvorgang
where-used list||pp|object|use of a part|~Verwendungsnachweis; Teileverwendungsnachweis
digital work instruction||pp|object|work instruction|Arbeitsanweisung; Arbeitsunterlage
production order split||pp|object|order split|Auftragssplit; Auftragsteilung
return to stock|returns to stock|wm|activity|restocking|Rücklagerung; Wiedereinlagerung
fixed storage bin||wm|object|fixed bin|Festplatz; Fixplatz
chaotic storage|=|wm|object|random storage|
empty bin||wm|status|free storage bin|Leerplatz; Leerplätze
picking error||wm|object|mispick|Kommissionierfehler; Fehlgriff
pallet exchange|=|wm|object|pallet account|Palettentausch; Palettenkonto
side job||hr|object|secondary employment|Nebentätigkeit; Nebenjob; Minijob
remote work|=|hr|object|home office; teleworking|Homeoffice; Telearbeit
shift||hr|object|work shift|Frühschicht; Spätschicht; Nachtschicht
salary increase||hr|measure|pay rise|Gehaltserhöhung; Lohnerhöhung; Tariferhöhung
salary advance||hr|measure|travel advance|Vorschuss; Lohnvorschuss; Reisevorschuss
sickness rate||hr|measure|absence rate|Krankenquote; Fehlzeitenquote
job evaluation||hr|activity||Stellenbewertung; Eingruppierung
retroactive payroll|=|hr|object|retroactive accounting|Rückrechnung; Nachverrechnung; Rückabrechnung
wage tax certificate||hr|document|annual wage tax certificate|Lohnsteuerbescheinigung
scheduled service visit||cs|activity||Wartungsbesuch
first-time fix||cs|status|solved at first visit|Erstlösung; Erstlösungsquote
master data request||md|status|staged master data|Neuanlageantrag
product image||md|object|product photo|Produktbild; Artikelbild; Produktfoto
holiday calendar||x|object|public holiday calendar|Feiertagskalender
letter||x|document|correspondence|Anschreiben
receipt||x|document|proof of payment|Zahlungsbeleg; Quittungsbeleg
handover||x|activity|transfer of responsibility|Übergabeprotokoll
exception||x|status|special case|Sonderfall; Ausnahmefall
`;
