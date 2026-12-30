import { parsePairs } from './rows';

/**
 * The words a programmer shortens in names, spelled out: English and German stems, and the English words that need no
 * spelling out. Old customer code mixes both languages in one name (`gv_betr_limit`, `check_freig_po`).
 *
 * A name is only worded when **every** part of it is known here, in the glossaries or in the German vocabulary
 * (`lib/abap/german-terms.ts`); one unknown part and the name stays unnamed (`resolver.ts`). A stem with two common
 * meanings is left out. Provenance: see `objects.ts` — written by hand, nothing copied or collected.
 */

/** Parts of a variable, field or table name. */
export const NAME_STEMS: Readonly<Record<string, string>> = parsePairs(`
# English, general
amt|amount
amnt|amount
amount|amount
qty|quantity
quan|quantity
quant|quantity
cnt|number
count|count
ctr|counter
cntr|counter
num|number
nbr|number
nr|number
no|number
idx|row number
tot|total
ttl|total
sum|total
avg|average
max|maximum
min|minimum
lim|limit
thr|threshold
thresh|threshold
thrsh|threshold
tol|tolerance
toler|tolerance
diff|difference
dif|difference
delta|difference
dev|deviation
var|variance
pct|percentage
perc|percentage
percent|percentage
rate|rate
ratio|ratio
fact|factor
val|value
value|value
dat|date
dt|date
date|date
tim|time
ts|time stamp
goodwill|goodwill
chargeable|chargeable weight
tstmp|time stamp
timestamp|time stamp
yr|year
gjahr|fiscal year
mon|month
mth|month
wk|week
per|period
perio|period
begda|start date
endda|end date
frm|from
strt|start
prev|previous
curr|currency
crcy|currency
cur|currency
waers|currency
lang|language
langu|language
txt|text
descr|description
desc|description
dscr|description
nam|name
hdr|header
hd|header
head|header
itm|item
pos|item
posn|item
ln|line
lin|line
lst|list
grp|group
cat|category
catg|category
typ|type
stat|status
sts|status
stts|status
prio|priority
lvl|level
lev|level
rsn|reason
reas|reason
src|source
srce|source
tgt|target
trg|target
dest|destination
orig|original
cmt|comment
rsv|reserved
req|requested
reqd|required
recv|received
rcv|received
conf|confirmation
settle|settlement
reverse|reversal
reject|rejection
approve|approval
appr|approval
apprv|approval
rel|release
blk|block
blkd|blocked
lck|lock
del|deletion
delflg|deletion flag
chg|change
chng|change
cre|creation
upd|update
err|error
errs|errors
exc|exception
msg|message
msgs|messages
warn|warning
succ|success
rc|result
subrc|result
retcode|result
ret|result
rslt|result
ref|reference
refdoc|reference document
doc|document
docs|documents
docno|document number
docnum|document number
docnr|document number
doctype|document type
docdate|document date
file|file
fname|file name
filename|file name
path|file path
dir|directory
srv|service
dwnl|download
upl|upload
usr|user
uname|user
email|e-mail address
smtp|e-mail
addr|address
adr|address
adrnr|address
tel|phone number
cntry|country
ctry|country
land|country
land1|country
reg|region
zip|postal code
str|text
flg|indicator
flag|indicator
ind|indicator
sw|switch
parm|parameter
param|parameter
params|parameters
cfg|setting
config|setting
cust|customer
custs|customers
custno|customer number
custnr|customer number
vend|supplier
vendor|supplier
vendors|suppliers
vndr|supplier
vendno|supplier number
supp|supplier
suppl|supplier
bp|business partner
bupa|business partner
emp|employee
empl|employee
pers|person
mgr|manager
dept|department
org|organization
orgeh|organizational unit
compcode|company code
bukrs|company code
cocd|company code
coco|company code
plnt|plant
plt|plant
sloc|storage location
stloc|storage location
whs|warehouse
wh|warehouse
whse|warehouse
mat|material
mats|materials
matl|material
matnr|material
matno|material number
prod|product
prd|product
btch|batch
serno|serial number
sernr|serial number
equi|equipment
equip|equipment
uom|unit of measure
meins|unit of measure
ord|order
ords|orders
ordno|order number
ordnr|order number
so|sales order
salesord|sales order
po|purchase order
pono|purchase order number
pr|purchase requisition
preq|purchase requisition
rfq|request for quotation
gr|goods receipt
gi|goods issue
ir|invoice receipt
inv|invoice
invs|invoices
invno|invoice number
invnr|invoice number
bill|billing document
billdoc|billing document
dlv|delivery
deliv|delivery
dlvry|delivery
ship|shipment
shpmt|shipment
shp|shipment
pick|picking
pck|packing
stk|stock
stck|stock
bal|balance
pay|payment
paym|payment
pymt|payment
pmt|payment
disc|discount
dscnt|discount
prc|price
pric|price
cst|cost
rev|revenue
acct|account
acc|account
accnt|account
gl|general ledger
glacct|general ledger account
ar|receivables
ap|payables
cctr|cost center
kostl|cost center
costctr|cost center
pctr|profit center
prctr|profit center
wbs|project element
proj|project
netw|network
tax|tax
vat|VAT
taxcode|tax code
ic|intercompany
interco|intercompany
fx|exchange rate
exch|exchange rate
fcst|forecast
plan|planned
act|actual
bdgt|budget
budg|budget
dunn|dunning
dun|dunning
cred|credit
crd|credit
deb|debit
dr|debit
cr|credit
ovd|overdue
ovrd|overdue
due|due
expl|explosion
insp|inspection
lot|lot
ql|quality
qual|quality
notif|notification
notf|notification
maint|maintenance
oper|operation
opr|operation
wc|work center
wrkctr|work center
arbpl|work center
wo|work order
bom|bill of material
mrp|MRP
reqmt|requirement
reqmts|requirements
resv|reservation
rsnum|reservation
contr|contract
cntrct|contract
agrmt|agreement
cond|condition
serv|service
svc|service
att|attendance
wag|wage
trvl|travel
perm|permission
auth|authorization
log|log
hist|history
arch|archive
tmp|temporary
temp|temporary
opt|option
appl|application
sess|session
que|queue
ext|external
seq|sequence
grs|gross
nt|net
wgt|weight
wght|weight
vol|volume
dim|dimension
cert|certificate
lic|license
expiry|expiry
mhd|best-before date
shelf|shelf life
sup|supply
transf|transfer
trf|transfer
trans|transaction
trx|transaction
rec|record
recs|records
rcpt|receipt
rcvr|recipient
sndr|sender
snd|sender
cpd|one-time customer
ean|EAN
iban|IBAN
swift|SWIFT code
bic|BIC
edi|EDI
idoc|IDoc
idocs|IDocs
pdf|PDF
csv|CSV
xml|XML
kpi|key figure
days|days
hrs|hours
mins|minutes
secs|seconds
neg|negative
negative|negative
okay|ok
# German, shortened
betr|amount
wrbtr|amount
dmbtr|amount in local currency
betrag|amount
belnr|document number
beleg|document
bel|document
belegnr|document number
belnum|document number
buchdat|posting date
budat|posting date
bldat|document date
buch|posting
buchg|posting
faell|due
faedt|due date
faellig|due
kd|customer
kdnr|customer number
kdnnr|customer number
kundnr|customer number
kunnr|customer
kund|customer
lief|supplier
lifnr|supplier
liefnr|supplier number
lieferdat|delivery date
liefdat|delivery date
lfdat|delivery date
eindt|delivery date
bestnr|purchase order number
bestell|purchase order
bestmg|order quantity
bstmg|order quantity
auft|order
aufnr|order
auftr|order
auftrnr|order number
aufnum|order number
rech|invoice
rechn|invoice
rechnr|invoice number
gutschr|credit memo
mahn|dunning
mahnst|dunning level
mahns|dunning level
zahl|payment
zahlg|payment
zahlb|terms of payment
freig|release
frg|release
frei|released
gesp|blocked
sperr|block
sperre|block
genehm|approval
toleranz|tolerance
grenz|limit
schwell|threshold
proz|percentage
anz|number
anzahl|number
mg|quantity
mng|quantity
menge|quantity
einh|unit
gew|weight
kz|indicator
kennz|indicator
schalt|switch
merkm|characteristic
bez|description
bezei|description
kurzt|short text
tage|days
tg|days
jhr|year
stich|key date
stichdat|key date
stichtag|key date
von|from
bis|to
ab|from
vorg|process
vorj|previous year
vj|previous year
gj|fiscal year
lfd|current
akt|current
alt|old
neu|new
ges|total
gesbetr|total amount
summ|total
sald|balance
bestd|stock
bst|stock
labst|unrestricted stock
lgort|storage location
lgnum|warehouse
werks|plant
werk|plant
lag|warehouse
umlag|stock transfer
umb|transfer posting
wareneing|goods receipt
fert|production
fertauf|production order
stkl|bill of material
stl|bill of material
prf|check
pruef|check
prueflos|inspection lot
fehl|error
fehler|error
meld|notification
meldg|notification
hinw|note
ablehn|rejection
absage|rejection
grund|reason
vertr|contract
vertrag|contract
kst|cost center
kostst|cost center
koart|cost element
kstar|cost element
sachkto|general ledger account
hkont|general ledger account
kto|account
konto|account
ktonr|account number
gegenkto|offsetting account
skto|cash discount
skont|cash discount
rab|discount
zuschl|surcharge
steu|tax
mwst|VAT
ust|VAT
mwskz|tax code
mitarb|employee
pernr|employee
persnr|employee number
abw|absence
anw|attendance
ueberstd|overtime
urlaub|leave
sachb|clerk
empf|recipient
adresse|address
strasse|street
druck|printing
ausg|output
eing|input
datei|file
verz|directory
satz|record
saetze|records
zeil|line
tab|table
erg|result
ergeb|result
ausw|selection
abgrenz|accrual
strat|strategy
avail|available
availqty|available quantity
fail|failed
prot|log
protocol|log
protokoll|log
ctrl|control
constr|construction
warr|warranty
compl|completion
insolv|insolvency
verbr|consumption
schnell|express
notsp|note
retco|result
retcd|result
dom|domestic
eu|EU
teco|technically completed
sla|service level
oee|equipment effectiveness
mes|shop floor system
wcs|warehouse control system
ebs|bank statement
ampel|traffic light
wbz|replenishment lead time
wday|weekday
nights|nights
mig|migration
manu|manual
sim|simulation
simu|simulation
simul|simulation
packet|package
extr|extract
notify|notification
stamm|master
kopf|header
summe|total
brutto|gross
netto|net
gros|gross
qtr|quarter
quart|quarter
wtax|withholding tax
withh|withholding
subcon|subcontracting
subco|subcontracting
consi|consignment
konsi|consignment
hu|handling unit
hus|handling units
tu|transport unit
tor|transport order
tko|transfer order
wip|work in process
cogs|cost of sales
opex|operating expense
capex|investment
ytd|year to date
mtd|month to date
eta|expected arrival
etd|expected departure
eod|end of day
eom|end of month
fifo|first in first out
moq|minimum order quantity
sku|material
rma|return
asn|shipping notification
bol|bill of lading
pod|proof of delivery
epod|proof of delivery
crm|customer relationship
qr|QR
ot|overtime
ctrlarea|controlling area
kokrs|controlling area
soc|social insurance
alv|result list
bdc|simulated entry
rfc|remote call
fieldcat|list columns
fcat|list columns
escal|escalation
elem|element
seg|segment
fld|field
len|length
sched|schedule
subst|substitute
obj|object
dup|duplicate
admin|administration
ack|acknowledgment
pricelist|price list
leadtime|lead time
shipto|ship-to party
picklist|picking list
payfile|payment file
workorder|work order
creditcard|credit card
timeticket|time ticket
mach|machine
vatid|VAT number
incinv|incoming invoice
custlimit|customer limit
kg|kg
attach|attachment
postcode|postal code
`);

/** Parts of a routine's name that mean something else there than in a variable's name: mostly the verb. */
export const ROUTINE_STEMS: Readonly<Record<string, string>> = parsePairs(`
calc|calculate
calcul|calculate
compute|calculate
chk|check
chck|check
check|check
val|validate
valid|validate
validate|validate
vrfy|verify
proc|process
prcs|process
process|process
upd|update
updt|update
del|delete
delete|delete
crea|create
crt|create
cre|create
create|create
bld|build
build|build
sel|select
slct|select
get|get
rd|read
read|read
fetch|get
retrieve|get
load|load
wrt|write
sav|save
save|save
store|save
ins|add
app|add
append|add
mod|change
modify|change
chg|change
change|change
cls|close
init|prepare
initialize|prepare
initialise|prepare
prep|prepare
det|determine
determ|determine
disp|display
displ|display
show|show
prt|print
prnt|print
snd|send
send|send
notify|notify
conv|convert
prot|log
exec|carry out
put|write
rejc|reject
reject|reject
reg|register
sync|synchronize
simu|simulate
simul|simulate
verarb|process
storn|reverse
bestimm|determine
pruefung|check
convt|convert
trf|transfer
post|post
rel|release
appr|approve
rej|reject
blk|block
unblk|unblock
unblock|unblock
sim|simulate
rec|record
aggr|total
aggregate|total
accum|total
collect|collect
expl|explode
alloc|allocate
dist|distribute
distr|distribute
clr|clear
clear|clear
rnd|round
round|round
compr|compare
cmp|compare
mrg|merge
filt|filter
srch|search
execute|carry out
run|run
hndl|handle
handle|handle
buch|post
buchen|post
pruef|check
pruefe|check
prf|check
les|read
lese|read
lesen|read
hol|get
hole|get
holen|get
ermitt|determine
ermittle|determine
berech|calculate
berechne|calculate
schreib|write
ausg|show
ausgeb|show
druck|print
sperr|block
freig|release
mahn|dun
anleg|create
aender|change
loesch|delete
stat|status
bdc|simulated entry
`);

/** English words a name may carry as they stand. Common words of business and of programs; never an abbreviation. */
const ENGLISH = `
a about above absence absences accept accepted access account accounting accounts accrual accruals action actions active
activity activities actual add added additional address addresses adjust adjusted adjustment adjustments advance after
age aged ageing aging agent agents agreement air alert alerts all allocate allocated allocation allow allowance allowances allowed
already alternative amend amended amount amounts and annual answer any applicant application applied apply approval approvals approve
approved approver approvers area areas around arrival article articles as asset assets assign assigned assignment assortment at
attachment attendance attribute audit authority authorization authorized auto automatic availability available average away
back backlog backup bad balance balances bank banks bar base based basic basis batch batches before begin below best between big bill
billable billed billing bin bins block blocked blocking board body bonus bonuses book booked booking both bottom box branch
branches break brand bucket buckets budget budgets buffer build bulk business buy buyer buyers by calculate calculated calculation calendar call
calls campaign cancel canceled cancellation cancelled cap capacity car card carrier carriers carry case cases cash categories category
center centre certificate chain change changed changes channel characteristic charge chargeable charges check checked checks chosen circle city claim
claims class classification clean clear cleared clearing clerk client close closed closing code codes collect collected collection
collective color column comment comments commission commissions commit commitment commitments common communication company companies compare comparison compensation complaint
complaints complete completed completion component components condition conditions confirm confirmation confirmations confirmed consignment
consolidated consumption contact contacts container containers content contract contracts contribution control controller conversion convert
converted copied copy corporate correct corrected correction corrections cost costing costs count counted counter country coupon coverage cover create created creation credit
credits critical cross currency current currently custom customer customers customs cut cutoff cycle daily damage damaged data date dates day days
deadline debit debt debtor decision decisions declaration deduct deduction deductions deep default defect defects deferred define defined delay delayed delete deleted deletion deliver delivered
deliveries delivery demand demands department departments deposit deposits depreciation description destination detail details determine
determination deviation deviations device devices difference differences dimension direct direction discount discounts dispatch dispatched display dispute disputes
distance distribute distribution district division dock document documents domestic done door double down downtime draft driver drop due dunned dunning duplicate
duplicates duration duty each early earliest earned earning earnings effective effort electronic element elements eligible eligibility email emergency employee employees empty end ended energy engine
enough entered entries entry equipment error errors escalate escalated escalation estimate estimated evaluate evaluation event events exact exceeded except exception
exceptions excess exchange excluded exclusion execution exempt exemption exist existing exists expected expense expenses expired expiry export express extended extension external extra
factor factory failed failure fast fault fee fees field fields file files fill filled filter final finance financial find first fiscal fit fixed flag flat
fleet flow follow food for force forecast forecasts foreign form format found free freight frequency from full function functional functions fund funds future gain gap gate general generate generated get
given global goal goods grace grade grant grants gross group grouped groups growth handled handling hazard hazardous header headers headline health heavy height held help hidden high
higher hire hired history hold holding holiday holidays home hour hourly hours house household identical identifier idle if import importance import important in inactive inbound incident incidents include included income incoming
incomplete increase index indicator indirect individual industry info information initial inspection inspections installation installment installments instruction insurance insured integration interest interface internal
invalid inventory invest investment invoice invoiced invoices is issue issued issues item items job jobs joint journal keep key kind known label labels labor labour last late later latest latency layout lead leader league leave ledger left legal length less letter letters level levels liability license life
limit limits line lines link linked list lists live load loaded loading loan loans local location locations lock locked log logistics long loss losses lost lot lots low lower loyalty machine machines mail main
maintain maintained maintenance major make management manager mandatory manual manually manufacturer manufacturing margin margins mark marked market master match matched matching material materials matrix max maximum measure measured measurement measurements measures medical medium meeting member
members memo merchandise merge message messages meter method middle milestone milestones min minimum minor minute minutes missing mixed mobile mode model monetary money month monthly months more move moved movement movements multiple name names national near need needed negative net network networks new next night no
none normal not note notes notice notification notifications number numbers object objects obsolete occupied of off offer offers office offset old on once one only open opened opening operation operations operator operators option
optional or order ordered orders ordering organization origin original other out outbound outcome outgoing output outside outstanding over overall overdue overhead overlap override overtime own owner owners package packages packaging packed packing page paid pallet pallets paper parallel parameter
parameters parent park parked part partial partially partly partner partners parts party pass passed past patient pay payable payables payee payer paying payment payments payroll peak penalties penalty pending pension per percent percentage performance period periodic periods permanent permission permit permitted person personal personnel persons phase phone physical
pick picked picking piece pieces place placed plan planned planner planning plans plant plants plausibility plus point points policies policy pool portfolio position positions positive possible post postal posted posting postings potential power preferred premium premiums prepaid prepare prepared present previous price prices pricing primary print
printed printer prior priority private probability probation problem procedure process processed processes processing procurement produce produced product production productive products profile profiles profit program progress project projects promised promotion promotions proof property proposal proposals proposed protected provider provision provisions public purchase purchased purchases purchasing purpose
qualification qualifications quality quantities quantity quarter quarterly question queue quick quota quotas quotation quotations quote quoted raise range rank rate rated rates rating ratio raw reached read ready real reason reasons rebate rebates recall receipt receipts receivable receivables receive received receiver recent recipient recipients reconciled reconciliation record recorded records recovery recurring reduced
reduction reference references refresh refund refunds region regions register registered registration regular reject rejected rejection rejections related relation release released releases relevant remain remainder remaining reminder reminders remote remove removed rent rental repair repairs repeat replace replaced replacement replenish replenishment report reported reporting reports request requested requester requests required requirement requirements requisition
requisitions reservation reservations reserve reserved residual resource resources response responsible rest restricted result results retail retention retirement return returned returns revenue revenues reversal reversals reverse reversed review reviewed revision reward rework right risk risks road role roll room rough round rounded rounding route routes routing row rows rule rules run running safe safety salary salaries sale sales same
sample samples sanction saved saving savings scale scales scan schedule scheduled schedules scheduling scope score scrap screen screening sea search season seasonal second secondary seconds section segment segments select selected selection sell seller send sender sending sent separate sequence serial series service services session set settings settle settled settlement settlements severity share
shared shares shelf shift shifts ship shipment shipments shipped shipping shop short shortage shortages should show sick sign signed significant simulated simulation single site size skill skills skip skipped slow small sold source sources space spare special specific speed split spot staff stage stages standard start started starting state statement statements status stay step steps still stock stocks stop stopped storage store
stored stores street strategy strict structure sub subject submitted subsequent subtotal success successful sum summary supplement supplier suppliers supply support surcharge surcharges surplus suspended switch system table tariff target targets task tasks tax taxable taxes team technical technician temperature temporary tenant term terminated termination terms territory test testing text texts the theft third threshold thresholds tier ticket tickets time times title to today together tolerance tolerances
tomorrow tool tools top total totals track tracking trade trailer training transaction transactions transfer transferred transfers transit transport transportation transports travel treatment trend trial trigger trip trips truck trucks trust turnover type types unit units unknown unpaid unplanned until unused up update updated updates upper urgency urgent usage use used user users utilization vacation valid validated validation validity valuation value valued values
variable variance variances variant variants vehicle vehicles vendor vendors version very view visit void volume volumes voucher vouchers wage wages wait waiting waived waiver warehouse warehouses warning warnings warranty waste watch water wave way week weekday weekend weekly weeks weight weights wholesale width window with within without work worker working worklist workload workflow workplace worth write written wrong year yearly years yes yesterday yield zero zone zones
absent accident accrued accumulate accumulated achieved acknowledge acknowledged acknowledgement acquisition actualized adequate affected aggregate aggregated aisle allergen amortization anniversary appeal appointment appraisal archive archived arrears arrived ask asked attached authorize averaged awarded backflush backorder baseline beneficiary benefit benefits bid bidder bids birthday bonded borrower breach broker bundle bypass
cancelling candidate candidates cart carton cartons cashier ceiling census chapter cheque cheques children clearance cleaning clock closure cluster coil combined commercial commodity commodities competitor compliance compliant concession concluded confidential conflict conflicts consistency consistent consistent constraint consumed consumer contingency contractor convertible cooling costed courier covered craft crate credited creditor creditors criteria criterion crossing curve customized
dealer dealers debited debts decline declined degree delinquent delta depot derived design designated detected deviation diagnosis difficult disabled disassembly discontinued discrepancy discrepancies disposal dispositions disposition dividend dividends doubtful downpayment drawing drug eligible embargo embargoed employment enabled endorsement endpoint engineering enquiry entitled entitlement environment equity error escrow evidence evident excise exempted expedite expedited expenditure expiration exposure
family fiduciary fill filing fine finished flagged floor fluctuation forfeited forward forwarded forwarding fraud freeze frozen fuel fulfilled fulfillment fulfilment gas gift gold gradual guarantee guarantees guide half handover harvest hazmat heating hedge hedged hospital hotel human ignore ignored immediate impairment impacted imported improvement incentive incentives incoterm incoterms incurred indemnity indexed inflation informed infraction initiated injury inquiry inquiries instrument insufficient interval intake intercompany intransit introduction
job judged kanban kitchen lab laboratory landed lapse lapsed launch layer leakage lease leases lender lesson lifecycle lifetime liquid liquidity listed listing logical longterm maturity meal mean median mentor merchant midnight mileage milk minimal mobility modification motor mounted municipal mutual nomination nominal nonconformance notional nurse obligation obligations occupancy offline omitted onboarding ongoing online operating optimum ordinary outage outages overage overdelivery overflow overpayment overrun oversized overstock
packer parcel parcels parking participant participants passenger passport payout payouts perishable pharmacy pipeline plate pledge plot policyholder pollution portion postage postponed practice precision preliminary prepayment prescription presence presentation prevented prevention principal printout proceeds processor promise promo prospect protest provisional provisioned publish purge putaway qualified quarantine quarantined rack ramp ranking rated ration reaction reading readings readiness realized reallocation reassessment receiving recharge reclassification reclassify recommendation recommended recompute reconcile rectified recycling redemption
redundant refinery refused regulated regulation reimbursed reimbursement reinsurance rejected reliability relocation remittance renewal renewals reorder repayment repetitive replacing rescheduled resale resident resolution resolved respond restock restocking restriction retained retry retrofit retroactive returnable reusable revaluation revalued revoke revoked rider rush sanctioned sanctions satisfied scenario scheme scheduler scored scoring seal secured security seniority sensitive serious serviced severance shipper shutdown signature silo skid slab slack slot slots smart snapshot solution solvency sorting specification spend spending sponsor stable staged staging stale standby statistical statutory stocktaking stoppage strategic stream strength student subcontracting subcontractor subscriber subscription subsidiary subsidy substitute substitution succeeded sufficient
suggestion suitable summarized supervisor supplied supplementary surveyed survey suspect suspicious sustainability swap swapped tank tardy taxed tender tenders tentative terminal thickness timely timesheet timesheets toll tonnage tracked trader trades trading transition transmission transmitted transporter triggered trucking tuition turn uncleared undelivered underdelivery underpayment underwriting unallocated unassigned unbilled unblocked unconfirmed uninvoiced union unique universal unlock unloading unmatched unrestricted unsettled upcoming upgrade uplift urgently utilities utility vacancy vacant vaccine valuable vault vendor verification verified verify vessel violation violations visa visible visitor
creator demo internet click button cursor dialog cleanup inconsistent large minus two good handler toolbar commentary context hits child many implemented spread luxury startup foundry statistic study feasible band imperial ideal insolvency identified leaver preview workday workdays different actor plausible serialization ahead now stuck orphan orphans portal caller boxes amber equal again utilisation since icon hub chargeable volumetric overspend persistent cell voided volatile voluntary walk warrant wastage weighed weighing welfare wellness wire adapter afternoon algorithm ampel appendix arc array assembly assistant attempt attempts author bag bags barcode beginning behalf behavior birth blank blanket blockage blue boat boats boolean border bottle bottles boundary bounds brief bus cabin cable cache callback capability caption caught chain chains chair chance char character characters chemical chief choice chosen civil clause clauses clinic clockwise cloth club cockpit coffee coil cold collector comma complex composite compound concept concurrent connection connections connector consent constant construct constructor consultant conveyor cook cool cooperation coordinate copies copper cord corner cotton council councils county coupling crane crew crop cube cubic cumulative current cylinder dashboard database dealer death debug decimal decimals declarations deed delimiter density dependency dependent depth deputy desk desktop destinations diagram diameter diesel difficulty digit digital digits dirty discharge discrete disk doctor doctors document dominant dozen drain dress drive dry dual dynamic easy edge editor efficiency electric electricity elevator embedded empty encoding enterprise entity entity episode escort estate euro europe european exam excellent exclusive executive exhaust exit experience expert explicit extra eye fabric facility fact fair fake fashion fee feed feedback fellow female fence festival figure figures filled finder fire firm fish flat flight flights flood floor fluid folder folders font foot fraction fragile frame fresh friend fruit fuse game garage garden gate gateway gear gender generation generic genuine glass global glue grain gram green grid ground guard guest guest gun hall hand hard hardware harbour harbor hash head heads heat height hint hit hop horizon horizontal host hot humidity idea image images impact implicit inbox inch index indication infant inner input inputs inside instance instances instead intelligence intensity intention interval invitation iron island isolated job judge junior jump junk kilo kilometer kit lane lanes latitude laser launch law lawn leading leaf leg legacy lens library lifter light liner literal little lobby lock locker logic logo longitude lookup loop lorry loud lunch magnetic manifest manner mapping maps margin marine marker marriage mask mass maternity mechanic mechanical media mention menu merge metal micro military mill mine mirror mission mistake mixture module moment money monitor motion mouth museum music native nature neighbor nest neutral nickel nightly night nights node nodes noise norm north novel object ocean odd oil older older opaque opinion optimization orange outlet outer oven overview pair pairs panel parcel parent parser parsed pattern patterns pause peer pen people perfect pet picture pin pipe pitch plain planner plastic platform player plug pocket pointer pole poll poor popup port ports pound powder prefix premise press pressure pretty prevent prize probe producer professional profession proof proper protection protocol protocols prototype proxy pulse pump pupil pure puzzle quarter queries query queues quiet radio rail rain random range rapid rare reader readable reaction rear rebuild recipe rectangle recursion red redone regime relationship relevance relevant religion remark remarks render repeated repository research resend reset resident resistance respect rest restart retries retry ring robot rod roof root rope rotation rows rubber sack sail salt sand satellite savings scanner schema school science sea seat seats secret selector self semester semi senior sensor sentence separator server servers setup seven shadow shape sheet sheets shell shield shoe shot shoulder shuttle sibling side sides signal silent silver similar simple sink six skin sky slip slope small smooth soap social society soft software soil solid song sort sound south spam spare spatial speaker spectrum speech spelling spiral spray spring square stack stamp stamps star static station stations steam steel stem stick stitch stone storm straight strange strategies streets strength string strings strip strong structural style subset suburb suffix sugar suit suite summer sun super supervisor surface surgery surname surprise symbol syntax tablet tail tall tape taxi teacher template templates tension test text theme theory thermal thing think thread throughput thumb tight tile timeout timer tiny tip tire title token token tokens tolerance tone topic torque touch tower town toy trace traces tractor traffic transform translation trash tray tree tries triple tube tunnel twin typical ultimate umbrella uncertain undefined underlying unified uniform unusual update upload useful validator valve van vans vector verbose vertical video village virtual virus visual voice voltage wall war warm wash weather web weekend weekends wet wheel white wife wild win wind window wing winner winter wizard wood word words workspace world worst wrap wrapper yellow young resilience centre centres wire withdraw withdrawal withdrawn withheld withholding witness worst writeoff writeoffs yard
`;

/** English words of names, lower case. */
export const ENGLISH_NAME_WORDS: ReadonlySet<string> = new Set(ENGLISH.split(/\s+/).filter(Boolean));

/** What a routine can do: the English verbs a routine's name starts or ends with. */
export const ENGLISH_VERBS: ReadonlySet<string> = new Set((
  'accept accrue accumulate acknowledge activate adapt add adjust advance aggregate align allocate allow amend analyse '
  + 'analyze announce append apply appoint approve archive arrange assemble assess assign attach authorize balance bill block '
  + 'book build bundle calculate call cancel capitalize capture carry cascade categorize certify change charge check choose '
  + 'claim classify clean cleanse clear close collect combine commission compare compensate compile complete compress compute '
  + 'condense confirm connect consolidate consume convert copy correct count cover create credit customize deactivate debit '
  + 'decide declare decrease deduct defer define delay delegate delete deliver demand depreciate derive detect determine '
  + 'disable discard discount dispatch display dispose distribute divide download draw drop dun duplicate edit email enable '
  + 'encode end enforce enqueue enrich ensure enter escalate estimate evaluate exchange exclude execute expand expire explode '
  + 'export extend extract fetch fill filter finalize find finish fix flag flush force forecast format forward free freeze '
  + 'fulfil fulfill generate get grant group guess handle hand hide highlight hold identify ignore import include increase '
  + 'increment index inform inherit initialize initialise insert inspect install interpolate invalidate inventory invoice '
  + 'issue join keep launch level link list load locate lock log look mail maintain make manage map mark mask match measure '
  + 'merge migrate monitor move multiply negotiate net normalize normalise notify number obtain offer omit open optimize '
  + 'optimise order pack park parse pass pay perform persist pick place plan post postpone predict prepare preset price print '
  + 'prioritize procure process produce project propose protect publish pull purge push put query queue quote rate raise rank '
  + 'reach read reactivate rebook rebuild recalculate receive reclassify recommend reconcile record recover redeem redirect '
  + 'redistribute reduce refill refresh refund register reject release reload remind remove rename renew reopen reorder '
  + 'repack repair repeat replace replenish reply report repost represent reprint reprocess request rerun reschedule resend '
  + 'reserve reset resolve respond restart restock restore restrict resubmit retire retrieve retry return reuse revalue '
  + 'reverse review revise revoke rework roll rollback rotate round route run save scale scan schedule score scrap screen '
  + 'search select sell send separate sequence serialize set settle share shift ship show shorten sign simulate skip sort '
  + 'split stage stamp start stop store sub submit substitute subtract suggest sum summarize supply suspend swap switch '
  + 'synchronize synchronise sync tag take tell terminate test total trace track train transfer transform translate transmit '
  + 'transport trigger trim truncate try unblock undo unload unlock unpack unpark update upgrade upload validate valuate '
  + 'value verify view void wait warn weigh withdraw withhold work wrap write zoom '
).trim().split(/\s+/));

/** Prefixes that say what kind of variable a name is, never what it holds. */
export const TECHNICAL_PREFIXES: ReadonlySet<string> = new Set((
  'lv gv ls lt gt gs iv ev cv rv it et ct rt is es cs rs lo go io ro mv ms mt mo lc gc mc fs wa p s c r i e g l m v x t h k w '
  + 'pv ps pt pc lr gr mr lx gx ex tv ts st sv uv us ut u ty tt cl if lcl zcl zif lif ld gd pd mxt ltd wv wt ws co ig ip cp ep xv '
  + 'im ir er im_v ptr par sel so rb cb pa lrt grt int out dyn scr'
).split(' '));

/** Application prefixes of a customer's own names: where it belongs, not what it does. */
export const MODULE_PREFIXES: ReadonlySet<string> = new Set((
  'sd mm fi co pp pm qm wm hr ps ca bc cs le im re tr fm ehs gts ewm tm crm srm bw if pa py pt om tv aa gl ap ar cm ml pi ecc cc fico hcm lo '
  + 'mon mdg fscm ess mss isu ish vim cux'
).split(' '));
