/**
 * German words read from engine 3.9.2 on, beside `german-terms.ts`: the everyday and trade words of comments, messages
 * and names. One row per part of speech, `German = English; …`, the German as a reader writes it. A word that stands in
 * `german-terms.ts` or in the business glossary keeps the wording it has there: this list is read last.
 *
 * Pure data, no import.
 */
export const WORDS_392_ROWS: Readonly<Record<'verb' | 'noun' | 'adj' | 'prep' | 'aux', string>> = Object.freeze({
  verb: `
anrufen=call; gehören=belong; kommen=come; gehen=go; angeben=enter; anfassen=touch; mitnehmen=take along; bleiben=stay; brauchen=need; laufen=run; lassen=leave; geben=give; kaufen=buy; verkaufen=sell
abgrenzen=accrue; ignorieren=ignore; abdecken=cover; beachten=observe; drehen=turn; erkennen=recognise; aufbewahren=keep; klären=clarify; blockieren=block
bündeln=bundle; stornieren=cancel; weiterarbeiten=continue; ausschreiben=tender; abschneiden=cut off; umschlüsseln=re-map; umhängen=reassign; anhalten=hold
nachweisen=prove; umstellen=convert; einspielen=import; vormerken=mark; auffüllen=replenish; nachfüllen=replenish; ausbauen=remove; einbauen=install; abnehmen=accept
vermieten=rent out; mieten=rent; mahnen=dun; kassieren=collect; erschließen=derive; einfrieren=freeze; auftauen=thaw; kühlen=cool; wiegen=weigh; verwiegen=weigh
rüsten=set up; nachmelden=report later; abstimmen=reconcile; abfüllen=fill; etikettieren=label; palettieren=palletise; beladen=load; anliefern=deliver; abholen=collect
belasten=debit; saldieren=net; hinzufügen=add; entscheiden=decide; schließe=close; öffne=open; lese=read; prüfe=check; schreibe=write; hole=get; setze=set; ermittle=determine
berechne=calculate; sperre=block; buche=post; sende=send; drucke=print; lösche=delete; ändere=change; sammle=collect; fülle=fill; erzeuge=create; summiere=add up; sortiere=sort
`,
  noun: `
Aufruf=call; Cent=cents; Nachkommastellen=decimal places; Nachkommastelle=decimal place; Altsystem=legacy system; Vorsystem=source system; Vorsysteme=source systems
Kleinbetrag=small amount; Kleinbeträge=small amounts; Kleinstbeträge=very small amounts; Erweiterung=extension; Implementierung=implementation; Sonntag=Sunday
Montag=Monday; Dienstag=Tuesday; Mittwoch=Wednesday; Donnerstag=Thursday; Freitag=Friday; Samstag=Saturday; Januar=January; Februar=February; März=March; April=April
Mai=May; Juni=June; Juli=July; August=August; September=September; Oktober=October; November=November; Dezember=December; Augen=eyes; Vergangenheit=past; Zukunft=future
Komma=decimal point; Pflicht=obligation; Pflichtfeld=mandatory field; Papier=paper; Verfall=expiry; Verfallsdatum=expiry date; Verfalldatum=expiry date; MHD=shelf life
Bagatelle=minor amount; Bagatellgrenze=minor amount limit; Logistik=logistics; Vorschau=preview; Schweiz=Switzerland; Österreich=Austria; Deutschland=Germany
Verrechnungskonten=clearing accounts; Ausnahmen=exceptions; Buchhaltung=accounting; Rechnungswesen=accounting; Finanzen=finance; Kontrollsumme=control total; Ziffern=digits
Kleindifferenz=small difference; Kleindifferenzen=small differences; Handel=trade; Leitung=management; Lebensmittel=food; Pharma=pharma; Chemie=chemicals; Treffer=hits
Nachricht=message; Nachrichten=messages; Nachrichtenart=message type; Modus=mode; Energie=energy; Leitstand=control station; Nachdruck=reprint; Tiefkühlkost=frozen food
Buchstaben=letters; Buchstabe=letter; Basiseinheit=base unit; Umstellung=changeover; Baumaschinen=construction machines; Erfasser=person who entered it; Vorerfasser=person who parked it
Altnummer=old number; Abgabe=submission; Erstattung=refund; Aufbau=structure; Bearbeitung=processing; Platz=storage bin; Umsätze=revenue; Zweck=purpose; Kopie=copy
Bauleistung=construction service; Bauleistungen=construction services; Schuldner=debtor; Normalsatz=standard rate; Erwerb=acquisition; Vorrang=priority; USt=VAT; Gewinne=profits
Bereinigung=cleansing; Statuswechsel=status change; Mappen=sessions; Checkliste=checklist; Großzahlung=large payment; Avis=advice; Kreditorstamm=supplier master
Gegenkonto=offsetting account; Rundungsrest=rounding remainder; Rundungsdifferenz=rounding difference; Bankportal=bank portal; Abgleich=reconciliation; Partnersystem=partner system
Prozentpunkte=percentage points; Neudruck=reprint; Druckansicht=print view; Einkaufsbüro=purchasing office; Nacht=night; Mitternacht=midnight; Sperrfrist=waiting period
Rückwirkung=backdating; Handelstag=trading day; Maßnahmen=actions; Datumsart=date type; Abgeltung=payout; Austritte=leavers; Austritt=leaving date; Eintritt=entry date; Gesetz=law
Abreisetag=departure day; Anreisetag=arrival day; Datenbank=database; Technik=engineering; Budgetträger=budget holder; Reservierungen=reservations; Vormerkungen=commitments
Reservierung=reservation; Elemente=elements; Schlussabnahme=final acceptance; Abnahme=acceptance; Leiharbeit=temporary work; Gespräch=interview; Krankheitszeiten=sickness periods
Krankheit=sickness; Spanne=margin; Kassen=tills; Warenwirtschaft=merchandise management; Filialnachschub=store replenishment; Filiale=store; Filialen=stores; Baumarkt=DIY store
Minusbestand=negative stock; Präsenzmenge=display quantity; Erstablesung=first reading; Ablesung=meter reading; Einbau=installation; Vorjahresverbrauch=last year's consumption
Verbrauch=consumption; Rückgang=decline; Vorjahreswert=previous year value; Schlussrate=final instalment; Rate=instalment; Karenz=grace period; Produktion=production
Impfstoffe=vaccines; Freigabeprotokoll=release log; Freigabemenge=release quantity; Einbauzeit=installation time; Kundenmaterial=customer material; Fortschrittszahl=cumulative quantity
Rücknahme=take-back; Mietgeräte=rental equipment; Miete=rent; Feiertage=public holidays; Mehrstunden=extra hours; Haftungsbegrenzung=liability limit; Selbstbehalt=excess
Schaden=damage; Schäden=damage; Zweckbindung=earmarking; Übertrag=carryover; Haushaltsjahr=budget year; Jahreswechsel=turn of the year; Einnahmen=income; Beschluss=resolution
Empfehlung=recommendation; Verlag=publisher; Leserservice=reader service; Medien=media; Sicht=view; Autoren=authors; Honorar=royalty; Auflage=print run; Freistellung=exemption
Freigaben=approvals; Automatik=automatic run; Paare=pairs; Auslandsgesellschaften=foreign companies; Zentraleinkauf=central purchasing; Kette=chain; Handelsketten=retail chains
Texte=texts; Gewichtung=weighting; Altmaterialien=old materials; Richtlinie=policy; Bedingung=condition; Absatzplan=sales plan; Freigabeliste=release list; Prozess=process
Termine=dates; Rückfrage=query; Unterdosierung=underdosing; Überdosierung=overdosing; Abweichungsanalyse=variance analysis; Entlastung=credit; Zuschläge=surcharges; Zuschlag=surcharge
Ausschuss=scrap; Vortag=previous day; Verminderung=reduction; Vorabend=evening before; Großaufträge=large orders; Produktivstart=go-live; Baustoffe=building materials
Kommissionierfreigabe=picking release; Kommissionierung=picking; Retourenabwicklung=returns processing; Retoure=return; Retouren=returns; Totalschaden=total loss; Altkunden=existing customers
Versandbüro=shipping office; Wunschlieferant=preferred supplier; Freigabegruppe=release group; Freigabecode=release code; Toleranzen=tolerances; Warenwert=value of goods
Warenwerte=values of goods; Beistellung=components provided; Garn=yarn; Stoff=fabric; Restdifferenzen=remaining differences; Verrechnung=clearing; Wachstum=growth; Mehrumsatz=additional revenue
Umsatz=revenue; Unterlieferanten=subcontractors; Zahlplan=payment plan; Baufortschritt=construction progress; Abschläge=deductions; Abschlag=deduction; Sekunden=seconds; Nullen=zeros; Sekunde=second
Mietaufwand=rental expense; Aufwand=expense; Ausgleich=clearing; Anzahlung=down payment; Anzahlungen=down payments; Messe=trade fair; Verrechnungen=clearings; Vorleistungen=advance services
Erfassung=entry; Freigabeberechtigung=release authorization; Versicherer=insurer; Versicherung=insurance; Pflegetage=care days; Küche=kitchen; Wäsche=laundry; Stationen=wards
Deckelung=cap; Budgetkontrolle=budget control; Nachlauf=follow-up; Klassen=classes; Abstimmdifferenzen=reconciliation differences; Umbuchungen=transfer postings; Umbuchung=transfer posting
Warnungen=warnings; Warnung=warning; Vorerfassung=parking; Einzug=direct debit; Prinzip=principle; Sofortzahler=immediate payers; Rückgaben=returns; Wege=ways; Unternehmer=business owner
Versandhandel=mail order; Besteuerung=taxation; Zielland=destination country; Berichtigung=correction; Berichtigungen=corrections; Erläuterung=explanation; Achtung=attention; Erwerbe=acquisitions
Anrechnung=offsetting; Rechtsabteilung=legal department; Archivsystem=archive system; Geschäftsbrief=business letter; Arzneimittel=medicines; Bankleitzahl=bank code; Anfragen=inquiries; Anfrage=inquiry
Zulagerung=addition to existing stock; Ausweichplatz=alternative bin; Einlagerungsplatz=putaway bin; Einlagerung=putaway; Auslagerung=stock removal; Temperaturzone=temperature zone; Umschlag=turnover
Schnellläufer=fast mover; Langsamläufer=slow mover; Boden=floor; Platztyp=bin type; Umlagerliste=transfer list; Zulassung=licence; Kleinpackungen=small packages; Flüssigkeiten=liquids
Zusammenladeverbot=mixed loading ban; Gefahrgut=dangerous goods; Gefahrgutzulassung=dangerous goods licence; Mischpalette=mixed pallet; Getränke=beverages; Betäubungsmittel=narcotics
Kühlartikel=chilled items; Kühlkette=cold chain; Inseln=islands; Insel=island; Inselzuschlag=island surcharge; Klinik=hospital; Ladenhüter=slow-moving stock; Ausstellungsware=display goods
Abverkauf=sell-off; Ladung=load; Welle=wave; Wellen=waves; Paletten=pallets; Palette=pallet; Palettenschein=pallet note; Geld=money; Freimenge=free quantity; Freibetrag=allowance
Schein=note; Anmeldung=registration; Erklärung=declaration; Baum=tree; Knoten=node; Produktionsaufträge=production orders; Haltbarkeit=shelf life; Restlaufzeit=remaining shelf life
Mindesthaltbarkeit=minimum shelf life; Prüfer=inspector; Freigeber=approver; Genehmiger=approver; Besteller=requester; Vertreter=deputy; Vorgesetzter=manager; Zulage=allowance; Prämie=bonus
Abzug=deduction; Abzüge=deductions; Gebühr=fee; Gebühren=fees; Pauschale=flat rate; Kulanz=goodwill; Garantie=warranty; Gewährleistung=warranty; Reklamation=complaint; Reklamationen=complaints
Störung=malfunction; Störungen=malfunctions; Stillstand=downtime; Wartung=maintenance; Techniker=technician; Monteur=technician; Einsatz=assignment; Gerät=device; Geräte=devices; Zähler=meter
Zählerstand=meter reading; Zählerstände=meter readings; Schichtzuschlag=shift premium; Überstunden=overtime; Urlaub=leave; Resturlaub=remaining leave; Urlaubsanspruch=leave entitlement; Fehlzeit=absence
Fehlzeiten=absences; Spesen=expenses; Tagegeld=daily allowance; Bewerber=applicant; Vertragsstrafe=contract penalty; Strafe=penalty; Verzug=delay; Frist=deadline; Fristen=deadlines
Einreichfrist=submission deadline; Einreichung=submission; Vorsteuer=input tax; Steuersatz=tax rate; Steuerbetrag=tax amount; Sicherheitsbestand=safety stock; Meldebestand=reorder point
Fehlmenge=missing quantity; Fehlmengen=missing quantities; Fehlteil=missing part; Fehlteile=missing parts; Umlage=allocation; Schwelle=threshold; Schwellwert=threshold; Schwellenwert=threshold
Überschreitung=excess; Unterschreitung=shortfall; Überfällige=overdue items; Zinsen=interest; Verzugszinsen=late payment interest; Bonität=creditworthiness; Kreditlimit=credit limit
Dublette=duplicate; Dubletten=duplicates; Duplikat=duplicate; Doppelte=duplicates; Bankverbindung=bank details; Bankdaten=bank details; Zeugnis=certificate; Zertifikat=certificate; Zertifikate=certificates
Genehmigung=approval; Vieraugenprinzip=four-eyes principle; Schichtleiter=shift supervisor; Kundensperre=customer block; Rückstand=backlog; Rückstände=backlog; Engpass=shortage
`,
  adj: `
unbegrenzt=unlimited; fällig=due; mindestens=at least; höchstens=at most; null=zero; direkt=direct; zwei=two; drei=three; vier=four; fünf=five; eins=one; beide=both; viel=many; wenig=few; mehrere=several
groß=large; größer=larger; größte=largest; klein=small; kleiner=smaller; hoch=high; höher=higher; höchste=highest; niedrig=low; älter=older; ältest=oldest; kurz=short; kürzer=shorter
länger=longer; lang=long; gesetzlich=statutory; negativ=negative; positiv=positive; laufend=current; führend=leading; sonstig=other; separat=separate; anteilig=pro rata; zeitanteilig=pro rata
abgeschrieben=written off; fehlgeschlagen=failed; gestoppt=stopped; geöffnet=opened; bearbeitet=processed; begrenzt=limited; verbraucht=used up; haltbar=durable; vorgesehen=intended
abgestimmt=reconciled; registriert=registered; konzernintern=intercompany; innergemeinschaftlich=intra-community; ermäßigt=reduced; unklar=unclear; unplausibel=not plausible; plausibel=plausible
ausgebucht=written off; importiert=imported; migriert=migrated; kumuliert=cumulative; ausgeschöpft=used up; abgelaufen=expired; ablaufend=expiring; auslaufend=phased out; vermietet=rented out
verkauft=sold; gekauft=bought; weitergeleitet=forwarded; aufgelöst=dissolved; abgemeldet=signed off; angehalten=held; vorerfasst=parked; abgeschnitten=cut off; umgerechnet=converted; umgesetzt=converted
nachgebucht=posted later; eingelesen=read in; gezahlt=paid; bezahlt=paid; erzeugt=created; fristlos=without notice; kostenlos=free of charge; erfolglos=unsuccessful; genutzt=used; ungenutzt=unused; beantragt=requested; angefordert=requested; ausgelistet=delisted; zurückgestellt=deferred; getauscht=exchanged
abgezogen=deducted; enthalten=included; freiwillig=voluntary; mündlich=verbal; schriftlich=written; strategisch=strategic; dynamisch=dynamic; manuell=manual; schwer=heavy; leicht=light; rot=red
gelb=yellow; grün=green; ganz=whole; halb=half; echt=real; genau=exact; normal=normal; produktiv=productive; netto=net; brutto=gross; prozentual=in percent; absolut=absolute; pauschal=flat
vereinfacht=simplified; erloschen=expired; erschöpft=used up; blockiert=blocked; überzogen=overdrawn; verspätet=late; säumig=in arrears; rückständig=outstanding; dringend=urgent; eilig=urgent
unvollständig=incomplete; vollständig=complete; fehlend=missing; abweichend=different; doppelt=duplicate; mehrfach=repeated; einmalig=one-time; wiederholt=repeated; jährlich=yearly; monatlich=monthly
wöchentlich=weekly; täglich=daily; ausreichend=sufficient; verfallen=expired; genehmigungspflichtig=subject to approval; auffällig=conspicuous; verdächtig=suspicious; defekt=defective
beschädigt=damaged; ausgelaufen=phased out; gekündigt=terminated; ausgetreten=left; widersprochen=objected; widerrufen=revoked; rückwirkend=retroactive; vorläufig=preliminary; endgültig=final
`,
  prep: `
nichts=nothing; einmal=once; zuerst=first; hier=here; außer=except; damit=so that; jeder=each; jede=each; jedes=each; allen=all; aller=all; alle=all; dann=then; daher=therefore; oben=above; unten=below; jetzt=now; statt=instead of
jeweils=each; wieder=again; wie=as; etwa=about; genau=exactly; sofern=if; falls=if; sobald=as soon as; weiter=further; bisher=so far; danach=afterwards; vorher=before; mindestens=at least; höchstens=at most
direkt=directly; selbst=itself; vom=from the; ebenfalls=also; niemals=never; spätestens=at the latest; frühestens=at the earliest; trotzdem=still; notfalls=if necessary; zusätzlich=additionally
einem=one; einen=one; diesen=this; dieses=this; dieser=this; diese=this; gegenüber=compared with; zwecks=for; mittels=by; über=above; ab=from; gemäß=according to; anhand=based on; ohne=without
`,
  aux: `
braucht=needs; zählt=counts; stehen=are; macht=makes; bekommt=gets; reicht=is enough; nimmt=takes; beginnt=starts; endet=ends; heißt=means; geht=goes; wartet=waits; stimmt=is right
entscheidet=decides; führt=leads; verlangt=requires; enthält=contains; prüft=checks; zahlt=pays; trägt=bears; behält=keeps; passt=fits; gewinnt=wins; dauert=takes; können=can; kann=can
wären=would be; wäre=would be; würde=would; erscheint=appears
`,
});
