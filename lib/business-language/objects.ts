import { parseRows } from './rows';

/**
 * Business objects of the library: which SAP table holds what, in business words, and the process area it belongs to.
 *
 * Provenance: the words of this file, `fields.ts`, `activities.ts`, `words.ts`, `context-words.ts` and `glossary.data.ts`
 * were written by hand for this product from general professional knowledge of SAP processes; nothing in them was
 * collected by a script. `glossary-public.data.ts` and `glossary-names.data.ts` hold single terms and German-English word
 * pairs, partly from the public sources THIRD-PARTY-NOTICES.md names, imported by script and reviewed. Every sentence in
 * this folder is our own. Nothing here is copied or paraphrased from SAP documentation, from the short texts of SAP's
 * data dictionary, from a book or from a model archive. That a table holds the headers of sales orders is a fact; how this file calls them is our own wording.
 *
 * One row per table: `table | process area | one of it | several of it`. The plural may be left out where an "s" does it;
 * `=` repeats the singular (stock, data). Pure data, no model, readable by a client component.
 */

export type ProcessAreaId =
  | 'order-to-cash' | 'purchase-to-pay' | 'record-to-report' | 'plan-to-produce' | 'hire-to-retire' | 'warehouse'
  | 'maintenance' | 'quality' | 'project' | 'asset' | 'treasury' | 'master-data' | 'cross';

const SHORT: Readonly<Record<string, ProcessAreaId>> = Object.freeze({
  o2c: 'order-to-cash', p2p: 'purchase-to-pay', r2r: 'record-to-report', pp: 'plan-to-produce', hr: 'hire-to-retire',
  wm: 'warehouse', pm: 'maintenance', qm: 'quality', ps: 'project', aa: 'asset', tr: 'treasury', md: 'master-data', x: 'cross',
});

export interface BusinessObjectTerm {
  singular: string;
  plural: string;
  area: ProcessAreaId;
}

const ROWS = `
vbak|o2c|sales order
vbap|o2c|sales order item
vbep|o2c|schedule line
vbkd|o2c|sales order commercial data|=
vbpa|o2c|partner of the sales document|partners of the sales document
vbuk|o2c|sales document status|=
vbup|o2c|sales item status|=
vbfa|o2c|document flow entry|document flow
vbbe|o2c|open sales requirement
vbbs|o2c|summarized sales requirement
vbeh|o2c|earlier schedule line
vakpa|o2c|sales order by partner|sales orders by partner
vapma|o2c|sales order item by material|sales order items by material
vkdfs|o2c|document due for billing|documents due for billing
vbkpa|o2c|partner address of the sales document|partner addresses of the sales document
likp|o2c|delivery|deliveries
lips|o2c|delivery item
vbrk|o2c|billing document
vbrp|o2c|billing item
vbox|o2c|billing item for rebate|billing items for rebate
vbsk|o2c|collective processing run
vbss|o2c|document of the collective run|documents of the collective run
vttk|o2c|shipment
vttp|o2c|shipment item
vtts|o2c|shipment leg
vtfa|o2c|shipment document flow|=
vfkp|o2c|freight cost item
vfkk|o2c|freight cost document
vekp|o2c|handling unit
vepo|o2c|handling unit item
vbka|o2c|sales activity|sales activities
veda|o2c|contract term
fpla|o2c|billing plan
fplt|o2c|billing plan date
konv|o2c|price condition of the document|price conditions of the document
prcd_elements|o2c|price condition of the document|price conditions of the document
konh|o2c|price condition record
konp|o2c|price condition
konm|o2c|quantity scale of a price|quantity scales of prices
konw|o2c|value scale of a price|value scales of prices
kona|o2c|rebate agreement
kote001|o2c|rebate agreement by customer|rebate agreements by customer
a004|o2c|material price
a005|o2c|customer-specific price
a017|p2p|purchasing info record price
a018|p2p|purchasing info record price
a304|o2c|material price
a305|o2c|customer-specific price
knmt|o2c|customer material number
knkk|o2c|credit limit of the customer|credit limits
knka|o2c|central credit limit
s066|o2c|open order credit value
s067|o2c|open delivery and billing credit value
s001|o2c|customer sales figures|=
s004|o2c|sales figures by organization|=
ukmbp_cms_sgm|o2c|credit limit of the business partner|credit limits of business partners
ukm_item|o2c|credit exposure item
tvak|o2c|sales order type
tvapt|o2c|item category name
tvap|o2c|item category|item categories
tvakt|o2c|sales order type name
tvau|o2c|order reason
tvaut|o2c|order reason name
tvag|o2c|rejection reason
tvagt|o2c|rejection reason name
tvlk|o2c|delivery type
tvlkt|o2c|delivery type name
tvls|o2c|delivery block
tvlst|o2c|delivery block name
tvfk|o2c|billing type
tvfkt|o2c|billing type name
tvfs|o2c|billing block
tvfst|o2c|billing block name
tvko|o2c|sales organization
tvkot|o2c|sales organization name
tvtw|o2c|distribution channel
tvtwt|o2c|distribution channel name
tspa|o2c|division
tspat|o2c|division name
tvkbz|o2c|sales office assignment
tvkbt|o2c|sales office name
tvgrt|o2c|sales group name
tvst|o2c|shipping point
tvstt|o2c|shipping point name
tvsb|o2c|shipping condition
tvsbt|o2c|shipping condition name
tvro|o2c|route
tvrot|o2c|route name
trolz|o2c|route determination rule
tvkwz|o2c|plant allowed for a sales organization|plants allowed for sales organizations
tvta|o2c|sales area
tvsa|o2c|forwarding setting
tpar|o2c|partner role
tpart|o2c|partner role name
t685|o2c|condition type
t685a|o2c|condition type rule
t685t|o2c|condition type name
t683s|o2c|pricing step
t683v|o2c|pricing procedure assignment
t178|o2c|account assignment group
t171|o2c|sales district
t171t|o2c|sales district name
t151|o2c|customer group
t151t|o2c|customer group name
t188|o2c|price group
t189|o2c|price list type
tinc|o2c|incoterm
tinct|o2c|incoterm name
twlad|md|storage location address|storage location addresses
kna1|md|customer
knb1|md|customer data for the company code|=
knb4|r2r|payment history of the customer|=
knb5|r2r|customer dunning data|=
knbk|md|customer bank detail
knbw|md|customer withholding tax|=
knvv|md|customer sales data|=
knvp|md|customer partner function
knvk|md|contact person|contact persons
knvh|md|customer hierarchy|customer hierarchies
knvi|md|customer tax classification
knvl|md|customer tax licence
knva|md|unloading point
knvd|md|customer output setting
knas|md|customer VAT number
knza|md|alternative payer
lfa1|md|supplier
lfb1|md|supplier data for the company code|=
lfb5|r2r|supplier dunning data|=
lfbk|md|supplier bank detail
lfbw|md|supplier withholding tax|=
lfm1|md|supplier purchasing data|=
lfm2|md|supplier purchasing data by plant|=
lfas|md|supplier VAT number
lfza|md|alternative payee
wyt3|p2p|supplier partner role
wyt1|p2p|supplier sub-range
but000|md|business partner
but020|md|business partner address|business partner addresses
but021_fs|md|address usage
but050|md|business partner relationship
but051|md|contact person relationship
but0bk|md|business partner bank detail
but0id|md|business partner identification number
but100|md|business partner role
cvi_cust_link|md|link between business partner and customer|links between business partners and customers
cvi_vend_link|md|link between business partner and supplier|links between business partners and suppliers
dfkkbptaxnum|md|tax number
adrc|md|address|addresses
adrct|md|address note
adrp|md|person
adr2|md|telephone number
adr3|md|fax number
adr6|md|e-mail address|e-mail addresses
adrt|md|communication remark
mara|md|material
makt|md|material description
marc|md|material data for the plant|=
mard|x|stock by storage location|=
mardh|x|earlier stock by storage location|=
march|p2p|earlier plant stock|=
marm|md|alternative unit of measure|alternative units of measure
marv|p2p|open inventory period
mver|pp|consumption history|=
mvke|md|material sales data|=
mean|md|barcode number
mlan|md|material tax classification
mlgn|md|material warehouse data|=
mlgt|md|material storage type data|=
mapr|pp|forecast setting
mpgd_mass|md|planning material
mbew|x|material valuation|material valuations
mbewh|x|earlier material valuation
ebew|r2r|valuation of sales order stock|=
qbew|r2r|valuation of project stock|=
mkal|pp|production version
mchb|x|batch stock|=
mcha|p2p|batch of the plant|batches of the plant
mch1|p2p|batch|batches
mska|x|sales order stock|=
mspr|x|project stock|=
msku|p2p|customer consignment stock|=
mkol|x|supplier consignment stock|=
mslb|p2p|stock at the supplier|=
mssl|p2p|stock at the supplier in total|=
t134|md|material type
t134t|md|material type name
t023|md|material group
t023t|md|material group name
t137|md|industry sector
t141|md|material status|=
t141t|md|material status name
t179|md|product hierarchy level
t179t|md|product hierarchy name
t024|p2p|buyer group
t024d|pp|MRP controller
t024e|p2p|purchasing organization
t024w|p2p|plant of the purchasing organization|plants of the purchasing organization
t024f|pp|production scheduler
t025|r2r|valuation class|valuation classes
t025t|r2r|valuation class name
t001|r2r|company code
t001b|r2r|open posting period
t001k|r2r|valuation area
t001l|p2p|storage location
t001s|r2r|accounting clerk
t001w|md|plant
t001z|r2r|company code parameter
t156|p2p|movement type
t156t|p2p|movement type name
t157d|p2p|reason for movement|reasons for movement
t157e|p2p|movement reason name
t159l|p2p|physical inventory setting
eban|p2p|purchase requisition
ebkn|p2p|account assignment of the requisition|account assignments of the requisition
ekko|p2p|purchase order
ekpo|p2p|purchase order item
eket|p2p|delivery schedule|=
ekkn|p2p|account assignment of the purchase order|account assignments of the purchase order
ekbe|p2p|purchase order history|=
ekbz|p2p|delivery cost history|=
ekes|p2p|supplier confirmation
ekek|p2p|scheduling agreement release
ekeh|p2p|scheduling agreement release line
ekab|p2p|release order against a contract|release orders against contracts
ekpa|p2p|partner of the purchase order|partners of the purchase order
ekpv|p2p|shipping data of the purchase order|=
ekrs|p2p|expected goods receipt for invoicing|expected goods receipts for invoicing
ekub|p2p|stock transport order
eina|p2p|purchasing info record
eine|p2p|purchasing info record price
eord|p2p|source list
eipa|p2p|purchase price history|=
equk|p2p|quota arrangement
equp|p2p|quota arrangement item
essr|p2p|service entry sheet
eslh|p2p|service package
esll|p2p|service line
eskn|p2p|account assignment of the service entry|account assignments of the service entry
asmd|p2p|service master record
t16fs|p2p|release strategy|release strategies
t16fc|p2p|release code
t16fg|p2p|release group
t16fk|p2p|release status|=
t161|p2p|purchasing document type
t161t|p2p|purchasing document type name
t163k|p2p|account assignment category|account assignment categories
t163|p2p|purchasing item category|purchasing item categories
mkpf|x|goods movement
mseg|x|goods movement item
matdoc|x|goods movement
rkpf|p2p|reservation
resb|pp|component reservation
rbkp|p2p|supplier invoice
rseg|p2p|supplier invoice item
rbco|p2p|account assignment of the invoice|account assignments of the invoice
rbtx|p2p|tax of the supplier invoice|taxes of the supplier invoice
rbkp_blocked|p2p|blocked supplier invoice
rbdrseg|p2p|parked invoice item
rbkpb|p2p|invoice for background checking|invoices for background checking
rbselbest|p2p|purchase order chosen for the invoice|purchase orders chosen for the invoice
t169g|p2p|invoice tolerance limit
t169p|p2p|invoice verification setting
t169v|p2p|invoice default value
ikpf|p2p|physical inventory document
iseg|p2p|physical inventory count line
t064b|p2p|stock type name
bkpf|r2r|accounting document
bseg|r2r|accounting line item
bset|r2r|tax line item
bsec|r2r|one-time account data|=
bsed|r2r|bill of exchange|bills of exchange
acdoca|r2r|journal entry line
acdocp|r2r|plan data line
faglflexa|r2r|general ledger line item
faglflext|r2r|general ledger balance
fagl_splinfo|r2r|document split information|=
faglbsas|r2r|cleared general ledger item
faglbsis|r2r|open general ledger item
glt0|r2r|general ledger balance
glpca|r2r|profit center line item
glpct|r2r|profit center balance
bsid|r2r|open customer item
bsad|r2r|cleared customer item
bsik|r2r|open supplier item
bsak|r2r|cleared supplier item
bsis|r2r|open G/L item
bsas|r2r|cleared G/L item
bsip|r2r|duplicate invoice check entry|duplicate invoice check entries
bvor|r2r|cross-company posting
knc1|r2r|customer balance
knc3|r2r|customer balance of special transactions|customer balances of special transactions
lfc1|r2r|supplier balance
lfc3|r2r|supplier balance of special transactions|supplier balances of special transactions
vbkpf|r2r|parked accounting document
vbsegs|r2r|parked G/L item
vbsegk|r2r|parked supplier item
vbsegd|r2r|parked customer item
vbsegg|r2r|parked line item
bkdf|r2r|recurring entry|recurring entries
ska1|r2r|G/L account
skb1|r2r|G/L account of the company code|G/L accounts of the company code
skat|r2r|G/L account name
t003|r2r|document type
t003t|r2r|document type name
t004|r2r|chart of accounts|charts of accounts
t007a|r2r|tax code
t007s|r2r|tax code name
t007v|r2r|tax rate assignment
t009|r2r|fiscal year variant
t009b|r2r|fiscal year period
t030|r2r|automatic account assignment
t074|r2r|special G/L account
t041c|r2r|reversal reason
t043t|r2r|payment tolerance group
t043g|r2r|payment tolerance
t043s|r2r|payment tolerance
t053s|r2r|reason code
t053r|r2r|reason code
t052|r2r|payment terms|=
t052u|r2r|payment terms text
t052s|r2r|instalment plan
t059z|r2r|withholding tax code
t059p|r2r|withholding tax type
with_item|r2r|withholding tax item
t880|r2r|trading partner
t004t|r2r|chart of accounts name
tcurr|r2r|exchange rate
tcurf|r2r|exchange rate ratio
tcurv|r2r|exchange rate type
tcurc|r2r|currency|currencies
tcurt|r2r|currency name
tcurx|r2r|currency decimal places|=
tcurw|r2r|exchange rate type name
finsc_ledger|r2r|ledger
mhnk|r2r|dunning notice
mhnd|r2r|dunning item
mhnkh|r2r|dunning history|=
mahnv|r2r|dunning run
mahns|r2r|account blocked by the dunning run|accounts blocked by the dunning run
t047a|r2r|dunning procedure
t047b|r2r|dunning level
t047e|r2r|dunning form
t040s|r2r|dunning block reason
f150v|r2r|dunning run
reguh|tr|payment
regup|tr|paid item
reguv|tr|payment run
reguhm|r2r|payment medium
regut|tr|payment file
regus|r2r|account blocked by the payment run|accounts blocked by the payment run
payr|tr|cheque
pcec|r2r|cheque lot
t042|r2r|payment program setting
t042a|r2r|bank selection rule
t042b|r2r|paying company code
t042z|r2r|payment method
t042e|r2r|payment method of the company code|payment methods of the company code
t008|r2r|payment block reason
t008t|r2r|payment block name
febko|r2r|bank statement
febep|r2r|bank statement item
febre|r2r|bank statement note to payee|bank statement notes to payee
febvw|r2r|bank statement administration data|=
febcl|r2r|clearing data of the bank statement|=
t028b|r2r|bank statement assignment
t028g|r2r|bank transaction code
fdes|tr|planned cash movement
fdsb|tr|cash position
bnka|r2r|bank
bnkaz|r2r|bank
t012|r2r|house bank
t012k|r2r|house bank account
t012t|r2r|house bank account name
tiban|r2r|IBAN
sepa_mandate|r2r|direct debit mandate
anla|aa|fixed asset
anlb|aa|depreciation setting of the asset|depreciation settings of the asset
anlc|aa|asset value
anlp|aa|posted depreciation|=
anlz|aa|cost assignment of the asset|cost assignments of the asset
anlh|aa|main asset number
anlu|aa|company-specific asset field
anlt|aa|asset text
anek|aa|asset posting
anep|aa|asset line item
anea|aa|proportional asset value
ankt|aa|asset class name
anka|aa|asset class|asset classes
ankb|aa|depreciation area of the asset class|depreciation areas of the asset class
t093|aa|depreciation area
t093c|aa|asset accounting setting of the company code|asset accounting settings of the company code
t093d|aa|depreciation posting rule
t095|aa|asset balance sheet account
t095b|aa|asset depreciation account
tabw|aa|asset transaction type
tabwt|aa|asset transaction type name
taba|aa|depreciation run
t090na|aa|depreciation key
csks|r2r|cost center
cskt|r2r|cost center name
csku|r2r|cost element name
cska|r2r|cost element
cskb|r2r|cost element of the controlling area|cost elements of the controlling area
csla|r2r|activity type
cslt|r2r|activity type name
cssl|r2r|activity type of the cost center|activity types of the cost center
cost|r2r|activity price
cosp|r2r|primary cost|=
coss|r2r|secondary cost|=
coep|r2r|cost line item
cobk|r2r|controlling document
cosb|r2r|variance and accrual|variances and accruals
cobrb|r2r|settlement rule
cobra|r2r|settlement rule header
auak|r2r|settlement document
auaa|r2r|settlement receiver segment
aufk|pp|order
coas|r2r|internal order
cepc|r2r|profit center
cepct|r2r|profit center name
cepc_bukrs|r2r|company code of the profit center|company codes of the profit center
setheader|r2r|account or cost center group
setleaf|r2r|value of a group|values of a group
setnode|r2r|sub-group
setheadert|r2r|group name
tka01|r2r|controlling area
tka02|r2r|assignment of company code to controlling area|assignments of company codes to controlling areas
tkeb|r2r|operating concern
ce11000|r2r|profitability line item
keko|r2r|product cost estimate
keph|r2r|cost component split
ckis|r2r|cost estimate item
ckmlhd|r2r|material ledger record
ckmlcr|r2r|material ledger value
ckmlpp|r2r|material ledger quantity|material ledger quantities
ckmlprkeph|r2r|actual cost component
bppe|r2r|budget value
bpja|r2r|annual budget
bpge|r2r|overall budget
bpbk|r2r|budget document
bpej|r2r|budget line item
bpep|r2r|budget period line
fmci|r2r|commitment item
fmcit|r2r|commitment item name
fmfctr|r2r|funds center
fmfctrt|r2r|funds center name
fmfincode|r2r|fund
fmioi|r2r|commitment line
fmifiit|r2r|funds management line item
fmit|r2r|funds management total
fmbdt|r2r|budget total
fmbh|r2r|budget entry document
kblk|r2r|earmarked funds document
kblp|r2r|earmarked funds item
afko|pp|production order
afpo|pp|production order item
afvc|pp|order operation
afvv|pp|operation quantity and date|operation quantities and dates
afvu|pp|operation user field
afru|pp|confirmation
affl|pp|order sequence
affh|pp|production resource of the operation|production resources of the operation
affw|pp|goods movement with errors|goods movements with errors
afwi|pp|goods movement of the confirmation|goods movements of the confirmation
afab|pp|network link
afih|pm|maintenance order
plaf|pp|planned order
mdkp|pp|MRP result
mdtb|pp|MRP element
mdlv|pp|MRP area
mdma|pp|material planned by MRP area|materials planned by MRP area
mdvm|pp|planning file entry|planning file entries
dbvm|pp|planning file entry|planning file entries
pbim|pp|planned independent requirement
pbed|pp|planned demand|=
pbhi|pp|demand history|=
mast|pp|bill of material assignment
stko|pp|bill of material|bills of material
stpo|pp|bill of material item
stas|pp|bill of material selection|=
stpu|pp|bill of material sub-item
stzu|pp|bill of material history|=
kdst|pp|sales order bill of material|sales order bills of material
eqst|pm|equipment bill of material|equipment bills of material
tpst|pm|functional location bill of material|functional location bills of material
mapl|pp|routing assignment
plko|pp|routing
plpo|pp|routing operation
plas|pp|selected routing operation
plfl|pp|routing sequence
plmz|pp|component of the operation|components of the operation
plfh|pp|production resource
plwp|pm|maintenance package assignment
plmk|qm|inspection characteristic of the plan|inspection characteristics of the plan
crhd|pp|work center
crtx|pp|work center name
crca|pp|work center capacity|work center capacities
crco|pp|cost center of the work center|cost centers of the work center
kako|pp|capacity|capacities
kapa|pp|shift of the capacity|shifts of the capacity
kbed|pp|capacity requirement
kbko|pp|capacity requirement header
crvd_b|pp|tool link
crfh|pp|tool
t430|pp|control key
t437a|pp|order planning setting
t003o|pp|order type
t003p|pp|order type name
t399x|pp|order type setting of the plant|order type settings of the plant
tc24|pp|person responsible for the work center|persons responsible for the work center
t435|pp|standard text key
safk|pp|run schedule
blpk|pp|backflush document
blpp|pp|backflush item
blpr|pp|repetitive manufacturing record
ser01|pp|serial number of a delivery|serial numbers of deliveries
ser02|pp|serial number of a maintenance contract|serial numbers of maintenance contracts
ser03|pp|serial number of a goods movement|serial numbers of goods movements
ser05|pp|serial number of a production order|serial numbers of production orders
objk|pp|serial number assignment
equi|pm|equipment|=
equz|pm|equipment installation period
eqkt|pm|equipment description
eqbs|pm|equipment stock information|=
iflot|pm|functional location
iflotx|pm|functional location description
iflos|pm|functional location label
iloa|pm|location and account assignment|locations and account assignments
qmel|pm|notification
qmfe|pm|defect of the notification|defects of the notification
qmur|pm|cause of the defect|causes of the defect
qmsm|pm|task of the notification|tasks of the notification
qmma|pm|activity of the notification|activities of the notification
qmih|pm|maintenance notification
viqmel|pm|notification
viaufks|pm|maintenance order
viauf_afvc|pm|maintenance order operation
mpla|pm|maintenance plan
mpos|pm|maintenance item
mhis|pm|maintenance plan history|=
mhio|pm|maintenance call
mmpt|pm|maintenance cycle
imptt|pm|measuring point
imrg|pm|measurement reading
t351|pm|maintenance strategy|maintenance strategies
t351p|pm|maintenance package
t370t|pm|equipment category|equipment categories
t370k|pm|object type
t370k_t|pm|object type name
t357|pm|plant section
t024i|pm|maintenance planner group
t353i|pm|maintenance activity type
tq80|pm|notification type
tq80_t|pm|notification type name
t356|pm|priority|priorities
t356_t|pm|priority name
qals|qm|inspection lot
qave|qm|usage decision
qamr|qm|inspection result
qamv|qm|inspection characteristic
qase|qm|single inspection result
qasr|qm|sample result
qapp|qm|inspection point
qapo|qm|inspection operation
qmat|qm|inspection setting of the material|inspection settings of the material
qpmk|qm|master inspection characteristic
qpmt|qm|master inspection characteristic text
qpcd|qm|catalog code
qpct|qm|catalog code text
qpgr|qm|catalog code group
qpac|qm|usage decision code
qpam|qm|selected set of codes|selected sets of codes
qpdk|qm|sampling procedure
qdql|qm|quality level
qinf|qm|quality info record
qcvk|qm|quality certificate profile
qprs|qm|physical sample
qprn|qm|sample drawing
qmtb|qm|inspection method
tq30|qm|inspection type
tq30t|qm|inspection type name
prps|ps|project element
proj|ps|project
prhi|ps|project structure|=
prte|ps|project element date
prtx|ps|project text
mlst|ps|milestone
mlte|ps|milestone date
rpsco|ps|project cost total
prim|ps|project investment data|=
imak|ps|investment request
imzo|ps|investment programme assignment
impr|ps|investment programme position
jest|x|object status|object statuses
jsto|x|status profile of the object|status profiles of objects
jcds|x|status change
tj02|x|system status|=
tj02t|x|system status name
tj20|x|status profile
tj30|x|company-defined status|company-defined statuses
tj30t|x|company-defined status name
onr00|x|object number
ltak|wm|transfer order
ltap|wm|transfer order item
ltbk|wm|transfer requirement
ltbp|wm|transfer requirement item
lubu|wm|posting change
lqua|wm|storage bin stock|=
lagp|wm|storage bin
lein|wm|storage unit
link|wm|warehouse inventory document
linp|wm|warehouse inventory item
linv|wm|warehouse inventory count
mgef|wm|hazardous material record
t300|wm|warehouse
t300t|wm|warehouse name
t301|wm|storage type
t301t|wm|storage type name
t302|wm|storage section
t307|wm|storage bin type
t320|wm|warehouse of the storage location|warehouses of the storage locations
t333|wm|warehouse movement type
t331|wm|storage type control
t311|wm|group of transfer orders|groups of transfer orders
t340d|wm|warehouse default value
/scwm/ordim_o|wm|open warehouse task
/scwm/ordim_c|wm|confirmed warehouse task
/scwm/ordim_l|wm|warehouse task log|=
/scwm/who|wm|warehouse order
/scwm/lagp|wm|storage bin
/scwm/aqua|wm|available bin stock|=
/scwm/quan|wm|warehouse stock|=
/scwm/huhdr|wm|handling unit
/scwm/wave|wm|picking wave
/scwm/waveitm|wm|picking wave item
/scwm/tunit|wm|transport unit
/scwm/rsrc|wm|warehouse resource
/scwm/t300_md|wm|warehouse
/scwm/packmat|wm|packaging material
/scdl/db_proch_o|wm|outbound delivery order
/scdl/db_proci_o|wm|outbound delivery order item
/scdl/db_proch_i|wm|inbound delivery
/scdl/db_proci_i|wm|inbound delivery item
/scdl/db_refdoc|wm|reference document
pa0000|hr|personnel action
pa0001|hr|organizational assignment
pa0002|hr|personal data|=
pa0003|hr|payroll status|=
pa0006|hr|employee address|employee addresses
pa0007|hr|planned working time
pa0008|hr|basic pay|=
pa0009|hr|employee bank detail
pa0014|hr|recurring payment or deduction|recurring payments and deductions
pa0015|hr|additional payment
pa0016|hr|employment contract
pa0017|hr|travel privilege
pa0019|hr|task reminder
pa0021|hr|family member
pa0022|hr|education record
pa0023|hr|previous employer
pa0024|hr|skill
pa0027|hr|cost distribution
pa0041|hr|important employee date
pa0050|hr|time recording setting
pa0105|hr|employee contact detail
pa0185|hr|personal identification
pa0315|hr|time sheet default value
pa0416|hr|leave compensation
pa2001|hr|absence
pa2002|hr|attendance
pa2003|hr|substitution
pa2004|hr|availability time
pa2005|hr|overtime
pa2006|hr|leave quota
pa2007|hr|attendance quota
pa2010|hr|employee remuneration record
pa2011|hr|clock-in or clock-out time
pa2012|hr|time transfer
hrp1000|hr|organizational object
hrp1001|hr|organizational relationship
hrp1002|hr|organizational description
hrp1003|hr|department or staff indicator
hrp1005|hr|planned compensation|=
hrp1008|hr|account assignment of the organizational unit|account assignments of the organizational units
hrp1010|hr|authority and resource record
hrp1013|hr|employee group of the position|employee groups of the position
hrp1018|hr|cost distribution of the position|cost distributions of the position
hrp1026|hr|business event detail
hrp1028|hr|address of the organizational unit|addresses of the organizational units
hrp1035|hr|training schedule
hrus_d2|hr|substitution rule
hrus_h|hr|substitution
hrpy_rgdir|hr|payroll result directory|payroll result directories
t500p|hr|personnel area
t500l|hr|personnel country grouping
t501|hr|employee group
t501t|hr|employee group name
t503|hr|employee subgroup
t503t|hr|employee subgroup name
t503k|hr|employee subgroup
t508a|hr|work schedule rule
t510|hr|pay scale amount
t510n|hr|pay scale
t511|hr|wage type rule
t512t|hr|wage type name
t512w|hr|wage type valuation
t512z|hr|permitted wage type
t513s|hr|job title
t527x|hr|organizational unit name
t528t|hr|position name
t529a|hr|personnel action type
t529t|hr|personnel action name
t529u|hr|employment status name
t530|hr|reason for action|reasons for action
t530t|hr|action reason name
t549a|hr|payroll area
t549q|hr|payroll period
t549t|hr|payroll area name
t550a|hr|daily work schedule
t551a|hr|period work schedule
t552a|hr|monthly work schedule
t554s|hr|absence type
t554t|hr|absence type name
t556a|hr|leave quota type
t559l|hr|quota deduction rule
t569v|hr|payroll control record
t582a|hr|personnel record type
t591a|hr|personnel record subtype
t596l|hr|reporting time type
t001p|hr|personnel subarea
t510g|hr|pay scale area
teven|hr|time event
pevst|hr|payroll posting run
pevsh|hr|status of the payroll posting run|=
ppdhd|hr|payroll posting document
ppdit|hr|payroll posting line
pcalac|hr|payroll run
pcl1|hr|time and travel cluster
pcl2|hr|payroll result
pcl4|hr|personnel change document
catsdb|hr|time sheet entry|time sheet entries
catsco|hr|transferred time sheet entry|transferred time sheet entries
tcats|hr|time sheet profile
ptrv_head|hr|business trip
ptrv_perio|hr|trip period
ptrv_srec|hr|travel receipt
ptrv_shdr|hr|trip total
ptrv_scos|hr|trip cost assignment
ftpt_req_head|hr|travel request
ptreq_header|hr|leave request
ptreq_items|hr|leave request item
ptreq_attabsdata|hr|requested absence
vtbfha|tr|financial transaction
vtbfhapo|tr|cash flow of the financial transaction|cash flows of financial transactions
vtbfinko|tr|financial transaction condition
vdarl|tr|loan
vdbeki|tr|loan document
vdbepi|tr|loan document item
at10|tr|financial transaction type
vicncn|x|real estate contract
vicdcond|x|contract condition
vibdbe|x|business entity|business entities
vibdro|x|rental object
vibdpr|x|property|properties
vibdbu|x|building
ever|x|utility contract
eanl|x|utility installation
eabl|x|meter reading
eablg|x|meter reading reason
erch|x|utility bill
evbs|x|premise
dfkkko|r2r|contract account document
dfkkop|r2r|contract account item
dfkkopk|r2r|contract account G/L item
fkkvkp|r2r|contract account of the partner|contract accounts of the partner
fkkvk|r2r|contract account
nast|x|output message
tnapr|x|output processing program
t685b|x|output type rule
nach|x|output condition record
edidc|x|interface message
edids|x|status of the interface message|statuses of interface messages
edid4|x|content of the interface message|contents of interface messages
edp13|x|outbound partner agreement
edp21|x|inbound partner agreement
edpp1|x|interface partner
bdcp|x|change pointer
bdcp2|x|change pointer
bdcps|x|change pointer status|=
tbd05|x|message distribution rule
edimsg|x|message type assignment
sww_wi2obj|x|object of the workflow task|objects of workflow tasks
swwwihead|x|workflow task
swwuserwi|x|workflow task of the user|workflow tasks of users
sww_contob|x|workflow content|=
swwlogobj|x|workflow log entry|workflow log entries
swfdevena|x|workflow trigger setting
swfdevtyp|x|workflow trigger
usr01|x|user default|=
usr02|x|user account
usr04|x|user authorization|=
usr05|x|user parameter
usr21|x|user address assignment
usr41|x|signed-in user
usrefus|x|reference user
ust04|x|user profile assignment
ust12|x|authorization value
agr_users|x|role assignment
agr_define|x|authorization role
agr_1251|x|authorization of the role|authorizations of the role
agr_tcodes|x|transaction of the role|transactions of the role
agr_texts|x|role name
v_usr_name|x|user name
usgrp|x|user group
tstc|x|transaction
tstct|x|transaction name
trdir|x|program directory entry|program directory entries
trdirt|x|program title
tadir|x|repository object
tfdir|x|function directory entry|function directory entries
dd02l|x|table definition
dd02t|x|table name
dd03l|x|table field
dd04t|x|field description
dd07l|x|permitted value
dd07t|x|permitted value text
dd07v|x|permitted value text
tbtco|x|background job
tbtcp|x|background job step
tvarvc|x|maintained selection value
tvarv|x|maintained selection value
varid|x|saved selection variant
varit|x|saved selection variant name
stxh|x|long text
stxl|x|long text line
t100|x|message text
t002|x|language
t002t|x|language name
t005|x|country|countries
t005t|x|country name
t005s|x|region
t005u|x|region name
t005x|x|country format setting
t006|x|unit of measure|units of measure
t006a|x|unit of measure name
t015m|x|month name
t247|x|month name
t000|x|client
tfacs|x|factory calendar
tfact|x|factory calendar name
thol|x|public holiday
thoc|x|holiday calendar
nriv|x|number range
balhdr|x|run log
balm|x|run log message
baldat|x|run log data|=
cdhdr|x|change history|=
cdpos|x|changed field
ausp|x|characteristic value
cabn|x|characteristic
cabnt|x|characteristic name
cawn|x|permitted characteristic value
cawnt|x|characteristic value name
klah|x|class|classes
kssk|x|class assignment
ksml|x|characteristic of the class|characteristics of the class
inob|x|classified object
swor|x|class name
ibin|x|configured item
ibsymbol|x|configuration value
draw|x|document record
drat|x|document description
drad|x|document link
draz|x|document file
toa01|x|archived document
toaom|x|archive link setting
srgbtbrel|x|attachment link
sood|x|office document
soos|x|mail delivery
soes|x|mail status|=
soli|x|mail content|=
tsp01|x|print job
tsp03|x|printer
rfcdes|x|system connection
arfcsstate|x|remote call status|=
trfcqout|x|outbound queue entry|outbound queue entries
trfcqin|x|inbound queue entry|inbound queue entries
snap|x|short dump
tcdcouples|x|transaction pair
sflight|x|flight
sbook|x|flight booking
scarr|x|airline
spfli|x|flight connection
crmd_orderadm_h|o2c|service or sales transaction
crmd_orderadm_i|o2c|service or sales transaction item
fagl_011zc|r2r|financial statement assignment
t011|r2r|financial statement version
t011t|r2r|financial statement version name
glfunct|r2r|cost-of-sales balance
t8jv|r2r|joint venture
aufm|pp|goods movement of the order|goods movements of the order
s022|pp|order figures|=
s012|p2p|purchasing figures|=
s031|p2p|stock movement figures|=
s032|p2p|current stock figures|=
wlk1|o2c|store assortment
wrs1|o2c|assortment
kotg001|o2c|excluded material
kotd001|o2c|substitute material
kondd|o2c|substitute material record
kotn001|o2c|free goods agreement
kondn|o2c|free goods condition
`;

/** Table → what it holds. Keys are lower case. */
export const BUSINESS_OBJECTS: Readonly<Record<string, BusinessObjectTerm>> = Object.freeze(Object.fromEntries(
  parseRows(ROWS).map(([table, area, singular, plural]) => [
    table,
    { area: SHORT[area] ?? 'cross', singular, plural: plural === '=' ? singular : plural || `${singular}s` },
  ]),
));

/** The object a table holds, or undefined — an unknown table is never given a word. */
export function businessObjectOf(table: string): BusinessObjectTerm | undefined {
  const key = table.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(BUSINESS_OBJECTS, key) ? BUSINESS_OBJECTS[key] : undefined;
}

const pluralOfObject = (words: string): string => {
  const [, noun, rest] = /^(.+?)( (?:of|in|for|from|to) .+)?$/.exec(words) ?? [words, words];
  return `${/[^aeiou]y$/.test(noun) ? `${noun.slice(0, -1)}ies` : /(?:x|ch|sh|s)$/.test(noun) ? `${noun}es` : `${noun}s`}${rest ?? ''}`;
};

/** Tables added for engine 3.9.1; an older engine calls them "further SAP data". Same format and provenance. */
const ROWS_391 = `
aenr|pp|engineering change
aeoi|pp|object of an engineering change|objects of an engineering change
bsim|md|stock value document
bvbap|o2c|sales order item
cooi|r2r|commitment
csss|r2r|cost center rate
ihpa|pm|partner of the maintenance object|partners of the maintenance object
mdez|pp|stock or requirement|stocks and requirements
mlnt|md|deletion flag text
pkhd|pp|kanban control cycle
pkps|pp|kanban bin
pkpf|pp|kanban bin position
qamb|qm|material document of the inspection lot|material documents of the inspection lot
rfkk|r2r|contract posting run
s033|md|stock movement statistics|=
s039|md|stock statistics|=
t049|r2r|invoice tolerance
t077d|md|customer account group
t243|x|system message control|=
t246|x|weekday
t352r|pm|maintenance revision
t582s|hr|text of an absence|texts of an absence
t706|hr|travel rate
t173|o2c|shipping type
tbsl|r2r|posting key
tfacd|x|factory calendar
tfait|x|factory calendar day
thoci|x|public holiday
vbfs|o2c|error log entry of the collective run|error log entries of the collective run
viqmfe|qm|defect of the notification|defects of the notification
viaufk|pm|maintenance order
wbrk|o2c|agency document
wbrp|o2c|agency document item
vibpobjrel|x|partner of the property|partners of the property
twew|md|external product group
wrf1|md|store
wlk2|md|sales data of the article|=
walk|md|assortment
wgh01|md|product hierarchy level
dberchz1|o2c|billing line of the utility contract|billing lines of the utility contract
egerh|x|meter installation
etdz|x|register of the meter|registers of the meter
erdk|o2c|utility invoice
eger|x|meter
euitrans|x|point of delivery|points of delivery
fmavct|r2r|used budget total
bbp_pdhgp|p2p|shopping cart
bbp_pdigp|p2p|shopping cart item
crmd_orderindex|o2c|service or sales transaction
difin_deal|tr|loan contract
tzb10|tr|flow of the loan|flows of the loan
acdocu|r2r|group reporting entry|group reporting entries
matdocoa|md|material document
aufktx|r2r|order text
t883t|r2r|cost element group text
ce1|r2r|profitability line item
ce4|r2r|profitability segment
mlhd|r2r|material ledger document
mlit|r2r|material ledger item
fmoi|r2r|commitment of the budget|commitments of the budget
bpdg|ps|budget value
imtp|aa|investment program
imaka|aa|investment request
anlk|aa|origin of the asset|origins of the asset
/scdl/db_prochdr_o|wm|outbound delivery order
sosc|x|send request
soost|x|send request
swwlog|x|workflow step log|=
`;

export const BUSINESS_OBJECTS_391: Readonly<Record<string, BusinessObjectTerm>> = Object.freeze(Object.fromEntries(
  parseRows(ROWS_391).map(([table, area, singular, plural]) => [table, { singular, plural: plural === '=' ? singular : plural || pluralOfObject(singular), area: SHORT[area] }]),
));

/** The object of a table for engine 3.9.1. */
export function businessObjectOf391(table: string): BusinessObjectTerm | undefined {
  const k = table.trim().toLowerCase();
  return businessObjectOf(k) ?? (Object.prototype.hasOwnProperty.call(BUSINESS_OBJECTS_391, k) ? BUSINESS_OBJECTS_391[k] : undefined);
}
