import { parsePairs, parseRows } from './rows';

/**
 * What a called function, a transaction, a message type, an authorization object or a standard program is for, as a
 * business activity: verb and object. Read after `plain-glossary.ts` and `sap-dictionary.ts`, whose words are kept.
 * Provenance: see `objects.ts` — written by hand from general professional knowledge, nothing copied or collected.
 */

/** Function modules and BAPIs → activity. */
export const BUSINESS_FUNCTIONS: Readonly<Record<string, string>> = parsePairs(`
# order to cash
BAPI_SALESORDER_CREATEFROMDATA|Create the sales order
BAPI_SALESORDER_GETSTATUS|Read the sales order status
BAPI_SALESORDER_PROXY_CREATE|Create the sales order
BAPI_SALESDOCU_CREATEFROMDATA|Create the sales document
BAPI_SALESDOCU_CREATEFROMDATA1|Create the sales document
BAPI_SALESDOCUMENT_COPY|Copy the sales document
BAPISDORDER_GETDETAILEDLIST|Read the sales order details
SD_SALESDOCUMENT_CREATE|Create the sales document
SD_SALESDOCUMENT_CHANGE|Change the sales document
SD_SALESDOCU_MAINTAIN|Maintain the sales document
SD_SALES_DOCUMENT_READ|Read the sales document
BAPI_QUOTATION_CREATEFROMDATA2|Create the quotation
BAPI_CUSTOMERQUOTATION_CHANGE|Change the quotation
BAPI_INQUIRY_CREATEFROMDATA2|Create the customer inquiry
BAPI_CONTRACT_CREATEFROMDATA|Create the customer contract
BAPI_CUSTOMERCONTRACT_CHANGE|Change the customer contract
BAPI_CREDITMEMO_REQUEST_CREATE|Create the credit memo request
BAPI_CUSTOMERRETURN_CHANGE|Change the customer return
BAPI_OUTB_DELIVERY_CREATENOREF|Create the delivery without an order
BAPI_OUTB_DELIVERY_CREATE_STO|Create the delivery for the stock transfer
BAPI_OUTB_DELIVERY_SAVEREPLICA|Take over the outbound delivery
BAPI_INB_DELIVERY_SAVEREPLICA|Take over the inbound delivery
BAPI_INB_DELIVERY_CONFIRM_DEC|Confirm the inbound delivery
BAPI_DELIVERY_GETLIST|Read the deliveries
BAPI_DELIVERYPROCESSING_EXEC|Create the deliveries
GN_DELIVERY_CREATE|Create the delivery
SD_DELIVERY_UPDATE_PICKING|Update the picked quantities
SD_DELIVERY_UPDATE_PICKING_1|Update the picked quantities
WS_DELIVERY_UPDATE_2|Update the delivery
WS_REVERSE_GOODS_ISSUE|Reverse the goods issue
SHP_DELIVERY_UPDATE|Update the delivery
SHP_VL10_DLV_CREATE|Create the deliveries due
BAPI_BILLINGDOC_CREATEFROMDATA|Create the billing document
BAPI_BILLINGDOC_CANCEL|Cancel the billing document
BAPI_BILLINGDOC_CANCEL1|Cancel the billing document
BAPI_BILLINGDOC_GETLIST|Read the billing documents
BAPI_BILLINGDOC_CONFIRM|Confirm the billing document
RV_INVOICE_CREATE|Create the billing document
RV_INVOICE_DOCUMENT_READ|Read the billing document
RV_ORDER_FLOW_INFORMATION|Read the document flow
RV_DELIVERY_PRINT_VIEW|Read the delivery for printing
LB_BIL_INV_OUTP_READ_PRTDATA|Read the invoice for printing
RV_CONDITION_COPY|Create the price condition
RV_CONDITION_RESET|Reset the price conditions
RV_CONDITION_SAVE|Save the price conditions
RV_KONDITION_PRINT_HEAD|Read the price totals
RV_PRICE_PRINT_HEAD|Read the price totals
RV_PRICE_PRINT_ITEM|Read the item prices
PRICING|Determine the price
PRICING_COMPLETE|Determine all prices
PRICING_REFRESH|Reset the prices
BAPI_PRICES_CONDITIONS|Save the price conditions
BAPI_SHIPMENT_CHANGE|Change the shipment
BAPI_SHIPMENT_GETDETAIL|Read the shipment
BAPI_HU_CREATE|Create the handling unit
BAPI_HU_PACK|Pack the handling unit
BAPI_HU_GETLIST|Read the handling units
BAPI_HU_CHANGE_HEADER|Change the handling unit
HU_GET_HUS|Read the handling units
SD_CREDIT_EXPOSURE|Determine the credit exposure
SD_ORDER_CREDIT_RELEASE|Release the sales order from credit hold
SD_ORDER_CREDIT_CANCEL|Reject the sales order for credit reasons
SD_ORDER_CREDIT_RECHECK|Check the credit limit again
SD_CREDIT_RECREATE|Rebuild the credit figures
CREDIT_EXPOSURE|Determine the credit exposure
CREDIT_LIMIT_CHECK|Check the credit limit
UKM_COMMTS_UPDATE|Update the credit exposure
UKM_CREDIT_CHECK|Check the credit limit
BAPI_CREDITCHECK|Check the credit limit
BAPI_CR_ACC_GETDETAIL|Read the credit account
AVAILABILITY_CHECK|Check availability
AVAILABILITY_CHECK_CONTROLLER|Check availability
BAPI_AGREEMENTS|Maintain the rebate agreement
BAPI_CUSTMATINFO_GETDETAILM|Read the customer material number
CO_SD_SALES_DOCUMENT_READ|Read the sales document
# purchase to pay
BAPI_PO_CREATE|Create the purchase order
BAPI_PO_GETITEMS|Read the purchase order items
BAPI_PO_GETITEMSREL|Read the purchase orders to be released
BAPI_PO_GETRELINFO|Read the release status of the purchase order
BAPI_PO_RESET_RELEASE|Withdraw the release of the purchase order
BAPI_PO_GETLIST|Read the purchase orders
ME_PO_CONFIRM|Confirm the purchase order
ME_READ_PO_FOR_PRINTING|Read the purchase order for printing
ME_REL_SET|Set the release status
ME_REL_INFO|Read the release status
ME_REL_GET|Read the releases
BAPI_PR_GETDETAIL|Read the purchase requisition
BAPI_REQUISITION_GETDETAIL|Read the purchase requisition
BAPI_REQUISITION_GETITEMS|Read the purchase requisition items
BAPI_REQUISITION_RELEASE|Release the purchase requisition item
BAPI_REQUISITION_RELEASE_GEN|Release the purchase requisition
BAPI_REQUISITION_RESET_RELEASE|Withdraw the release of the requisition
BAPI_REQUISITION_GETRELINFO|Read the release status of the requisition
BAPI_REQUISITION_CHANGE|Change the purchase requisition
BAPI_REQUISITION_DELETE|Delete the purchase requisition
BAPI_REQUISITION_GETITEMSREL|Read the requisitions to be released
BAPI_CONTRACT_CREATE|Create the purchasing contract
BAPI_CONTRACT_CHANGE|Change the purchasing contract
BAPI_CONTRACT_GETDETAIL|Read the purchasing contract
BAPI_SAG_CREATE|Create the scheduling agreement
BAPI_SAG_CHANGE|Change the scheduling agreement
BAPI_SAG_GETDETAIL|Read the scheduling agreement
BAPI_SCHED_AGR_CREATE|Create the scheduling agreement
BAPI_SOURCELIST_MAINTAIN|Maintain the source list
BAPI_INFORECORD_GETLIST|Read the purchasing info records
ME_INFORECORD_MAINTAIN|Maintain the purchasing info record
ME_INITIALIZE_INFORECORD|Prepare the purchasing info record
ME_POST_INFORECORD|Save the purchasing info record
BAPI_ENTRYSHEET_CREATE|Create the service entry sheet
BAPI_ENTRYSHEET_RELEASE|Release the service entry sheet
BAPI_ENTRYSHEET_GETDETAIL|Read the service entry sheet
BAPI_GOODSMVT_GETDETAIL|Read the goods movement
BAPI_GOODSMVT_GETITEMS|Read the goods movement items
MB_CREATE_GOODS_MOVEMENT|Post the goods movement
MB_POST_GOODS_MOVEMENT|Post the goods movement
MB_CHECK_POSSIBLE_CANCELLATION|Check whether the goods movement can be reversed
MB_CANCEL_GOODS_MOVEMENT|Reverse the goods movement
BAPI_INCOMINGINVOICE_PARK|Park the supplier invoice
BAPI_INCOMINGINVOICE_SAVE|Save the supplier invoice
BAPI_INCOMINGINVOICE_CHANGE|Change the supplier invoice
BAPI_INCOMINGINVOICE_POST|Post the parked supplier invoice
BAPI_INCOMINGINVOICE_CANCEL|Cancel the supplier invoice
BAPI_INCOMINGINVOICE_RELEASE|Release the blocked supplier invoice
BAPI_INCOMINGINVOICE_GETDETAIL|Read the supplier invoice
BAPI_INCOMINGINVOICE_GETLIST|Read the supplier invoices
BAPI_INCOMINGINVOICE_DELETE|Delete the parked supplier invoice
MRM_INVOICE_CREATE|Create the supplier invoice
MRM_INVOICE_READ|Read the supplier invoice
MRM_RELEASE_INVOICE|Release the supplier invoice
BAPI_RESERVATION_CREATE|Create the reservation
BAPI_RESERVATION_CREATE1|Create the reservation
BAPI_RESERVATION_CHANGE|Change the reservation
BAPI_RESERVATION_DELETE|Delete the reservation
BAPI_RESERVATION_GETDETAIL|Read the reservation
BAPI_MATPHYSINV_CREATE|Create the physical inventory document
BAPI_MATPHYSINV_COUNT|Enter the inventory count
BAPI_MATPHYSINV_CHANGECOUNT|Change the inventory count
BAPI_MATPHYSINV_POSTDIFF|Post the inventory differences
BAPI_MATPHYSINV_GETDETAIL|Read the physical inventory document
BAPI_BATCH_CREATE|Create the batch
BAPI_BATCH_CHANGE|Change the batch
BAPI_BATCH_GET_DETAIL|Read the batch
BAPI_BATCH_SAVE_REPLICA|Take over the batch
VB_CREATE_BATCH|Create the batch
VB_CHANGE_BATCH|Change the batch
VB_BATCH_GET_DETAIL|Read the batch
VB_BATCH_DETERMINATION|Determine the batch
QC01_BATCH_VALUES_READ|Read the batch characteristics
# material, partner master data
BAPI_MATERIAL_SAVEREPLICA|Save several materials
BAPI_MATERIAL_GETLIST|Read the materials
BAPI_MATERIAL_EXISTENCECHECK|Check that the material exists
BAPI_MATERIAL_DELETE|Mark the material for deletion
BAPI_MATERIAL_STOCK_REQ_LIST|Read the stock and requirements list
BAPI_MATVAL_PRICE_CHANGE|Change the material price
BAPI_MATVAL_DEBIT_CREDIT|Debit or credit the material
MD_STOCK_REQUIREMENTS_LIST_API|Read the stock and requirements list
MATERIAL_MAINTAIN_DARK|Maintain the material
MATERIAL_READ_ALL|Read the material
MARA_SINGLE_READ|Read the material
MARC_SINGLE_READ|Read the material data of the plant
MBEW_SINGLE_READ|Read the material valuation
MD_CONVERT_MATERIAL_UNIT|Convert the unit of measure
MB_READ_MATERIAL_HEADER|Read the material
BAPI_CUSTOMER_CREATEFROMDATA1|Create the customer
BAPI_CUSTOMER_CHANGEFROMDATA1|Change the customer
BAPI_CUSTOMER_GETDETAIL|Read the customer
BAPI_CUSTOMER_GETDETAIL1|Read the customer
BAPI_CUSTOMER_GETLIST|Read the customers
BAPI_CUSTOMER_EXISTENCECHECK|Check that the customer exists
BAPI_VENDOR_GETDETAIL|Read the supplier
BAPI_VENDOR_CREATE|Create the supplier
BAPI_VENDOR_FIND|Find the supplier
VENDOR_READ|Read the supplier
VENDOR_UPDATE|Change the supplier
VENDOR_INSERT|Create the supplier
CUSTOMER_READ|Read the customer
SD_CUSTOMER_MAINTAIN_ALL|Maintain the customer
KNA1_SINGLE_READ|Read the customer
LFA1_SINGLE_READ|Read the supplier
BAPI_BUPA_CENTRAL_CHANGE|Change the business partner
BAPI_BUPA_FS_CREATE_FROM_DATA2|Create the business partner
BAPI_BUPA_ROLE_ADD_2|Add a role to the business partner
BAPI_BUPA_ADDRESS_ADD|Add an address to the business partner
BAPI_BUPA_ADDRESS_GETDETAIL|Read the address of the business partner
BAPI_BUPA_BANKDETAIL_ADD|Add a bank detail to the business partner
BAPI_BUPA_SEARCH_2|Find the business partner
BUPA_NUMBERS_GET|Read the business partner number
ADDR_GET|Read the address
ADDR_INSERT|Create the address
ADDR_UPDATE|Change the address
ADDR_SAVE_INTERN|Save the address
ADDR_COMM_GET|Read the contact details
ADDRESS_INTO_PRINTFORM|Format the address
# record to report
BAPI_ACC_DOCUMENT_REV_CHECK|Check the reversal of the accounting document
BAPI_ACC_INVOICE_RECEIPT_POST|Post the supplier invoice in accounting
BAPI_ACC_INVOICE_RECEIPT_CHECK|Check the supplier invoice
BAPI_ACC_BILLING_POST|Post the billing document in accounting
BAPI_ACC_GOODS_MOVEMENT_POST|Post the goods movement in accounting
BAPI_ACC_EMPLOYEE_REC_POST|Post the employee receivable
BAPI_ACC_CO_DOCUMENT_POST|Post the controlling document
BAPI_ACC_CO_DOCUMENT_FIND|Find the controlling document
BAPI_ACC_MANUAL_ALLOC_POST|Post the manual cost allocation
BAPI_ACC_PRIMARY_COSTS_POST|Repost the primary costs
BAPI_ACC_REVENUES_POST|Repost the revenues
BAPI_ACC_STAT_KEY_FIG_POST|Post the statistical key figure
BAPI_ACC_SENDER_ACTIVITY_POST|Post the sender activity
BAPI_ACC_ASSETVALUE_POST|Post the asset value
POSTING_INTERFACE_START|Start the posting interface
POSTING_INTERFACE_END|Close the posting interface
POSTING_INTERFACE_DOCUMENT|Post the accounting document
POSTING_INTERFACE_CLEARING|Clear the open items
POSTING_INTERFACE_RESET_CLEAR|Reset the clearing
AC_DOCUMENT_CREATE|Create the accounting document
FI_DOCUMENT_READ|Read the accounting document
FI_DOCUMENT_CHANGE|Change the accounting document
FI_DOCUMENT_CHECK|Check the accounting document
CALL_FB08|Reverse the accounting document
REVERSE_DOCUMENT|Reverse the accounting document
PRELIMINARY_POSTING_FB01|Park the accounting document
PRELIMINARY_POSTING_POST_ALL|Post the parked documents
PRELIMINARY_POSTING_POST_D|Post the parked document
FI_ITEMS_MASS_CHANGE|Change the open items
FI_PSO_ITEMS_CHANGE|Change the open items
BAPI_GL_ACC_GETDETAIL|Read the G/L account
BAPI_GL_GETGLACCPERIODBALANCES|Read the G/L account balances
BAPI_GL_ACC_GETPERIODBALANCES|Read the G/L account balances
BAPI_GL_ACC_EXISTENCECHECK|Check that the G/L account exists
BAPI_GL_ACC_GETLIST|Read the G/L accounts
BAPI_AR_ACC_GETSTATEMENT|Read the customer account statement
BAPI_AR_ACC_GETKEYDATEBALANCE|Read the customer balance at the key date
BAPI_AR_ACC_GETBALANCEDITEMS|Read the cleared customer items
BAPI_AR_ACC_GETPERIODBALANCES|Read the customer balances
BAPI_AP_ACC_GETSTATEMENT|Read the supplier account statement
BAPI_AP_ACC_GETKEYDATEBALANCE|Read the supplier balance at the key date
BAPI_AP_ACC_GETBALANCEDITEMS|Read the cleared supplier items
BAPI_DEBTOR_GETDETAIL|Read the customer
BAPI_CREDITOR_GETDETAIL|Read the supplier
BAPI_COMPANYCODE_GETDETAIL|Read the company code
BAPI_COMPANYCODE_GETLIST|Read the company codes
BAPI_COMPANYCODE_GET_PERIOD|Determine the posting period
FI_COMPANY_CODE_DATA|Read the company code
FI_GL_ACCOUNT_DATA|Read the G/L account
G_PERIOD_GET|Determine the posting period
G_POSTING_DATE_OF_PERIOD_GET|Determine the posting date of the period
LAST_DAY_IN_PERIOD_GET|Determine the last day of the period
FIRST_DAY_IN_PERIOD_GET|Determine the first day of the period
PERIOD_DAY_DETERMINE|Determine the days of the period
FI_TAX_CALCULATE|Calculate the tax
CALCULATE_TAX_ITEM|Calculate the tax
CALCULATE_TAX_DOCUMENT|Calculate the tax of the document
FI_WT_CALCULATE|Calculate the withholding tax
FI_TERMS_OF_PAYMENT_PROPOSE|Determine the payment terms
FI_PRINT_ZTERM|Read the payment terms text
DETERMINE_DUE_DATE|Determine the due date
NET_DUE_DATE_GET|Determine the net due date
FI_FIND_PAYMENT_CONDITIONS|Determine the payment terms
BAPI_PAYMENT_REQUEST|Create the payment request
FI_PAYMENT_REQUEST_CREATE|Create the payment request
BAPI_BANK_CREATE|Create the bank
BAPI_BANK_GETDETAIL|Read the bank
READ_BANK_ADDRESS|Read the bank address
CONVERT_BANK_ACCOUNT_2_IBAN|Convert the bank account into an IBAN
CHECK_IBAN|Check the IBAN
READ_IBAN|Read the IBAN
FI_BL_READ_PAYEES_BANK|Read the bank of the payee
PRINT_DUNNING_NOTICE|Print the dunning notice
GET_DUNNING_DATA|Read the dunning data
BAPI_EXCHANGERATE_CREATE|Create the exchange rate
BAPI_EXCHRATE_CREATEMULTIPLE|Create the exchange rates
BAPI_CURRENCY_CONV_TO_INTERNAL|Convert the amount to SAP format
BAPI_CURRENCY_CONV_TO_EXTERNAL|Convert the amount from SAP format
CONVERT_AMOUNT_TO_CURRENCY|Convert the currency
CONVERT_FOREIGN_TO_FOREIGN_CUR|Convert the currency
CURRENCY_AMOUNT_SAP_TO_DISPLAY|Format the amount in its currency
CURRENCY_AMOUNT_DISPLAY_TO_SAP|Convert the amount to SAP format
CURRENCY_AMOUNT_SAP_TO_IDOC|Format the amount for the message
CURRENCY_CONVERTING_FACTOR|Read the currency factor
SPELL_AMOUNT|Write the amount in words
ROUND_AMOUNT|Round the amount
FI_ROUND_AMOUNT|Round the amount
HR_IN_CHG_INR_WRDS|Write the amount in words
BAPI_FIXEDASSET_CREATE1|Create the fixed asset
BAPI_FIXEDASSET_CREATE|Create the fixed asset
BAPI_FIXEDASSET_CHANGE|Change the fixed asset
BAPI_FIXEDASSET_GETDETAIL|Read the fixed asset
BAPI_FIXEDASSET_GETLIST|Read the fixed assets
BAPI_ASSET_ACQUISITION_POST|Post the asset acquisition
BAPI_ASSET_ACQUISITION_CHECK|Check the asset acquisition
BAPI_ASSET_RETIREMENT_POST|Post the asset retirement
BAPI_ASSET_RETIREMENT_CHECK|Check the asset retirement
BAPI_ASSET_POSTCAP_POST|Post the later capitalization
BAPI_ASSET_REVERSAL_POST|Reverse the asset posting
AM_ASSET_VALUES_GET|Read the asset values
FI_AA_VALUES_CALCULATE|Calculate the asset values
FI_AA_LEASING_VALUES|Calculate the leasing values
BAPI_COSTCENTER_GETDETAIL|Read the cost center
BAPI_COSTCENTER_GETDETAIL1|Read the cost center
BAPI_COSTCENTER_GETLIST|Read the cost centers
BAPI_COSTCENTER_GETLIST1|Read the cost centers
BAPI_COSTCENTER_CREATEMULTIPLE|Create the cost centers
BAPI_COSTCENTER_CHANGEMULTIPLE|Change the cost centers
BAPI_COSTCENTER_CHECKEXISTENCE|Check that the cost center exists
BAPI_COSTCENTERGROUP_GETDETAIL|Read the cost center group
BAPI_PROFITCENTER_GETDETAIL|Read the profit center
BAPI_PROFITCENTER_CREATE|Create the profit center
BAPI_PROFITCENTER_CHANGE|Change the profit center
BAPI_INTERNALORDER_CREATE|Create the internal order
BAPI_INTERNALORDER_GETDETAIL|Read the internal order
BAPI_INTERNALORDER_GETLIST|Read the internal orders
BAPI_INTERNALORDRGRP_GETDETAIL|Read the internal order group
BAPI_COSTACTPLN_POSTPRIMCOST|Plan the primary costs
BAPI_COSTACTPLN_POSTACTOUTPUT|Plan the activity output
K_ACCOUNT_ASSIGNMENT_CHECK|Check the account assignment
K_KOKRS_READ|Read the controlling area
K_COSTCENTER_SELECT|Select the cost centers
K_ORDER_READ|Read the order
K_SETTLEMENT_RULE_GET|Read the settlement rule
K_SETTLEMENT_RULE_SAVE|Save the settlement rule
K_SRULE_SAVE_UTASK|Save the settlement rule
KBPP_EXTERN_UPDATE_CO|Update the budget
KBPP_BUDGET_READ|Read the budget
BPDY_ACTIVE_CONTROL|Check the available budget
BAPI_COPAACTUALS_POSTCOSTDATA|Post the profitability data
BAPI_COPAPLANNING_POSTDATA|Post the profitability plan data
BAPI_FUNDSRES_CREATE|Create the funds reservation
BAPI_FUNDSCTR_CREATE|Create the funds center
BAPI_0050_CREATE|Create the budget entry
FMFR_CREATE_FROM_DATA|Create the earmarked funds document
G_SET_GET_ALL_VALUES|Read the values of the group
G_SET_TREE_IMPORT|Read the group hierarchy
G_SET_GET_INFO|Read the group
RS_SET_GET_VALUES|Read the values of the group
CK_F_COSTING_READ|Read the product cost estimate
CKMS_PERIOD_READ_WITH_ITAB|Read the material prices of the period
# plan to produce
BAPI_PRODORD_CHANGE|Change the production order
BAPI_PRODORD_GET_DETAIL|Read the production order
BAPI_PRODORD_GET_LIST|Read the production orders
BAPI_PRODORD_SCHEDULE|Schedule the production order
BAPI_PRODORD_CLOSE|Close the production order
BAPI_PRODORD_COMPLETE_TECH|Complete the production order technically
BAPI_PRODORD_SET_DELETION_FLAG|Mark the production order for deletion
BAPI_PRODORD_SETUSERSTATUS|Set the status of the production order
BAPI_PRODORD_CREATE_FROM_PLORD|Convert the planned order into a production order
BAPI_PRODORD_CHECK_MAT_AVAIL|Check the availability of the components
BAPI_PRODORDCONF_CREATE_HDR|Confirm the production order
BAPI_PRODORDCONF_CREATE_ACT|Confirm the activities of the operation
BAPI_PRODORDCONF_CANCEL|Reverse the production confirmation
BAPI_PRODORDCONF_GET_TT_PROP|Propose the confirmation data
BAPI_PRODORDCONF_GETDETAIL|Read the production confirmation
BAPI_PROCORD_CREATE|Create the process order
BAPI_PROCORD_CHANGE|Change the process order
BAPI_PROCORD_RELEASE|Release the process order
BAPI_PROCORD_GET_DETAIL|Read the process order
BAPI_PROCORDCONF_CREATE_TT|Confirm the process order phase
BAPI_PROCORDCONF_CREATE_HDR|Confirm the process order
BAPI_PLANNEDORDER_CREATE|Create the planned order
BAPI_PLANNEDORDER_CHANGE|Change the planned order
BAPI_PLANNEDORDER_DELETE|Delete the planned order
BAPI_PLANNEDORDER_GET_DETAIL|Read the planned order
BAPI_PLANNEDORDER_GET_DET_LIST|Read the planned orders
BAPI_REQUIREMENTS_CREATE|Create the planned demand
BAPI_REQUIREMENTS_CHANGE|Change the planned demand
BAPI_REQUIREMENTS_GETDETAIL|Read the planned demand
BAPI_REPMANCONF1_CREATE_MTS|Post the backflush of repetitive manufacturing
BAPI_REPMANCONF1_CANCEL|Reverse the backflush
CO_XT_ORDER_CREATE|Create the production order
CO_XT_ORDER_CHANGE|Change the production order
CS_BOM_EXPL_MAT_V2|Explode the bill of material
CS_BOM_EXPLOSION_MAT|Explode the bill of material
CS_WHERE_USED_MAT|Find where the material is used
CSAP_MAT_BOM_READ|Read the bill of material
CSAP_MAT_BOM_CREATE|Create the bill of material
CSAP_MAT_BOM_MAINTAIN|Maintain the bill of material
CSAP_MAT_BOM_OPEN|Open the bill of material
CSAP_MAT_BOM_CLOSE|Save the bill of material
CSAP_BOM_ITEM_MAINTAIN|Maintain the bill of material item
BAPI_BOM_UPLOAD|Take over the bills of material
BAPI_MATERIAL_BOM_GROUP_CREATE|Create the bill of material
BAPI_ROUTING_CREATE|Create the routing
CARO_ROUTING_READ|Read the routing
CP_EX_PLAN_READ|Read the routing
CAPP_PO_CAL|Calculate the operation times
CR_WORKCENTER_READ|Read the work center
CR_CAPACITY_READ|Read the capacity
CRAP_WORKCENTER_READ|Read the work center
COI1_ORDER_READ|Read the production order
MD_MRP_RUN|Run material requirements planning
MD_SET_ACTION_PLAN_FILE_ENTRY|Flag the material for the next planning run
BAPI_MRP_PLANNING_RUN|Run material requirements planning
# quality
BAPI_INSPLOT_CREATE|Create the inspection lot
BAPI_INSPLOT_CHANGE|Change the inspection lot
BAPI_INSPLOT_GETLIST|Read the inspection lots
BAPI_INSPLOT_GETOPERATIONS|Read the inspection operations
BAPI_INSPLOT_STOCK_POSTING|Post the stock of the inspection lot
BAPI_INSPOPER_RECORDRESULTS|Record the inspection results
BAPI_INSPOPER_GETDETAIL|Read the inspection operation
BAPI_INSPCHAR_SETRESULT|Record the inspection result
BAPI_INSPCHAR_GETREQUIREMENTS|Read the inspection requirements
QPL1_INSPECTION_LOT_CREATE|Create the inspection lot
QPL1_LOT_READ|Read the inspection lot
QEVA_UD_CREATE|Record the usage decision
BAPI_QUALNOT_GETDETAIL|Read the quality notification
BAPI_QUALNOT_SAVE|Save the quality notification
BAPI_QUALNOT_MODIFY_DATA|Change the quality notification
BAPI_QUALNOT_ADD_DATA|Add data to the quality notification
BAPI_QUALNOT_RELSTD|Release the quality notification
BAPI_QUALNOT_CLOSE|Close the quality notification
IQS4_CREATE_NOTIFICATION|Create the notification
IQS4_MODIFY_NOTIFICATION|Change the notification
IQS1_READ_NOTIFICATION|Read the notification
# maintenance
BAPI_ALM_NOTIF_GET_DETAIL|Read the maintenance notification
BAPI_ALM_NOTIF_DATA_ADD|Add data to the maintenance notification
BAPI_ALM_NOTIF_PUTINPROGRESS|Start work on the maintenance notification
BAPI_ALM_CONF_CREATE|Confirm the maintenance work
BAPI_ALM_CONF_CANCEL|Reverse the maintenance confirmation
BAPI_ALM_ORDEROPER_GET_LIST|Read the maintenance operations
BAPI_ALM_ORDERHEAD_GET_LIST|Read the maintenance orders
BAPI_EQUI_GETDETAIL|Read the equipment
BAPI_EQUI_GETLIST|Read the equipment list
BAPI_EQUI_INSTALL|Install the equipment
BAPI_EQUI_DISMANTLE|Remove the equipment
BAPI_EQUIPMENT_CREATE|Create the equipment
BAPI_FUNCLOC_GETDETAIL|Read the functional location
BAPI_FUNCLOC_GETLIST|Read the functional locations
BAPI_FUNCLOC_CHANGE|Change the functional location
MEASUREM_DOCUM_RFC_SINGLE_001|Record the measurement
MEASUREM_DOCUM_RFC_SINGLE_002|Record the measurement
MEASUREM_POINT_RFC_SINGLE_CREATE|Create the measuring point
EQUIPMENT_READ|Read the equipment
EQUIPMENT_SAVE|Save the equipment
ITOB_EQUIPMENT_CREATE|Create the equipment
MPLAN_CREATE|Create the maintenance plan
IBAPI_ALM_ORDER_READ|Read the maintenance order
BAPI_SERVNOT_CREATE|Create the service notification
BAPI_SERVICENOTIFICAT_SAVE|Save the service notification
SERNR_ADD_TO_LS|Add the serial number to the delivery
SERIAL_LISTE_POST_LS|Post the serial numbers of the delivery
GET_SERNOS_OF_DOCUMENT|Read the serial numbers of the document
BAPI_ALM_ORDER_GET_LIST|Read the maintenance orders
# project
BAPI_PROJECT_MAINTAIN|Maintain the project
BAPI_PROJECT_GETINFO|Read the project
BAPI_PROJECTDEF_CREATE|Create the project
BAPI_PROJECTDEF_GETDETAIL|Read the project
BAPI_PS_INITIALIZATION|Prepare the project changes
BAPI_PS_PRECOMMIT|Check the project changes
BAPI_BUS2001_CREATE|Create the project
BAPI_BUS2001_CHANGE|Change the project
BAPI_BUS2001_SET_STATUS|Set the project status
BAPI_BUS2054_CREATE_MULTI|Create the project elements
BAPI_BUS2054_CHANGE_MULTI|Change the project elements
BAPI_BUS2054_GETDATA|Read the project elements
BAPI_BUS2054_SET_STATUS|Set the status of the project element
BAPI_NETWORK_MAINTAIN|Maintain the network
BAPI_NETWORK_GETINFO|Read the network
BAPI_NETWORK_CONF_ADD|Confirm the network activity
BAPI_BUS2002_CREATE|Create the network
BAPI_BUS2002_ACT_CREATE_MULTI|Create the network activities
CJDW_PROJ_READ|Read the project
# warehouse
L_TO_CREATE_MULTIPLE|Create the transfer orders
L_TO_CREATE_DN_MULTIPLE|Create the transfer orders for the deliveries
L_TO_CREATE_TR|Create the transfer order from the requirement
L_TO_CREATE_POSTING_CHANGE|Create the transfer order for the posting change
L_TO_CREATE_MOVE_SU|Move the storage unit
L_TO_CONFIRM_SU|Confirm the storage unit
L_TO_CANCEL|Cancel the transfer order
L_TO_READ|Read the transfer order
L_TR_CREATE|Create the transfer requirement
L_PACK_AND_CONFIRM|Pack and confirm the transfer order
L_WAVE_CREATE|Create the picking wave
L_SU_READ|Read the storage unit
L_LAGP_VERAENDERN|Change the storage bin
BAPI_WHSE_TO_CREATE_STOCK|Create the transfer order for stock
BAPI_WHSE_STOCK_GET_LIST|Read the warehouse stock
BAPI_WHSE_TO_GET_DETAIL|Read the transfer order
/SCWM/TO_CREATE|Create the warehouse task
/SCWM/TO_CONFIRM|Confirm the warehouse task
/SCWM/TO_CANCEL|Cancel the warehouse task
/SCWM/TO_READ_WHO|Read the warehouse order
/SCWM/WAVE_RELEASE_EXT|Release the picking wave
/SCWM/TO_CREATE_MOVE_HU|Move the handling unit
/SCWM/GM_CREATE|Post the goods movement in the warehouse
# hire to retire
HR_MAINTAIN_MASTERDATA|Maintain the employee data
HR_ENQUEUE_EMPLOYEE|Lock the employee data
HR_EMPLOYEE_ENQUEUE|Lock the employee data
HR_EMPLOYEE_DEQUEUE|Release the employee data
HR_GET_EMPLOYEE_DATA|Read the employee data
HR_INITIALIZE_BUFFER|Prepare the employee data
HR_PSBUFFER_INITIALIZE|Prepare the employee data
HR_READ_SUBTYPE|Read the employee data
HR_UPDATE_INFOTYPE|Update the employee data
HR_CHECK_AUTHORITY_INFTY|Check the authorization for the employee data
HR_CHECK_AUTHORITY_PERNR|Check the authorization for the employee
HR_FORMS_CREATE_FORM|Create the payslip
BAPI_EMPLOYEE_GETDATA|Read the employee data
BAPI_EMPLOYEE_GETLIST|Find the employees
BAPI_EMPLOYEE_CHECKEXISTENCE|Check that the employee exists
BAPI_EMPLCOMM_CREATE|Create the employee contact detail
BAPI_EMPLCOMM_GETDETAILEDLIST|Read the employee contact details
BAPI_ABSENCE_CREATE|Create the absence
BAPI_ABSENCE_SIMULATECREATION|Check the absence
BAPI_ABSENCE_APPROVE|Approve the absence
BAPI_PTMGREXTATTABS_INSWCOST|Record the attendance or absence
BAPI_CATIMESHEETMGR_CHANGE|Change the time sheet
BAPI_CATIMESHEETMGR_DELETE|Delete the time sheet entries
BAPI_CATIMESHEETRECORD_GETLIST|Read the time sheet entries
CATS_APPROVE|Approve the time sheet
BAPI_TIMEAVAILSCHEDULE_BUILD|Read the working time schedule
HR_PERSONAL_WORK_SCHEDULE|Read the personal work schedule
HR_ABSENCE_WORKDAYS|Calculate the absence days
HR_GET_QUOTA_DATA|Read the leave quota
HR_GET_TIME_RESULTS|Read the time results
CU_READ_RGDIR|Read the payroll results of the employee
CU_READ_RGDIR_NEW|Read the payroll results of the employee
PYXX_READ_PAYROLL_RESULT|Read the payroll result
CD_READ_LAST|Find the latest payroll result
CD_EVALUATION_PERIODS|Select the payroll results of the period
PA03_PCR_READ|Read the payroll period
RH_READ_OBJECT|Read the organizational object
RH_READ_INFTY|Read the organizational data
RH_READ_INFTY_1001|Read the organizational relationships
RH_GET_LEADER|Determine the manager
RH_GET_MANAGER_ASSIGNMENT|Determine the manager assignment
RH_GET_ACTORS|Determine the responsible persons
RH_INSERT_INFTY|Save the organizational data
RH_UPDATE_INFTY|Change the organizational data
HRIQ_READ_OBJECT|Read the organizational object
RP_LAST_DAY_OF_MONTHS|Determine the last day of the month
HR_JP_MONTH_BEGIN_END_DATE|Determine the start and end of the month
HR_99S_INTERVAL_BETWEEN_DATES|Calculate the time between two dates
HR_HK_DIFF_BT_2_DATES|Calculate the time between two dates
HR_SGPBS_YRS_MTHS_DAYS|Calculate the time between two dates
BAPI_TRIP_CREATE_FROM_DATA|Create the business trip
BAPI_TRIP_GET_DETAILS|Read the business trip
PTRM_WEB_TRIP_APPROVE|Approve the business trip
BAPI_HRMASTER_SAVE_REPL_MULT|Take over the employee data
# dates and calendar
FACTORYDATE_CONVERT_TO_DATE|Convert the working day into a date
HOLIDAY_GET|Read the public holidays
HOLIDAY_CHECK_AND_GET_INFO|Check for a public holiday
DATE_COMPUTE_DAY|Determine the weekday
DATE_CREATE|Calculate the date
DATE_GET_WEEK|Determine the calendar week
DATE_IN_FUTURE|Calculate the future date
DAYS_BETWEEN_TWO_DATES|Calculate the days between two dates
DAYS_BETWEEN_TWO_DATES_360|Calculate the days between two dates
SD_DATETIME_DIFFERENCE|Calculate the time between two dates
DELTA_TIME_DAY_HOUR|Calculate the time between two dates
END_OF_MONTH_DETERMINE_2|Determine the end of the month
SLS_MISC_GET_LAST_DAY_OF_MONTH|Determine the last day of the month
SG_PS_ADD_MONTH_TO_DATE|Add months to the date
MONTH_PLUS_DETERMINE|Add months to the date
MONTH_NAMES_GET|Read the month names
WEEK_GET_FIRST_DAY|Determine the first day of the week
GET_WEEK_INFO_BASED_ON_DATE|Determine the calendar week
RKE_ADD_TO_DATE|Calculate the date
BKK_ADD_WORKINGDAY|Add working days to the date
BKK_ADD_MONTH_TO_DATE|Add months to the date
CONVERT_DATE_TO_EXTERNAL|Format the date
CONVERT_DATE_TO_INTERNAL|Convert the date
CONVERSION_EXIT_IDATE_OUTPUT|Format the date
CONVERT_TIME_INPUT|Convert the time
CONVERT_INTO_TIMESTAMP|Convert the date and time
SCMA_DATETIME_ADD|Calculate the date and time
C14B_ADD_TIME|Calculate the time
CATT_ADD_TO_TIME|Calculate the time
L_TIME_DIFFERENCE|Calculate the time difference
# units, numbers, format
UNIT_CONVERSION_WITH_FACTOR|Convert the unit of measure
UNIT_OF_MEASURE_ISO_TO_SAP|Convert the unit code
UNIT_OF_MEASURE_SAP_TO_ISO|Convert the unit code
CURRENCY_CODE_SAP_TO_ISO|Convert the currency code
CONVERSION_EXIT_CUNIT_INPUT|Convert the unit code
CONVERSION_EXIT_CUNIT_OUTPUT|Convert the unit code
CONVERSION_EXIT_MATN1_INPUT|Convert the material number
CONVERSION_EXIT_MATN1_OUTPUT|Convert the material number
CONVERSION_EXIT_ABPSP_INPUT|Convert the project element
CONVERSION_EXIT_ABPSP_OUTPUT|Convert the project element
CONVERSION_EXIT_ISOLA_INPUT|Convert the language code
CONVERSION_EXIT_ATINN_INPUT|Convert the characteristic
CONVERSION_EXIT_AUART_INPUT|Convert the order type
CONVERSION_EXIT_AUART_OUTPUT|Convert the order type
CONVERSION_EXIT_EXCRT_INPUT|Convert the exchange rate
NUMBER_RANGE_ENQUEUE|Reserve the number range
NUMBER_RANGE_DEQUEUE|Release the number range
NUMBER_CHECK|Check the number
NUMBER_GET_INFO|Read the number range
MOVE_CHAR_TO_NUM|Check the number format
NUMERIC_CHECK|Check for a number
QSS0_FLTP_TO_CHAR_CONVERSION|Format the number
C14DG_CHAR_NUMBER_CONVERSION|Convert the number
CHECK_AND_CONVERT_NUMERICS|Convert the number
STRING_REVERSE|Reverse the text
STRING_CENTER|Center the text
STRING_SPLIT|Split the text
STRING_CONCATENATE|Join the texts
RKD_WORD_WRAP|Break the text into lines
SWA_STRING_SPLIT|Split the text
SCP_REPLACE_STRANGE_CHARS|Replace the special characters
TEXT_SPLIT|Split the text
SPLIT_LINE|Split the text
CLOI_PUT_SIGN_IN_FRONT|Put the sign in front of the number
TEXT_CONVERT_XLS_TO_SAP|Read the spreadsheet
ALSM_EXCEL_TO_INTERNAL_TABLE|Read the spreadsheet
SAP_CONVERT_TO_XLS_FORMAT|Write the spreadsheet
SAP_CONVERT_TO_CSV_FORMAT|Write the list as a file
SAP_CONVERT_TO_TEX_FORMAT|Write the list as a file
XLS_CREATE|Write the spreadsheet
SPELL_NUMBER|Write the number in words
# texts, documents, mail, output
READ_STDTEXT|Read the standard text
READ_MULTIPLE_TEXTS|Read the texts
CREATE_TEXT|Create the text
EDIT_TEXT|Edit the text
DELETE_TEXT|Delete the text
COPY_TEXTS|Copy the texts
COMMIT_TEXT|Save the texts
INIT_TEXT|Prepare the text
CATSXT_SIMPLE_TEXT_EDITOR|Enter a text
CONVERT_ITF_TO_STREAM_TEXT|Convert the text
IDENTIFICATION_NUMBER_GET|Read the identification number
CONVERT_OTF|Create the PDF document
CONVERT_OTF_2_PDF|Create the PDF document
CONVERT_OTFSPOOLJOB_2_PDF|Create the PDF from the print job
CONVERT_ABAPSPOOLJOB_2_PDF|Create the PDF from the print job
CONTROL_FORM|Control the form output
SSF_OPEN|Start the form output
SSF_CLOSE|Finish the form output
SSF_FIELD_LIST|Read the form fields
FP_GET_PDF_TABLE|Read the PDF documents
FP_FUNCTION_MODULE_CALL|Create the form
SO_OBJECT_SEND|Send the mail
SO_DOCUMENT_REPOSITORY_MANAGER|Manage the document
SO_DYNP_OBJECT_SEND|Send the mail
SO_NEW_DOCUMENT_ATT_SEND|Send the mail with attachment
SO_USER_READ|Read the mail user
SO_OBJECT_INSERT|Store the document
SO_FOLDER_ROOT_ID_GET|Read the document folder
SO_ATTACHMENT_INSERT|Add the attachment
EFG_GEN_SEND_EMAIL|Send the mail
SCMS_BASE64_ENCODE_STR|Encode the document
SCMS_BASE64_DECODE_STR|Decode the document
SCMS_BINARY_TO_XSTRING|Convert the document
SCMS_XSTRING_TO_BINARY|Convert the document
SCMS_STRING_TO_XSTRING|Convert the text
SX_OBJECT_CONVERT_OTF_PDF|Create the PDF document
ARCHIV_CONNECTION_INSERT|Link the archived document
ARCHIV_GET_CONNECTIONS|Find the archived documents
ARCHIVOBJECT_CREATE_TABLE|Archive the document
ARCHIVOBJECT_GET_TABLE|Read the archived document
ARCHIVE_OPEN_FOR_READ|Open the archive
ARCHIVE_OPEN_FOR_WRITE|Open the archive
ARCHIVE_OBJECT_READ|Read from the archive
ARCHIVE_NEW_OBJECT|Add the object to the archive
ARCHIVE_SAVE_OBJECT|Save the object in the archive
ARCHIVE_CLOSE_FILE|Close the archive
ARCHIVE_PUT_RECORD|Write the record to the archive
ARCHIVE_GET_NEXT_OBJECT|Read the next archived object
ARCHIVE_GET_NEXT_RECORD|Read the next archived record
ARCHIVE_DELETE_OBJECT_DATA|Delete the archived data
BAPI_DOCUMENT_CREATE2|Create the document record
BAPI_DOCUMENT_CHANGE2|Change the document record
BAPI_DOCUMENT_GETDETAIL2|Read the document record
BAPI_DOCUMENT_CHECKIN2|Store the document files
BAPI_DOCUMENT_CHECKOUTVIEW2|Open the document files
BINARY_RELATION_CREATE|Link the objects
BINARY_RELATION_CREATE_COMMIT|Link the objects
GOS_API_INSERT_AL_ITEM|Attach the document
RV_MESSAGE_UPDATE_SINGLE|Update the output message
RV_MESSAGES_READ|Read the output messages
RV_MESSAGES_UPDATE|Update the output messages
RV_MESSAGES_INSERT|Create the output message
RV_MESSAGES_GET|Read the output messages
MESSAGES_UPDATE|Update the output messages
WFMC_MESSAGE_SINGLE|Process the output message
WFMC_MESSAGES_PROCESS|Process the output messages
GET_PRINT_PARAMETERS|Set the print options
RSPO_SHORT_NAME_TO_DEVICE_ID|Find the printer
RSPO_RETURN_SPOOLJOB|Read the print job
# workflow, status, change log
SAP_WAPI_START_WORKFLOW|Start the approval workflow
SAP_WAPI_DECISION_COMPLETE|Complete the workflow decision
SAP_WAPI_DECISION_READ|Read the workflow decision
SAP_WAPI_WORKITEM_COMPLETE|Complete the workflow task
SAP_WAPI_WORKITEM_DELETE|Cancel the workflow task
SAP_WAPI_WORKITEM_CONFIRM|Confirm the workflow task
SAP_WAPI_WORKITEMS_TO_OBJECT|Find the workflow tasks of the object
SAP_WAPI_WORKITEMS_BY_TASK|Find the workflow tasks
SAP_WAPI_GET_WORKITEM_DETAIL|Read the workflow task
SAP_WAPI_GET_HEADER|Read the workflow task
SAP_WAPI_READ_CONTAINER|Read the workflow data
SAP_WAPI_WRITE_CONTAINER|Save the workflow data
SAP_WAPI_FORWARD_WORKITEM|Forward the workflow task
SAP_WAPI_RESERVE_WORK_ITEM|Reserve the workflow task
SAP_WAPI_CREATE_WORKLIST|Read the worklist of the user
SAP_WAPI_EXECUTE_WORKITEM|Run the workflow task
SWW_WI_START_SIMPLE|Start the workflow
SWW_WI_ADMIN_CANCEL|Cancel the workflow
SWW_WI_LIST|Read the workflow tasks
SWI_WORKITEMS_FORWARD|Forward the workflow tasks
SWE_EVENT_CREATE_IN_UPD_TASK|Trigger the workflow event
SWE_EVENT_CREATE_FOR_UPD_TASK|Trigger the workflow event
RH_SUBSTITUTIONS_OWN_CREATE|Create the substitution
STATUS_CHANGE_INTERN|Change the status
STATUS_CHANGE_FOR_ACTIVITY|Change the status for the activity
STATUS_CHECK|Check the status
STATUS_TEXT_EDIT|Read the status text
STATUS_TEXT_CONVERSION|Read the status text
STATUS_NUMBER_CONVERSION|Determine the status
STATUS_OBJECT_READ|Read the object status
STATUS_OBJECT_CREATE|Create the object status
STATUS_UPDATE_ON_COMMIT|Save the status changes
STATUS_BUFFER_REFRESH|Refresh the status
I_STATUS_CHANGE|Change the status
CHANGEDOCUMENT_OPEN|Start the change history
CHANGEDOCUMENT_SINGLE_CASE|Record the change
CHANGEDOCUMENT_MULTIPLE_CASE|Record the changes
CHANGEDOCUMENT_CLOSE|Save the change history
CHANGEDOCUMENT_READ_HEADERS|Read the change history
CHANGEDOCUMENT_READ_POSITIONS|Read the changed fields
CHANGEDOCUMENT_READ|Read the change history
# interfaces and messages
IDOC_INBOUND_ASYNCHRONOUS|Receive the interface message
IDOC_INBOUND_SINGLE|Receive the interface message
IDOC_INBOUND_WRITE_TO_DB|Save the received message
IDOC_WRITE_AND_START_INBOUND|Process the received message
IDOC_OUTBOUND_ASYNCHRONOUS|Send the interface message
IDOC_READ_COMPLETELY|Read the interface message
IDOC_SHOW_SPECIFIC|Show the interface message
IDOC_CREATE_ON_DATABASE|Create the interface message
IDOC_CONTROL_RECORD_READ|Read the interface message header
IDOC_ERROR_WORKFLOW_START|Start the error handling for the message
IDOC_INPUT_ORDERS|Create the sales order from the message
IDOC_INPUT_ORDRSP|Take over the order confirmation
IDOC_INPUT_DESADV|Create the inbound delivery from the message
IDOC_INPUT_DESADV1|Create the inbound delivery from the message
IDOC_INPUT_INVOIC_MRM|Create the supplier invoice from the message
IDOC_INPUT_INVOIC_MM|Create the supplier invoice from the message
IDOC_INPUT_DELVRY|Process the delivery message
IDOC_INPUT_MATMAS01|Save the material from the message
IDOC_INPUT_DEBITOR|Save the customer from the message
IDOC_INPUT_CREDITOR|Save the supplier from the message
IDOC_INPUT_WMMBXY|Post the goods movement from the message
IDOC_INPUT_FINSTA|Take over the bank statement
IDOC_OUTPUT_ORDERS|Send the purchase order
IDOC_OUTPUT_ORDRSP|Send the order confirmation
IDOC_OUTPUT_DESADV01|Send the shipping notification
IDOC_OUTPUT_DELVRY|Send the delivery message
IDOC_OUTPUT_INVOIC|Send the invoice message
IDOCS_OUTPUT_TO_FILE|Write the messages to a file
EDI_DOCUMENT_CLOSE_EDIT|Close the message for editing
EDI_DOCUMENT_CLOSE_READ|Close the message
EDI_DOCUMENT_OPEN_FOR_READ|Open the message
EDI_DOCUMENT_OPEN_FOR_PROCESS|Open the message for processing
EDI_DOCUMENT_CLOSE_PROCESS|Close the message
EDI_DOCUMENT_STATUS_SET|Set the message status
EDI_DOCUMENT_READ_ALL_SEGMENTS|Read the message content
EDI_SEGMENTS_GET_ALL|Read the message content
EDI_SEGMENTS_ADD_BLOCK|Add the message content
EDI_CHANGE_DATA_SEGMENTS|Change the message content
EDI_CHANGE_DATA_SEGMENT|Change the message content
EDI_CHANGE_CONTROL_SEGMENT|Change the message header
EDI_PARTNER_READ|Read the interface partner
EDI_DOCUMENT_DEQUEUE_LATER|Release the message
CHANGE_POINTERS_READ|Read the pending changes
CHANGE_POINTERS_CREATE|Record the pending changes
CHANGE_POINTERS_STATUS_WRITE|Mark the changes as processed
ALE_MODEL_INFO_GET|Read the message distribution rules
ALE_MODEL_DETERMINE_IF_TO_SEND|Check whether the message is to be sent
OWN_LOGICAL_SYSTEM_GET|Determine the own system
RFC_PING|Check the connection
RFC_SYSTEM_INFO|Read the target system
RFC_REMOTE_PIPE|Call the remote system
RFC_ABAP_INSTALL_AND_RUN|Run code in the remote system
TRFC_SET_QUEUE_NAME|Choose the transfer queue
TRFC_QIN_RESTART|Restart the inbound queue
BGRFC_DESTINATION_OUTBOUND_GET|Prepare the background transfer
START_OF_BACKGROUNDTASK|Start the background step
HTTP_POST|Send the data to the web service
HTTP_GET|Read the data from the web service
FTP_CONNECT|Connect to the file server
FTP_COMMAND|Transfer the file
FTP_DISCONNECT|Disconnect from the file server
FTP_R3_TO_SERVER|Send the file to the server
FTP_SERVER_TO_R3|Read the file from the server
SAPFTP_COMMAND|Transfer the file
SCRAMBLE|Encrypt the password
HTTP_SCRAMBLE|Encrypt the password
SXPG_COMMAND_EXECUTE|Run a command on the server
SXPG_CALL_SYSTEM|Run a command on the server
# files, jobs, technical help
FILE_GET_NAME|Determine the file name
FILE_GET_NAME_USING_PATH|Determine the file name
FILE_VALIDATE_NAME|Check the file name
EPS_GET_DIRECTORY_LISTING|List the files on the server
EPS2_GET_DIRECTORY_LISTING|List the files on the server
RZL_READ_DIR_LOCAL|List the files on the server
RZL_READ_FILE|Read a file on the server
SUBST_GET_FILE_LIST|List the files on the server
ARCHIVFILE_CLIENT_TO_SERVER|Copy the file to the server
ARCHIVFILE_SERVER_TO_CLIENT|Copy the file to the user's PC
F4_FILENAME|Choose a file
F4_DXFILENAME_TOPRECURSION|Choose a file on the server
KD_GET_FILENAME_ON_F4|Choose a file
WS_FILENAME_GET|Choose a file
TMP_GUI_FILE_OPEN_DIALOG|Choose a file
GUI_FILE_LOAD_DIALOG|Choose a file
/SAPDMC/LSM_F4_SERVER_FILE|Choose a file on the server
F4_FIELD_ON_VALUE_REQUEST|Offer input help
F4_DATE|Choose a date
F4IF_FIELD_VALUE_REQUEST|Offer input help
F4IF_SHLP_EXIT_EXAMPLE|Offer input help
HELP_VALUES_GET_WITH_TABLE|Offer input help
JOB_SUBMIT|Add the step to the background job
JOB_STOP|Stop the background job
BP_JOB_STATUS_GET|Read the background job status
BP_JOB_DELETE|Delete the background job
BP_JOB_SELECT|Find the background jobs
BP_EVENT_RAISE|Trigger the background event
SHOW_JOBSTATE|Read the background job status
SUBMIT_REPORT_VIA_JOB|Start the report in the background
TH_POPUP|Send the user a message
TH_WPINFO|Read the server load
TH_USER_LIST|Read the signed-in users
TH_REDISPATCH|Restart the time limit
SPBT_INITIALIZE|Prepare the parallel run
SPBT_GET_PP_DESTINATION|Find a free server for the parallel run
SYSTEM_CALLSTACK|Read the call history
ENQUE_SLEEP|Wait
RZL_SLEEP|Wait
ENQUEUE_READ|Read the locks
ENQUEUE_READ2|Read the locks
ENQUEUE_REPORT|Read the locks
DB_ROLLBACK|Discard the changes
BUFFER_REFRESH_ALL|Refresh the buffered data
DDIF_FIELDINFO_GET|Read the field descriptions
DDIF_TABL_GET|Read the table description
DD_DOMVALUES_GET|Read the permitted values
GET_DOMAIN_VALUES|Read the permitted values
DDUT_DOMVALUES_GET|Read the permitted values
LVC_FIELDCATALOG_MERGE|Prepare the list columns
LVC_TRANSFER_FROM_SLIS|Prepare the list columns
RS_REFRESH_FROM_SELECTOPTIONS|Read the entered selection
RS_VARIANT_CONTENTS|Read the saved selection
RS_VARIANT_EXISTS|Check that the saved selection exists
RS_CREATE_VARIANT|Save the selection
RS_VARIANT_VALUES_TECH_DATA|Read the saved selection
RS_CHANGE_CREATED_VARIANT|Change the saved selection
RS_SUPPORT_SELECTIONS|Set the selection
RS_SELECTIONSCREEN_READ|Read the entered selection
RS_TOOL_ACCESS|Open the program
DYNP_VALUES_READ|Read the entered values
DYNP_VALUES_UPDATE|Update the entered values
VRM_SET_VALUES|Fill the drop-down list
FREE_SELECTIONS_INIT|Prepare the free selection
FREE_SELECTIONS_DIALOG|Let the user choose the selection
FREE_SELECTIONS_RANGE_2_WHERE|Build the selection
VIEW_MAINTENANCE_CALL|Maintain the table entries
VIEWCLUSTER_MAINTENANCE_CALL|Maintain the table entries
LIST_FROM_MEMORY|Read the list of the other program
LIST_TO_ASCI|Convert the list into text
LIST_FREE_MEMORY|Discard the list
WRITE_LIST|Show the list
SAVE_LIST|Save the list
RS_CONV_EX_2_IN|Check the entered value
FORMAT_MESSAGE|Prepare the message text
MESSAGE_TEXT_BUILD|Prepare the message text
MESSAGE_PREPARE|Prepare the message text
BAPI_MESSAGE_GETDETAIL|Read the message text
BALW_BAPIRETURN_GET2|Prepare the return message
MESSAGES_INITIALIZE|Prepare the message collection
MESSAGE_STORE|Collect the message
MESSAGES_SHOW|Show the messages
MESSAGES_STOP|Close the message collection
MESSAGES_ACTIVE|Check the message collection
MESSAGES_GIVE|Read the collected messages
C14ALD_BAPIRET2_SHOW|Show the messages
C14Z_MESSAGES_SHOW_AS_POPUP|Show the messages
FINB_BAPIRET2_DISPLAY|Show the messages
SUSR_USER_ADDRESS_READ|Read the user's address
SUSR_CHECK_LOGON_DATA|Check the sign-in data
SUSR_USER_AUTH_FOR_OBJ_GET|Read the user's authorizations
SUSR_GET_ADMIN_USER_LOGIN_INFO|Read the sign-in data
BAPI_USER_GETLIST|Read the users
BAPI_USER_CREATE1|Create the user
BAPI_USER_CHANGE|Change the user
BAPI_USER_DELETE|Delete the user
BAPI_USER_LOCK|Lock the user
BAPI_USER_UNLOCK|Unlock the user
BAPI_USER_EXISTENCE_CHECK|Check that the user exists
BAPI_USER_ACTGROUPS_ASSIGN|Assign the roles to the user
BAPI_USER_ACTGROUPS_DELETE|Remove the roles from the user
BAPI_USER_PROFILES_ASSIGN|Assign the profiles to the user
BAPI_USER_LOCACTGROUPS_READ|Read the roles of the user
RSAU_AUDIT_LOG|Write the security log
AUTHORITY_CHECK_TCODE|Check the authorization for the transaction
AUTHORITY_CHECK_DATASET|Check the authorization for the file
AUTHORITY_CHECK_RFC|Check the authorization for the remote call
VIEW_AUTHORITY_CHECK|Check the authorization for the table
SUSR_AUTHORITY_CHECK|Check the authorization
AUTHORITY_CHECK|Check the authorization
POPUP_TO_CONFIRM_DATA_LOSS|Ask whether to discard the entries
POPUP_TO_CONFIRM_WITH_MESSAGE|Ask the user to confirm
POPUP_TO_CONFIRM_WITH_VALUE|Ask the user to confirm
POPUP_TO_CONFIRM_LOSS_OF_DATA|Ask whether to discard the entries
POPUP_CONTINUE_YES_NO|Ask whether to continue
POPUP_WITH_TABLE_DISPLAY|Show the list for selection
POPUP_WITH_TABLE|Show the list
POPUP_GET_VALUES_DB_CHECKED|Ask the user for values
POPUP_GET_VALUES_USER_HELP|Ask the user for values
POPUP_TO_SELECT_MONTH|Ask for the month
POPUP_TO_CONTINUE_YES_NO|Ask whether to continue
CALL_BROWSER|Open the web page
# classification
BAPI_OBJCL_CREATE|Assign the class to the object
BAPI_OBJCL_EXISTENCECHECK|Check the class assignment
BAPI_CHARACT_GETDETAIL|Read the characteristic
BAPI_CLASS_GETDETAIL|Read the class
CLAF_CLASSIFICATION_OF_OBJECTS|Read the classification
CLFM_OBJECT_CLASSIFICATION|Classify the object
CLSE_SELECT_KSSK_0|Read the class assignment
CUXC_GET_VALUE|Read the configuration value
CE_C_GET_CONFIGURATION|Read the configuration
VC_I_GET_CONFIGURATION|Read the configuration
CS_WHERE_USED_CLA|Find where the class is used
`);

/** Transactions → activity. */
export const BUSINESS_TRANSACTIONS: Readonly<Record<string, string>> = parsePairs(`
VA05|List the sales orders
VA11|Create the customer inquiry
VA22|Change the quotation
VA23|Show the quotation
VA31|Create the scheduling agreement
VA43|Show the customer contract
VA51|Create the item proposal
VA88|Settle the sales orders
V.02|List the incomplete sales orders
V.14|List the sales orders blocked for delivery
V.15|List the backorders
V.23|Release the sales orders for billing
V_V2|Reschedule the sales orders
V_RA|Process the backorders
VK11|Create the price condition
VK12|Change the price condition
VK13|Show the price condition
VKM1|Review the blocked sales orders
VKM3|Release the sales order from credit hold
VKM4|Review the sales documents on credit hold
VKM5|Release the delivery from credit hold
FD32|Maintain the credit limit
FD33|Show the credit limit
UKM_BP|Maintain the credit limit
VL01NO|Create the delivery without an order
VL02|Change the delivery
VL03|Show the delivery
VL06O|Monitor the outbound deliveries
VL06G|Post the goods issue for deliveries
VL06I|Monitor the inbound deliveries
VL09|Reverse the goods issue
VL10|Create the deliveries due
VL10A|Create the deliveries due
VL10B|Create the deliveries for purchase orders
VL10H|Create the deliveries due
VL31N|Create the inbound delivery
VL32N|Change the inbound delivery
VL71|Print the delivery documents
VF05|List the billing documents
VF06|Create the billing documents in the background
VF21|Create the invoice list
VF31|Print the billing documents
VFX3|Release the billing documents to accounting
VT03N|Show the shipment
VT11|List the shipments
VI01|Create the freight cost document
VBO1|Create the rebate agreement
VB(7|Settle the rebate agreements
XD05|Block the customer
XD06|Mark the customer for deletion
XD07|Change the customer account group
VD01|Create the customer sales data
VD02|Change the customer sales data
VD03|Show the customer sales data
FD01|Create the customer accounting data
FD02|Change the customer accounting data
FD03|Show the customer accounting data
XK05|Block the supplier
XK06|Mark the supplier for deletion
FK01|Create the supplier accounting data
FK02|Change the supplier accounting data
FK03|Show the supplier accounting data
MK01|Create the supplier purchasing data
MK02|Change the supplier purchasing data
MK03|Show the supplier purchasing data
ME11|Create the purchasing info record
ME12|Change the purchasing info record
ME13|Show the purchasing info record
ME01|Maintain the source list
ME31K|Create the purchasing contract
ME32K|Change the purchasing contract
ME33K|Show the purchasing contract
ME31L|Create the scheduling agreement
ME32L|Change the scheduling agreement
ME38|Maintain the delivery schedule
ME41|Create the request for quotation
ME47|Maintain the quotation
ME49|Compare the quotations
ME2L|List the purchase orders by supplier
ME2M|List the purchase orders by material
ME2N|List the purchase orders
ME5A|List the purchase requisitions
ME57|Assign and process the requisitions
ME59N|Create the purchase orders automatically
ME9F|Send the purchase orders
ME91F|Send the reminders to suppliers
ME52|Change the purchase requisition
ME53|Show the purchase requisition
ME55|Release the purchase requisitions together
ME35K|Release the purchasing contracts
ML81N|Enter the services performed
MIR7|Park the supplier invoice
MIR6|Review the supplier invoices
MR8M|Cancel the supplier invoice
MRBR|Release the blocked supplier invoices
MRRL|Settle the goods receipts automatically
MR11|Maintain the goods receipt clearing account
MRKO|Settle the consignment stock
MR21|Change the material price
MR22|Debit or credit the material
MB02|Change the goods movement
MB03|Show the goods movement
MB31|Post the goods receipt for the order
MBST|Reverse the goods movement
MB21|Create the reservation
MB22|Change the reservation
MB51|List the goods movements
MB52|List the warehouse stock
MB5B|Show the stock at the posting date
MB5T|Show the stock in transit
MB90|Print the goods movement slips
MMBE|Show the stock overview
MMPV|Close the inventory period
MSC1N|Create the batch
MSC2N|Change the batch
MSC3N|Show the batch
MI02|Change the physical inventory document
MI05|Change the inventory count
MI10|Enter count and post differences
MI11|Recount the physical inventory
MI20|List the inventory differences
MI31|Create the physical inventory documents
MM06|Mark the material for deletion
MM60|List the materials
MMAM|Change the material type
FB50|Post the G/L document
FB65|Post the supplier credit memo
FB75|Post the customer credit memo
FV50|Park the G/L document
FV60|Park the supplier invoice
FV70|Park the customer invoice
FBV0|Post the parked document
FBV1|Park the accounting document
FBV2|Change the parked document
FBV3|Show the parked document
F-02|Post the G/L document
F-03|Clear the G/L account
F-04|Post with clearing
F-28|Post the incoming payment
F-29|Post the customer down payment
F-30|Post with clearing
F-32|Clear the customer account
F-43|Post the supplier invoice
F-44|Clear the supplier account
F-47|Request a down payment
F-48|Post the supplier down payment
F-53|Post the outgoing payment
F-54|Clear the supplier down payment
F-58|Post the payment and print the form
F.05|Revalue the foreign currency items
F.13|Clear the accounts automatically
F.14|Post the recurring entries
F.16|Carry the balances forward
F.80|Reverse documents together
FAGLB03|Show the G/L account balances
FAGLL03|Show the G/L account items
FAGLGVTR|Carry the balances forward
FAGL_FC_VAL|Revalue the foreign currency items
FBCJ|Maintain the cash journal
FBD1|Create the recurring entry
FBL1|Show the supplier items
FBL5|Show the customer items
FBRA|Reset the clearing
FBZP|Set up the payment program
FBWE|Present the bills of exchange
F150|Run the dunning programme
F111|Run the payment requests
FF67|Enter the bank statement
FF_5|Load the bank statement
FEBA|Edit the bank statement
FEBAN|Edit the bank statement
FEBP|Post the bank statement
FCH1|Show the cheque
FCH5|Record the cheque
FCH8|Void the cheque payment
FCHR|Record the cashed cheques
FI12|Maintain the house banks
FS00|Maintain the G/L account
FS10N|Show the G/L account balance
FD10N|Show the customer balance
FK10N|Show the supplier balance
FSP0|Maintain the G/L account
FTXP|Maintain the tax code
OB08|Maintain the exchange rates
OB52|Open and close the posting periods
S_BCE_68000174|Maintain the exchange rates
S_ALR_87012284|Show the financial statements
FTR_CREATE|Create the financial transaction
AS01|Create the fixed asset
AS02|Change the fixed asset
AS03|Show the fixed asset
AS11|Create the asset sub-number
AS91|Create the legacy asset
AB01|Post the asset transaction
AB08|Reverse the asset posting
ABZON|Post the asset acquisition
ABZOL|Post the asset acquisition
ABAVN|Scrap the asset
ABAON|Post the asset sale
ABUMN|Transfer the asset
ABT1N|Transfer the asset to another company
ABZU|Write up the asset
AFAB|Run the depreciation
AFAR|Recalculate the depreciation
AJAB|Close the asset year
AJRW|Change the asset fiscal year
AW01N|Show the asset values
AIAB|Settle the asset under construction
AIBU|Post the settlement of the asset under construction
F-90|Post the asset purchase
F-92|Post the asset sale
KS01|Create the cost center
KS02|Change the cost center
KS03|Show the cost center
KSB1|Show the cost center items
KSB5|Show the controlling documents
KSU5|Run the cost assessment
KSV5|Run the cost distribution
KP06|Plan the costs
KP26|Plan the activity prices
KSII|Calculate the actual activity prices
KB11N|Repost the primary costs
KB15N|Post the manual cost allocation
KB31N|Enter the statistical key figures
KB61|Repost the line items
KE51|Create the profit center
KE52|Change the profit center
KE53|Show the profit center
KE5Z|Show the profit center items
KE21N|Create the profitability item
KE30|Run the profitability report
KO03|Show the internal order
KO04|Manage the internal orders
KO22|Change the order budget
KO88|Settle the order
KO8G|Settle the orders
KOB1|Show the order items
KKAX|Determine the work in process
KKS2|Calculate the variances
KKBC_ORD|Analyse the order cost
CK11N|Create the product cost estimate
CK24|Release the product cost estimate
CK40N|Run the product costing
CKMLCP|Run the actual costing
CO03|Show the production order
CO05N|Release the production orders
CO12|Confirm the production order together
CO13|Reverse the production confirmation
CO14|Show the production confirmation
CO15|Confirm the production order
CO40|Convert the planned order
CO41|Convert the planned orders together
COGI|Correct the failed goods movements
COHV|Process the production orders together
COOIS|List the production orders
COR1|Create the process order
COR2|Change the process order
COR3|Show the process order
COR6N|Confirm the process order phase
CORK|Confirm the process order
MD01|Run material requirements planning
MD02|Plan the material
MD04|Show the stock and requirements list
MD05|Show the planning result
MD06|List the planning results
MD11|Create the planned order
MD12|Change the planned order
MD13|Show the planned order
MD61|Create the planned demand
MD62|Change the planned demand
MD63|Show the planned demand
MF50|Plan the production lines
MFBF|Post the backflush
MF41|Reverse the backflush
CS03|Show the bill of material
CS11|Show the bill of material by level
CS12|Show the bill of material by level
CS15|Find where the material is used
CA02|Change the routing
CA03|Show the routing
CR02|Change the work center
CR03|Show the work center
CM01|Show the work center load
CC01|Create the change number
C201|Create the master recipe
C202|Change the master recipe
QA01|Create the inspection lot
QA02|Change the inspection lot
QA03|Show the inspection lot
QA12|Change the usage decision
QA32|Process the inspection lots
QA33|List the inspection lots
QE01|Record the inspection results
QE51N|Work through the inspection results
QM02|Change the quality notification
QM03|Show the quality notification
QM10|Work through the quality notifications
QP01|Create the inspection plan
QP02|Change the inspection plan
QC20|Create the quality certificate for the delivery
QC21|Create the quality certificate for the lot
IW23|Show the maintenance notification
IW24|Create the malfunction report
IW28|Work through the maintenance notifications
IW29|List the maintenance notifications
IW33|Show the maintenance order
IW34|Create the maintenance order for the notification
IW38|Work through the maintenance orders
IW39|List the maintenance orders
IW42|Confirm the maintenance work in full
IW45|Reverse the maintenance confirmation
IW51|Create the service notification
IW52|Change the service notification
IP01|Create the maintenance plan
IP02|Change the maintenance plan
IP10|Schedule the maintenance plan
IP30|Schedule the maintenance plans
IK01|Create the measuring point
IK12|Change the measurement
IK13|Show the measurement
IE03|Show the equipment
IE05|Work through the equipment list
IL02|Change the functional location
IL03|Show the functional location
IH01|Show the functional location structure
CJ01|Create the project
CJ02|Change the project
CJ03|Show the project
CJ20N|Maintain the project
CJ30|Change the project budget
CJ32|Release the project budget
CJ40|Plan the project costs
CJ88|Settle the project
CJ8G|Settle the projects
CJI3|Show the project cost items
CN21|Create the network
CN22|Change the network
CN25|Confirm the network activity
CNE5|Determine the project progress
LT02|Create the transfer order for the difference
LT03|Create the transfer order for the delivery
LT04|Create the transfer order from the requirement
LT06|Create the transfer order for the goods movement
LT10|Move the stock
LT15|Cancel the transfer order
LT21|Show the transfer order
LT22|List the transfer orders
LS01N|Create the storage bin
LS02N|Change the storage bin
LS24|Show the bin stock of the material
LS26|Show the warehouse stock
LX02|List the bin stock
LX03|List the storage bins
LI01N|Create the warehouse inventory
LI11N|Enter the warehouse count
LI20|Post the warehouse inventory
LB01|Create the transfer requirement
LM00|Work with the mobile device
/SCWM/MON|Monitor the warehouse
/SCWM/ADHU|Create the warehouse task for the handling unit
/SCWM/PRDO|Process the outbound delivery
/SCWM/PRDI|Process the inbound delivery
PA20|Show the employee data
PA10|Show the personnel file
PA41|Change the entry or leaving date
PA61|Maintain the time data
PA03|Control the payroll
PB10|Record the applicant
PC00_M99_CALC|Run the payroll
PC00_M99_CIPE|Post the payroll to accounting
PCP0|Process the payroll posting run
PPOME|Change the organization
PPOSE|Show the organization
PP01|Maintain the organizational data
PO10|Maintain the organizational unit
PO13|Maintain the position
PT60|Run the time evaluation
PT_ERL00|Evaluate the time events
PR05|Enter the travel expenses
PRAA|Create the supplier from the employee
PRRW|Post the travel expenses
CAT3|Show the time sheet
CAT7|Transfer the time sheet to controlling
CATA|Transfer the time sheets
CAPS|Approve the time sheets
SU3|Maintain the own user data
SU10|Maintain users together
SU53|Show the missing authorization
SUIM|Analyse the authorizations
PFCG|Maintain the authorization roles
SM12|Show the locks
SM13|Show the failed updates
SM30|Maintain the table entries
SM31|Maintain the table entries
SM34|Maintain the table entries
SM36|Schedule the background job
SM37|Show the background jobs
SM21|Show the system log
SM51|Show the servers
SM58|Show the failed transfers
SMQ1|Show the outbound queue
SMQ2|Show the inbound queue
SLG1|Show the run log
SBWP|Open the inbox
SO01|Open the inbox
SP01|Show the print jobs
SP02|Show the own print jobs
SCOT|Monitor the outgoing mail
SOST|Show the mail transmission
SE16|Show the table content
SE16N|Show the table content
SE38|Open the program
SA38|Start a report
SQ01|Run the query
STMS|Transport the changes
ST22|Show the short dumps
AL11|Show the files on the server
CG3Y|Copy the file from the server
CG3Z|Copy the file to the server
WE02|Show the interface messages
WE05|List the interface messages
WE09|Find the interface message
WE19|Test the interface message
WE20|Maintain the interface partners
BD20|Process the received messages
BD87|Process the interface messages again
BD10|Send the material
BD12|Send the customer
BD14|Send the supplier
BD21|Create messages from the pending changes
SWIA|Manage the workflow tasks
SWI1|Find the workflow tasks
SWI5|Show the workload
CV01N|Create the document record
CV02N|Change the document record
CV03N|Show the document record
CL20N|Assign the object to a class
CL24N|Assign objects to the class
CT04|Maintain the characteristic
CL02|Maintain the class
OAWD|Store the scanned document
LSMW|Migrate the data
FPP1|Maintain the contract partner
FPL9|Show the account balance
ES21|Change the utility contract
`);

/** Interface message types → what the message carries. */
export const MESSAGE_TYPES: Readonly<Record<string, string>> = parsePairs(`
ORDERS|order
ORDRSP|order confirmation
ORDCHG|order change
QUOTES|quotation
REQOTE|request for quotation
DESADV|shipping notification
DELVRY03|delivery
DELVRY01|delivery
DELINS|delivery schedule
DELFOR|delivery forecast
DELJIT|just-in-time call
SHPORD|shipping order
SHPCON|shipping confirmation
SHPMNT|shipment
WHSORD|warehouse order
WHSCON|warehouse confirmation
INVOIC|invoice
GSVERF|self-billing credit memo
REMADV|payment advice
PAYEXT|payment order
CREADV|credit advice
DEBADV|debit advice
FINSTA|bank statement
LOCKBX|lockbox payment
MATMAS|material
MATFET|material request
DEBMAS|customer
CREMAS|supplier
ADRMAS|address
BUPAMA|business partner
COSMAS|cost center
COELEM|cost element
COACTV|activity price
PRCMAS|profit center
GLMAST|G/L account
FIDCC1|accounting document
FIDCC2|accounting document
FIDCMT|line item
ACC_DOCUMENT|accounting document
INFREC|purchasing info record
SRCLST|source list
COND_A|price condition
PRICAT|price catalog
BOMMAT|bill of material
LOIPRO|production order
LOIROU|routing
LOIWCS|work center
LOIPLO|planned order
WMMBXY|goods movement
MBGMCR|goods movement
WMTORD|transfer order
WMTOCO|transfer order confirmation
WMCATO|transfer order cancellation
WMINVE|warehouse inventory
PROACT|stock and sales data
HRMD_A|employee data
HRMD_ABA|employee data
TXTRAW|text message
STATUS|message status
ALEAUD|receipt confirmation
SYNCH|connection test
CLFMAS|classification
CHRMAS|characteristic
CLSMAS|class
BATMAS|batch
EQUIPMENT_CREATE|equipment
PROJECT|project
USERCLONE|user
`);

/** Authorization objects → what the permission is for. */
export const BUSINESS_AUTHORIZATIONS: Readonly<Record<string, string>> = parsePairs(`
M_BANF_BSA|purchase requisitions by document type
M_BANF_EKO|purchase requisitions by purchasing organization
M_BANF_FRG|release of purchase requisitions
M_EINK_FRG|release of purchasing documents
M_RAHM_EKG|purchasing contracts by purchasing group
M_RAHM_EKO|purchasing contracts by purchasing organization
M_EINF_EKO|purchasing info records
M_EINF_EKG|purchasing info records by purchasing group
M_ORDR_WRK|source lists by plant
M_LFM1_EKO|supplier purchasing data
M_ANFR_EKO|requests for quotation
M_MATE_MAR|materials by material type
M_MATE_MAN|central material data
M_MATE_MAT|materials
M_MATE_STA|material maintenance by status
M_MATE_BUK|material accounting data by company code
M_MATE_VKO|material sales data by sales organization
M_MATE_WGR|materials by material group
M_MATE_LGN|material warehouse data
M_MATE_CHG|batches
M_MSEG_BMB|goods movement documents by movement type
M_MSEG_BWE|goods receipts for purchase orders by movement type
M_MSEG_BWF|goods receipts for production orders by movement type
M_MSEG_WWE|goods receipts for purchase orders by plant
M_MSEG_WWA|goods movements by plant
M_MSEG_WMB|goods movement documents by plant
M_MSEG_WWF|goods receipts for production orders by plant
M_MSEG_LGO|goods movements by storage location
M_MRES_BWA|reservations by movement type
M_MRES_WWA|reservations by plant
M_ISEG_WDB|posting of inventory differences by plant
M_ISEG_WIB|physical inventory documents by plant
M_ISEG_WZL|inventory counts by plant
M_ISEG_WZB|count and difference posting by plant
M_RECH_BUK|supplier invoices by company code
M_RECH_EKG|release of supplier invoices by purchasing group
M_RECH_SPG|release of supplier invoices by blocking reason
M_RECH_AKZ|supplier invoices accepted by hand
V_VBAK_CDS|sales documents
V_VBUK_FRE|release of documents on credit hold
V_LIKP_VSG|deliveries by shipping group
V_KNKK_FRE|release of customers on credit hold
V_KONH_VKS|price conditions by condition type
V_KONH_VKO|price conditions by sales organization
V_KONG_VKS|condition maintenance
V_KNA1_BRG|customers by authorization group
V_VBKA_VKO|sales activities
V_VTTK_TDS|shipments
V_VTTK_SHT|shipments by type
F_BKPF_BES|posting to account groups
F_BKPF_BED|posting to customer accounts
F_BKPF_BEK|posting to supplier accounts
F_BKPF_GSB|postings by business area
F_BKPF_BUP|posting periods
F_BKPF_VW|change of document defaults
F_BKPF_BLA|postings by document type
F_FAGL_LDR|postings by ledger
F_FAGL_SEG|postings by segment
F_KNA1_APP|customers by application
F_KNA1_GEN|central customer data
F_KNA1_GRP|customers by account group
F_KNA1_BED|customer accounts by authorization group
F_KNA1_AEN|change of protected customer fields
F_LFA1_APP|suppliers by application
F_LFA1_GEN|central supplier data
F_LFA1_GRP|suppliers by account group
F_LFA1_BEK|supplier accounts by authorization group
F_LFA1_AEN|change of protected supplier fields
F_SKA1_BUK|G/L accounts by company code
F_SKA1_KTP|G/L accounts by chart of accounts
F_KNKA_KKB|credit limits by credit control area
F_KNKK_BED|credit accounts by authorization group
F_UKM_SGMT|credit limits by credit segment
F_REGU_KOA|payment runs by account type
F_MAHN_BUK|dunning runs by company code
F_MAHN_KOA|dunning runs by account type
F_BNKA_MAN|bank master data
F_BNKA_BUK|house banks by company code
F_BL_BANK|bank accounts
F_FEBB_BUK|bank statements by company code
F_FEBC_BUK|cheques by company code
F_FICA_FTR|funds management actuals
F_FICB_FKR|funds management area
F_PAYR_BUK|cheques by company code
F_T011|financial statement versions
F_T_TRANSB|financial transactions by company code
F_AVIK_BUK|payment advices by company code
A_S_ANLKL|fixed assets by asset class
A_S_ANLGR|asset groups
A_S_WERK|fixed assets by plant
A_B_ANLKL|asset postings by asset class
A_B_BWART|asset postings by transaction type
A_PERI_BUK|asset period-end work by company code
A_A_VIEW|fixed asset views
K_CCA|cost center accounting
K_CSKS_SET|cost center groups
K_CSKB|cost elements
K_CSLA|activity types
K_PCA|profit center accounting
K_PCAS_PRC|profit centers
K_REPO_CCA|cost center reports
K_REPO_OPA|order reports
K_VRGNG|controlling transactions
K_AUFK_ART|orders by order type
K_KEA_TC|operating concerns
K_KEB_REP|profitability reports
K_KEKO|product cost estimates
K_ABC|activity-based costing
K_TKA|controlling areas
C_AFKO_ATY|production orders by order category
C_AFKO_DIS|production orders by MRP controller
C_AFRU_AWK|production confirmations by plant
C_AFRU_APL|production confirmations by work center
C_AFVC_TLS|operations by control key
C_ARPL_WRK|work centers by plant
C_ROUT|routings
C_STUE_BER|bills of material
C_STUE_WRK|bills of material by plant
C_STUE_MAT|material bills of material
C_PBED_WRK|planned demand by plant
C_PLAF_WRK|planned orders by plant
C_DRAW_TCD|document records
C_DRAW_DOK|document access
C_DRAW_TCS|document records by status
C_PRPS_ART|project elements by project type
C_PRPS_VNR|project elements by person responsible
C_PRPS_KOK|project elements by controlling area
C_PRPS_PRC|project elements by profit center
C_PROJ_VNR|projects by person responsible
C_PROJ_TCD|projects
C_PROJ_PRC|projects by profit center
C_AFKO_AWA|production orders by plant and order type
C_TCLA_BKA|classes
C_TCLS_BER|classification
C_CACL|class access
M_MTDI_ORG|requirements planning by plant
M_PLAF_ORG|planned orders by plant
M_PBED_WRK|planned demand by plant
Q_INSPLOT|inspection lots
Q_INSPTYP|inspections by type
Q_INSP_FIN|completion of inspections
Q_ROUT|inspection plans
Q_CHAR_PRC|recording of inspection results
Q_VORG_MEL|quality notification activities
Q_QMEL|quality notifications by type
Q_UD_CODE|usage decisions by code
Q_CERT_PRF|quality certificate profiles
Q_MASTERD|quality master data
I_AUART|maintenance orders by order type
I_ALM_ME|mobile maintenance
I_BEGRP|technical objects by authorization group
I_BETRVORG|maintenance business transactions
I_CCM_ACT|configuration activities
I_CCM_STRC|configuration structures
I_ILOA|location data
I_INGRP|maintenance planner groups
I_KOSTL|maintenance cost centers
I_QMEL|notifications by type
I_ROUT|maintenance task lists
I_SOGEN|maintenance permits
I_SWERK|maintenance plants
I_TCODE|maintenance transactions
I_VORG_MEL|notification activities
I_VORG_ORD|maintenance order activities
I_WPS_REV|maintenance revisions
L_LGNUM|warehouse and storage type
L_BWLVS|warehouse movement types
L_TCODE|warehouse transactions
L_SFUNC|special warehouse functions
/SCWM/TO|warehouse tasks
/SCWM/DLV|warehouse deliveries
/SCWM/LGNU|warehouse access
P_ABAP|HR reports
P_ORGIN|HR master data
P_ORGXX|HR master data by administrator
P_ORGINCON|HR master data with context
P_PCLX|payroll and time clusters
P_PCR|payroll control
P_PYEVRUN|payroll posting runs
P_PYEVDOC|payroll posting documents
P_TCODE|HR transactions
P_TRAVL|travel expenses
P_CATSXT|time sheets
P_HAP_DOC|appraisals
P_APPL|applicants
P_DE_BW|HR statements
P_B2A|HR communication with authorities
S_USER_GRP|user maintenance
S_USER_AGR|authorization roles
S_USER_PRO|authorization profiles
S_USER_AUT|authorizations
S_USER_TCD|transactions in roles
S_USER_VAL|authorization values
S_TABU_NAM|direct table access
S_TABU_CLI|cross-client table maintenance
S_TABU_LIN|table rows by organization
S_DEVELOP|development objects
S_ADMI_FCD|system administration
S_BTCH_ADM|background administration
S_BTCH_NAM|background users
S_SPO_ACT|print job actions
S_SPO_DEV|printers
S_SCRP_TXT|long texts
S_SCRP_FRM|forms
S_WFAR_OBJ|archived documents
S_ARCHIVE|archiving
S_ALV_LAYO|list layouts
S_APPL_LOG|run logs
S_IDOCDEFT|interface message development
S_IDOCCTRL|interface message access
S_IDOCMONI|interface message monitoring
S_IDOCPART|interface partners
S_ICF|web services
S_SERVICE|external services
S_RFCACL|trusted remote access
S_NUMBER|number ranges
S_CTS_ADMI|transport administration
S_TRANSPRT|transports
S_LOG_COM|operating system commands
S_WF_WI|workflow tasks
S_WF_ADM|workflow administration
S_OC_SEND|sending of mail
S_OC_DOC|office documents
S_CALENDAR|calendars
S_EXCHRATE|exchange rates
S_QUERY|queries
S_LDB|HR database selection
S_CARRID|airline
B_BUPA_GRP|business partners by authorization group
B_BUPA_RLT|business partners by role
B_BUPA_ATT|business partners by attribute
B_BUPA_FDG|business partner field groups
B_BUPR_BZT|business partner relationships
B_CCARD|payment cards
B_ALE_RECV|receiving of messages
B_ALE_REDU|message reduction
B_LSMW|data migration
B_USERSTAT|company-defined status
B_USERST_T|company-defined status changes
B_MASSMAIN|mass maintenance
G_GLTP|special ledger postings
G_GLSEGORG|ledger reports
G_800S_GSE|account and cost center groups
G_ADMI_CUS|ledger administration
T_DEAL_PF|financial transactions by portfolio
T_DEAL_PD|financial transactions by product
E_INVOICE|utility bills
E_CONTRACT|utility contracts
W_WAKH_EKO|promotions
W_SRT_LART|assortments
`);

/** Enhancement points a customer program hangs into → where in the process that is. */
export const ENHANCEMENTS: Readonly<Record<string, string>> = parsePairs(`
ME_PROCESS_PO_CUST|purchase order entry
ME_PROCESS_REQ_CUST|purchase requisition entry
ME_PURCHDOC_POSTED|saving of purchasing documents
ME_GUI_PO_CUST|purchase order screen
ME_BAPI_PO_CREATE_01|creation of purchase orders by an interface
MB_MIGO_BADI|entry of goods movements
MB_DOCUMENT_BADI|saving of goods movements
MB_GOODSMOVEMENT|posting of goods movements
MB_CHECK_LINE_BADI|check of goods movement items
INVOICE_UPDATE|saving of supplier invoices
MRM_HEADER_CHECK|check of supplier invoices
MRM_PAYMENT_TERMS|payment terms of supplier invoices
MRM_RELEASE_CHECK|release of supplier invoices
MRM_BLOCKREASON_DELETE_CUST|release of blocked supplier invoices
LMR1M001|check of supplier invoices
MM06E005|purchase order entry
MM06E001|purchase order messages
MM06E003|purchase order numbering
MM06E004|purchase order screen
MEREQ001|purchase requisition entry
M06B0002|requisition release
M06B0003|requisition numbering
M06E0004|purchase order release
MBCF0002|item texts of goods movements
MBCF0005|goods movement slips
MBCFC003|batch numbers in goods movements
MBCFC004|reservation screens
MGA00001|material screens
BADI_MATERIAL_CHECK|check of material master data
CUSTOMER_ADD_DATA|customer master data
CUSTOMER_ADD_DATA_CS|customer screens
VENDOR_ADD_DATA|supplier master data
VENDOR_ADD_DATA_CS|supplier screens
SAPMF02D|customer master data
SAPMF02K|supplier master data
BADI_SD_SALES|sales order entry
BADI_SD_SALES_ITEM|sales order items
BADI_SD_SALES_BASIC|sales order entry
LE_SHP_DELIVERY_PROC|delivery processing
LE_SHP_DELIVERY_UPDATE|saving of deliveries
LE_SHP_GOODSMOVEMENT|goods issue of deliveries
LE_SHP_MODIFY_HEAD|delivery header checks
LE_SHP_TAB_CUST_HEAD|delivery screens
BADI_LE_SHIPMENT|shipment processing
V45A0001|sales order alternatives
V45A0002|sold-to party default
V45A0003|sales order packing
V45L0001|supplier scheduling agreement
V50B0001|collective processing of deliveries
V50PSTAT|delivery status
V60A0001|billing totals
V61A0001|price determination
SDVFX001|billing header posting
SDVFX002|billing line posting
SDVFX003|billing cash account posting
SDVFX004|G/L line of billing postings
SDVFX005|tax line of billing postings
SDVFX008|billing postings to accounting
SDVFX009|billing payment data
SDVFX010|customer line of billing postings
SDVFX011|billing profitability data
LVKMPTZZ|credit limit check
LVKMPFZ1|credit limit check
LVKMPFZ2|credit limit check
LVKMPFZ3|credit limit check
MV45AFZZ|sales order processing
MV45AFZB|sales order checks
MV45ATZZ|sales order data
MV45AOZZ|sales order screen
MV45AIZZ|sales order screen
MV50AFZ1|delivery processing
MV50AFZZ|delivery processing
FV50XZZ1|delivery creation
RV60AFZZ|billing
RV60AFZC|billing
RV61AFZA|price determination
RV61AFZB|price determination
RV64A901|price determination
MVF5AFZZ|sales document processing
BADI_ACC_DOCUMENT|posting of accounting documents by an interface
AC_DOCUMENT|posting of accounting documents
FI_ITEMS_CH_DATA|change of open items
FI_AUTHORITY_ITEM|line item display
FI_F110_SCHEDULE_JOB|payment run
BADI_FDCB_SUBBAS01|invoice entry
FEB_BADI|bank statement posting
FEB00001|bank statement processing
FEDI0005|incoming payment advice
SAPLF051|payment run
F050S001|outgoing accounting messages
F180A001|balance sheet adjustment
RFFOX041|payment medium
RFKORIEX|automatic correspondence
AIST0001|asset number assignment
AIST0002|asset fields
BADI_FIAA_DOCLINES|asset postings
COOMKS01|cost center data
COOMEP01|profit center data
COPA0001|profitability derivation
COPA0002|profitability derivation
COPA0005|profitability valuation
COZF0001|requisitions from orders
COZF0002|requisitions from orders
KSTRC|cost planning
COOPA001|internal order data
WORKORDER_UPDATE|saving of orders
WORKORDER_CONFIRM|order confirmations
WORKORDER_GOODSMVT|goods movements of orders
WORKORDER_REWORK|rework orders
PPCO0001|production order entry
PPCO0006|production order defaults
PPCO0007|saving of production orders
PPCO0008|production order components
PPCO0012|production order screen
CONFPP01|production confirmation defaults
CONFPP02|operation-based confirmation
CONFPP03|production confirmation data
CONFPP04|production confirmation input
CONFPP05|saving of production confirmations
CONFPM05|maintenance confirmations
MD_CHANGE_MRP_DATA|requirements planning
MD_ADD_ELEMENTS|requirements planning
MD_STOCK_VALUES|requirements planning
M61X0001|requirements planning
QE000001|inspection results
QEVA0008|usage decision
QEVA0010|usage decision
QPL1_INSPECTION_LOT|inspection lots
INSPECTIONLOT_UPDATE|saving of inspection lots
QPAP_USAGE_DECISION|usage decision
QQMA0014|notification check before saving
QQMA0001|notification screen
QQMA0025|notification defaults
NOTIF_EVENT_SAVE|saving of notifications
NOTIF_EVENT_POST|posting of notifications
IWO10009|maintenance order check before saving
IWO10012|maintenance order priority
IWO10018|maintenance order fields
IWO1_ORDER_BADI|maintenance order processing
IWOC0001|maintenance order defaults
ITOB0001|equipment entry
EQUI_UPDATE|saving of equipment
IPRM0004|maintenance plan
IMRC0001|measurement documents
BADI_EAM_ITOB_BAPI_EQ_CUST_FIELDS|equipment interface
CNEX0007|project status
CNEX0002|project defaults
PROJECTDEF_UPDATE|saving of projects
WBSELEMENT_UPDATE|saving of project elements
MWMTO001|transfer order after saving
MWMTO002|transfer order confirmation
MWMTO003|storage type search
MWMTO012|transfer order data
MWMIDO07|warehouse messages
MWMRFUPD|mobile warehouse
/SCWM/EX_CORE_PTS_FILT_SORT|putaway search
/SCWM/EX_CORE_RMS_DETERMINE|stock removal strategy
/SCWM/EX_CORE_CONF_VALID|confirmation of warehouse tasks
/SCWM/EX_WHO_CREATE|warehouse order creation
/SCWM/EX_WHO_SORT|warehouse order sorting
/SCWM/EX_WAVE_SAVE|picking waves
HRPAD00INFTY|employee data maintenance
HRPAD00INFTYDB|saving of employee data
HRPAD00INFTYBL|employee data checks
PBAS0001|employee data maintenance
PBAS0002|employee data screens
HRBAS00INFTY|organizational data maintenance
HRTIM00TIMEEVALUATION|time evaluation
PT_ABS_ATT_COUNTRY|absences
PT_GEN_REQ|leave requests
CATS0001|time sheet defaults
CATS0003|time sheet checks
CATS0006|time sheet approval check
CATS0008|time sheet checks
CATS0009|time sheet screen
CATSBAPI_EXTENSION|time sheet interface
TRIP_POST_FI|posting of travel expenses
TRIP_WEB_CHECK|travel expense checks
FITP_POSTING|travel posting
SUSR0001|sign-in
BADI_IDOC_CREATION|creation of messages
IDOC_CREATION_CHECK|creation of messages
IDOC_DATA_MAPPER|message mapping
IDOC_DATA_INSERT|message content
VSV00001|incoming order messages
VEDA0001|sales order messages
VEDB0001|incoming order changes
VEDC0001|outgoing order confirmations
VEDE0001|delivery messages
VEDF0001|billing messages
V55K0001|delivery messages
MRMH0001|supplier invoice messages
MRMH0002|incoming supplier invoice messages
MGV00001|material messages
VSVMASTER|partner messages
ADDRESS_CHECK|address check
BUPA_ADDR_UPDATE|business partner addresses
PARTNER_UPDATE|saving of business partners
CVI_CUSTOM_MAPPER|link of business partners to customers and suppliers
`);

/** Standard programs a customer program starts → what they do. */
export const STANDARD_PROGRAMS: Readonly<Record<string, string>> = parsePairs(`
RSEOUT00|Send the waiting messages
RBDAPP01|Process the received messages
RBDMIDOC|Create messages from the pending changes
RBDMANI2|Process the failed messages again
RSNAST00|Process the output messages
RSBDCSUB|Run the simulated entries
RSBDC000|Show the simulated entries
RSCONN01|Send the waiting mails
RFFOEDI1|Send the payment orders
RFFOUS_C|Print the cheques
RFFOD__S|Print the payment documents
RFZALI20|Show the payment proposal
SAPF110V|Run the payment proposal
SAPF110S|Run the payment programme
SAPF150D2|Run the dunning programme
SAPF150S2|Select the items to dun
SAPF124|Clear the accounts automatically
SAPF120|Post the recurring entries
SAPF100|Revalue the foreign currency items
RFEBKA00|Load the bank statement
RFEBBU00|Post the bank statement
RFEBKA30|Process the bank statement again
RFBIBL00|Post the accounting documents from a file
RFBIDE00|Take over the customers from a file
RFBIKR00|Take over the suppliers from a file
RFITEMAR|Show the customer items
RFITEMAP|Show the supplier items
RFITEMGL|Show the G/L items
RFBILA00|Show the financial statements
RFUMSV00|Create the VAT return
RAPOST2000|Post the depreciation
RAPOST2010|Post the depreciation
RAABST01|Reconcile the asset values
RAABST02|Reconcile the asset values
RM06EFUE|Release the purchase orders
RM06BB20|Convert the requisitions into purchase orders
RM06BB30|Convert the requisitions into purchase orders
RM06E120|Create the scheduling agreement releases
RMMRP000|Run material requirements planning
RMMR1MRS|Settle the goods receipts automatically
RMBABG00|Process the supplier invoices in the background
RM08RELEASE|Release the blocked supplier invoices
RM07MLBS|List the warehouse stock
RM07DOCS|List the goods movements
RMMMPERI|Close the inventory period
RVV50R10C|Create the deliveries due
RV50SBT1|Create the deliveries due
RV60SBAT|Create the billing documents
SDBILLDL|Create the billing documents
RV80HGEN|Rebuild the document flow
SDV03V02|Reschedule the sales orders
RVKRED77|Rebuild the credit figures
RVKRED09|Check the credit limits again
SD70AV1A|Print the order confirmations
SD70AV2A|Print the delivery notes
SD70AV3A|Print the invoices
RKKBDEFO|Determine the overhead
RKO7CO88|Settle the orders
RKO7KO8G|Settle the orders
RISTRA20|Schedule the maintenance plans
RQEVAI30|Make the usage decisions automatically
RPCALCX0|Run the payroll
RPCALCD0|Run the payroll
RPTIME00|Evaluate the time data
RPCIPE00|Post the payroll to accounting
RPRFIN00|Post the travel expenses
RCATSTAL|Transfer the time sheets
RSWWWIDE|Delete the workflow tasks
RSBTCDEL|Delete the old background jobs
RSBTCDEL2|Delete the old background jobs
RSPO0041|Delete the old print jobs
RSPO1041|Delete the old print jobs
SBAL_DELETE|Delete the old run logs
RSARFCEX|Send the failed transfers again
RSEINB00|Read the messages from a file
RSUSR002|Find the users by authorization
RSUSR003|Check the standard user passwords
RHAUTUPD_NEW|Update the user roles
RCSBI010|Take over the bills of material
RMDATIND|Take over the materials from a file
CNSETTLE|Settle the projects
`);

/**
 * Exceptions a called function reports, in the words of the reader. A return code of a call is one of them by its place
 * in the statement (`EXCEPTIONS foreign_lock = 1`).
 */
export const CALL_EXCEPTIONS: Readonly<Record<string, string>> = parsePairs(`
foreign_lock|someone else is editing it
system_failure|a system failure
communication_failure|no connection to the other system
resource_failure|no free server
not_found|nothing found
no_data|no data
no_data_found|nothing found
no_record_found|nothing found
no_entries_found|nothing found
no_authority|no authorization
no_authorization|no authorization
not_authorized|no authorization
authority_check_failed|no authorization
no_rate_found|no exchange rate
overflow|the value is too large
no_factors_found|no currency ratio
no_spread_found|no exchange rate spread
derived_2_times|an ambiguous exchange rate
interval_not_found|no number range
number_range_not_intern|a number range for manual numbers
object_not_found|the object does not exist
quantity_is_0|no quantity left
quantity_is_not_1|more than one number
interval_overflow|the number range is used up
buffer_overflow|too many reserved numbers
conversion_not_found|no conversion for the unit
division_by_zero|a division by zero
input_invalid|an invalid entry
output_invalid|an invalid result
units_missing|no unit
unit_in_not_found|an unknown unit
unit_out_not_found|an unknown unit
type_invalid|an invalid type
file_open_error|the file cannot be opened
file_read_error|the file cannot be read
file_write_error|the file cannot be written
no_batch|not possible in the background
gui_refuse_filetransfer|the file transfer was refused
access_denied|access denied
file_not_found|the file does not exist
invalid_type|an invalid type
date_invalid|an invalid date
date_after_range|a date after the calendar
date_before_range|a date before the calendar
calendar_buffer_not_loadable|no calendar
factory_calendar_not_found|no factory calendar
holiday_calendar_not_found|no holiday calendar
correct_option_invalid|an invalid option
language|an invalid language
name|an invalid name
id|an invalid text type
object|an invalid object
reference_check|a wrong reference
wrong_access_to_archive|no access to the archive
invalid_material|an unknown material
no_bom_found|no bill of material
alt_not_found|no alternative bill of material
call_invalid|an invalid call
material_not_found|the material does not exist
missing_authorization|no authorization
no_plant_data|no plant data for the material
no_suitable_bom_found|no suitable bill of material
no_partner_data|no data for the partner
customer_not_found|the customer does not exist
vendor_not_found|the supplier does not exist
invalid_date|an invalid date
invalid_period|an invalid period
period_not_found|no such period
to_fiscal_year|a wrong fiscal year
input_false|a wrong entry
t009_notfound|no fiscal year variant
document_not_exist|the document does not exist
operation_no_authorization|no authorization
too_many_receivers|too many recipients
document_not_sent|the message was not sent
document_type_not_exist|an unknown document type
parameter_error|a wrong parameter
x_error|an internal error
enqueue_error|someone else is editing it
infty_not_found|no such employee data
no_active_integration|no organizational integration
no_active_plvar|no active plan version
nothing_found|nothing found
canceled|the user cancelled
cancelled|the user cancelled
cancelled_by_user|the user cancelled
cntl_error|the screen cannot be shown
error_no_gui|no user interface
not_supported_by_gui|not supported by the user interface
program_error|a program error
print_error|the form cannot be printed
formatting_error|the form cannot be formatted
internal_error|an internal error
send_error|the message was not sent
user_canceled|the user cancelled
user_cancelled|the user cancelled
no_form|the form does not exist
no_function_module|the form is not active
cant_create_job|the job cannot be created
invalid_job_data|invalid job data
jobname_missing|no job name
cant_start_immediate|the job cannot start at once
job_notex|the job does not exist
lock_failed|the lock failed
error_message|an error message
others|another error
error|an error
failed|an error
invalid|an invalid entry
invalid_value|an invalid entry
wrong_input|a wrong entry
already_exists|it already exists
duplicate|it already exists
locked|it is locked
blocked|it is blocked
`);

/** What the write of one field does to the object, when the field is a business switch: `table | field | set | cleared`. */
const SWITCH_ROWS = `
vbak|lifsk|Block the sales order for delivery|Remove the delivery block of the sales order
vbak|faksk|Block the sales order for billing|Remove the billing block of the sales order
vbap|abgru|Reject the sales order item|Withdraw the rejection of the item
vbep|lifsp|Block the schedule line for delivery|Remove the delivery block of the schedule line
likp|lifsk|Block the delivery|Remove the delivery block
bseg|zlspr|Block the item for payment|Release the item for payment
bsik|zlspr|Block the item for payment|Release the item for payment
rbkp|zlspr|Block the supplier invoice for payment|Release the supplier invoice for payment
bseg|mansp|Block the item for dunning|Release the item for dunning
bsid|mansp|Block the item for dunning|Release the item for dunning
kna1|aufsd|Block the customer for sales orders|Remove the order block of the customer
kna1|lifsd|Block the customer for deliveries|Remove the delivery block of the customer
kna1|faksd|Block the customer for billing|Remove the billing block of the customer
kna1|loevm|Mark the customer for deletion|Remove the deletion mark of the customer
kna1|sperr|Block the customer for posting|Remove the posting block of the customer
knvv|aufsd|Block the customer for sales orders|Remove the order block of the customer
knkk|crblb|Set the credit block of the customer|Remove the credit block of the customer
lfa1|sperr|Block the supplier for posting|Remove the posting block of the supplier
lfa1|sperm|Block the supplier for purchasing|Remove the purchasing block of the supplier
lfa1|loevm|Mark the supplier for deletion|Remove the deletion mark of the supplier
mara|lvorm|Mark the material for deletion|Remove the deletion mark of the material
marc|lvorm|Mark the material for deletion in the plant|Remove the deletion mark of the material
eban|loekz|Mark the purchase requisition for deletion|Remove the deletion mark of the requisition
eban|ebakz|Close the purchase requisition|Reopen the purchase requisition
ekko|loekz|Mark the purchase order for deletion|Remove the deletion mark of the purchase order
ekpo|loekz|Mark the purchase order item for deletion|Remove the deletion mark of the item
ekpo|elikz|Mark the delivery as complete|Reopen the delivery of the item
ekpo|erekz|Mark the invoicing as complete|Reopen the invoicing of the item
equi|lvorm|Mark the equipment for deletion|Remove the deletion mark of the equipment
usr02|uflag|Lock the user|Unlock the user
csks|bkzkp|Lock the cost center for postings|Unlock the cost center for postings
anla|xspeb|Block the asset for acquisitions|Remove the block of the asset
`;

export interface SwitchActivity { set: string; cleared: string }

/** `table-field` → what setting and clearing it means. */
const FIELD_SWITCHES: Readonly<Record<string, SwitchActivity>> = Object.freeze(Object.fromEntries(
  parseRows(SWITCH_ROWS).map(([table, field, set, cleared]) => [`${table}-${field}`, { set, cleared }]),
));

const own = <T,>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);

export const fieldSwitchOf = (table: string, field: string): SwitchActivity | undefined => own(FIELD_SWITCHES, `${table}-${field}`.toLowerCase());
export const businessFunctionOf = (name: string): string | undefined => own(BUSINESS_FUNCTIONS, name.trim().toUpperCase());
export const businessTransactionOf = (code: string): string | undefined => own(BUSINESS_TRANSACTIONS, code.trim().toUpperCase());
export const businessAuthorizationOf = (object: string): string | undefined => own(BUSINESS_AUTHORIZATIONS, object.trim().toUpperCase());
export const enhancementOf = (name: string): string | undefined => own(ENHANCEMENTS, name.trim().toUpperCase());
export const standardProgramOf = (name: string): string | undefined => own(STANDARD_PROGRAMS, name.trim().toUpperCase());
export const callExceptionOf = (name: string): string | undefined => own(CALL_EXCEPTIONS, name.trim().toLowerCase());
export const messageTypeOf = (name: string): string | undefined => own(MESSAGE_TYPES, name.trim().toUpperCase());
