import { enhancedApi } from './salesApi.generated';

/**
 * Sales endpoints: generated from OpenAPI, plus the cross-entity effects of sales actions
 * (converting a lead creates the customer; raising an order moves the lead; delivering changes the vehicle and owner).
 */
export const salesApi = enhancedApi
  .enhanceEndpoints({ addTagTypes: ['Customer', 'Vehicle', 'Search', 'StockVehicle'] })
  .enhanceEndpoints({
    endpoints: {
      // "Action needed" follows every change to leads, orders, deliveries and stock.
      getSalesActionItems: { providesTags: ['Lead', 'SalesOrder', 'Delivery', 'StockVehicle'] },
      // Registering a car for a waiting order links it: the order (and its lead's car stage) change too.
      receiveStockVehicle: { invalidatesTags: ['StockVehicle', 'SalesOrder', 'Vehicle', 'Lead'] },
      // Marking a car received moves its order's car stage too.
      receiveIncomingVehicle: { invalidatesTags: ['StockVehicle', 'SalesOrder', 'Vehicle', 'Lead'] },
      convertLead: { invalidatesTags: ['Lead', 'Customer', 'Search'] },
      recordLeadFollowUp: { invalidatesTags: ['Lead'] },
      addLeadVisitRemarks: { invalidatesTags: ['Lead'] },
      commentOnFollowUp: { invalidatesTags: ['Lead'] },
      // Documents feed the monthly track record (SalesTeam).
      createLeadQuotation: { invalidatesTags: ['Quotation', 'SalesTeam'] },
      // A voucher books its bay day.
      createLeadPpfForm: { invalidatesTags: ['PPF form', 'SalesTeam', 'PpfSlot'] },
      createStandalonePpfForm: { invalidatesTags: ['PPF form', 'SalesTeam', 'PpfSlot'] },
      markPpfHandoverReceived: { invalidatesTags: ['PPF form'] },
      markPpfBayReceived: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      undoPpfBayReceived: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      markPpfBayDone: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      undoPpfBayDone: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      closePpfRo: { invalidatesTags: ['PPF form', 'PpfSlot', 'SalesTeam'] },
      reopenPpfRo: { invalidatesTags: ['PPF form', 'PpfSlot', 'SalesTeam'] },
      undoPpfDelivery: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      finishPpfSlot: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      receivePpfSlot: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      unreceivePpfSlot: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      // Delivering a car also shows on its voucher.
      deliverPpfCar: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      markPpfMaintenance: { invalidatesTags: ['PPF form', 'PpfSlot'] },
      // Vouchers take stock and stock added fills the vouchers waiting for it: both lists follow either change.
      addAccessoryStock: { invalidatesTags: ['Accessory', 'AccessoryVoucher'] },
      createAccessoryVoucher: { invalidatesTags: ['AccessoryVoucher', 'Accessory'] },
      updateAccessoryVoucher: { invalidatesTags: ['AccessoryVoucher', 'Accessory'] },
      convertAccessoryEstimate: { invalidatesTags: ['AccessoryVoucher', 'Accessory'] },
      // A payment changes the voucher's paid / un-paid everywhere, and the track record.
      addPpfPayment: { invalidatesTags: ['PPF form', 'SalesTeam'] },
      removePpfPayment: { invalidatesTags: ['PPF form', 'SalesTeam'] },
      updateQuotation: { invalidatesTags: ['Quotation', 'SalesTeam'] },
      updatePpfForm: { invalidatesTags: ['PPF form', 'SalesTeam'] },
      // Its bay day is freed.
      deletePpfForm: { invalidatesTags: ['PPF form', 'SalesTeam', 'PpfSlot'] },
      // A new format changes how every quotation prints.
      saveDocumentTemplate: { invalidatesTags: ['DocumentTemplate', 'Quotation', 'PPF form'] },
      importVariantCodes: { invalidatesTags: ['Variant code'] },
      correctLeadDetails: { invalidatesTags: ['Lead', 'SalesOrder', 'Customer'] },
      escalateDuplicateLead: { invalidatesTags: ['Lead'] },
      setLeadAppointment: { invalidatesTags: ['Lead'] },
      // The lead's quotations and PPF vouchers move with it (and the track record of both people).
      reassignLead: { invalidatesTags: ['Lead', 'Quotation', 'PPF form', 'SalesTeam'] },
      getLeadsToHandOver: { providesTags: ['Lead'] },
      // A leaver's leads (with their quotations and PPF vouchers) go to someone else.
      handOverLeads: { invalidatesTags: ['Lead', 'Quotation', 'PPF form', 'SalesTeam'] },
      raiseSalesOrder: { invalidatesTags: ['Lead', 'SalesOrder'] },
      // Payments change the order's received / balance; clearance gates the hand-over.
      listOrderPayments: { providesTags: ['SalesOrder'] },
      // EMI: the order's EMI section, the EMI orders list and the order's payments follow each other.
      listEmiOrders: { providesTags: ['EMI', 'SalesOrder'] },
      setOrderEmi: { invalidatesTags: ['SalesOrder', 'EMI', 'Lead', 'DeliveryPipeline'] },
      recordEmiPayOrder: { invalidatesTags: ['SalesOrder', 'EMI', 'DeliveryPipeline'] },
      clearEmiPayOrder: { invalidatesTags: ['SalesOrder', 'EMI', 'DeliveryPipeline'] },
      setEmiSchedule: { invalidatesTags: ['SalesOrder', 'EMI'] },
      updateEmiInstallments: { invalidatesTags: ['SalesOrder', 'EMI', 'DeliveryPipeline'] },
      setEmiChequeStatus: { invalidatesTags: ['SalesOrder', 'EMI', 'DeliveryPipeline'] },
      // The PDI and its comments follow the order (the car being received, the Delivery Team's update, comments).
      getOrderPdi: { providesTags: ['SalesOrder'] },
      recordOrderPdi: { invalidatesTags: ['SalesOrder'] },
      recordVehicleInvoice: { invalidatesTags: ['SalesOrder', 'Lead'] },
      clearVehicleInvoice: { invalidatesTags: ['SalesOrder', 'Lead'] },
      setInvoiceDelivered: { invalidatesTags: ['SalesOrder', 'Lead'] },
      commentOnPdi: { invalidatesTags: ['SalesOrder'] },
      addOrderPayment: { invalidatesTags: ['SalesOrder', 'DeliveryPipeline'] },
      clearOrderBalance: { invalidatesTags: ['SalesOrder', 'DeliveryPipeline'] },
      // Cancelling frees the car and returns the lead; the refund cheque steps change the cancellation.
      listCommission: { providesTags: ['SalesOrder'] },
      listPpfCommission: { providesTags: ['PPF form'] },
      getPpfCommissionHistory: { providesTags: ['PPF form'] },
      payPpfCommission: { invalidatesTags: ['PPF form'] },
      reversePpfCommission: { invalidatesTags: ['PPF form'] },
      receiveCommission: { invalidatesTags: ['SalesOrder'] },
      undoCommissionReceived: { invalidatesTags: ['SalesOrder'] },
      receiveCommissionMonth: { invalidatesTags: ['SalesOrder'] },
      setCommissionRate: { invalidatesTags: ['SalesOrder'] },
      // Recording the invoice earns the car's commission; taking it back drops it.
      cancelOrder: { invalidatesTags: ['SalesOrder', 'DeliveryPipeline', 'Lead', 'Delivery', 'StockVehicle'] },
      getOrderCancellation: { providesTags: ['SalesOrder'] },
      listCancellations: { providesTags: ['SalesOrder'] },
      markRefundChequeReceived: { invalidatesTags: ['SalesOrder'] },
      markRefundChequeGiven: { invalidatesTags: ['SalesOrder'] },
      updateOrderPayment: { invalidatesTags: ['SalesOrder', 'DeliveryPipeline'] },
      removeOrderPayment: { invalidatesTags: ['SalesOrder', 'DeliveryPipeline'] },
      requestDeliveryClearance: { invalidatesTags: ['SalesOrder', 'DeliveryPipeline', 'Delivery'] },
      decideDeliveryClearance: { invalidatesTags: ['SalesOrder', 'DeliveryPipeline', 'Delivery'] },
      applyForLeave: { invalidatesTags: ['LeaveApplication'] },
      decideLeaveApplication: { invalidatesTags: ['LeaveApplication'] },
      getSalesToday: { providesTags: ['Lead', 'SalesOrder', 'Delivery'] },
      setOrderVehicle: { invalidatesTags: ['SalesOrder', 'Vehicle', 'StockVehicle'] },
      transitionSalesOrder: { invalidatesTags: ['SalesOrder', 'Delivery', 'Lead', 'StockVehicle'] },
      allocateVehicle: { invalidatesTags: ['SalesOrder', 'Vehicle', 'StockVehicle'] },
      releaseVehicle: { invalidatesTags: ['SalesOrder', 'Vehicle', 'StockVehicle'] },
      advanceVehicleStatus: { invalidatesTags: ['SalesOrder', 'Vehicle', 'StockVehicle', 'Lead'] },
      transitionDelivery: { invalidatesTags: ['Delivery', 'SalesOrder'] },
      completeDelivery: { invalidatesTags: ['Delivery', 'SalesOrder', 'Lead', 'Vehicle', 'StockVehicle', 'Customer', 'Search'] },
      deliverOrder: { invalidatesTags: ['Delivery', 'SalesOrder', 'Lead', 'Vehicle', 'StockVehicle', 'Customer', 'Search'] },
    },
  });

export * from './salesApi.generated';
