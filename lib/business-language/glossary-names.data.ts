/**
 * Kind and other English names of the terms in `glossary-public.data.ts`, written by the same script — do not edit.
 * One row per term: `term | kind | other English names`. Read by `glossary-full.ts` only; no label needs it.
 */
export const GLOSSARY_NAME_ROWS = `
customer|object|
prospect|object|sales prospect; potential customer
sales lead|object|lead
sales opportunity|object|opportunity
sales quotation|document|
order entry|activity|order capture; order taking
order processing|activity|
order backlog|status|backlog of orders
incoming orders|measure|order intake; orders received
incomplete order|status|incomplete sales document
incompletion log|document|missing data log
call-off order|document|blanket release
sales contract|document|outline agreement with a customer
quantity contract|document|
value contract|document|
recurring order|document|subscription order
free goods|object|goods free of charge; bonus goods
sales document type|object|order type
item category|object|
end customer|role|end user; final customer
partner function|role|party role
key account|object|major customer
inside sales representative|role|order desk clerk; sales clerk
account manager|role|customer manager
dealer|role|reseller; distributor
commission settlement|activity|incentive settlement
division|object|product division
sales group|object|
customer hierarchy|object|
customer material number|object|customer part number; buyer's item number
price list|object|
net value|measure|net amount
gross amount|measure|gross value
pricing|activity|price determination; price calculation
condition type|object|
scale price|object|quantity scale
special price agreement|object|
discount|measure|allowance
surcharge|measure|extra charge
rebate settlement|activity|bonus settlement
rebate|measure|volume bonus
sales deal|object|
marketing campaign|object|campaign
profit margin|measure|margin; gross margin
sales deduction|measure|revenue deduction
delivery terms|object|
confirmed quantity|measure|
confirmed delivery date|status|promised delivery date; committed date
back order processing|activity|BOP; rescheduling
product allocation|object|quota
sales block|status|
reason for rejection|status|rejection reason
order cancellation|activity|cancellation of an order
shipping notification|document|dispatch advice; despatch advice
consignment sale|object|consignment order
consignment fill-up|document|consignment replenishment
consignment issue|document|consignment withdrawal
return order|document|returns order
return material authorization|document|RMA; return authorization
customer complaint|document|
billing|activity|invoicing; invoice creation
billing due list|document|invoicing worklist
billing request|document|billing document request; invoice request
invoice list|document|
down payment invoice|document|advance payment invoice; prepayment invoice
periodic billing|activity|recurring billing
resource-related billing|activity|time and material billing
invoice cancellation|document|cancelled invoice; invoice reversal
invoice correction|document|corrected invoice
electronic invoice|document|e-invoice; eInvoice
billing status|status|invoicing status
delivery status|status|
overall status|status|
document flow|object|
creditworthiness|status|credit standing; solvency rating
credit control area|object|credit segment
trade credit insurance|object|credit insurance
collections management|activity|collection of receivables; debt collection
debt collection agency|object|collection agency
promise to pay|object|
dispute case|object|invoice dispute; deduction dispute
sales order stock|object|make-to-order stock
product catalog|object|product catalogue; catalogue
product bundle|object|sales bundle; sales set
configurable product|object|configurable material; variant product
product variant|object|variant
variant configuration|activity|product configuration
cross-selling|activity|
material determination|activity|product substitution at order entry
material listing|object|product listing; listing and exclusion
sales volume|measure|quantity sold
sales target|measure|sales quota
market share|measure|
sales planning|activity|
sales activity|object|customer contact; customer visit
customer agreement|document|frame agreement with a customer
customer status|status|
customer returnables|object|
deposit on packaging|object|packaging deposit
intercompany sale|object|intercompany sales order
intercompany invoice|document|internal invoice
revenue recognition|object|
performance obligation|object|POB
deferred revenue|measure|unearned revenue
unbilled revenue|measure|unbilled receivable
requisition item|object|purchase requisition line; shopping cart item
purchase order confirmation|document|order response
purchase order change|document|order change; change order
purchase order history|status|PO history
framework order|document|blanket purchase order; blanket order
outline purchase agreement|document|framework agreement; frame contract
purchase contract|document|supplier contract
just-in-time delivery schedule|document|JIT schedule; JIT call
source of supply|object|supply source
preferred supplier|role|regular supplier; approved supplier
one-time supplier|role|
subcontractor|role|contract manufacturer
subcontracting stock|object|material provided to supplier
provided material|object|material provision; customer-supplied material
purchasing|activity|procurement; buying
sourcing|activity|supplier selection; strategic sourcing
release status|status|approval status
account assignment category|object|
direct material|object|production material
indirect material|object|MRO material; non-production material
consumable material|object|consumables
low-value item|object|C-parts; C item
service item|object|service line
statement of work|document|service specification
catalog purchase|object|catalogue ordering
free-text item|object|free text purchase
three-way match|activity|
blocked invoice|status|invoice on hold
parked invoice|document|preliminary invoice
invoice tolerance|object|
subsequent debit|document|
subsequent credit|document|
supplier credit memo|document|vendor credit note
delivery costs|object|unplanned delivery costs
GR/IR reconciliation|activity|GR/IR account maintenance
payment advice note|document|remittance advice; payment notice
supplier audit|activity|vendor audit
purchasing block|status|supplier block
open purchase order quantity|measure|quantity still to be delivered
purchase order value|measure|
purchasing volume|measure|spend; purchase spend
final invoice indicator|status|
statistical delivery date|status|
expediting letter|document|order reminder to supplier; delivery reminder
expediting|activity|order tracking; order monitoring
consignment settlement|document|
vendor-managed inventory|object|VMI; supplier-managed inventory
pipeline material|object|
intercompany purchase|object|intercompany procurement
tender|document|bid invitation; invitation to tender; call for tenders
bidder|role|tenderer
bid submission|document|submitted tender
submission deadline|status|bid closing date; quotation deadline
supplier self-assessment|document|supplier questionnaire
procurement type|status|make or buy indicator
external procurement|object|outside purchase
maverick buying|object|off-contract spend
purchase price|measure|buying price; cost price
landed cost|measure|delivered cost; landed price
price unit|object|
order unit|object|purchase order unit
supplier price agreement|document|price agreement with supplier
supplier rebate|object|vendor rebate; supplier bonus
supply bottleneck|object|supply shortage
invoice exception|object|invoice discrepancy
invoicing party|role|bill issuer
alternative payee|role|payee
supply chain|object|
letter of intent|document|LOI
controlling area|object|
business area|object|
functional area|object|
segment|object|reporting segment
cost center group|object|cost center hierarchy; standard hierarchy
cost center manager|role|person responsible for a cost center
primary cost element|object|
secondary cost element|object|
cost object|object|cost object controlling
activity type|object|service type for internal charging
internal activity allocation|activity|internal charging
cost distribution|activity|distribution cycle
statistical key figure|object|allocation base
overhead costs|measure|overheads; indirect costs
direct costs|measure|
fixed costs|measure|
variable costs|measure|
plan-actual comparison|document|budget vs actual; target-actual comparison
variance|measure|deviation
cost planning|activity|cost center planning
profitability analysis|object|market segment analysis; CO-PA; margin analysis
market segment|object|profitability segment
cost of goods manufactured|measure|manufacturing costs
work in process|measure|WIP; work in progress; unfinished goods value
order settlement|activity|settlement of costs
transfer price|measure|intercompany price
ledger|object|book of accounts
parallel accounting|object|parallel valuation
account group|object|
account determination|activity|automatic posting assignment
balance sheet account|object|
profit and loss account|object|P&L account; income statement account
line item|object|posting line
document type|object|voucher type
document number|object|voucher number
document date|status|
posting date|status|booking date
posting|activity|booking; entry in the books
debit|object|debit side
credit side|object|credit posting
account balance|measure|balance
closing balance|measure|ending balance
document reversal|activity|
reversal reason|status|
adjustment entry|document|correcting entry
prepaid expense|measure|deferred expense
deferred income|measure|passive accrual
cleared item|status|settled item
aging report|document|aged receivables list; due date list
dunning|activity|payment reminder process
dunning charge|measure|reminder fee
days sales outstanding|measure|DSO
days payable outstanding|measure|DPO
payment default|status|late payment
payment behavior|object|payment history
down payment clearing|activity|
installment plan|document|
balance confirmation|document|confirmation of balance
local currency|object|company code currency; house currency
group currency|object|
foreign currency|object|
document currency|object|transaction currency
fiscal year variant|object|
period closing|activity|monthly close; period-end close
closing activity|object|closing task
closing checklist|document|closing schedule; closing cockpit
account reconciliation|activity|reconciliation
annual financial statements|document|annual accounts
cash flow statement|document|
notes to the financial statements|document|disclosures
management report|document|directors' report
consolidated financial statements|document|group accounts
intercompany elimination|activity|elimination of internal transactions
consolidation unit|object|subsidiary in the group accounts
parent company|object|
subsidiary|object|affiliate
group of companies|object|corporate group
equity|measure|shareholders' equity
debt capital|measure|borrowed capital
share capital|measure|subscribed capital; capital stock
retained earnings|measure|profit carried forward
net income|measure|profit for the year; net profit
net loss|measure|loss for the year
operating result|measure|EBIT; operating profit
expense|measure|expenditure charged to profit
income|measure|
current assets|measure|
working capital|measure|net working capital
liquidity|measure|solvency
accounting standard|object|accounting principle; GAAP
audit|activity|financial audit
auditor|role|external auditor; certified public accountant
internal audit|activity|internal auditing
internal control|object|control; ICS
controller|role|management accountant
cash application|activity|payment allocation
lockbox|object|
bill of exchange|object|
return debit note|document|payment return
assignment number|object|assignment field
payment reference|object|remittance information; reference number
special ledger indicator|status|special G/L indicator
material ledger|object|
inventory valuation|activity|stock valuation
valuation class|object|
valuation area|object|
accounting key|object|posting key
production planning|activity|manufacturing planning; PP
MRP run|activity|
MRP type|object|planning method
MRP area|object|
MRP list|document|stock/requirements list
requirement quantity|measure|demand; required quantity
gross requirement|measure|gross demand
net requirement|measure|net demand
independent requirement|object|PIR
demand planning|activity|demand forecast planning
forecast|document|prediction
sales and operations planning|activity|S&OP
master production schedule|document|MPS
make-to-stock production|activity|MTS
make-to-order production|activity|MTO; build to order
engineer-to-order production|activity|ETO
assemble-to-order production|activity|ATO
repetitive manufacturing|activity|flow production
discrete manufacturing|activity|
process manufacturing|activity|batch manufacturing
kanban card|object|kanban label
supply area|object|production supply area; production staging area
bill of material item|object|BOM item; component line
assembly|object|subassembly; assembly group
phantom assembly|object|
spare parts list|object|service parts list
master recipe|object|recipe
formula|object|mixing formula
production line|object|assembly line; manufacturing line
production version|object|
production tool|object|production resource/tool; PRT; tool
machine hour|measure|machine time
labor hour|measure|labour hour; man-hour
queue time|measure|waiting time
production lead time|measure|throughput time; in-house production time
cycle time|measure|takt time
standard time|measure|target time
capacity requirement|measure|capacity load
capacity planning|activity|capacity requirements planning; CRP
production scheduling|activity|detailed scheduling; sequencing
backward scheduling|activity|
forward scheduling|activity|
basic start date|status|planned start date
basic finish date|status|planned finish date
order release|activity|release of a production order
shop floor papers|document|job papers; order papers; job traveler
partial confirmation|status|partial completion
final confirmation|status|final completion
material withdrawal|document|goods issue for production
material staging|activity|line feeding
scrap reason|status|reason for variance
co-product|object|joint product
operating supplies|object|factory supplies; auxiliary material
trading goods|object|resale goods
batch number|object|lot number
batch determination|activity|batch selection; lot selection
batch split|activity|lot split
batch traceability|activity|where-used list for batches; lot tracing
batch record|document|electronic batch record; EBR
shelf life expiration date|status|expiry date; SLED
maximum stock level|measure|stock ceiling
material shortage|status|stockout
missing parts list|document|shortage list
production order status|status|
technically completed order|status|technical completion; TECO
planning strategy|status|strategy group
collective order|object|order network
machine operator|role|operator
downtime|status|standstill
overall equipment effectiveness|measure|OEE
revision level|object|revision; version of a part
technical drawing|document|engineering drawing
prototype|object|sample part
assembly work|activity|mounting
production completion|activity|goods receipt from production
target quantity|measure|planned quantity
actual quantity|measure|
make-or-buy decision|object|
in-house production|activity|own manufacture
setup|activity|machine setup; changeover
production campaign|object|run of similar products
weighing and dispensing|object|
mold|object|mould; die
plant|object|site; production site
warehouse|object|depot
storage section|object|picking area
high-rack warehouse|object|high-bay warehouse
cold storage|object|refrigerated warehouse
external warehouse|object|third-party warehouse; 3PL warehouse
inventory|object|stock; stock on hand
stock quantity|measure|quantity on hand
unrestricted-use stock|status|free stock
reserved stock|status|
special stock|status|
negative stock|status|
movement type|object|stock movement type
goods issue slip|document|material withdrawal slip
initial stock entry|activity|opening stock entry
scrapping|activity|disposal of stock
putaway strategy|object|storage strategy
stock removal strategy|object|picking strategy
pick list|document|
picker|role|order picker
picked quantity|measure|
picking status|status|
two-step picking|activity|batch picking
packer|role|packing clerk
packing list|document|
SSCC|object|serial shipping container code; NVE
container|object|shipping container
parcel|object|package
shipping label|object|transport label
label|object|sticker
barcode|object|
barcode scanner|object|handheld scanner; mobile data terminal
scanning|activity|
physical inventory count|activity|
physical inventory document|document|count sheet; inventory count list
recount|activity|second count
inventory adjustment|activity|stock correction
inventory freeze|status|
inventory turnover|measure|stock turn
warehouse order|object|
cross-docking|activity|
staging area|object|goods issue zone; shipping area
receiving area|object|goods receipt zone
forklift|object|fork-lift truck; industrial truck
warehouse clerk|role|warehouse operative
warehouse manager|role|warehouse supervisor
warehouse management|activity|WM; EWM; stock management
inventory management|activity|stock control
stock overview|object|stock report
ABC analysis|object|ABC classification; ABC indicator
yard|object|
value-added service|object|VAS
kitting|object|kit assembly; kit to stock
stock reconciliation|activity|inventory reconciliation
hazardous goods storage|object|hazardous substance store
storage costs|measure|warehousing costs
storage capacity|measure|warehouse capacity
stock keeping unit|object|SKU
goods issue status|status|goods movement status
deconsolidation|activity|breaking bulk
inbound delivery|document|incoming delivery; expected delivery
freight order|document|transport order; carrier order; forwarding order
freight unit|document|transport unit
freight booking|document|cargo booking
freight forwarder|role|forwarder
logistics service provider|role|3PL; third-party logistics provider
parcel carrier|role|courier; courier service
driver|role|truck driver
shipper|role|consignor; sender
consignee|role|receiver of goods
transport planner|role|transportation planner; dispatcher
transportation planning point|object|transport planning office
shipping|activity|dispatch; despatch
transportation planning|activity|load planning; dispatching
route planning|activity|tour planning; vehicle routing
route|object|transport route
stop|object|stopover; delivery stop
leg|object|transport leg; stage
loading date|status|
goods issue date|status|planned goods issue date; ship date
delivery date|status|arrival date
pickup date|status|collection date
delivery window|object|time slot; delivery time slot
dock appointment scheduling|activity|time slot booking
mode of transport|object|transport mode; shipping type
means of transport|object|vehicle
truck|object|lorry
trailer|object|semi-trailer
vehicle resource|object|vehicle fleet; fleet vehicle
license plate|object|number plate; vehicle registration number
full truckload|object|FTL; full load
less-than-truckload shipment|object|LTL; part load; groupage
bulk cargo|object|bulk goods; loose cargo
load consolidation|activity|freight consolidation
bill of lading|document|BOL; B/L
consignment note|document|CMR note
air waybill|document|AWB
shipping documents|document|transport documents; shipping papers
loading list|document|manifest; load list
freight rate|measure|transport tariff; rate table
freight invoice|document|carrier invoice
freight settlement|activity|shipment cost settlement
freight cost document|document|shipment cost document
freight agreement|document|transport contract; freight contract
freight tender|document|carrier tendering; spot tender
toll|measure|road charge
fuel surcharge|measure|diesel surcharge
demurrage|measure|detention charge; waiting charge
gross weight|measure|
net weight|measure|
tare weight|measure|tare
shipping volume|measure|cargo volume
loading meter|measure|loading metre
chargeable weight|measure|dimensional weight; volumetric weight
payload|measure|maximum load
transportation zone|object|shipping zone
port of loading|object|loading port
port of discharge|object|port of destination
airport of departure|object|
point of departure|object|place of dispatch
destination|object|place of delivery
unloading point|object|offload point
shipment tracking|activity|track and trace; tracking
transport status|status|shipment status
estimated time of arrival|status|ETA
estimated time of departure|status|ETD
transport damage report|document|damage claim report
transport insurance|object|cargo insurance
dangerous goods declaration|document|dangerous goods note
UN number|object|UN dangerous goods number
dangerous goods officer|role|dangerous goods safety adviser
air freight|object|air cargo
sea freight|object|ocean freight
road freight|object|
rail freight|object|
intermodal transport|object|combined transport; multimodal transport
customer pickup|object|collection by customer; self-collection
express shipment|object|overnight delivery
return load|object|backhaul
empty run|object|deadhead trip
delivery instruction|document|shipping instruction
weighbridge|object|truck scale
weigh ticket|document|weighing slip; weighing note
load securing|activity|cargo securing
seal number|status|container seal
employer|role|
apprentice|role|trainee
freelancer|role|contractor; external worker
human resources officer|role|HR officer; HR clerk; HR administrator
payroll administrator|role|payroll clerk
personnel file|object|employee file; personnel record
personnel master data|object|HR master data; employee master data
personnel area|object|
personnel subarea|object|
employee group|object|
employee subgroup|object|
organizational chart|object|org chart; organisation chart
organizational structure|object|organisational structure; reporting structure
position|object|post
job|object|occupation; job profile
recruitment|activity|recruiting; hiring process
job requisition|document|hiring request
job posting|document|job advertisement; vacancy notice
job application|document|application
job interview|activity|
offboarding|activity|exit process
personnel action|activity|HR action; personnel change
employee transfer|activity|internal transfer; job change
employee promotion|activity|career advancement
termination of employment|activity|leaving; separation
retirement|object|pension entry
employment contract|document|contract of employment; work contract
fixed-term employment|object|temporary contract
part-time work|object|
short-time work|object|
collective agreement|object|collective bargaining agreement; union agreement
works agreement|object|company agreement
payroll area|object|payroll group
payroll period|object|pay period
gross pay|measure|gross salary; gross wage
net pay|measure|net salary; take-home pay
salary|measure|
wage|measure|
hourly wage|measure|hourly rate of pay
minimum wage|measure|
piece rate|measure|piecework pay
shift allowance|measure|
pay supplement|measure|
holiday pay|measure|vacation bonus
Christmas bonus|measure|thirteenth month pay
severance pay|measure|redundancy payment
benefit in kind|measure|fringe benefit; non-cash benefit
payroll deduction|measure|salary deduction
social security contribution|measure|
health insurance fund|object|health insurer
pension insurance|object|statutory pension scheme
unemployment insurance|object|
social insurance number|object|social security number
time recording|activity|time tracking; time and attendance; clocking
time clock|object|time terminal
time evaluation|activity|
work schedule|object|working time model; roster
flexible working time|object|flextime; flexitime
break|object|rest break
absence|object|time off; absence record
attendance|object|presence
sick note|document|medical certificate
annual leave|object|vacation; holiday
continued pay|measure|
training|object|further education
apprenticeship|object|vocational training
performance review|document|appraisal; performance appraisal
target agreement|document|goal agreement; objectives
reference letter|document|employer's reference; work certificate
succession planning|activity|
headcount|measure|number of employees; workforce size
full-time equivalent|measure|FTE
personnel costs|measure|staff costs; labor costs
staff turnover|measure|employee turnover; attrition
personnel planning|activity|workforce planning
employee self-service|object|ESS
manager self-service|object|MSS
business trip request|document|travel request
travel approval|activity|trip approval
occupational accident|object|work accident; accident at work
occupational safety|object|health and safety at work; workplace safety
workplace risk assessment|document|workplace hazard assessment
personal protective equipment|object|PPE
dependent|role|family member
marital status|object|
entry date|status|hire date; start of employment
garnishment order|object|attachment order
equipment|object|machine record
maintenance task list|object|work instructions; maintenance checklist
maintenance strategy|object|service interval package
maintenance interval|status|service interval; maintenance cycle
maintenance due date|status|next service date
preventive maintenance|activity|planned maintenance
corrective maintenance|activity|unplanned maintenance; repair work
predictive maintenance|activity|condition-based maintenance
inspection round|activity|patrol; maintenance round
maintenance|activity|plant maintenance; servicing; upkeep
mean time between failures|measure|MTBF
mean time to repair|measure|MTTR
equipment availability|status|machine availability; uptime
counter|object|meter on equipment; operating hours counter
measurement document|document|meter reading record
wear part|object|consumable part
maintenance technician|role|mechanic; fitter; service engineer in plant
maintenance planner|role|maintenance scheduler
maintenance planning plant|object|planning plant
planner group|object|
damage code|object|fault code; object damage
cause of damage|object|failure cause
notification status|status|
priority|status|urgency
shutdown|activity|turnaround; plant shutdown; outage
permit to work|document|
lockout|activity|lockout-tagout; isolation of equipment
refurbishment|object|overhaul; reconditioning
lubrication|object|greasing
maintenance costs|measure|repair costs
safety inspection|document|statutory inspection; periodic safety inspection
manufacturer|object|maker; producer
year of construction|object|year of manufacture
equipment hierarchy|object|asset structure
dismantling|activity|removal of equipment
commissioning|activity|start-up; putting into operation
decommissioned equipment|status|equipment out of service
service level agreement|document|SLA
resolution time|measure|repair time
service technician|role|field service engineer; service engineer
service agent|role|call center agent; support agent
call center|object|contact center; customer interaction center
service visit|activity|technician visit
service dispatching|activity|resource planning for technicians
installed base|object|install base; installation at the customer
service report|document|work report
repair quotation|document|cost estimate for repair
in-house repair|document|depot repair; workshop repair
loaner|object|loan device; replacement unit
warranty period|object|guarantee period
goodwill repair|status|goodwill gesture
knowledge article|object|solution article; FAQ entry
contract renewal|activity|extension of a contract
customer satisfaction|measure|satisfaction score; CSAT
service product|object|service offering
travel time|object|driving time of technician
flat rate|measure|fixed fee; lump sum
usage|measure|consumption by customer
inspection method|object|test method
quality inspection|activity|quality check; testing of goods
in-process inspection|activity|inspection during production
final inspection|activity|outgoing inspection
sampling procedure|object|sampling scheme; sampling plan
sample size|measure|
sampling|activity|sample taking
quality score|status|quality index
defect type|object|fault type; defect code
defect location|object|fault location
root cause|object|cause of defect
root cause analysis|activity|failure analysis
preventive action|activity|
immediate action|activity|containment action
8D report|document|eight disciplines report
failure mode and effects analysis|object|FMEA
certificate of conformity|document|COC; declaration of conformity
test report|document|inspection report
specification|object|product specification; spec
tolerance range|measure|tolerance; permitted deviation
upper specification limit|measure|upper tolerance limit
lower specification limit|measure|lower tolerance limit
target value|measure|nominal value; setpoint
control chart|object|SPC chart
test equipment|object|measuring device; gauge
laboratory|object|test lab
quality manager|role|
quality management|activity|QM
quality assurance|activity|QA
quarantine stock|status|goods on quality hold
batch release|activity|product release; lot release
acceptance of a product|activity|product acceptance
rejection|status|refusal of goods
quality costs|measure|cost of poor quality; non-conformance costs
parts per million|measure|PPM; defects per million
skip lot|object|reduced inspection
safety data sheet|object|SDS; MSDS
hazardous substance|object|dangerous substance
network|object|
project phase|object|project stage
work package|object|task package
critical path|object|
project plan|document|project schedule; Gantt chart
project budget|measure|approved project funds
project costs|measure|
estimate to complete|measure|ETC; cost to complete
estimate at completion|measure|EAC; forecast total cost
earned value|measure|budgeted cost of work performed
progress report|document|status report; project report
project team member|role|project staff
steering committee|role|project board
sponsor|role|project sponsor
customer project|object|commercial project; client project
investment project|object|capital project
project stock|object|
resource assignment|activity|staffing; resource allocation
resource|object|human or material resource
planned effort|measure|planned work; estimated hours
actual effort|measure|actual hours; recorded hours
billable hours|measure|chargeable hours
utilization rate|measure|consultant utilization
project risk|object|risk in a project
change request|document|project change request; CR
contract amendment|document|supplementary claim; variation order
project closure|activity|project completion
project status|status|
results analysis|activity|accrual for long-running orders
construction site|object|building site
building permit|object|construction permit
bill of quantities|document|BOQ
project start date|status|kick-off date
non-current assets|object|
intangible asset|object|
asset master record|object|asset master
asset number|object|inventory number of an asset
asset subnumber|object|
leased asset|object|rented asset
right-of-use asset|object|ROU asset
asset capitalization|activity|capitalisation
capitalization date|status|in-service date
straight-line depreciation|measure|
declining-balance depreciation|measure|
unplanned depreciation|measure|extraordinary write-down
depreciation run|activity|depreciation posting run
depreciation key|object|depreciation method
chart of depreciation|object|
depreciation start date|status|
accumulated depreciation|measure|
replacement value|measure|replacement cost
gain on disposal|measure|profit from sale of an asset
loss on disposal|measure|loss from sale of an asset
asset history sheet|document|statement of changes in fixed assets; asset register movements
asset register|document|inventory list of assets
physical asset inventory|activity|asset count
capital expenditure|measure|CAPEX; investment
operating expenditure|measure|OPEX; running costs
appropriation request|document|capital request
investment program|object|capital budget program
asset revaluation|activity|revaluation
asset accountant|role|fixed asset accountant
fixed asset accounting|object|asset accounting
lease contract|document|leasing contract
lease payment|measure|leasing rate
real estate|object|land and buildings
rental object|object|rental unit
tenant|role|lessee
landlord|role|lessor
rent|measure|
service charges|measure|ancillary costs; operating costs of a building
cash management|activity|cash and liquidity management
cash flow|measure|
cash pool|object|
in-house bank|object|internal bank
bank account management|object|BAM
signatory|object|authorized signer
value date|status|
loan contract|document|credit agreement
repayment|measure|redemption; amortization of a loan
interest|measure|
reference interest rate|measure|base rate; EURIBOR
overdraft|object|bank overdraft
credit line|object|bank credit facility
fixed-term deposit|object|time deposit
money market|object|
security|object|financial security
bond|object|
share|object|stock in a company; equity share
dividend|measure|profit distribution
shareholder|role|stockholder
derivative|object|derivative financial instrument
foreign exchange transaction|object|FX transaction; FX deal
currency swap|object|FX swap
interest rate swap|object|IRS
option|object|financial option
hedging|activity|
currency risk|measure|foreign exchange risk; FX exposure
counterparty risk|measure|default risk
counterparty|role|contracting party in a deal
collateral|object|loan security
factoring|object|sale of receivables
treasurer|role|
cashier|role|
payment format|object|bank file format; ISO 20022
payment status|status|
payment approval|activity|payment release; dual signature
bank charges|measure|bank fees
instant payment|object|real-time transfer
credit card payment|object|card payment
financial instrument|object|
nominal amount|measure|principal; face value
fair value|measure|market value
maturity date|status|date of maturity
bank balance|measure|cash at bank
value-added tax|measure|VAT; turnover tax; GST
tax code|object|VAT code; sales tax code
tax rate|measure|
reduced tax rate|measure|reduced VAT rate
tax amount|measure|amount of tax
tax base|measure|taxable amount
tax number|object|tax identification number; TIN
tax liability|status|tax payable
intra-Community supply|object|EU delivery
intra-Community acquisition|object|EU purchase
triangular transaction|object|chain transaction; triangular deal
corporate income tax|measure|corporation tax
trade tax|measure|local business tax
deferred tax|measure|
solidarity surcharge|measure|
church tax|measure|
excise duty|measure|excise tax
energy tax|measure|fuel tax; mineral oil tax
electricity tax|measure|
property tax|measure|land tax
tax return|document|tax declaration
tax assessment notice|document|tax bill
tax invoice|document|VAT invoice
tax determination|activity|tax calculation
tax jurisdiction code|object|tax jurisdiction
taxable person|role|taxpayer; tax payer
permanent establishment|object|fixed establishment; taxable presence
tax classification|status|tax category
tax period|status|reporting period for tax
tax advisor|role|tax consultant
tax audit file|object|SAF-T; data for tax audit
country-by-country report|object|CbCR
refund of input tax|measure|VAT refund
small business exemption|object|small business scheme
business partner role|object|
material|object|good
material number|object|product number; item number; part number
material type|object|product type
product description|object|material description; short text
long text|object|detailed description; note
base unit of measure|object|stock keeping unit of measure
alternative unit of measure|object|
global trade item number|object|GTIN; EAN; UPC; international article number
global location number|object|GLN
DUNS number|object|
classification|object|product classification
characteristic value|object|attribute value
class of characteristics|object|characteristics class
postal code|object|ZIP code; postcode
country key|object|country code
region|object|state; province
language key|object|language code
currency key|object|currency code; currency
legal form|object|
commercial register number|object|company registration number
search term|object|matchcode; short name
central block|status|general lock; central posting block
validity period|status|effective period
valid-from date|status|effective date; start date of validity
valid-to date|status|end of validity
duplicate check|activity|
data cleansing|activity|data cleaning
data migration|activity|data transfer to a new system
transaction data|object|movement data
configuration data|object|system settings; customizing
data steward|role|master data manager; data owner
mass change|activity|mass maintenance; bulk update
authorization group|object|access group
product status|status|lifecycle status
discontinued product|status|phase-out product; end-of-life product
successor product|object|follow-up material
product lifecycle management|activity|PLM
dimensions|object|measurements
manufacturer part number|object|MPN
interchangeable part|object|alternative item; substitute material
document info record|object|document master
attachment|object|attached file
import|activity|importation
export|activity|exportation
importer|role|
exporter|role|
customs declaration|document|
customs clearance|activity|clearance of goods
import value-added tax|measure|import VAT
customs tariff|object|
duty rate|measure|rate of duty
customs office|object|customs authority
customs broker|role|customs agent; customs representative
EORI number|object|EORI
movement reference number|object|MRN
customs procedure|object|customs procedure code
release for free circulation|object|
inward processing|object|
outward processing|object|
transit procedure|object|customs transit
temporary admission|object|temporary import; ATA carnet
preference calculation|activity|origin calculation
movement certificate|document|EUR.1 certificate
free trade agreement|object|trade agreement
export license|document|export authorisation
import license|document|import permit
dual-use item|object|
sanctioned party list screening|activity|denied party screening; SPL screening
end-use certificate|document|end-user statement
trade statistics|object|foreign trade statistics
nature of transaction|object|business transaction type for trade statistics
foreign trade|object|international trade
third country|object|non-EU country
customs status|status|
authorised economic operator|role|AEO
commercial invoice|document|export invoice
summary declaration|document|entry summary declaration; ENS
anti-dumping duty|measure|
binding tariff information|status|BTI
re-export|object|re-exportation
tariff quota|measure|
store manager|role|shop manager
consumer|role|shopper; private customer
assortment planning|activity|range planning
generic article|object|style; parent article
size|object|clothing size
color|object|colour
seasonal article|object|season merchandise; fashion season
shelf|object|sales shelf
shelf label|object|price tag; electronic shelf label
planogram|object|shelf plan; space plan
point-of-sale upload|activity|sales data transfer from stores
daily takings|measure|daily sales; day's receipts
cash register closing|activity|end-of-day closing
cash difference|object|till shortage; till surplus
recommended retail price|measure|RRP; suggested retail price
promotional price|measure|offer price; special offer price
loyalty program|object|customer loyalty scheme
loyalty points|object|bonus points
voucher|object|coupon
online shop|object|web shop; e-commerce store
online order|document|web order; e-commerce order
click and collect|object|online order with store pickup
marketplace|object|online marketplace
online shopping cart|object|website basket
merchandise category|object|merchandise group
category manager|role|merchandise manager; retail buyer
allocation of goods|activity|store allocation; push distribution
allocation table|object|
shrinkage|measure|inventory shrinkage; stock loss
shoplifting|object|store theft
out-of-stock item|status|empty shelf
sales per square meter|measure|space productivity
sales floor area|measure|selling space
average basket value|measure|average purchase value
private label|object|store brand; own brand
brand|object|trademark name
franchise|object|franchise business
wholesaler|role|
retailer|role|
merchandising|activity|visual merchandising
display|object|sales display; promotional stand
spoilage|status|food waste write-off
refund|object|repayment to customer
exchange of goods|object|product exchange
open-to-buy|object|OTB; purchasing budget for goods
utility meter|object|electricity meter
smart meter|object|intelligent metering system
meter reader|role|
meter reading unit|object|
meter replacement|activity|meter exchange; device replacement
meter installation|activity|device installation
energy consumption|measure|consumption; usage of energy
estimated consumption|measure|extrapolated consumption
load profile|object|consumption profile
premise|object|supply address
connection object|object|building connection
utility installation|object|supply installation
contract accounting|object|contract accounts receivable and payable; FI-CA
utility bill|document|consumption bill; energy bill
final bill|document|closing bill; move-out bill
supplier switch|activity|change of supplier; switching
disconnection|activity|supply cut-off; disconnection for non-payment
reconnection|activity|
electricity tariff|object|energy tariff; rate category
basic charge|measure|standing charge; base price
energy unit price|measure|energy charge; consumption price
demand charge|measure|capacity charge
grid usage fee|measure|network charge; grid fee
concession fee|measure|concession levy
transmission system operator|role|TSO
energy supplier|role|electricity supplier; utility company
metering point operator|role|meter operator
balancing group|object|balance group
energy data management|activity|EDM
energy settlement|activity|balancing settlement
market communication|object|intercompany data exchange; market message
feed-in|object|energy fed into the grid
feed-in tariff|measure|feed-in remuneration
renewable energy|object|green energy
solar power system|object|photovoltaic system
charging station|object|EV charging point
district heating|object|
electricity|object|power; electric energy
natural gas|object|gas
drinking water|object|potable water
waste water|object|sewage
calorific value|object|heating value
power outage|object|blackout; supply interruption
basic supply|object|default supply
billing period|status|consumption period
energy levy|measure|statutory surcharge
waste container|object|refuse bin
waste collection|activity|refuse collection
waste disposal|activity|disposal
recycling|object|recovery of materials
fund|object|earmarked fund
grant application|document|funding application
notice of grant award|document|grant decision
grantee|role|recipient of funds; beneficiary
grantor|role|funding body
proof of use of funds|document|statement of expenditure
funds commitment|object|encumbrance
budget availability control|activity|availability control; funds check
budget transfer|activity|reallocation of funds; virement
supplementary budget|measure|supplement
budget release|activity|release of funds
budget carryover|measure|carryforward of funds
commitment appropriation|measure|multi-year commitment authority
fiscal law|object|budget law
cameral accounting|object|cash-based public accounting
double-entry accounting|object|double-entry bookkeeping
authority|object|public body; public office; agency
municipality|object|town; local authority
civil servant|role|public official
objection to a decision|document|appeal
fee|measure|public fee
public charges|measure|levies
fine|measure|penalty; administrative fine
public procurement|activity|government purchasing
open procedure|object|open tender procedure
restricted procedure|object|selective tender
negotiated procedure|object|competitive procedure with negotiation
direct award|object|award without competition
procurement threshold|measure|EU threshold
award criterion|object|evaluation criterion
suitability criterion|object|selection criterion
contract notice|document|tender notice
social benefit|object|welfare benefit
benefit application|document|claim for benefits
electronic file|object|e-file; digital case file
case worker|role|case handler; clerk in charge
audit office|object|court of auditors
collection of public claims|activity|enforcement
public cash office|object|treasury office
school|object|educational institution
student record|object|student file
tuition fee|object|study fee
approval|activity|
approved request|status|released request
rejected request|status|declined request
workflow|object|
work item|object|workflow task; to-do
inbox|object|task list; worklist
deputy|role|substitute; stand-in
person responsible|role|owner; responsible person
user|role|system user
administrator|role|system administrator
key user|role|super user
managing director|role|CEO; general manager
chief financial officer|role|CFO; finance director
stakeholder|role|interested party
company|object|enterprise; firm; business
head office|object|headquarters
branch office|object|regional office
location|object|place
department|object|section; team
document|document|record
document header|object|header data
document item|object|line
contract|document|agreement
contract term|status|duration of a contract
contract start date|status|
contract end date|status|expiry of a contract
contract cancellation|activity|contract termination
power of attorney|document|authorization letter
signature|object|electronic signature
dual control principle|object|four-eyes principle
segregation of duties|object|separation of duties; SoD
authorization|object|access right; permission
user role|object|authorization role
compliance|object|adherence to rules
risk|object|
risk management|activity|
report|document|evaluation; analysis list
dashboard|document|cockpit; overview page
form|document|printed form; output form
electronic data interchange|object|EDI
interface|object|data interface
data upload|activity|file upload; data import
data download|activity|file download; data export
data archiving|activity|archiving
batch job|object|background job; scheduled job
test run|activity|simulation; trial run
update run|activity|real run; productive run
error log|document|message log; processing log
error|status|fault in processing
warning|status|caution message
completed|status|done; finished; closed
in process|status|in progress; being processed
on hold|status|suspended; paused
cancelled|status|canceled; voided
blocked|status|locked
active|status|in use
inactive|status|not in use
draft|status|preliminary version
processing block|status|processing lock
creation date|status|date created
change date|status|last changed on
record creator|role|created by; creator; author
last editor|role|changed by
period|object|time period
calendar week|object|week number
quarter|object|
quantity|measure|
amount|measure|sum; value
total amount|measure|grand total; sum total
subtotal|measure|
price|measure|
cost|measure|
profit|measure|earnings; gain
percentage|measure|percent rate
average|measure|
difference|measure|gap; discrepancy
rounding difference|measure|
weight|measure|
reason code|status|
service|object|work performed; service rendered
goods|object|merchandise in general
order|object|
delivery completion|object|delivered in full
business transaction|object|business event
business process|object|
process step|object|
user notification|activity|alert; email notification
plausibility check|activity|validation; consistency check
selection|activity|filter; selection criteria
mapping|activity|assignment of values
manual entry|activity|manual input
template|object|copy template; model
reference|object|reference document
follow-on document|object|subsequent document; successor document
external reference|object|reference of the partner; your reference
personal data|object|personally identifiable information
data protection officer|role|DPO
consent|object|
data deletion|activity|erasure
trade secret|object|confidential business information
non-disclosure agreement|document|NDA; confidentiality agreement
minutes|document|meeting minutes
appointment|object|meeting
insurance|object|
insurance policy|document|policy
insurance claim|document|claim for damages; loss report
insurance premium|measure|
compensation|measure|damages; indemnity
insolvency|object|bankruptcy
patent|object|
license|object|licence; software license
royalty|measure|license fee
carbon footprint|measure|CO2 footprint; greenhouse gas emissions
emission|object|emissions; air emissions
emission allowance|object|emission certificate; carbon credit
sustainability report|document|non-financial report; ESG report
supply chain due diligence|object|human rights due diligence
waste|object|refuse
waste transfer note|document|waste consignment note
environmental protection|object|
incident|object|event report
office supplies|object|stationery
IT asset|object|computer equipment; hardware
keyword|object|tag
general setting|object|
payment|object|settlement of a bill
cost component split|object|cost breakdown; cost component structure
financial statement version|object|balance sheet structure
currency translation|activity|conversion to group currency
dunning area|object|
dunning procedure|object|reminder procedure
tolerance group|object|
collection strategy|object|receivables strategy
debt-to-equity ratio|measure|debt ratio; gearing
return on investment|measure|ROI
break-even point|measure|profit threshold
inventory reserve|measure|stock write-down; slow-moving provision
clearing reset|object|
unrealized gain or loss|measure|valuation difference
opening balance sheet|object|
period lock|object|closed period; posting period block
goods receipt pending|status|delivery outstanding
invoice pending|status|invoice outstanding
duplicate invoice|status|double invoice; invoice entered twice
requirement tracking number|object|tracking number for purchases
supplier account statement|document|vendor statement
purchase order type|object|buying document type
contract release|activity|call-off from a contract
savings|measure|purchasing savings
supplier portal|object|vendor portal
goods receipt tolerance|object|over-delivery tolerance
return reason|object|returns reason
open order|status|open sales order; unfulfilled order
shipped order|status|dispatched order
customer price agreement|object|customer-specific price
customer purchase order number|object|customer PO number
shipping charge|measure|delivery fee
customer portal|object|self-service portal for customers
conversion rate|measure|win rate; quote-to-order rate
customer lifetime value|measure|CLV
lost customer|status|churned customer
production costs|measure|cost of production
production output|measure|output quantity; produced quantity
production variance|measure|order variance
operation sequence|object|
outside operation|object|external operation; subcontracted step
where-used list|object|use of a part
digital work instruction|object|work instruction
production order split|object|order split
return to stock|activity|restocking
fixed storage bin|object|fixed bin
chaotic storage|object|random storage
empty bin|status|free storage bin
picking error|object|mispick
pallet exchange|object|pallet account
side job|object|secondary employment
remote work|object|home office; teleworking
shift|object|work shift
salary increase|measure|pay rise
salary advance|measure|travel advance
sickness rate|measure|absence rate
job evaluation|activity|
retroactive payroll|object|retroactive accounting
wage tax certificate|document|annual wage tax certificate
scheduled service visit|activity|
first-time fix|status|solved at first visit
master data request|status|staged master data
product image|object|product photo
holiday calendar|object|public holiday calendar
letter|document|correspondence
receipt|document|proof of payment
handover|activity|transfer of responsibility
exception|status|special case
`;
