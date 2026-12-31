// Sales business operations, one file per stage of the journey:
//   dashboard.ts   the signed-in user's home dashboard (counts + daily series, own scope)
//   actionItems.ts "Action needed": what is waiting for the signed-in person (bell, dashboard, pop-up)
//   leads.ts       follow-ups, Convert to Lead, duplicate-phone escalation
//   orders.ts      Admin raises the order; vehicle identifiers; stock allocation (Delivery Team phase)
//   deliveries.ts  schedule and complete the hand-over
//   documents.ts   Vehicle quotations and PPF forms issued from a lead (stored, editable, printable)
//   stock.ts       Open stock: the Delivery Team registers incoming vehicles
//   teamReport.ts  Sales Manager's department report
//   templates.ts   Quotation format per dealership (letterhead, terms, sign-off), edited by the AM / Manager
//   variants.ts    Variant codes pasted from Excel (Hyundai)
//   trackRecord.ts Monthly cars booked / delivered, PPF sold (count and amount), quotations; per salesperson
// Plain CRUD (list / get / create / update / workflow actions) comes from the entity configs in ../entities.ts.
export { deliverPpfCar, listPpfDeliveries, markPpfMaintenance } from './ppfDelivery';
export { listPpfCommission, payPpfCommission, ppfCommissionHistory, reversePpfCommission } from './ppfCommission';
export { listReferrers } from './referrers';
export { addPpfPayment, getPpfPayments, removePpfPayment } from './ppfPayments';
export { addPpfPhoto, getPpfCar, getPpfPhoto, markBayReceived, markHandoverReceived, markBayDone, undoBayReceived, undoBayDone, closePpfRo, reopenPpfRo, undoPpfDelivery, removePpfPhoto } from './ppfCar';
export { addAccessoryPayment, addAccessoryStock, convertAccessoryEstimate, listAccessoryStock, removeAccessoryPayment, createAccessory, createAccessoryVoucher, getAccessoryVoucher, listAccessories, listAccessoryVouchers, updateAccessory, updateAccessoryVoucher } from './accessories';
export { lookupCustomers } from './customerLookup';
export { bookPpfSlot, cancelPpfSlot, openPpfDay, finishPpfSlot, listPpfSlots, receivePpfSlot, unreceivePpfSlot, updatePpfSlot } from './ppfSlots';
export { deliveries, leads, orders, ppfForms, quotations, stock, variants } from '../entities';
export * from './actionItems';
export * from './cancellations';
export * from './commission';
export * from './dashboard';
export * from './deliveries';
export * from './deliveryDocuments';
export * from './deliveryPipeline';
export * from './deliveryReport';
export * from './handOver';
export * from './leadActions';
export * from './orderPayments';
export * from './invoices';
export * from './pdi';
export * from './today';
export * from './leave';
export * from './exports';
export * from './leads';
export * from './orders';
export * from './orderIntake';
export * from './documents';
export * from './stock';
export * from './swaps';
export * from './teamReport';
export * from './templates';
export * from './trackRecord';
export * from './variants';
export * from './emi';
