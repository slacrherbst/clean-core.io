import { parseRows } from './rows';

/**
 * SAP fields and data elements in business words, and what their fixed values mean. Read after `plain-glossary.ts` and
 * `sap-dictionary.ts`, whose words are kept. Provenance: see `objects.ts` — written by hand from general professional
 * knowledge, nothing copied or collected.
 *
 * `field | one of it | several of it`. Pure data.
 */

export interface FieldTerm { singular: string; plural: string }

const ROWS = `
ok_code|user command
okcode|user command
ok|user command
save_ok|user command
ucomm|user command
fcode|user command
answer|answer of the user
answ|answer of the user
antwort|answer of the user
kdauf|sales order
kdpos|sales order item
lfsnr|supplier delivery note
projk|project element
wkurs|exchange rate
meinh|unit of measure
vsart|shipping type
manue|manual entry
pbukr|company code of the project
infty|HR record type
subty|HR record subtype
lland|destination country
mmein|base unit of measure
qualf|qualifier
iddat|kind of date
ztag1|first payment period
ztag2|second payment period
ztag3|net payment period
zprz1|first cash discount rate
zprz2|second cash discount rate
xegld|EU member state
berw1|range of coverage
lifre|invoicing supplier
slfdt|statistical delivery date
rlwrt|value for release
tolobni|upper tolerance
tolunni|lower tolerance
tddest|printer
tdcopies|number of copies
verwe|work center category
kunum|customer
kdatb|agreement start date
kdate|agreement end date
usmeth|valuation method
xsperr|payment block
srvart|service type
srvno|service number
knkli|credit account
rbw|net book value
abc|ABC class
tabix|row number
paym|payment
datlo|date
stabr|billing status
cnt_nights|number of nights
xkurz|short payment
mrngu|minimum order quantity
lpmin|minimum bin quantity
cjump|scale quantity
epvoz|item direction
tdcovtitle|title
datum|date
kwmeng|order quantity
brutto|gross amount
binpt|simulated entry
warr_end|end of the warranty
warr_months|warranty in months
infnr|purchasing info record
purch_no_c|customer order number
req_date_h|requested delivery date
# sales, delivery, billing
vbeln_va|sales order
vbeln_vl|delivery|deliveries
vbeln_vf|billing document
vbeln_nach|follow-on document
vbelv|preceding document
posnr_va|sales order item
posnr_vl|delivery item
posnv|preceding item
posnn|follow-on item
vbtyp_n|category of the follow-on document|categories of follow-on documents
vbtyp_v|category of the preceding document|categories of preceding documents
etenr|schedule line
bmeng|confirmed quantity|confirmed quantities
omeng|open quantity|open quantities
dlvqty|delivery quantity|delivery quantities
cmpre|item credit price
cmwae|credit currency|credit currencies
fakwr|value to be billed|values to be billed
netwr_ak|net order value
mwsbk|tax amount
kursk|exchange rate for pricing|exchange rates for pricing
kalsm|pricing procedure
kvewe|use of the condition|uses of the condition
kotabnr|condition table
kozgf|access sequence
konwa|condition currency|condition currencies
konms|scale unit
kstbm|scale quantity|scale quantities
kstbw|scale value
kmein|condition unit
kstat|statistical condition
kawrt|condition base value
kntyp|condition category|condition categories
koaid|condition class|condition classes
krech|calculation rule
knuma_ag|sales deal
knuma_bo|rebate agreement
knuma|agreement
knuma_pi|promotion
bonus|rebate
pltyp|price list type
konda|price group
versg|material statistics group
kondm|material pricing group
kvgr1|customer group 1|customer groups 1
kvgr2|customer group 2|customer groups 2
kvgr3|customer group 3|customer groups 3
kvgr4|customer group 4|customer groups 4
kvgr5|customer group 5|customer groups 5
augru|order reason
autlf|complete delivery required|=
kztlf|partial delivery rule
antlf|maximum number of partial deliveries|=
abart|release type
ktext|description
bstdk|customer order date
bsark|purchase order type
ihrez|your reference
bname_v|orderer
telf2|second telephone number
gwldt|warranty date
guebg|valid-from date
gueen|valid-to date
vbegdat|contract start date
venddat|contract end date
vlaufz|contract duration
vkuesch|cancellation procedure
vkuegru|cancellation reason
vkuedat|date of the notice of cancellation|dates of the notice of cancellation
vuntdat|contract signing date
vabndat|acceptance date
submi|collective number
objnr_vb|status object
lifex|supplier delivery note|supplier delivery notes
bolnr|bill of lading|bills of lading
traid|means of transport|=
traty|means-of-transport type
lstel|loading point
knfak|customer factory calendar
ablad|unloading point
aulwe|route schedule
sdabw|special processing indicator
kunag_wa|sold-to party|sold-to parties
kunwe_wa|ship-to party|ship-to parties
kzazu|order combination allowed|=
trspg|shipment blocking reason
trsta|transport status|=
pkstk|packing status|=
pkstk1|packing status|=
costa|delivery confirmation status|=
fkivk|intercompany billing total status|=
fkrel|billing relevance|=
uvall|incompleteness status|=
uvals|item incompleteness status|=
uvfak|billing incompleteness status|=
uvvlk|delivery incompleteness status|=
gbstk|overall status|=
rfbsk|status of transfer to accounting|=
rfgsk|overall processing status of the item|=
abstk|rejection status|=
cmgst|credit status|=
cmpsa|static credit check|=
cmpsb|dynamic credit check|=
cmpsc|document value credit check|=
cmpsd|payment terms credit check|=
cmpse|next review date check|=
cmpsf|open items credit check|=
cmpsg|oldest open item check|=
grupp|customer credit group
sbgrp|credit representative group
ctlpc|credit risk category|credit risk categories
risk_class|risk class|risk classes
dbrtg|rating
nxtrv|next credit review date
crblb|credit block
sauft|open order value
skfor|total receivables|=
ssobl|special liabilities|=
klime|credit limit for the credit control area|credit limits for the credit control area
klimg|total credit limit
fkart_rl|invoice list type
fksto|cancelled indicator
sfakn|cancelled billing document
erlkz|completion indicator
fktyp|billing category|billing categories
bukrs_vf|billing company code
vkorg_auft|order sales organization
fkimg|billed quantity|billed quantities
fklmg|billed quantity in stock unit|billed quantities in stock unit
kzwi1|subtotal 1|subtotals 1
kzwi2|subtotal 2|subtotals 2
kzwi3|subtotal 3|subtotals 3
kzwi4|subtotal 4|subtotals 4
kzwi5|subtotal 5|subtotals 5
kzwi6|subtotal 6|subtotals 6
bonba|rebate basis|=
wavwr|cost of the item|=
skfbp|cash discount base
mvgr1|material group 1|material groups 1
prat1|product attribute 1|product attributes 1
matwa|entered material
pmatn|pricing reference material
stafo|statistics update group
netwr_n|net value
uecha|higher-level batch item
pikmg|picked quantity|picked quantities
komkz|picking control indicator
kostk|picking status|=
lgbzo|staging area
vlstk|distribution status|=
updkz|change type
spe_gen_elikz|delivery completed indicator
tcode|transaction
bwtar|valuation type
bwtty|valuation category|valuation categories
exnum|foreign trade number
stawn|commodity code
herkl|country of origin|countries of origin
herkr|region of origin|regions of origin
prefe|preference indicator
proli|dangerous goods profile
expkz|export indicator
ladgr|loading group
tragr|transport group
gewpo|item weight
anzpk|number of packages|=
ntgew|net weight
brgew|gross weight
btgew|total weight
vfdat|expiry date
hsdat|production date
lwedt|last goods receipt date
mhdrz|minimum remaining shelf life|=
mhdhb|total shelf life|=
iprkz|shelf life period unit
xchar|batch management indicator
xchpf|batch management required|=
chargen|batch
licha|supplier batch|supplier batches
zustd|batch restricted-use status|=
sled|expiry date
fvdt1|batch date 1|batch dates 1
class|class|classes
klart|class type
atnam|characteristic
atinn|characteristic
atwrt|characteristic value
atflv|numeric characteristic value
cuobj|configuration object
kmatn|configurable material
# customer, supplier, address
ktokk|supplier account group
ktokd|customer account group
sortl|search term
mcod1|search name
name2|second name line
name3|third name line
name_first|first name
name_last|last name
name_org1|organization name
name_text|full name
name_co|care-of name
city1|city|cities
city2|district
post_code1|postal code
street|street
house_num1|house number
tel_number|telephone number
fax_number|fax number
addrnumber|address
adrnr|address|addresses
persnumber|person
telfx|fax number
telbx|telebox number
lzone|transport zone
stcd2|second tax number
stcd3|third tax number
stceg|VAT registration number
stkzn|natural person indicator
konzs|corporate group
brsch|industry|industries
bran1|industry code
niels|market segment
kukla|customer class|customer classes
xcpdk|one-time account indicator
nodel|central deletion block
cassd|central sales block
sperm|purchasing block
sperq|quality block
sperz|payment block
sperr|posting block
knrza|alternative payer
lnrza|alternative payee
busab|accounting clerk
zuawa|sort key
fdgrv|cash planning group
mahna|dunning procedure
mahns|dunning level
mansp|dunning block
maber|dunning area
mabae|dunning area
madat|last dunning date
lasmd|dunning notice date
knrma|dunning recipient
busab_ma|dunning clerk
zwels|payment methods|=
togru|tolerance group
reprf|duplicate invoice check|=
webre|goods-receipt-based invoice verification|=
xersy|automatic invoice settlement|=
xersr|automatic settlement of returns|=
minbw|minimum order value
kalsk|supplier schema group
kalks|customer pricing group
bpext|external partner number
bu_partner|business partner
partner1|first partner
partner2|second partner
bu_group|partner grouping
bu_type|partner category|partner categories
type|type
rltyp|partner role
reltyp|relationship type
idnumber|identification number
taxnum|tax number
smtp_srch|e-mail address|e-mail addresses
# purchasing, stock
ebeln_i|purchase order
banpr|requisition processing status|=
frgrl|release required|=
frgsx|release strategy|release strategies
frgco|release code
frgco1|release code
frgc1|first release code
frgdt|release date
badat|requisition date
bedat|purchase order date
ebakz|requisition closed indicator
bsakz|control indicator of the document type|control indicators of the document type
pstyp|purchasing item category|purchasing item categories
epstp|purchasing item category|purchasing item categories
lfgja|fiscal year of the reference document|fiscal years of the reference document
lfbnr|reference document
lfpos|reference document item
lfbja|fiscal year of the reference document|fiscal years of the reference document
bewtp|purchase order history category|purchase order history categories
wemng|received quantity|received quantities
remng|invoiced quantity|invoiced quantities
wamng|issued quantity|issued quantities
dabmg|quantity reduced by confirmation|quantities reduced by confirmation
glmng|delivered quantity|delivered quantities
obmng|open quantity|open quantities
erfmg|entered quantity|entered quantities
erfme|entered unit of measure|entered units of measure
bpmng|quantity in order price unit|quantities in order price unit
bpumn|unit conversion denominator
bpumz|unit conversion numerator
umrez|unit conversion numerator
umren|unit conversion denominator
umcha|receiving batch|receiving batches
ummat|receiving material
wempf|goods recipient
sgtxt|item text
weanz|number of goods receipt slips|=
weunb|non-valuated goods receipt|=
wepos|goods receipt expected|=
repos|invoice receipt expected|=
wesbs|blocked goods receipt stock|=
xblnr1|reference document
lgnum|warehouse number
lgtor|warehouse door
lgort_d|storage location
werks_d|plant
umlgo|receiving storage location
umwrk|receiving plant
reswk|supplying plant
reslo|issuing storage location
bnfnr|requisition
clabs|unrestricted batch stock|=
cinsm|batch stock in quality inspection|=
cspem|blocked batch stock|=
ceinm|restricted batch stock|=
speme|blocked stock|=
einme|restricted-use stock|=
retme|blocked returns stock|=
umlme|stock in transfer|=
umlmc|stock in transfer between plants|=
trame|stock in transit|=
vmlab|unrestricted stock of the previous period|=
kalab|unrestricted sales order stock|=
slabs|unrestricted consignment stock|=
lbkum|valuated stock|=
salk3|value of the valuated stock|=
salkv|value at moving average price|=
vprsv|price control indicator
verpr|moving average price
stprs|standard price
bklas|valuation class|valuation classes
bwprh|commercial price
bwprs|tax price
bwkey|valuation area
lplpr|current planned price
zplp1|future planned price
laepr|date of the last price change|dates of the last price change
lfgja_v|fiscal year of the current period|fiscal years of the current period
lfmon|current posting period
abwkz|lowest-value indicator
vksal|value at sales price|values at sales price
pstat|maintenance status|=
aeszn|document change number
mfrnr|manufacturer
mfrpn|manufacturer part number
mhdlp|minimum shelf life
rdmhd|rounding rule for the expiry date|rounding rules for the expiry date
bstmi|minimum lot size
bstma|maximum lot size
bstfe|fixed lot size
eisbe|safety stock|=
minbe|reorder point
mabst|maximum stock|=
losgr|costing lot size
plifz|planned delivery time
webaz|goods receipt processing time
fhori|scheduling margin key
wzeit|total replenishment lead time
dzeit|in-house production time
beskz|procurement type
sobsl|special procurement type
strgr|planning strategy group
mtvfp|availability check rule
dispr|MRP profile
disgr|MRP group
maabc|ABC indicator
perkz|period indicator
ausme|unit of issue|units of issue
fxhor|planning time fence
vrmod|consumption mode
vint1|backward consumption period
vint2|forward consumption period
sbdkz|dependent requirements indicator
lgpro|issue storage location
lgfsb|storage location for external procurement|storage locations for external procurement
rgekz|backflush indicator
altsl|alternative selection method
kausf|component scrap
ausss|assembly scrap
xmcng|negative stock allowed|=
kzkri|critical part indicator
sauft_kz|repetitive manufacturing allowed|=
ekalr|costed with quantity structure|=
ncost|not to be costed|=
mmstd|date from which the status is valid|dates from which the status is valid
mstde|date from which the cross-plant status is valid|dates from which the cross-plant status is valid
ladgr_m|loading group
abcin|cycle counting indicator
xblni|physical inventory number
menge_b|purchase order quantity|purchase order quantities
xnull|zero count
xnzae|recount needed|=
xzael|counted indicator
xdiff|difference posted indicator
bstat|document status|=
gidat|planned count date
usnaz|counter
wrtzl|value of the count|values of the count
wrtbm|value of the book stock|values of the book stock
difmg|difference quantity|difference quantities
mrpar|MRP area
berid|MRP area
kunnr2|receiving customer
ktwrt|target value
gnetwr|released order value
uebtk|unlimited overdelivery allowed|=
uebto|overdelivery tolerance
untto|underdelivery tolerance
mahn1|first reminder days|=
mahnz|number of reminders|=
labnr|order acknowledgement
kzabs|order acknowledgement required|=
ebtyp|confirmation category|confirmation categories
bstae|confirmation control key
uniqueid|unique ID
urzla|country of origin|countries of origin
notkz|quota arrangement usage
autet|automatic sourcing indicator
flifn|fixed source of supply|fixed sources of supply
norbm|standard purchase order quantity|standard purchase order quantities
minbm|minimum order quantity|minimum order quantities
aplfz|planned delivery time
lblni|service entry sheet
packno|service package
introw|service line
srvpos|service number
tbtwr|gross price of the service|gross prices of the service
kzabn|service acceptance indicator
# finance
bukrs_clr|clearing company code
belnr_d|accounting document
rbeln|reference document
docln|journal entry line
rbukrs|company code
rhcur|local currency|local currencies
racct|G/L account
rcntr|cost center
rfarea|functional area
rassc|trading partner
hsl|amount in local currency|amounts in local currency
ksl|amount in group currency|amounts in group currency
tsl|amount in transaction currency|amounts in transaction currency
wsl|amount in document currency|amounts in document currency
osl|amount in further currency|amounts in further currency
msl|quantity|quantities
rtcur|transaction currency|transaction currencies
runit|unit of measure|units of measure
drcrk|debit/credit indicator
monat|posting period
poper|posting period
periv|fiscal year variant
cpudt|entry date
cputm|entry time
usnam|posted by|posted by
ppnam|parked by|parked by
grpid|batch input session
awtyp|source document type
awkey|source document
awref|source document
aworg|source organization
xreversal|reversal indicator
xref2|second reference key
xref3|item reference key
xref1_hd|header reference key 1|header reference keys 1
xref2_hd|header reference key 2|header reference keys 2
stgrd|reversal reason
stjah|reversal fiscal year
stodt|reversal date
bvorg|cross-company transaction number
kursf|exchange rate
wwert|translation date
umrechd|translation date
dmbe2|amount in second local currency|amounts in second local currency
dmbe3|amount in third local currency|amounts in third local currency
pswbt|general ledger amount
pswsl|general ledger currency|general ledger currencies
mwsts|tax in local currency|taxes in local currency
wmwst|tax in document currency|taxes in document currency
fwbas|tax base in document currency|tax bases in document currency
hwbas|tax base in local currency|tax bases in local currency
fwste|tax in document currency|taxes in document currency
hwste|tax in local currency|taxes in local currency
kbetr_t|tax rate
txkrs|tax exchange rate
txjcd|tax jurisdiction
qsskz|withholding tax code
qsshb|withholding tax base
qbshb|withholding tax amount
witht|withholding tax type
wt_withcd|withholding tax code
skfbt|amount eligible for cash discount|amounts eligible for cash discount
sknto|cash discount in local currency|cash discounts in local currency
wskto|cash discount in document currency|cash discounts in document currency
zbd1p|first cash discount percentage
zbd2p|second cash discount percentage
zbd1t|first discount period in days|=
zbd2t|second discount period in days|=
zbd3t|net payment period in days|=
zbfix|fixed payment terms|=
zlsch|payment method
zlspr|payment block
zahls|payment block
zuonr|assignment
hbkid|house bank
hktid|house bank account
hbkid_p|house bank
bvtyp|partner bank type
rebzt|follow-on document type
rstgr|payment difference reason
umskz|special G/L indicator
umsks|special G/L transaction type
xzahl|payment indicator
xauto|automatically created item
xopvw|open item management|=
xkres|line item display allowed|=
xspeb|posting block|=
xspea|creation block|=
xspep|planning block|=
xloev|deletion mark|=
xbilk|balance sheet account indicator
gvtyp|profit and loss account type
ktoks|account group
mitkz|reconciliation account type
fstag|field status group
xintb|automatic postings only|=
altkt|alternative account
bilkt|group account
txt20|short text
txt50|long text
ltext|long name
mctxt|search text
bschl|posting key
bstat_d|document status|=
xmwst|calculate tax automatically|=
cpudt_from|entry date from|=
absbt|credit exposure amount
rebzg|invoice reference
augcp|clearing entry date
agzei|clearing item
agdat|clearing date
kidno|payment reference
xragl|reversed clearing indicator
stmd|statement date
azdat|statement date
aznum|statement number
kukey|statement
esnum|statement item
esbtr|statement balance
ssbtr|opening balance
vgext|external transaction code
vgint|posting rule
kwbtr|amount in account currency|amounts in account currency
kwaer|account currency|account currencies
partn|name of the business partner|names of business partners
pabks|bank country of the partner|bank countries of partners
pablz|bank key of the partner|bank keys of partners
paktn|account number of the partner|account numbers of partners
butxt|company name
eigen|own statement
esvoz|debit/credit sign
info1|additional information|=
belnr_ep|posted document
grpnr|payment order number
valut|value date
bvdat|posting date at the bank|posting dates at the bank
rwbtr|payment amount
rbetr|payment amount in local currency|payment amounts in local currency
rwskt|cash discount taken|cash discounts taken
zbukr|paying company code
absbu|sending company code
ubknt|own bank account
ubnkl|own bank key
ubnks|own bank country|own bank countries
zbnkl|bank key of the payee|bank keys of payees
zbnkn|bank account of the payee|bank accounts of payees
zbnky|bank key of the payee|bank keys of payees
ziban|IBAN of the payee|IBANs of payees
zswif|SWIFT code of the payee|SWIFT codes of payees
zaldt|payment date
valut_p|value date
swift|SWIFT code
iban|IBAN
banka|bank name
bankl|bank key
bankn|bank account number
bkont|bank control key
bkref|bank reference
koinh|account holder
xavis|payment advice indicator
avsid|payment advice
chect|cheque number
checf|cheque number from|=
checv|cheque reissued as|=
xbanc|cheque cashed indicator
voidr|void reason
voidd|void date
mahnn|dunning notice date
smahn|dunning level of the item|dunning levels of items
mazae|dunning counter
xmflg|dunning notice printed indicator
verzn|days in arrears|=
faedt|due date
zinssatz|interest rate
zinbt|interest amount
salhw|account balance in local currency|account balances in local currency
faehw|overdue amount in local currency|overdue amounts in local currency
umsav|balance carried forward|balances carried forward
um01s|debit total of period 1|debit totals of period 1
sepa_mndid|direct debit mandate
mndid|direct debit mandate
# controlling
kostv|requesting cost center
akstl|requesting cost center
kostl_abt|department cost center
verak|person responsible|persons responsible
verak_user|user responsible|users responsible
abtei|department
kosar|cost center category|cost center categories
khinr|cost center group
bkzkp|lock for primary postings|=
bkzks|lock for secondary postings|=
kstar_n|cost element
katyp|cost element category|cost element categories
lstar|activity type
leinh|activity unit
tkgbtr|cost in transaction currency|costs in transaction currency
wogbtr|value in object currency|values in object currency
wkfbtr|fixed cost
mbgbtr|quantity|quantities
megbtr|total quantity|total quantities
perio|period
perbl|period block
konty|receiver type
prozs|settlement percentage
aqzif|equivalence number
gabja|valid-from year of settlement|valid-from years of settlement
betrr|settlement amount
urzuo|source assignment
bewar|transaction type of the movement|transaction types of the movement
beknz|debit/credit indicator
vrgng|business transaction
parob|partner object
pscope|sender scope
gkoar|offsetting account type
gkont|offsetting account
refbn|reference document
owaer|object currency|object currencies
twaer|transaction currency|transaction currencies
kwaer_c|controlling area currency|controlling area currencies
paobjnr|profitability segment
artnr|product
kndnr|customer
erlos|revenue
vvrev|revenue
wtges|overall value
wtjhr|annual value
wljhr|annual budget
wlges|overall budget
grant_nbr|grant
geber|fund
fistl|funds center
fipos|commitment item
fkber|functional area
belnr_k|earmarked funds document
blpos|earmarked funds item
wtfree|open amount
# assets
aktiv|capitalization date
zugdt|first acquisition date
zujhr|acquisition year
zuper|acquisition period
abgdt|retirement date
gplab|planned retirement date
bstdt|order date of the asset|order dates of the asset
ord41|evaluation group 1|evaluation groups 1
ord42|evaluation group 2|evaluation groups 2
ord43|evaluation group 3|evaluation groups 3
ord44|evaluation group 4|evaluation groups 4
txa50|second asset description
invnr|inventory number
invzu|inventory note
ivdat|last inventory date
xinvm|inventory list indicator
afasl|depreciation key
afabg|depreciation start date
ndjar|useful life in years|=
ndper|useful life in periods|=
ndabj|expired useful life in years|=
ndabp|expired useful life in periods|=
schrw|scrap value
schrw_proz|scrap value percentage
kansw|acquisition value
knafa|accumulated ordinary depreciation|=
ksafa|accumulated special depreciation|=
kaafa|accumulated unplanned depreciation|=
nafag|posted ordinary depreciation|=
nafap|planned ordinary depreciation|=
safag|posted special depreciation|=
aafag|posted unplanned depreciation|=
answl|acquisitions in the year|=
urjhr|year of original acquisition|years of original acquisition
urwrt|original acquisition value
anbtr|posted asset amount
bzdat|asset value date
bwasl|asset transaction type
anlgr|group asset
afblgj|depreciation posting year
afblpe|depreciation posting period
afbnr|depreciation run
peraf|depreciation period
gdlgrp|asset evaluation group
kostlv|responsible cost center
raumn|room
stort|location
kfzkz|licence plate number
sernr|serial number
serge|manufacturer serial number
typbz|type designation
herst|manufacturer
baujj|year of construction|years of construction
baumm|month of construction|months of construction
# production, planning
plnum|planned order
plnnr|routing group
plnal|routing counter
plnty|routing type
aufpl|routing number of the order|routing numbers of the order
aplzl|operation counter
ablauf|sequence
plnfl|sequence
uvorn|sub-operation
pvznr|previous operation
arbid|work center
larnt|activity type
ltxa1|operation text
steus|control key
vgw01|first standard time
vgw02|second standard time
vgw03|third standard time
vgw04|fourth standard time
vge01|unit of the first standard time|units of the first standard time
vge02|unit of the second standard time|units of the second standard time
bmsch|base quantity|base quantities
bmeng_s|base quantity|base quantities
mgvrg|operation quantity|operation quantities
xmnga|scrap quantity|scrap quantities
lmnga|yield
rmnga|rework quantity|rework quantities
igmng|confirmed yield
iasmg|confirmed scrap
gmein|base unit of measure|base units of measure
gmnga|confirmed yield
psmng|order item quantity|order item quantities
wemng_p|received quantity|received quantities
gsmng|planned order quantity|planned order quantities
bdmng|required quantity|required quantities
enmng|withdrawn quantity|withdrawn quantities
vmeng|available quantity|available quantities
esmng|component quantity per assembly|component quantities per assembly
bdter|requirement date
kzear|final issue indicator
xwaok|goods issue allowed|=
xfehl|missing part indicator
dumps|phantom item indicator
schgt|bulk material indicator
rspos|reservation item
rsnum|reservation
rgekz_r|backflush indicator
gstrs|scheduled start date
gltrs|scheduled finish date
gstri|actual start date
gltri|actual finish date
getri|confirmed finish date
gstrp|basic start date
gltrp|basic finish date
gamng|total order quantity|total order quantities
gasmg|total scrap quantity|total scrap quantities
ftrmi|release date
ftrms|scheduled release date
fsavd|earliest scheduled start date
fsavz|earliest scheduled start time
ssedd|latest scheduled finish date
fevor|production scheduler
dispo_p|MRP controller
pedtr|planned finish date
psttr|planned start date
pertr|planned opening date
paart|planned order type
plscn|planning scenario
delkz|MRP element category|MRP element categories
delnr|MRP element
delps|MRP element item
mng01|quantity received or required|quantities received or required
dat00|date
versb|requirements plan version
bedae|requirements type
pdatu|planning date
plnmg|planned quantity|planned quantities
vervs|version active indicator
bdart|requirement type
stlty|bill of material category|bill of material categories
stlkn|bill of material item node|bill of material item nodes
stlnr|bill of material
stlal|alternative bill of material|alternative bills of material
stlst|bill of material status|=
menge_s|component quantity|component quantities
postp|item category|item categories
idnrk|component
ojtxp|item text
ausch|scrap percentage
avoau|operation scrap percentage
bmein|base unit|base units
datuv|valid-from date
datub|valid-to date
aennr|change number
revlv|revision level
matkt|material name
verid|production version
bmng|lot size
rueck|confirmation number
rmzhl|confirmation counter
aueru|final confirmation indicator
stokz|reversed indicator
stzhl|reversed confirmation
ism01|first confirmed activity|first confirmed activities
ism02|second confirmed activity|second confirmed activities
ism03|third confirmed activity|third confirmed activities
ofm01|first remaining activity|first remaining activities
isdd|actual start date
isdz|actual start time
iedd|actual finish date
iedz|actual finish time
grund|reason for variance|reasons for variance
kaptprog|shift programme
kapid|capacity|capacities
kaber|capacity planner group
begzt|start time
endzt|end time
pause|break time
ngrad|capacity utilization
aznor|number of individual capacities|=
kapaz|available capacity|available capacities
schnr|shift number
tagnr|day number
einzt|operating time
toleranz|tolerance
bwart_g|goods movement type
weora|number of the goods receipt|numbers of goods receipts
autwe|automatic goods receipt|=
insmk_p|stock type
cy_seqnr|sequence number
# quality
prueflos|inspection lot
art|inspection type
herkunft|origin of the inspection lot|origins of inspection lots
losmenge|inspection lot quantity|inspection lot quantities
gesstichpr|sample size
lmenge01|quantity posted to unrestricted stock|quantities posted to unrestricted stock
lmenge02|quantity posted to scrap|quantities posted to scrap
lmenge03|quantity posted to sample usage|quantities posted to sample usage
lmenge04|quantity posted to blocked stock|quantities posted to blocked stock
lmengezub|quantity still to be posted|quantities still to be posted
stat35|usage decision made indicator
stat34|stock postings completed indicator
vcode|usage decision code
vcodegrp|code group of the usage decision|code groups of usage decisions
vdatum|usage decision date
vname|decided by|decided by
qkennzahl|quality score
merknr|inspection characteristic
mbewertg|valuation of the result|valuations of results
mittelwert|mean value
original_input|recorded result
messwert|measured value
toleranzun|lower tolerance limit
toleranzob|upper tolerance limit
sollwert|target value
kurztext|short text
verwmerkm|master characteristic
katalgart1|catalog type
gruppe1|code group
code1|result code
anzfehler|number of defects|=
anzfehleh|number of defective units|=
pruefer|inspector
enstehdat|lot creation date
paendterm|inspection end date
pastrterm|inspection start date
fegrp|defect code group
fecod|defect code
fetxt|defect text
otgrp|object part code group
oteil|object part
urgrp|cause code group
urcod|cause code
mngrp|task code group
mncod|task code
mnkat|task catalog
fmgeig|defective quantity (internal)|defective quantities (internal)
fmgfrd|defective quantity (external)|defective quantities (external)
rkmng|complaint quantity|complaint quantities
mgeig|defective quantity (internal)|defective quantities (internal)
mgfrd|defective quantity (external)|defective quantities (external)
bzmng|reference quantity|reference quantities
qmdab|completion date
qmdab_t|completion time
qmdat|notification date
qmnam|reported by|reported by
mzeit|notification time
# maintenance
strno|functional location
tplma|superior functional location
hequi|superior equipment|=
heqnr|position in the superior equipment|positions in the superior equipment
eqtyp|equipment category|equipment categories
eqart|object type
eqktx|equipment description
pltxt|functional location description
fltyp|functional location category|functional location categories
iwerk|planning plant
swerk|maintenance plant
ingpr|planner group
gewrk|main work center
wergw|plant of the work center|plants of work centers
arbpl_m|work center
beber|plant section
abckz|criticality|criticalities
msgrp|room
eqfnr|sort field
inbdt|start-up date
ansdt|acquisition date
answt|acquisition value
iloan|location and account assignment|locations and account assignments
auszt|breakdown duration
ausvn|malfunction start date
ausbs|malfunction end date
auztv|malfunction start time
auztb|malfunction end time
msaus|breakdown indicator
priok|priority|priorities
strur|required start time
ltrur|required end time
warpl|maintenance plan
wapos|maintenance item
wpgrp|maintenance planner group
abnum|call number
horda|scheduled date
nplda|planned date
ladat|last call date
abhor|call horizon
strat|maintenance strategy|maintenance strategies
paket|maintenance package
zykl1|cycle length
zeieh|cycle unit
ilart|maintenance activity type
artpr|priority type
revnr|revision
gmvdt|date of completion of the notification|dates of completion
idat1|release date
idat2|technical completion date
idat3|closing date
point|measuring point
mpobj|object of the measuring point|objects of measuring points
psort|measuring point position
mdocm|measurement document
readg|reading
recdv|meter reading value
recdu|reading unit
idate|measurement date
itime|measurement time
cdiff|counter difference
mrmax|upper limit
mrmin|lower limit
indct|counter indicator
desir|target value
cntrr|counter reading
gwldt_i|warranty start date
gwlen|warranty end date
elief|supplier of the equipment|suppliers of the equipment
kunde|end customer
sttxt|status text
stsma|status profile
stat|status|=
txt04|status code
txt30|status name
inact|inactive indicator
estat|company-defined status|=
# warehouse
tanum|transfer order
tapos|transfer order item
tbnum|transfer requirement
tbpos|transfer requirement item
vltyp|source storage type
vlpla|source storage bin
vlenr|source storage unit
nltyp|destination storage type
nlpla|destination storage bin
nlenr|destination storage unit
vsolm|planned source quantity|planned source quantities
nsolm|planned destination quantity|planned destination quantities
nista|actual destination quantity|actual destination quantities
vista|actual source quantity|actual source quantities
vsola|planned source quantity in alternative unit|planned source quantities in alternative unit
ndifm|difference quantity|difference quantities
gesme|total stock|=
einme_l|quantity to be put away|quantities to be put away
ausme_l|quantity to be picked|quantities to be picked
verme|available stock|=
bestq|stock category|stock categories
skzue|putaway block
skzua|removal block
skzsi|inventory block
kzler|bin empty indicator
kzvol|bin full indicator
lptyp|storage bin type
lgber|storage section
lgtyp|storage type
lenum|storage unit
letyp|storage unit type
bwlvs|warehouse movement type
trart|transfer type
kquit|confirmed indicator
qdatu|confirmation date
qname|confirmed by|confirmed by
pquit|item confirmed indicator
refnr|group
wdatu|goods receipt date
lznum|additional reference
btanr|transfer order
nidru|print indicator
queue|warehouse queue
exidv|handling unit
exidv2|second handling unit number
vhilm|packaging material
vhart|packaging material type
vemng|packed quantity|packed quantities
vemeh|unit of the packed quantity|units of packed quantities
tarag|tare weight
magew|allowed weight
sscc|shipping container code
wave|picking wave
who|warehouse order
tostat|warehouse task status|=
procty|warehouse process type
huident|handling unit
vsolm_w|planned quantity|planned quantities
rsrc|resource
# personnel
plans|position
stell|job
orgeh|organizational unit
werks_p|personnel area
sbmod|administrator group
sacha|payroll administrator
sachz|time administrator
sachp|personnel administrator
vdsk1|organizational key
ansvh|work contract
mstbr|supervisor area
ename|employee name
vorna|first name
nachn|last name
cname|full name
gesch|gender
natio|nationality|nationalities
famst|marital status|=
anzkd|number of children|=
usrid|user ID of the employee|user IDs of employees
usrid_long|e-mail address|e-mail addresses
usrty|contact type
schkz|work schedule rule
arbst|daily working hours|=
wostd|weekly working hours|=
wkwdy|weekly working days|=
empct|employment percentage
teilk|part-time indicator
zterf|time management status|=
bsgrd|capacity utilization level
divgv|working hours per payroll period|=
ansal|annual salary|annual salaries
trfar|pay scale type
trfgb|pay scale area
stvor|date of the next increase|dates of the next increase
lga01|first wage type
bet01|first wage type amount
preas|reason for change|reasons for change
itxex|text exists indicator
awart_t|absence type
abwtg|absence days|=
abrtg|payroll days|=
abrst|payroll hours|=
kaltg|calendar days|=
stdaz|number of hours|=
beguz|start time
enduz|end time
ktart|quota type
anzhl_q|quota amount
kverb|quota used|=
desta|deduction start date
deend|deduction end date
ldate|time event date
ltime|time event time
satza|time event type
zausw|time card number
terid|terminal
dallf|day assignment
skostl|sender cost center
rkostl|receiver cost center
raufnr|receiving order
rproj|receiving project element
rnplnr|receiving network
lstnr|activity number
arbkorr|hours
workdate|work date
catshours|hours
catsamount|amount
apnam|approved by|approved by
apdat|approval date
belnr_c|time sheet document
refbelnr|reference document
status_c|time sheet status|=
persa|personnel area
fpbeg|payroll period start
fpend|payroll period end
abrjr|payroll year
abrpr|payroll period
paydt|payment date
payty|payroll type
payid|payroll identifier
seqnr|payroll result
srtza|result status|=
permo|period parameters
molga|country grouping
pabrj|payroll year
pabrp|payroll period
rgdir|payroll result directory|payroll result directories
trip_no|trip
tripno|trip
datv1|trip start date
datb1|trip end date
uhrv1|trip start time
uhrb1|trip end time
kunde_t|reason for the trip|reasons for trips
zort1|destination
zland|trip country|trip countries
exp_type|expense type
spkzl|expense type
sum_reimbu|reimbursement amount
antrg|approval status|=
abrec|settlement status|=
uebrf|transfer status|=
perio_t|trip period
# project
pspid|project
pspnr|project element
posid|project element
poski|short project number
prart|project type
pspri|priority|priorities
stufe|hierarchy level
belkz|account assignment element indicator
plakz|planning element indicator
fakkz|billing element indicator
vernr|person responsible|persons responsible
verna|name of the person responsible|names of persons responsible
astnr|applicant
astna|applicant name
plfaz|basic start date
plsez|basic finish date
pstrt|basic start date
pende|basic finish date
nplnr|network
mlst_no|milestone
mlstn|milestone
fproz|percentage of completion|percentages of completion
wlp|project cost
# cross-application, users, documents
kappl|application
kschl_n|output type
nast_vstat|output status|=
objky|object key
aende|change output indicator
nacha|transmission medium
anzal|number of copies|=
ldest|printer
dsnam|print job name
dimme|print immediately|=
delet|delete after printing|=
tdid|text type
tdname|text key
tdobject|text object
tdspras|text language
tdline|text line
tdformat|text format
mestyp|message type
mescod|message variant
idoctyp|message structure
idoctp|message structure
cimtyp|message extension
direct|message direction
status_i|message status|=
rcvpor|receiving port
rcvprt|type of the receiving partner|types of receiving partners
rcvpfc|receiving partner role
sndpor|sending port
sndprt|type of the sending partner|types of sending partners
sndpfc|sending partner role
credat|creation date
cretim|creation time
refint|interchange reference
refmes|message reference
arckey|archive key
hlevel|hierarchy level
psgnum|parent segment
stapa1|first message detail|=
stapa2|second message detail|=
stamid|message class|message classes
stamno|message number
statxt|status text
wi_id|workflow task
wi_stat|workflow task status|=
wi_aagent|current processor
wi_cd|workflow creation date
wi_ct|workflow creation time
wi_rh_task|workflow task type
wi_text|workflow task text
wi_prio|workflow priority|workflow priorities
wi_led|latest end date
top_wi_id|workflow instance
objtype|object type
objkey|object key
event|event
creator|triggered by|triggered by
bname_u|user
ustyp|user type
gltgv|valid-from date
gltgb|valid-to date
trdat|last sign-in date
ltime_u|last sign-in time
pwdstate|password status|=
pwdlgndate|last password sign-in date
agr_name|authorization role
from_dat|valid-from date
to_dat|valid-to date
profile|authorization profile
objct|authorization object
auth|authorization
accnt|account number
persnumber_u|person
department|department
nrrangenr|number range interval
nrlevel|current number
fromnumber|first number of the range|first numbers of ranges
tonumber|last number of the range|last numbers of ranges
sprsl|language
langu|language
arbgb|message class|message classes
msgnr|message number
sdlstrtdt|scheduled start date
sdlstrttm|scheduled start time
strtdate|start date
enddate|end date
endtime|end time
sdluname|scheduled by|scheduled by
progname|program
variant|selection variant
rfcdest|target system
logsys|logical system
sysid|system
sysnam|system name
mandt_s|client
opti|selection option
sign|include/exclude indicator
low|lower value
high|upper value
numb|sequence number
objectid_c|changed object
username|changed by|changed by
fname|field
chngind|change type
dokar|document type
doknr|document
dokvr|document version
doktl|document part
dokst|document status|=
ar_object|archive document type
arc_doc_id|archived document
sap_object|business object type
object_id|object
crdat|creation date
crnam|created by|created by
ersda|creation date
erfdat|entry date
erfnam|entered by|entered by
erzeit|creation time
erzet|creation time
laeda|last change date
aezet|change time
aenam|changed by|changed by
uzeit|time
usrnm|user
tstmp|date and time|dates and times
timestamp|date and time|dates and times
created_at|creation time
created_on|creation date
created_by|created by|created by
changed_at|change time
changed_on|change date
changed_by|changed by|changed by
last_changed|last change
bezei|description
vtext|description
bezeich|description
ltxt|long text
txtlg|long text
txtmd|medium text
txtsh|short text
stext|short text
short|abbreviation
desc40|description
abvtx|distribution channel name
butxt_c|company name
ktopl_c|chart of accounts|charts of accounts
landx|country name
msehi|unit of measure|units of measure
msehl|unit of measure name|unit of measure names
zaehl|numerator
nennr|denominator
gdatu|valid-from date
ukurs|exchange rate
ffact|from-currency ratio
tfact|to-currency ratio
fcurr|from currency|from currencies
tcurr|to currency|to currencies
kurst|exchange rate type
ltext_w|currency name
currdec|decimal places|=
monwaer|monthly currency
# common shapes of API structures
comp_code|company code
sales_org|sales organization
distr_chan|distribution channel
purch_org|purchasing organization
pur_group|purchasing group
doc_type|document type
doc_date|document date
pstng_date|posting date
fisc_year|fiscal year
fis_period|posting period
ref_doc_no|reference document
header_txt|header text
itemno_acc|line item
item_text|item text
gl_account|G/L account
costcenter|cost center
cost_center|cost center
profit_ctr|profit center
orderid|order
wbs_element|project element
wbs_elem|project element
network|network
activity|activity|activities
vendor|supplier
vendor_no|supplier
customer_no|customer
material|material
plant|plant
stge_loc|storage location
batch|batch|batches
move_type|movement type
entry_qnt|entered quantity|entered quantities
entry_uom|entered unit of measure|entered units of measure
amt_doccur|amount in document currency|amounts in document currency
amt_base|tax base amount
tax_code|tax code
net_price|net price
gross_amount|gross amount
net_amount|net amount
tax_amount|tax amount
price_unit|price unit
currency_iso|currency|currencies
po_number|purchase order
po_item|purchase order item
preq_no|purchase requisition
preq_item|purchase requisition item
salesdocument|sales order
salesorder|sales order
delivery|delivery|deliveries
deliv_numb|delivery|deliveries
deliv_item|delivery item
req_date|requested date
req_qty|requested quantity|requested quantities
target_qty|target quantity|target quantities
updateflag|change indicator
log_msg_no|log message number
log_no|log number
row_id|row number
msgty|message severity|message severities
msgv1|message detail|message details
msgv2|message detail|message details
msgv3|message detail|message details
msgv4|message detail|message details
message_v1|message detail|message details
message_v2|message detail|message details
message|message text
`;

const rows = parseRows(ROWS);

/** "statuses", "countries", "units of measure": the noun in front takes the plural; "hours" is one already. */
const pluralOf = (words: string): string => {
  const [, noun, rest] = /^(.+?)( (?:of|in|for|from|to|per|with|by|on|at) .+)?$/.exec(words)!;
  const many = /[^su]s$/.test(noun) ? noun : /(?:s|x|z|ch|sh)$/.test(noun) ? `${noun}es` : /[^aeiou]y$/.test(noun) ? `${noun.slice(0, -1)}ies` : `${noun}s`;
  return `${many}${rest ?? ''}`;
};

/** Field or data element → business word. Keys are lower case. */
export const BUSINESS_FIELDS: Readonly<Record<string, FieldTerm>> = Object.freeze(Object.fromEntries(
  rows.map(([key, singular, plural]) => [key, { singular, plural: plural === '=' ? singular : plural || pluralOf(singular) }]),
));

/**
 * What a fixed value of a field means — only values SAP delivers with one meaning for every system, or the movement types
 * of the standard delivery. A value a company configures (an order type, a release code) is not listed.
 *
 * `field | value=meaning; value=meaning`.
 */
const VALUE_ROWS = `
ok_code|BACK=Back;EXIT=Exit;CANC=Cancel;CANCEL=Cancel;SAVE=Save;ENTR=Enter;ENTER=Enter;EXEC=Execute;POST=Post;DELE=Delete;PRINT=Print;PRNT=Print;REFR=Refresh;REFRESH=Refresh;HELP=Help
okcode|BACK=Back;EXIT=Exit;CANC=Cancel;CANCEL=Cancel;SAVE=Save;ENTR=Enter;ENTER=Enter;EXEC=Execute;POST=Post;DELE=Delete;PRINT=Print;PRNT=Print;REFR=Refresh;REFRESH=Refresh;HELP=Help
save_ok|BACK=Back;EXIT=Exit;CANC=Cancel;CANCEL=Cancel;SAVE=Save;ENTR=Enter;ENTER=Enter;EXEC=Execute;POST=Post;DELE=Delete;PRINT=Print;PRNT=Print;REFR=Refresh;REFRESH=Refresh;HELP=Help
ucomm|BACK=Back;EXIT=Exit;CANC=Cancel;CANCEL=Cancel;SAVE=Save;ENTR=Enter;ENTER=Enter;EXEC=Execute;POST=Post;DELE=Delete;PRINT=Print;PRNT=Print;REFR=Refresh;REFRESH=Refresh;HELP=Help
fcode|BACK=Back;EXIT=Exit;CANC=Cancel;CANCEL=Cancel;SAVE=Save;ENTR=Enter;ENTER=Enter;EXEC=Execute;POST=Post;DELE=Delete;PRINT=Print;PRNT=Print;REFR=Refresh;REFRESH=Refresh;HELP=Help
answer|1=first button;2=second button;J=yes;Y=yes;N=no;A=cancelled
answ|1=first button;2=second button;J=yes;Y=yes;N=no;A=cancelled
antwort|1=first button;2=second button;J=yes;Y=yes;N=no;A=cancelled
bwart|101=goods receipt;102=reversal of goods receipt;103=goods receipt into blocked stock;105=release from blocked stock;122=return to supplier;161=return purchase order;201=issue to a cost center;202=reversal of issue to a cost center;221=issue to a project;261=issue to an order;262=reversal of issue to an order;281=issue to a network;301=transfer between plants;303=removal for plant transfer;305=receipt of plant transfer;309=change of material;311=transfer between storage locations;321=release from quality inspection;322=transfer to quality inspection;343=release from blocked stock;344=transfer to blocked stock;411=transfer from special stock;413=transfer to sales order stock;453=release of customer returns;501=receipt without purchase order;521=receipt without production order;531=receipt of by-product;541=transfer to subcontractor;542=return from subcontractor;543=consumption at the subcontractor;551=scrapping;552=reversal of scrapping;561=initial stock entry;601=goods issue for delivery;602=reversal of goods issue for delivery;641=stock transfer to in-transit;643=cross-company stock transfer;651=customer return;653=customer return to unrestricted stock;657=customer return to blocked stock;701=inventory gain;702=inventory loss;711=inventory loss;712=inventory gain
vbtyp|A=inquiry;B=quotation;C=order;D=item proposal;E=scheduling agreement;F=scheduling agreement with external service;G=contract;H=returns;I=order without charge;J=delivery;K=credit memo request;L=debit memo request;M=invoice;N=invoice cancellation;O=credit memo;P=debit memo;Q=picking request;R=goods movement;S=credit memo cancellation;T=returns delivery;U=pro forma invoice;V=purchase order;5=intercompany invoice;6=intercompany credit memo;7=shipping notification
bstyp|F=purchase order;B=purchase requisition;A=request for quotation;K=contract;L=scheduling agreement
bstat|A=clearing document;B=reset clearing document;D=recurring entry;M=sample document;S=noted item;V=parked document;W=parked for approval;Z=parked, then deleted
bstat_d|A=clearing document;B=reset clearing document;D=recurring entry;M=sample document;S=noted item;V=parked document;W=parked for approval
koart|A=asset;D=customer;K=supplier;M=material;S=G/L account
cmgst|A=approved;B=not approved;C=approved, partially released;D=released by a person
vgabe|1=goods receipt;2=invoice receipt;3=subsequent debit;4=down payment;9=service entry
bewtp|E=goods receipt;Q=invoice receipt;D=service entry;A=down payment;L=delivery note;R=returns
pstyp|0=standard;2=consignment;3=subcontracting;5=third-party;7=stock transfer;9=service
epstp|0=standard;2=consignment;3=subcontracting;5=third-party;7=stock transfer;9=service
vprsv|S=standard price;V=moving average price
beskz|E=in-house production;F=external procurement;X=both procurement types
sobkz|E=sales order stock;K=supplier consignment;O=stock at the subcontractor;Q=project stock;V=returnable packaging at the customer;W=customer consignment
insmk|X=quality inspection;S=blocked;F=unrestricted;2=quality inspection;3=blocked
direct|1=outbound;2=inbound
edidc-status|51=not posted;53=posted;56=added with errors;60=syntax error;64=ready to be posted;68=closed without further processing;03=passed to the port;12=sent successfully;02=could not be passed to the port;30=ready to be sent
mestyp|ORDERS=purchase or sales order;ORDRSP=order confirmation;ORDCHG=order change;DESADV=shipping notification;INVOIC=invoice;MATMAS=material master;DEBMAS=customer master;CREMAS=supplier master;WMMBXY=goods movement;DELVRY03=delivery;FIDCC1=accounting document;FIDCC2=accounting document;GLMAST=G/L account;COSMAS=cost center;HRMD_A=employee data;PAYEXT=payment order;REMADV=payment advice;FINSTA=bank statement;DELFOR=delivery schedule;DELJIT=just-in-time call;SHPCON=shipping confirmation;WHSCON=stock confirmation;SHPORD=shipping order;PROACT=stock and sales data;LOIPRO=production order;BOMMAT=bill of material;PRICAT=price catalog;COND_A=price conditions;INFREC=purchasing info record;SRCLST=source list;ACC_DOCUMENT=accounting document;STATUS=message status
msgty|S=success;I=information;W=warning;E=error;A=termination
sign|I=include;E=exclude
updkz|I=new;U=changed;D=deleted
updateflag|I=new;U=changed;D=deleted
chngind|I=created;U=changed;D=deleted;E=deleted as single field
bdart|AR=order reservation;SB=dependent requirement;MR=manual reservation
delkz|WB=plant stock;BA=purchase requisition;BE=purchase order;PA=planned order;FE=production order;VC=sales order;VJ=delivery;AR=order reservation;SB=dependent requirement;SH=safety stock;PP=planned demand;LE=delivery schedule line
autyp|01=internal order;10=production order;20=network;30=maintenance order;40=process order
konty|KS=cost center;OR=order;PR=project element;SK=G/L account;FX=asset;NV=network
xnull|X=zero count
vbtyp_n|C=order;J=delivery;M=invoice;O=credit memo;R=goods movement;H=returns;K=credit memo request;N=invoice cancellation;T=returns delivery
vbtyp_v|C=order;J=delivery;M=invoice;G=contract;B=quotation;H=returns
stat2|0=left the company;1=inactive;2=retired;3=active
gesch|1=male;2=female
satza|P10=clock-in;P20=clock-out;P15=start of break;P25=end of break;P01=clock-in or clock-out
otype|O=organizational unit;S=position;C=job;P=person;K=cost center;US=user
relat|002=reports to;003=belongs to;008=holder;011=cost center assignment;012=manages
wi_stat|READY=ready;SELECTED=reserved;STARTED=in process;COMPLETED=completed;ERROR=in error;CANCELLED=cancelled;COMMITTED=executed;WAITING=waiting;CHECKED=in preparation
nast_vstat|0=not processed;1=processed successfully;2=processed with errors
vstat|0=not processed;1=processed successfully;2=processed with errors
nacha|1=printout;2=fax;4=telex;5=external send;6=EDI;7=mail;8=special function;9=event;A=message distribution
parvw|AG=sold-to party;WE=ship-to party;RE=bill-to party;RG=payer;SP=forwarding agent;LF=supplier;AP=contact person;VE=sales employee
koaid|A=discount or surcharge;B=price;D=tax;C=expense reimbursement
rfbsk|A=blocked for forwarding to accounting;C=posting document created;D=not relevant for accounting;E=cancelled
trart|E=putaway;A=picking;U=posting change
bestq|Q=quality inspection;S=blocked;R=returns
ustyp|A=person;B=technical user;C=communication user;L=reference user;S=service user
eqtyp|M=machine;P=production tool;F=vehicle;Q=test equipment;S=customer equipment
msaus|X=breakdown
steus|PP01=in-house operation;PP02=external operation
plnty|N=routing;2=master recipe;A=maintenance task list;E=equipment task list;T=functional location task list;Q=inspection plan;R=rate routing;S=reference operation set
mbewertg|A=accepted;R=rejected
vbewertung|A=accepted;R=rejected
herkunft|01=goods receipt;03=in-process;04=goods receipt from production;05=other goods receipt;08=stock transfer;09=recurring inspection;10=delivery;89=manual;14=maintenance
stlty|M=material;K=sales order;E=equipment;T=functional location;P=project
xbilk|X=balance sheet
shkzg|S=debit;H=credit
drcrk|S=debit;H=credit
beknz|S=debit;H=credit;L=credit
lvorm|X=marked for deletion
loekz|L=deleted;S=blocked;X=marked for deletion
banpr|05=release completed;03=in release;08=release rejected
stat|I0001=created;I0002=released;I0009=confirmed;I0010=partially confirmed;I0012=delivered;I0043=locked;I0045=technically completed;I0046=closed;I0068=outstanding notification;I0070=notification in process;I0072=notification completed;I0076=deletion flag set
procstat|02=active;03=in release;05=release completed;08=rejected
`;

const parseValues = (cell: string): Record<string, string> => Object.fromEntries(cell.split(';').map((p) => p.split('=').map((x) => x.trim())).filter((p) => p.length === 2));

/** Field → value → meaning. Values are upper case. */
export const BUSINESS_FIELD_VALUES: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.freeze(Object.fromEntries(
  parseRows(VALUE_ROWS).map(([field, cell]) => [field, Object.freeze(parseValues(cell))]),
));

const own = <T,>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);

/** The word for a field or a data element, or undefined. */
export function businessFieldOf(field: string): FieldTerm | undefined {
  return own(BUSINESS_FIELDS, field.trim().toLowerCase());
}

/** What a fixed value of a field means, or undefined. */
export function businessValueOf(field: string, value: string): string | undefined {
  const values = own(BUSINESS_FIELD_VALUES, field.trim().toLowerCase());
  return values ? own(values, value.trim().toUpperCase()) : undefined;
}

/** Keys that stand twice in the data — an error (`tests/engine-390-language.spec.ts`). */
export const DUPLICATE_FIELD_ROWS: readonly string[] = rows.map((r) => r[0]).filter((k, i, all) => all.indexOf(k) !== i);

/** Fields added for engine 3.9.1. Same format and provenance. */
const ROWS_391 = `
validto|end of validity|ends of validity
validfrom|start of validity|starts of validity
adat|reading date
ahnr|request number
abrvw|usage of the item
aktnr|promotion
andat|creation date
anfnr|request for quotation
aplfl|sequence
ardau|duration
arbei|work
aufps|order item
avprs|average price
bahns|railway station
bankk|bank key
beikz|provided by the customer
blckd|blocked
bnddt|quotation valid-to date
bsgru|reason for ordering
bztxt|district
cumlm|quantity in the interval
empfb|receiving plant
empst|receiving point
expirydate|expiry date
faksp|billing block of the item
fixkz|fixed
gueab|valid-from date
instn|installation
katr1|customer attribute 1
katr2|customer attribute 2
katr3|customer attribute 3
katr4|customer attribute 4
katr5|customer attribute 5
klabc|customer classification
klmeng|confirmed quantity
kobli|commitments
lfmng|minimum delivery quantity
lichn|supplier batch
lifsp|delivery block of the schedule line
losmg|lot size
manum|task number
mbdat|material availability date
mfrgr|material freight group
obknr|object list number
panum|package number
prdha|product hierarchy
pruefl|inspection lot
qmgrp|code group
qmcod|damage code
qndat|notification completion date
raube|storage condition
refdt|reference date
rfposnr|reference item
ruest|setup time
schzw|payment method
shtyp|shipment type
spdnr|carrier
swenr|building complex
tdlnr|carrier
tempb|temperature condition
terms|terms of delivery
umvkz|sales unit numerator
umvkn|sales unit denominator
wertn|value
wmeng|requested quantity
ztext|text
zukri|allocation criterion
stoff|hazardous substance number
gefst|hazardous substance
xchar|batch management required
sernp|serial number profile
lgbkz|storage section
eprio|withdrawal priority
stprs|standard price
verpr|moving average price
salk3|stock value
lbkum|valued stock
umlmc|stock in transfer
speme|blocked stock
insme|stock in quality inspection
einme|restricted stock
retme|returns stock
trame|stock in transit
bstmg|order quantity
wemng|received quantity
remng|invoiced quantity
rueck|confirmation number
rmzhl|confirmation counter
lmnga|confirmed yield
xmnga|scrap quantity
rmnga|rework quantity
ism01|confirmed activity 1
gmnga|total confirmed yield
gmein|unit of the order
glvor|business transaction
stgrd|reversal reason
awsys|source system
rassc|trading partner
hslvt|balance carried forward
racct|G/L account
gkoar|type of the offsetting account
spgrp|price block
spgrm|quantity block
spgrt|date block
spgrg|order price quantity block
spgrq|quality inspection block
lst_actdt|actual date
umdat|rescheduling date
auskt|exception message
auffx|firmed
gsmng|planned quantity
bstmi|minimum lot size
bstma|maximum lot size
bstfe|fixed lot size
bstrf|rounding value
mabst|maximum stock level
plzyk|planning cycle
beskz|procurement type
sobsl|special procurement
fhori|scheduling margin key
wzeit|total replenishment lead time
dzeit|in-house production time
webaz|goods receipt processing time
pkbst|kanban status
pknum|control cycle
behaz|number of kanban bins
behmg|quantity per kanban
payend|end of the payment
dar01|date
plmin|quantity sign
vbtyp_n|category of the following document
vbtyp_v|category of the preceding document
aenst|change status
sumid|total qualifier
cdchgid|change type
attyp|material category
auldt|sold on
usrc1|user field 1
usrc2|user field 2
usrd1|user date 1
xrech|invoice
poart|item type
abgru|reason for rejection
perfk|invoicing schedule
zwende|end of use
posid|WBS element
prart|project type
pspnr|WBS element
objnr|status object
stat|status
inact|inactive
warpl|maintenance plan
wapos|maintenance item
abnum|call number
nplda|planned date
horda|call date
termk|scheduling indicator
eqart|type of the technical object
ingrp|planner group
iwerk|maintenance planning plant
swerk|maintenance plant
stort|location
msgrp|room
beber|plant section
abckz|criticality
datab|valid-from date
datbi|valid-to date
kbetr|condition amount
konwa|condition currency
kpein|condition pricing unit
knumh|condition record
kschl|condition type
kappl|application
kotabnr|condition table
bonus|bonus
boart|agreement type
abrex|external description of the agreement
stceg|VAT registration number
stcd1|tax number 1
stcd2|tax number 2
xegld|EU member state
gsber|business area
segment|segment
prctr|profit center
fkber|functional area
geber|fund
fistl|funds center
fipex|commitment item
grant_nbr|grant
augdt|clearing date
augbl|clearing document
zfbdt|baseline date for payment
zbd1t|days for cash discount 1
zbd2t|days for cash discount 2
zbd3t|net payment days
zbd1p|cash discount percentage 1
zbd2p|cash discount percentage 2
skfbt|amount eligible for cash discount
sknto|cash discount amount
wskto|cash discount amount
mansp|dunning block
manst|dunning level
madat|last dunning date
mahns|dunning level
maber|dunning area
zlspr|payment block
zlsch|payment method
hbkid|house bank
hktid|bank account
bvtyp|partner bank type
rebzg|invoice reference
umskz|special G/L indicator
umsks|special G/L transaction class
bstat|document status
stblg|reversal document
stjah|year of the reversal document
xreversal|reversal
usnam|user
tcode|transaction
cpudt|entry date
cputm|entry time
aedat|change date
ernam|created by
erdat|creation date
erzet|creation time
aenam|changed by
laeda|last change date
lvorm|deletion flag
loekz|deletion indicator
elikz|delivery completed
erekz|final invoice
wepos|goods receipt expected
repos|invoice expected
webre|invoice verification based on goods receipts
xersy|evaluated receipt settlement
frgke|release status
frgzu|release state
frggr|release group
frgsx|release strategy
procstat|processing status
memory|incomplete
uebto|overdelivery tolerance
untto|underdelivery tolerance
uebtk|unlimited overdelivery
bednr|requirement tracking number
afnam|requisitioner
banfn|purchase requisition
bnfpo|requisition item
ekgrp|purchasing group
ekorg|purchasing organization
infnr|purchasing info record
idnlf|supplier material number
konnr|contract
ktpnr|contract item
etenr|schedule line
eindt|delivery date
slfdt|statistical delivery date
mahnz|number of reminders
`;

export const BUSINESS_FIELDS_391: Readonly<Record<string, FieldTerm>> = Object.freeze(Object.fromEntries(
  parseRows(ROWS_391).filter(([key]) => !own(BUSINESS_FIELDS, key)).map(([key, singular, plural]) => [key, { singular, plural: plural || pluralOf(singular) }]),
));

/** The word for a field only engine 3.9.1 reads. */
export function businessFieldOf391(field: string): FieldTerm | undefined {
  return own(BUSINESS_FIELDS_391, field.trim().toLowerCase());
}
