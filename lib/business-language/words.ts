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

/** Stems added for engine 3.9.1, English and German. Same rule: one common meaning, or left out. */
export const NAME_STEMS_391: Readonly<Record<string, string>> = parsePairs(`
# English, shortened
amts|amounts
dmg|damage
qtys|quantities
vals|values
dts|dates
selct|selected
avl|available
consum|consumption
emerg|emergency
expd|expired
hazmat|hazardous material
incot|terms of delivery
intgr|integration
manuf|manufacturer
mfr|manufacturer
mfg|manufacturing
outb|outbound
inb|inbound
pkg|package
pkgs|packages
ppl|people
prepay|down payment
promo|promotion
promos|promotions
reord|reorder
rept|report
rtn|return
rtrn|return
subscr|subscription
surch|surcharge
techn|technician
trk|truck
util|utilization
whol|wholesale
wrty|warranty
xfer|transfer
certif|certificate
descript|description
depr|depreciation
deprec|depreciation
nbv|net book value
apc|acquisition cost
impair|impairment
assgn|assignment
commit|commitment
oblig|commitment
advpay|down payment
dpay|down payment
instal|instalment
instmt|instalment
compt|component
comps|components
cmpnt|component
forec|forecast
gtin|trade item number
gln|location number
sscc|shipping unit number
vin|vehicle identification number
incoterm|terms of delivery
cbm|cubic metres
ltrs|litres
temper|temperature
humid|humidity
# German, shortened
abschl|closing
abschr|depreciation
absch|closing
abteil|department
abt|department
abz|deduction
aend|change
aenddat|change date
anf|request
anford|request
angeb|quotation
ansch|acquisition
anteil|share
aussch|scrap
ausschuss|scrap
auslast|utilization
bedarf|requirement
beginn|start
behaelt|container
bestaet|confirmation
bewert|valuation
bruttogew|gross weight
buchper|posting period
charg|batch
datum|date
diffz|difference
dispo|MRP controller
eink|purchasing
einkgr|purchasing group
einst|setting
empfg|recipient
entn|withdrawal
entsch|decision
erled|completed
ersatzt|spare part
fak|billing document
fakt|billing document
fehlm|missing quantity
fehlmg|missing quantity
filial|branch
fil|branch
fracht|freight
gebuehr|fee
geb|fee
gefahr|hazard
gelief|delivered
gesgew|total weight
grenze|limit
gueltig|valid
guelt|valid
gutsch|credit memo
herst|manufacturer
kalk|costing
kapaz|capacity
kategorie|category
kateg|category
kond|price condition
kondit|price condition
kontr|contract
kost|costs
kosten|costs
kred|supplier
kuend|termination
kurs|exchange rate
laufz|term
leist|service
lfdnr|consecutive number
liefg|delivery
lohn|wage
losgr|lot size
masch|machine
mindest|minimum
mwstb|VAT amount
nachw|proof
negat|negative
netzpl|project network
obergr|upper limit
offen|open
offene|open
palett|pallet
prior|priority
prov|commission
prueferg|inspection result
pruefl|inspection lot
quot|rate
rechg|invoice
rekl|complaint
reklam|complaint
reserv|reservation
restm|remaining quantity
restmg|remaining quantity
restbetr|remaining amount
restl|remaining shelf life
retour|return
richt|direction
rueckl|returned direct debit
rueckst|backlog
ruest|setup time
schad|damage
schaden|damage
schicht|shift
schl|key
seriennr|serial number
sernum|serial number
sonderpr|special price
spart|division
stdn|hours
std|hours
stund|hours
stufe|level
stuf|level
teilm|partial quantity
teil|part
termin|deadline
transp|transport
ueberf|overdue
ueberz|overtime
umr|conversion
umrechn|conversion
umsatz|revenue
unterschr|signature
urlaubst|leave days
ursach|cause
valut|value date
verf|expiry
verfall|expiry
verfdat|expiry date
verk|sales
verkf|sales
verl|loss
verp|packaging
versd|shipping
versand|shipping
vertrnr|contract number
vertret|sales representative
verw|usage
vorgaeng|predecessor
vorl|template
waehr|currency
wert|value
wbest|replenishment
wertgr|value limit
zahlw|payment method
zahlweg|payment method
zaehl|count
zeitr|period
ziel|target
zins|interest
zusch|surcharge
zustd|condition
altnr|old number
neunr|new number
oldnr|old number
newnr|new number
altbetr|old amount
antragst|requester
bearbtr|processor
bearb|processor
boss|manager
vorges|manager
echt|real run
echtlauf|real run
plz|postal code
preisart|price type
profil|profile
kappung|cap
einband|binding
restwert|residual value
zahltag|payment day
fixtage|fixed days
fehlt|missing quantity
gutm|yield
gutmenge|yield
aussm|scrap quantity
kuerz|abbreviation
sperrgr|blocking reason
bemerk|remark
begr|reason
grund|reason
steig|increase
steigerung|increase
senk|reduction
rueckg|return
rueckgabe|return
ausgabe|issue
ausg|issue
eing|receipt
abgangsdat|issue date
zugangsdat|receipt date
teilnr|part number
artnr|article number
artikelnr|article number
liefnr|supplier number
lieferantennr|supplier number
kundnr|customer number
kundennr|customer number
auftrnr|order number
auftragsnr|order number
bestnr|purchase order number
bestellnr|purchase order number
rechnr|invoice number
rechnungsnr|invoice number
vertragsnr|contract number
belegnr|document number
satznr|record number
chargennr|batch number
persnr|personnel number
personalnr|personnel number
kontonr|account number
anlagennr|asset number
postennr|item number
zeilennr|line number
fahrz|vehicle
kfz|vehicle
lkwnr|truck number
sollm|target quantity
istm|actual quantity
sollmenge|target quantity
istmenge|actual quantity
planmenge|planned quantity
sollbest|target stock
istbest|actual stock
mindestbest|minimum stock
meldebest|reorder point
sichbest|safety stock
lagerbest|warehouse stock
restwertdat|residual value date
nutzd|useful life
nutzdauer|useful life
afa|depreciation
abschreibung|depreciation
buchwert|book value
restbuchwert|net book value
anschaff|acquisition
rueckstell|provision
abgrenz|accrual
abgr|accrual
umlage|allocation
verrechn|settlement
ergeb|result
ueberschr|heading
druckdat|print date
versdat|shipping date
lieftermin|delivery date
wunschdat|requested date
wunschtermin|requested date
stichtag|key date
letzt|last
vorig|previous
naechst|next
gesamt|total
durchschn|average
mittelw|average
hoechst|maximum
kleinst|minimum
zuviel|excess
zuwenig|shortfall
abweichg|deviation
abw|deviation
toler|tolerance
genehm|approval
freig|release
ablehn|rejection
abgelehnt|rejected
storn|cancellation
sperr|block
gesperrt|blocked
`);

/** Parts of a routine's name added for engine 3.9.1. */
export const ROUTINE_STEMS_391: Readonly<Record<string, string>> = parsePairs(`
remember|remember
rem|remind
alloc|allocate
recon|reconcile
esc|escalate
forw|forward
inf|inform
mig|migrate
migr|migrate
sim|simulate
distr|distribute
reval|revalue
revers|reverse
wrt|write
berech|calculate
druck|print
erm|determine
ermitt|determine
schreib|write
les|read
loesch|delete
sich|save
`);

const ENGLISH_391 = `
abandon abandoned able abnormal above abrasive absent absolute accept accepted accepts access accident accidents according accrue accrued accuracy accurate
achieve achieved acknowledge acknowledged acquire acquired activate active actively adapt adapted added adding additions adequate adjacent adjust adjusted
adjusting adjustment adjustments admission admit advise aerosol affected after afternoon aftersales again against aged agency agent agents aggregate aggregated
agree agreed ahead aircraft airline alert alerts align aligned alive allergen allocate allocated allocation allocations allot allow allowances allowed alloy
alloys almost alone already alter altered alternate alternative ambulance amended amortization amortize analyse analysed analyze analyzed anchor animal animals
announce annual annually anomaly answer answered anticipated anywhere apartment appeal applicable applicant applicants application applied applies apply
appoint appointment appointments appraisal appraise approach approvals approve approved approver approvers approves aquifer area areas arrange arranged arrears
arrival arrivals arrive arrived article articles artwork aside asked asleep assemble assembled assembly assert assess assessed assessment assets assign
assigned assignee assist assortment assume assumed attach attached attempt attempts attend attendance attended attendee auction audit audited auditor audits
aunt author authorise authorised authority authorize authorized authors autumn available average avoid award awarded aware away axle baby backlog backorder
backwards badge badges baggage bags bake baker bakery balance balances bale bales ball bank banks banned barcode barcodes bare bargain barrel barrels barrier
baseline basic basis basket batches battery bay bays beds beef behind below bench benchmark beneficiary benefit benefits berth best better between beverage
beyond bidder bidders bids biggest bike bill billed biller bins bird birth birthday bisect bite blade blank bleed blend blending blends block blocked blocks
blood blow blue board boat body boiler bolt bond bonded bonds bonus bonuses book booked booking bookings books boost border borders borrower boss bottle
bottles bottom bought bound boxes bracket brake branch branches brand brands breach breached bread break breakdown breakdowns breaks brew brewery bridge bright
bring brochure broke broken broker brokerage brokers brown brush bucket buckets budget budgeted budgets buffer build building buildings bulk bulky bump bundle
bundles burden burn business busy buyer buyers buying cabin cabinet cable cables cage cake calendar calibrate calibrated calibration camera campaign campaigns
cancel cancelled cancels candidate candidates capacities capacity capital capped caps caption captured carbon card cards care careful cargo carried carrier
carriers carries carry cars cart carton cartons cash cast casting catalogue catch category cattle cause caused causes caution cease ceiling cell cells cement
center centers central centre centres ceramic certificates certified certify chain chair change changed changes channel channels charge chargeable charged
charges chart chase chassis cheap cheaper cheapest checker checkout cheese chemical chemicals chief child children chilled chip choice choose chosen church
circle circuit citizen city civil claimant claimed claims clarified clarify class classes classified classify clean cleaned cleaner cleaning cleanup clear
cleared clearing clerk click client clients climate clinic clinical clock clocked close closed closes closest closing closure cloth clothes clothing cloud club
clutch coach coal coast coat coating coffee coil coils cold collateral colleague collect collected collecting collection collections collector college colour
colours combination combine combined comfort coming command comment comments commercial commission commissioning commissions committed committee common
communal communicate community companies company compare compared comparison compatible compensate compensated compensation compete competitor competitors
complain complaint complaints complete completed completeness completes completing completion complex compliance compliant complicated comply component
components compose composition compress compressed compute computed concession conclude concrete condition conditional conditions conduct cone conference
confidential confirm confirmed confirming confirms conflict conflicts congestion connect connected connection consent consequence consider consign consigned
consignee consignment consignments consignor consistent consolidate consolidated constraint construct construction consultant consultants consulting
consumables consume consumed consumer consumers consuming contact contacts contain contained container containers contains contaminated contamination contents
contest contingency continue continued continuous contract contracted contractor contractors contracts contribution contributions control controlled controller
controls convenience convert converted converter convey conveyor cook cooked cool cooled cooler cooling cooperate copay copied copies copper copy cord core
corn corner correct corrected correction corrections corrective correctly correspondence corridor corrosion cosmetics cost costing costly costs cotton could
counterpart countries country county coupon coupons courier couriers course courses court cover coverage covered covering covers crane crate crates create
created creates creating creation credit credited creditor credits crew crews crisis criteria critical crop crops cross crowd crude cruise cube cubic culture
cured current currently curve custody custom customs cutoff cuts cutting cycle cycles daily dairy damage damaged damages danger dangerous dark dead deadline
deadlines deadlock deal dealer dealers dealing deals dear death debit debited debt debtor debtors debts decide decided decides deciding decision decisions
declaration declare declared decline declined decorate decrease decreased dedicated deduct deducted deductible deduction deductions deep default defaults
defect defective defects defer deferred deficit define defined definite definition degree degrees delay delayed delays delegate delegated deliver delivered
deliveries delivering delivers delivery demand demanded demands dental department departments departure departures depend dependent deposit deposited deposits
depot depots depreciate depreciated depreciation depth deputy derive derived describe design designer desk despatch destination destroy destroyed detail
detailed details detect detected detector detention determine determined detour develop development deviate deviating deviation deviations device devices
diameter diesel diet differ difference differences different difficult digital dimension dimensions dinner direct direction directly director directors dirt
dirty disabled discard discarded discharge discharged discontinue discontinued discount discounted discounts discrepancies discrepancy disease dispatch
dispatched dispatcher dispense dispensed disposals disposed disposition dispute disputed disputes distance distances distribute distributed distribution
distributor district divide divided dividend dividends division divisions dock docks doctor doctors document documented documents dollar domain domestic
donated donation donations donor donors door doors dosage double doubled doubtful down downgrade downtime downtown dozen draft drafts drain draw drawing
drawings drawn dress dried drill drink drive driven driver drivers drives driving drop dropped drug drugs drum drums dull dump dunned dunning duplicate
duplicates durable duration during dust duties duty dwell dynamic eager earlier earliest early earn earned earnings earth easier east easy ebook ecological
economic edge edition editions educate education effect effective effectivity efficiency effort eggs electric electrical electrician electricity electronic
electronics elevator eligibility eligible eliminate embargo embargoed emergencies emergency emission emissions employ employed employee employees employer
employment empties empty enable enabled encash enclosed encounter endowment energy enforce engine engineer engineers engines enough enquiry enrich enrol
enrolled enrolment ensure enter entered enterprise entire entitled entitlement entitlements entity entrance envelope environment environmental equal equip
equipment equipped equity erase escalate escalated escalation establish estate estimate estimated estimates evaluate evaluated evaluation evening everyone
everything evidence exact examination examine examined excavator exceed exceeded exceeding exceeds excellent except exception exceptions excess excessive
exchange exchanged exchanges excise exclude excluded excludes exclusion exclusions exclusive excuse execute executed exempt exempted exemption exemptions
exercise exhaust exhibit exhibition exist existing exists expand expect expected expense expenses expensive experience expert expiration expire expired expires
expiries expiring explain explosion explosive export exported exporter exports express extend extended extension extensions extent exterior external extra
extract extracted extreme fabric fabrics face facilities facility fact factor factories factors factory fail failed failing fails failure failures fair fall
fallback fallen family fare fares farm farmer farmers farming fast faster fatal fault faults faulty favour feasible feature feed feedback feeder fees feet
female fence ferry fertilizer fetch fever fibre fifth fifty fight figure figures filed fill filled filler filling film filter filtered final finalize finalized
finally finance financial financing fine fines finish finished finishing fire firm firmed firms fiscal fish fitted fitter fitting fittings five fixed fixes
flammable flat flaw fleet flight flights float floating flood floor flour flow flower fluid flush flying foil fold follow followed following follows food foods
foot forbid forbidden force forced forecast forecasted forecasts foreign foreman forest forfeit forge forget forklift formal former formula forward forwarded
forwarder forwarding foundation four fourth fraction fragile frame framework franchise fraud free freed freelancer freeze freezer freezing freight frequency
frequent fresh freshness friday friend front frost frozen fruit fuel fuels fulfil fulfill fulfilled fulfillment fulfilment full fully funded funding funds
furnace furniture future gain gained gallon game gaps garage garden gate gates gather gauge gender general generate generated generates generator genuine gifts
girl give given gives glass gloves glue goal goals going gold gone good goods goodwill govern governance government grace grade grades grain gram grams grant
granted grants granular graph gravel great greater green greenhouse greeting grid gross ground grounded grounds group grouped grouping groups grow grower
growing growth guarantee guaranteed guarantees guarantor guard guest guests guide guideline habit hair half halt halted hammer hand handed handing handle
handled handler handles handling handover hang happen happened harbour hard harm harmful harness harvest harvested haul haulage haulier hazard hazardous
hazards head headcount health healthy heap hear heat heated heater heating heavier heavy hedge hedged hedges hedging height held help hidden hide hierarchy
high higher highest highly highway hire hired hires hiring history hits hold holder holders holding holds hole holiday holidays home homes honour hook hopper
horizon horse hose hospital host hotel hotels hourly house household houses housing huge human humidity hundred hunt hurry hurt hybrid hygiene icing identical
identification identified identify identity idle ignore ignored illegal illness image immediate immediately immunization impact impacted impaired impairment
implant implants implausible import importance important imported importer imports impossible impound improve improved improvement inactive inbound incentive
incentives inch incidence incident incidents include included includes including inclusive income incoming incomplete incorrect increase increased increases
increment incur incurred indemnity independent indicate indication indirect individual industrial industries industry inform informed infrastructure ingredient
ingredients inherit initial initiate injection injured injury inland inner inpatient inquiries inquiry inside inspected inspection inspections inspector
inspectors install installation installations installed installer installment installments instalment instalments instant instead institute instruct
instruction instructions instructor instrument instruments insufficient insulation insurance insure insured insurer intake intangible integrity intend intended
interchange intercompany interest interests interim interior intermediate intern internal international interns interrupt interrupted interval intervals
interview introduce invalid inventories inventory inverter invest invested investigate investigation investment investments investor invitation invite invited
invoice invoiced invoices invoicing involve iron irregular irrigation island isolate isolated issue issued issuer issues issuing jar jars jewellery jobs join
joined joiner joint journal journals journey judge juice jump junior keep keeper keeping kept kilo kilometer kilometers kilometre kitchen kitchens kits knife
know known label labelled labels labor laboratories laboratory labour lack ladder lagging laid lake lamp land landed landing landlord lane lanes language
laptop large larger largest laser late lateness latest launch launched laundry lawful lawyer layer layers layout layover lead leader leading leads leaf leaflet
leak leakage leakages lean learn lease leased leases leasing least leather leave leaver leavers leaves leaving ledger ledgers left legal legally lend lender
lending length less lessee lesson lessor letter letters level levels levy liabilities liability liable library licence licences license licensed licensee
licenses lien liens life lift lifted lifting lifts light lighting like likely limit limited limiting limits linear liner link linked links liquid liquidate
liquidation liquidity lite liter liters litre litres little live lives livestock load loaded loader loading loads loan loans local locate located location
locations lock locked locker lodging logbook logistic logistics lone long longer longest look lookup loose lorry lose loss losses lost lots lower lowest loyal
loyalty lubricant luck lumber lump lunch luxury machinery magazine magnetic mailbox mailing mainly maintain maintained maintaining maintenance major majority
maker making male malfunction malfunctions manage managed management manager managers managing mandate mandates mandatory manifest manual manually manuals
manufacture manufactured manufacturer manufacturers manufacturing mapped mapping maps margin margins marina marine mark markdown markdowns marked marker market
marketing markets marking married mask mass master match matched matches matching material materials mature matured maturity maximum meal meals mean means
measure measured measurement measurements measures measuring meat mechanic mechanical mechanics media medical medicine medicines medium meet meeting meetings
meets melt member members membership memberships memo mention merchandise merchant merge merged merger metal metals meter metering meters metre metres metric
middle midnight mild mile mileage mileages miles milestone milestones military milk mill milled milling mind mineral minibar minimum mining minor minority mins
minus misc miscellaneous mismatch missed mission mistake mitigate mitigation mixed mixer mixing mixture mobile model models moderate modern modification moist
moisture mold monday money monitor monitored monitoring monthly morning mortgage motion motor motors mould mount mounted mounting move moved movement movements
mover moves moving multi multiple multiplier municipal museum must mutual narrow nation national native natural nature near nearest necessary need needed needs
neglect negotiate negotiated neighbour nest network neutral never newer newest newly news night nights nine nitrogen noise nominal nominate nominated
nomination normal normally north notable notary note noted notes nothing notice notices notification notifications notified notify nuclear nurse nursery nurses
nutrition objection objections objective obligation obligations obligatory observation observe observed obsolescence obsolete obtain occasion occupancy
occupant occupied occur occurred ocean offer offered offers office officer offices official offline offset offsetting often oldest once ongoing online only
onset onsite open opened opener opening openings opens operate operated operating operation operational operations operator operators opinion opportunity
opposite optimal option optional options orange orchard order ordered orderer ordering orders ordinary organic organise organization origin original originator
orphan ought outage outages outbound outcome outdated outdoor outer outfit outgoing outlet outlets outline outlook outpatient outside outsourcing outstanding
oven overage overall overdraft overdue overhaul overlap overlapping overload overpaid overpayment override overrun overrunning overseas oversize overtime
overview overweight owned owner owners ownership oxygen pace pack package packaged packages packaging packed packer packing packs paid pain paint painted
painting pair pairs pallet pallets panel panels paper papers paperwork parcel parcels parent parents park parked parking parliament part partial partially
participant participate participation parties partition partly partner partners parts party pass passed passenger passengers passes passing passport past paste
pasture patent path patient patients patrol pattern pause paused payable payables payback payer paying payment payments payout payouts payroll pays peak peaks
peer pellet penalize penalties penalty pending pension pensions people percent percentage perfect performance performer period periodic periodically periods
perishable permanent permission permissions permit permits permitted person personal personnel persons pesticide petrol petty pharmacist pharmacy phase phased
phases phone photo physical pick picked picker pickers picking picks pickup picture piece pieces pile pilot pipe pipeline pipework pitch place placed placement
places placing plain plan plane planes planned planner planners planning plans plant plantation planted plants plastic plate plated plates platform
plausibility plausible play please pledge pledged plenty plot plug plumber plumbing plus point points poison pole police policies policy pollution pool pooled
pooling poor popular port portable portal portfolio portion ports position positioned positions positive possible postage postal postbox posted posting
postings postpone postponed potency potential poultry pound powder power practical practice precise predict predicted prediction prefer preference preferences
preferred preliminary premises premium premiums prepaid preparation prepare prepared prepares prepay prepaying prepayment prescribed prescription prescriptions
presence present presented presenting preserve press pressed pressing pressure prevail prevent prevented preventive preview previous price priced prices
pricing primary prime principal printer printers printing prior priorities prioritize priority private privilege prize probable probation problem problems
procedure procedures proceed proceeds processor procure procured procurement produce produced producer produces producing product production productive
products profession professional profile profiles profit profitability profitable profits prognosis programme progress progressive prohibit prohibited project
projected projection projects prolong promise promised promoted promotions prompt proof proper properties property proportion proportional proposal proposals
propose proposed proration prospect prospects protect protected protection protocol prototype prove proven provide provided provider provides provision
provisional provisions public publication publish published publisher pull pulled pulp pump pumps punch puncture purchase purchased purchaser purchases
purchasing pure purge purity purpose push putaway qualified qualify qualities quality quantities quantity quarantine quarantined quarry quart quarter quarterly
query question questions quick quickly quiet quit quota quotas quotation quotations quote quoted quotes race rack racks radiation radio radius rail railway
rain raise raised raising ramp random range ranges rank ranked ranking rapid rare rate rated rates rating ratings ratio ration reach reached reaches reaction
reactivate reactor readers ready reagent real realized reason reasonable reasons reassign reassigned rebate rebates recall recalled recalls receipt receipts
receivable receivables receive received receiver receiving recent recently reception recipe recipes recipient recipients reclaim reclassified reclassify
recognize recommend recommendation recommended reconcile reconciled reconciliation recorded recorder recording records recover recovered recovery recruit
recruiting recruitment recurrent recurring recycle recycled recycling redeem redeemed redemption redirect redispatch reduce reduced reduces reducing reduction
reductions reel reels refer reference references referral refill refresh refrigerated refund refunded refunds refurbish refurbished refusal refuse refused
region regional regions register registered registers registration registry regular regulate regulation regulations regulatory reimburse reimbursed
reimbursement reinspect reinspection reinsurance reinsurer reject rejected rejection rejections rejects relate related relation relationship release released
releases relevant reliability reliable relief relocate relocation remain remainder remaining remains remark remarks remedy remember remind reminded reminder
reminders reminding remittance remote removal remove removed renew renewable renewal renewals renewed renovate rent rental rentals rents reopen reopened
reorder repack repackaging repaid repair repaired repairing repairs repay repayment repayments repeat repeated repetition replace replaced replacement
replacements replacing replan replenish replenished replenishment reply report reported reporting reports represent representative reprint reprinted reproduce
reputation request requested requester requesting requests require required requirement requirements requires requisition requisitions reroute resale
reschedule rescheduled rescheduling rescue reseal research reseller reservations reserve reserved reserves reserving reset residence resident residual resign
resigned resistance resolution resolve resolved resource resources respect respond responded response responses responsibility responsible restaurant restock
restore restored restrict restricted restriction restrictions resume resumed retail retailer retailers retain retained retainer retention retire retired
retirement retrieve retroactive retry return returnable returned returning returns reusable reuse revaluate revaluation revalue revenue revenues reversal
reversals reverse reversed revert review reviewed reviewer reviewing reviews revise revised revision revoke revoked revolving reward rewards rework reworked
rice right rights ring ringing rinse rise rising risk risks risky river road roads roaster robot role roles roll rolled roller rolling rolls roof room rooms
root roster rotate rotating rotation rough round rounded rounding route routed router routes routing royalties royalty rubber rule ruled rules rush rust safe
safely safety salaries salary sale saleable sales salesman salesperson salt sample sampled samples sampling sanction sanctioned sanctions sand satisfied
satisfy saturday save saved saves saving savings scaffold scale scales scan scanned scanner scanning scans scarce scenario schedule scheduled scheduler
schedules scheduling scheme school science scooter scope score scored scores scoring scrap scrapped scrapping scraps scratch screened screening screw scrubber
seal sealed sealing season seasonal seasons seat seats secondary secret secretary section sections sector secure secured securities security seed seeds seek
segment segments seize seized self sell seller sellers selling sells semi send sender sending sends senior sensitive sensor sent sentence separate separated
separately sequence sequences sequential serial serialized serials series serious serve served serves service serviced services servicing serving setting
settings settle settled settlement settlements settles settling setup seven several severe severity sewage shape share shared shareholder shares sharing sharp
shed sheet sheets shelf shell shelter shelves shift shifted shifts ship shipment shipments shipped shipper shipping ships shoe shoes shop shopfloor shopping
shops short shortage shortages shorten shorter shortest shortfall shorts shot shots showing showroom shred shredded shrinkage shut shutdown sick sickness side
sides sight sign signal signals signature signatures signed signer significant signing silent silver similar simple simply simulate simulated simulation since
single siren site sites sixth size sized sizes skill skilled skills skin skip skipped skipping skips slab slack sleep slice slide slip slips slot slots slow
slowly small smaller smallest smart smell smelter smoke smooth snack snapshot snow social society soft soil solar sold sole solid solution solve solved solvent
soon sought sound source sourced sources sourcing south space spaces spare spares speak special specialist specific specification specifications specified
specimen speed spend spending spent spill spillage spinning split splits splitting spoilage spoiled sponsor sponsored spool spot spots spray spread spring
sprinkler square stable stacked stacker stacking staff staffing stage staged stages staging stainless stamp stamped stamping standard standards standby
standing standstill star startup stated statement statements station stationery stations statistical statistics statutory stay steady steam steel sterile
sterilization sticker stickers still stock stocked stocking stocks stocktake stolen stone stopped stopping stops storage store stored stores storing storm
stowage straight strategic strategy straw stream street strength strict strike strip strong structural student students studio study style subcontract
subcontracted subcontracting subcontractor subcontractors subject submission submissions submitted subordinate subscribe subscribed subscriber subscribers
subscription subscriptions subsequent subsidiaries subsidiary subsidies subsidized subsidy substance substances substitute substituted substitutes substitution
subtotal subtract succeed success successful successfully successor sudden suffer sufficient sugar suggest suggested suggestion suit suitable suite suites
summaries summarise summarised summarize summarized summary summer summons sunday sundry superior supervise supervision supervisor supervisors supplement
supplemental supplementary supplements supplied supplier suppliers supplies supply supplying support supported supporting suppress suppressed surcharge
surcharges sure surface surgeon surgery surplus survey surveyor suspect suspend suspended suspense suspension sustain swab swap swapped swaps swatch swift
switch switched switches symptom tablet tablets tabs tachograph tagged tags takeover talk tall tank tanker tanks tape target targeted targets tariff tariffs
task tasks taste taxable taxed taxes taxi teach team teams technical technician technicians technology telephone temperature temperatures template templates
temporary tenancy tenant tenants tender tendered tenders term terminal terminals terminate terminated termination terms tester textile thank theatre theft
theirs theoretical thermal thick thickness thin third thirty thousand thread threat three threshold thresholds through throughput thursday ticket tickets tier
tiers tight tile tiles till timber time timed timely times timesheet timesheets timing tiny tire title titles tobacco together told tolerance tolerances
tolerated toll tolls tomorrow tone tonnage tonne tonnes tons tool tooling tools topic torque touch tour tourist tours toward towards tower towing town toxic
toxicity toy trace traceability traced track tracked tracking trade traded trader traders trades trading traffic trailer trailers train trained trainee
trainees trainer training trainings trains tram transfer transferred transferring transfers transit transition translate translated translation transmission
transmit transmitted transport transportation transported transporter transports trash travel traveler travelled traveller travellers travelling travels tray
trays treasury treat treated treatment treatments tree trees trend trends trespass trial trials trim trimmed trip trips trolley trouble truck trucks trust
trusted truth tube tuesday tuition tune turbine turn turned turning turnover turns twice twin tyre tyres ultimate unable unassigned unauthorized unblock
unblocked unchanged unclear uncleared undelivered under undercharged underpaid underpayment understand understood underweight unfinished uniform uniforms unit
units unknown unlimited unload unloaded unloading unlock unlocked unmatched unpack unpacked unpaid unplanned unprocessed unrestricted unscheduled unsettled
unsold until unused unusual unverified upcoming upgrade upgraded upgrades upholstery upload uploaded upper uprate uptime urgency urgent usable usage useful
usual usually utilities utility utilization vacancies vacancy vacant vacation vacations vaccination vaccine vacuum valid validate validated validation validity
valuable valuation valuations valued valve valves vans variable variance variances variant variants variation variations variety various vault vegetable
vehicle vehicles vending vendor vendors veneer ventilation venue verification verified verify version versions vessel vessels veterinary veto victim video view
vineyard violated violation violations virtual visa visit visited visitor visitors visits vital voice void volt volume volumes voluntary volunteer vote voucher
vouchers voyage wage wages wagon wagons wait waited waiting waive waived waiver waivers walk wall want ward wards warehouse warehouses warm warn warned warning
warnings warrant warranties warranty wash washed washing waste wastewater watch watchlist water wave waves weak wealth weapon wear weather wedding wednesday
weekday weekdays weekend weekends weekly weigh weighbridge weighed weighing weighs weight weighted weights weld welded welder welding well west wheel
wheelchair wheels while whistle white whole wholesale wholesaler wide widow width wind windmill window windows wine winner winter wire wise wish withdraw
withdrawal withdrawals withdrawn withheld withhold withholding within without witness woman women wood wooden wool work worker workers workflow workforce
working workload works workshop workshops workwear world worn worse worst worth wrap wrapped wrapping wrong yard yards yarn yearly yeast yellow yesterday yield
yields young younger youth zero zone zones zoning
`;

/** English words of names added for engine 3.9.1. */
export const ENGLISH_NAME_WORDS_391: ReadonlySet<string> = new Set(ENGLISH_391.split(/\s+/).filter(Boolean));
