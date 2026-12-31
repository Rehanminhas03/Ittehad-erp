import { baseApi as api } from "../../shared/api/baseApi";
export const addTagTypes = [
  "Lead",
  "Quotation",
  "Referrers",
  "PPF commission",
  "PPF form",
  "PpfSlot",
  "DeliveryDocument",
  "DocumentTemplate",
  "Variant code",
  "SalesDashboard",
  "SalesTeam",
  "SalesOrder",
  "StockVehicle",
  "Delivery",
  "DeliveryPipeline",
  "DeliveryReport",
  "Accessory",
  "CustomerLookup",
  "AccessoryVoucher",
  "LeaveApplication",
  "Commission",
  "EMI",
  "Cancellation",
] as const;
const injectedRtkApi = api
  .enhanceEndpoints({
    addTagTypes,
  })
  .injectEndpoints({
    endpoints: (build) => ({
      exportLeads: build.query<ExportLeadsApiResponse, ExportLeadsApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/leads/export`,
          params: {
            dealershipId: queryArg.dealershipId,
            from: queryArg["from"],
            to: queryArg.to,
            status: queryArg.status,
            group: queryArg.group,
            temperature: queryArg.temperature,
          },
        }),
        providesTags: ["Lead"],
      }),
      getLeadSummary: build.query<
        GetLeadSummaryApiResponse,
        GetLeadSummaryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/summary`,
          params: {
            activityFrom: queryArg.activityFrom,
            activityTo: queryArg.activityTo,
            ownerId: queryArg.ownerId,
            source: queryArg.source,
            escalated: queryArg.escalated,
            group: queryArg.group,
          },
        }),
        providesTags: ["Lead"],
      }),
      escalateDuplicateLead: build.mutation<
        EscalateDuplicateLeadApiResponse,
        EscalateDuplicateLeadApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/escalations`,
          method: "POST",
          body: queryArg.escalateDuplicateRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      listLeadFollowUps: build.query<
        ListLeadFollowUpsApiResponse,
        ListLeadFollowUpsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/follow-ups`,
        }),
        providesTags: ["Lead"],
      }),
      recordLeadFollowUp: build.mutation<
        RecordLeadFollowUpApiResponse,
        RecordLeadFollowUpApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/follow-ups`,
          method: "POST",
          body: queryArg.leadFollowUpCreate,
        }),
        invalidatesTags: ["Lead"],
      }),
      addLeadVisitRemarks: build.mutation<
        AddLeadVisitRemarksApiResponse,
        AddLeadVisitRemarksApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/visit-remarks`,
          method: "POST",
          body: queryArg.visitRemarksRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      commentOnFollowUp: build.mutation<
        CommentOnFollowUpApiResponse,
        CommentOnFollowUpApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/follow-ups/${queryArg.followUpId}/comments`,
          method: "POST",
          body: queryArg.followUpCommentRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      correctLeadDetails: build.mutation<
        CorrectLeadDetailsApiResponse,
        CorrectLeadDetailsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/details`,
          method: "PATCH",
          body: queryArg.leadDetailsRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      correctLeadConversion: build.mutation<
        CorrectLeadConversionApiResponse,
        CorrectLeadConversionApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/conversion`,
          method: "PATCH",
          body: queryArg.conversionCorrectionRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      createLeadQuotation: build.mutation<
        CreateLeadQuotationApiResponse,
        CreateLeadQuotationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/quotations`,
          method: "POST",
          body: queryArg.quotationCreate,
        }),
        invalidatesTags: ["Lead"],
      }),
      getLeadOrderVehicle: build.query<
        GetLeadOrderVehicleApiResponse,
        GetLeadOrderVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/order-vehicle`,
        }),
        providesTags: ["Lead"],
      }),
      createLeadPpfForm: build.mutation<
        CreateLeadPpfFormApiResponse,
        CreateLeadPpfFormApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/ppf-forms`,
          method: "POST",
          body: queryArg.ppfFormCreate,
        }),
        invalidatesTags: ["Lead"],
      }),
      setLeadAppointment: build.mutation<
        SetLeadAppointmentApiResponse,
        SetLeadAppointmentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/appointment`,
          method: "PUT",
          body: queryArg.leadAppointmentRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      bulkReassignLeads: build.mutation<
        BulkReassignLeadsApiResponse,
        BulkReassignLeadsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/bulk-reassign`,
          method: "POST",
          body: queryArg.bulkReassignRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      reassignLead: build.mutation<ReassignLeadApiResponse, ReassignLeadApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/sales/leads/${queryArg.id}/reassign`,
            method: "POST",
            body: queryArg.reassignLeadRequest,
          }),
          invalidatesTags: ["Lead"],
        },
      ),
      convertLead: build.mutation<ConvertLeadApiResponse, ConvertLeadApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/convert`,
          method: "POST",
          body: queryArg.convertLeadRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      raiseSalesOrder: build.mutation<
        RaiseSalesOrderApiResponse,
        RaiseSalesOrderApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/order`,
          method: "POST",
          body: queryArg.raiseOrderRequest,
        }),
        invalidatesTags: ["Lead"],
      }),
      createStandaloneQuotation: build.mutation<
        CreateStandaloneQuotationApiResponse,
        CreateStandaloneQuotationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/quotations/standalone`,
          method: "POST",
          body: queryArg.standaloneQuotationCreate,
        }),
        invalidatesTags: ["Quotation"],
      }),
      getQuotationDocument: build.query<
        GetQuotationDocumentApiResponse,
        GetQuotationDocumentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/quotations/${queryArg.id}/document`,
        }),
        providesTags: ["Quotation"],
      }),
      listReferrers: build.query<ListReferrersApiResponse, ListReferrersApiArg>(
        {
          query: () => ({ url: `/api/sales/referrers` }),
          providesTags: ["Referrers"],
        },
      ),
      listPpfCommission: build.query<
        ListPpfCommissionApiResponse,
        ListPpfCommissionApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-commission`,
          params: {
            month: queryArg.month,
          },
        }),
        providesTags: ["PPF commission"],
      }),
      payPpfCommission: build.mutation<
        PayPpfCommissionApiResponse,
        PayPpfCommissionApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-commission/pay`,
          method: "POST",
          body: queryArg.ppfCommissionPayRequest,
        }),
        invalidatesTags: ["PPF commission"],
      }),
      reversePpfCommission: build.mutation<
        ReversePpfCommissionApiResponse,
        ReversePpfCommissionApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-commission/${queryArg.id}/reverse`,
          method: "POST",
          body: queryArg.ppfCommissionReverseRequest,
        }),
        invalidatesTags: ["PPF commission"],
      }),
      getPpfCommissionHistory: build.query<
        GetPpfCommissionHistoryApiResponse,
        GetPpfCommissionHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-commission/${queryArg.id}/history`,
        }),
        providesTags: ["PPF commission"],
      }),
      getPpfPayments: build.query<
        GetPpfPaymentsApiResponse,
        GetPpfPaymentsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/payments`,
        }),
        providesTags: ["PPF form"],
      }),
      addPpfPayment: build.mutation<
        AddPpfPaymentApiResponse,
        AddPpfPaymentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/payments`,
          method: "POST",
          body: queryArg.ppfPaymentCreate,
        }),
        invalidatesTags: ["PPF form"],
      }),
      removePpfPayment: build.mutation<
        RemovePpfPaymentApiResponse,
        RemovePpfPaymentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/payments/${queryArg.paymentId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["PPF form"],
      }),
      createStandalonePpfForm: build.mutation<
        CreateStandalonePpfFormApiResponse,
        CreateStandalonePpfFormApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/standalone`,
          method: "POST",
          body: queryArg.standalonePpfCreate,
        }),
        invalidatesTags: ["PPF form"],
      }),
      getPpfDocument: build.query<
        GetPpfDocumentApiResponse,
        GetPpfDocumentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/document`,
        }),
        providesTags: ["PPF form"],
      }),
      getPpfCar: build.query<GetPpfCarApiResponse, GetPpfCarApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/car`,
        }),
        providesTags: ["PPF form"],
      }),
      getPpfPhoto: build.query<GetPpfPhotoApiResponse, GetPpfPhotoApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/photos/${queryArg.photoId}`,
        }),
        providesTags: ["PPF form"],
      }),
      removePpfPhoto: build.mutation<
        RemovePpfPhotoApiResponse,
        RemovePpfPhotoApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/photos/${queryArg.photoId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["PPF form"],
      }),
      addPpfPhoto: build.mutation<AddPpfPhotoApiResponse, AddPpfPhotoApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/photos`,
          method: "POST",
          body: queryArg.ppfPhotoRequest,
        }),
        invalidatesTags: ["PPF form"],
      }),
      markPpfHandoverReceived: build.mutation<
        MarkPpfHandoverReceivedApiResponse,
        MarkPpfHandoverReceivedApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/handover-received`,
          method: "POST",
        }),
        invalidatesTags: ["PPF form"],
      }),
      markPpfBayReceived: build.mutation<
        MarkPpfBayReceivedApiResponse,
        MarkPpfBayReceivedApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/bay-received`,
          method: "POST",
          body: queryArg.ppfReceive,
        }),
        invalidatesTags: ["PPF form"],
      }),
      markPpfBayDone: build.mutation<
        MarkPpfBayDoneApiResponse,
        MarkPpfBayDoneApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/bay-done`,
          method: "POST",
          body: queryArg.ppfDone,
        }),
        invalidatesTags: ["PPF form"],
      }),
      undoPpfBayDone: build.mutation<
        UndoPpfBayDoneApiResponse,
        UndoPpfBayDoneApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/bay-undone`,
          method: "POST",
        }),
        invalidatesTags: ["PPF form"],
      }),
      closePpfRo: build.mutation<ClosePpfRoApiResponse, ClosePpfRoApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/ro-close`,
          method: "POST",
          body: queryArg.ppfRoClose,
        }),
        invalidatesTags: ["PPF form"],
      }),
      reopenPpfRo: build.mutation<ReopenPpfRoApiResponse, ReopenPpfRoApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/ro-reopen`,
          method: "POST",
        }),
        invalidatesTags: ["PPF form"],
      }),
      undoPpfDelivery: build.mutation<
        UndoPpfDeliveryApiResponse,
        UndoPpfDeliveryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/delivery-undo`,
          method: "POST",
        }),
        invalidatesTags: ["PPF form"],
      }),
      undoPpfBayReceived: build.mutation<
        UndoPpfBayReceivedApiResponse,
        UndoPpfBayReceivedApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/bay-unreceived`,
          method: "POST",
        }),
        invalidatesTags: ["PPF form"],
      }),
      listPpfSlots: build.query<ListPpfSlotsApiResponse, ListPpfSlotsApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots`,
          params: {
            dealershipId: queryArg.dealershipId,
            from: queryArg["from"],
            days: queryArg.days,
            back: queryArg.back,
          },
        }),
        providesTags: ["PpfSlot"],
      }),
      bookPpfSlot: build.mutation<BookPpfSlotApiResponse, BookPpfSlotApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots`,
          method: "POST",
          body: queryArg.ppfSlotBook,
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      openPpfDay: build.mutation<OpenPpfDayApiResponse, OpenPpfDayApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/open`,
          method: "POST",
          body: queryArg.ppfSlotOpen,
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      listPpfDeliveries: build.query<
        ListPpfDeliveriesApiResponse,
        ListPpfDeliveriesApiArg
      >({
        query: () => ({ url: `/api/sales/ppf-slots/deliveries` }),
        providesTags: ["PpfSlot"],
      }),
      deliverPpfCar: build.mutation<
        DeliverPpfCarApiResponse,
        DeliverPpfCarApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/deliveries`,
          method: "POST",
          body: queryArg.ppfDeliverRequest,
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      markPpfMaintenance: build.mutation<
        MarkPpfMaintenanceApiResponse,
        MarkPpfMaintenanceApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/deliveries/${queryArg.id}/maintenance`,
          method: "POST",
          body: queryArg.ppfMaintenanceRequest,
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      updatePpfSlot: build.mutation<
        UpdatePpfSlotApiResponse,
        UpdatePpfSlotApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.ppfSlotUpdate,
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      cancelPpfSlot: build.mutation<
        CancelPpfSlotApiResponse,
        CancelPpfSlotApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/${queryArg.id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      receivePpfSlot: build.mutation<
        ReceivePpfSlotApiResponse,
        ReceivePpfSlotApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/${queryArg.id}/receive`,
          method: "POST",
          body: queryArg.ppfReceive,
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      unreceivePpfSlot: build.mutation<
        UnreceivePpfSlotApiResponse,
        UnreceivePpfSlotApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/${queryArg.id}/unreceive`,
          method: "POST",
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      finishPpfSlot: build.mutation<
        FinishPpfSlotApiResponse,
        FinishPpfSlotApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-slots/${queryArg.id}/finish`,
          method: "POST",
          body: queryArg.ppfDone,
        }),
        invalidatesTags: ["PpfSlot"],
      }),
      listDeliveryDocuments: build.query<
        ListDeliveryDocumentsApiResponse,
        ListDeliveryDocumentsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/delivery-documents`,
          params: {
            orderId: queryArg.orderId,
            kind: queryArg.kind,
            q: queryArg.q,
          },
        }),
        providesTags: ["DeliveryDocument"],
      }),
      saveDeliveryDocument: build.mutation<
        SaveDeliveryDocumentApiResponse,
        SaveDeliveryDocumentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/delivery-documents`,
          method: "POST",
          body: queryArg.deliveryDocumentRequest,
        }),
        invalidatesTags: ["DeliveryDocument"],
      }),
      getDeliveryDocument: build.query<
        GetDeliveryDocumentApiResponse,
        GetDeliveryDocumentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/delivery-documents/${queryArg.id}`,
        }),
        providesTags: ["DeliveryDocument"],
      }),
      updateDeliveryDocument: build.mutation<
        UpdateDeliveryDocumentApiResponse,
        UpdateDeliveryDocumentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/delivery-documents/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.deliveryDocumentRequest,
        }),
        invalidatesTags: ["DeliveryDocument"],
      }),
      removeDeliveryDocument: build.mutation<
        RemoveDeliveryDocumentApiResponse,
        RemoveDeliveryDocumentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/delivery-documents/${queryArg.id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["DeliveryDocument"],
      }),
      getDocumentTemplate: build.query<
        GetDocumentTemplateApiResponse,
        GetDocumentTemplateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/document-templates/${queryArg.kind}`,
          params: {
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["DocumentTemplate"],
      }),
      saveDocumentTemplate: build.mutation<
        SaveDocumentTemplateApiResponse,
        SaveDocumentTemplateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/document-templates/${queryArg.kind}`,
          method: "PUT",
          body: queryArg.documentTemplateUpdate,
        }),
        invalidatesTags: ["DocumentTemplate"],
      }),
      importVariantCodes: build.mutation<
        ImportVariantCodesApiResponse,
        ImportVariantCodesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/variants/import`,
          method: "POST",
          body: queryArg.variantImport,
        }),
        invalidatesTags: ["Variant code"],
      }),
      getSalesDashboard: build.query<
        GetSalesDashboardApiResponse,
        GetSalesDashboardApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/dashboard`,
          params: {
            days: queryArg.days,
            from: queryArg["from"],
            to: queryArg.to,
            ownerId: queryArg.ownerId,
          },
        }),
        providesTags: ["SalesDashboard"],
      }),
      getSalesActionItems: build.query<
        GetSalesActionItemsApiResponse,
        GetSalesActionItemsApiArg
      >({
        query: () => ({ url: `/api/sales/dashboard/actions` }),
        providesTags: ["SalesDashboard"],
      }),
      getSalesToday: build.query<GetSalesTodayApiResponse, GetSalesTodayApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/sales/dashboard/today`,
            params: {
              dealershipId: queryArg.dealershipId,
            },
          }),
          providesTags: ["SalesDashboard"],
        },
      ),
      listSalesTeamMembers: build.query<
        ListSalesTeamMembersApiResponse,
        ListSalesTeamMembersApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/team/members`,
          params: {
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["SalesTeam"],
      }),
      listDocumentOwners: build.query<
        ListDocumentOwnersApiResponse,
        ListDocumentOwnersApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/team/document-owners`,
          params: {
            kind: queryArg.kind,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["SalesTeam"],
      }),
      listPpfExecutives: build.query<
        ListPpfExecutivesApiResponse,
        ListPpfExecutivesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/team/ppf-executives`,
          params: {
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["SalesTeam"],
      }),
      getSalesTeamReport: build.query<
        GetSalesTeamReportApiResponse,
        GetSalesTeamReportApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/team/report`,
          params: {
            dealershipId: queryArg.dealershipId,
            from: queryArg["from"],
            to: queryArg.to,
          },
        }),
        providesTags: ["SalesTeam"],
      }),
      getSalesTrackRecord: build.query<
        GetSalesTrackRecordApiResponse,
        GetSalesTrackRecordApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/team/track-record`,
          params: {
            dealershipId: queryArg.dealershipId,
            year: queryArg.year,
            month: queryArg.month,
            from: queryArg["from"],
            to: queryArg.to,
            userId: queryArg.userId,
            group: queryArg.group,
            details: queryArg.details,
          },
        }),
        providesTags: ["SalesTeam"],
      }),
      getLeadsToHandOver: build.query<
        GetLeadsToHandOverApiResponse,
        GetLeadsToHandOverApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/team/hand-over`,
          params: {
            dealershipId: queryArg.dealershipId,
            userId: queryArg.userId,
          },
        }),
        providesTags: ["SalesTeam"],
      }),
      handOverLeads: build.mutation<
        HandOverLeadsApiResponse,
        HandOverLeadsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/team/hand-over`,
          method: "POST",
          body: queryArg.handOverLeadsRequest,
        }),
        invalidatesTags: ["SalesTeam"],
      }),
      getOrderSummary: build.query<
        GetOrderSummaryApiResponse,
        GetOrderSummaryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/summary`,
          params: {
            bookedFrom: queryArg.bookedFrom,
            bookedTo: queryArg.bookedTo,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["SalesOrder"],
      }),
      exportSalesOrders: build.query<
        ExportSalesOrdersApiResponse,
        ExportSalesOrdersApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/export`,
          params: {
            dealershipId: queryArg.dealershipId,
            from: queryArg["from"],
            to: queryArg.to,
            status: queryArg.status,
            group: queryArg.group,
            temperature: queryArg.temperature,
          },
        }),
        providesTags: ["SalesOrder"],
      }),
      orderIntake: build.query<OrderIntakeApiResponse, OrderIntakeApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/orders/order-intake`,
          params: {
            dealershipId: queryArg.dealershipId,
            from: queryArg["from"],
            to: queryArg.to,
          },
        }),
        providesTags: ["SalesOrder"],
      }),
      listOrderPayments: build.query<
        ListOrderPaymentsApiResponse,
        ListOrderPaymentsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/payments`,
        }),
        providesTags: ["SalesOrder"],
      }),
      addOrderPayment: build.mutation<
        AddOrderPaymentApiResponse,
        AddOrderPaymentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/payments`,
          method: "POST",
          body: queryArg.orderPaymentCreate,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      clearOrderBalance: build.mutation<
        ClearOrderBalanceApiResponse,
        ClearOrderBalanceApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/payments/clear-balance`,
          method: "POST",
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      getOrderEmi: build.query<GetOrderEmiApiResponse, GetOrderEmiApiArg>({
        query: (queryArg) => ({ url: `/api/sales/orders/${queryArg.id}/emi` }),
        providesTags: ["SalesOrder"],
      }),
      setOrderEmi: build.mutation<SetOrderEmiApiResponse, SetOrderEmiApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/emi`,
          method: "POST",
          body: queryArg.setOrderEmiRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      recordEmiPayOrder: build.mutation<
        RecordEmiPayOrderApiResponse,
        RecordEmiPayOrderApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/emi/pay-orders`,
          method: "POST",
          body: queryArg.emiPayOrderRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      clearEmiPayOrder: build.mutation<
        ClearEmiPayOrderApiResponse,
        ClearEmiPayOrderApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/emi/pay-orders/${queryArg.kind}`,
          method: "DELETE",
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      setEmiSchedule: build.mutation<
        SetEmiScheduleApiResponse,
        SetEmiScheduleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/emi/schedule`,
          method: "POST",
          body: queryArg.emiScheduleRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      updateEmiInstallments: build.mutation<
        UpdateEmiInstallmentsApiResponse,
        UpdateEmiInstallmentsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/emi/installments`,
          method: "PUT",
          body: queryArg.emiInstallmentsRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      setEmiChequeStatus: build.mutation<
        SetEmiChequeStatusApiResponse,
        SetEmiChequeStatusApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/emi/installments/${queryArg.installmentId}/status`,
          method: "POST",
          body: queryArg.emiChequeStatusRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      cancelOrder: build.mutation<CancelOrderApiResponse, CancelOrderApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/cancel-order`,
          method: "POST",
          body: queryArg.cancelOrderRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      getOrderCancellation: build.query<
        GetOrderCancellationApiResponse,
        GetOrderCancellationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/cancellation`,
        }),
        providesTags: ["SalesOrder"],
      }),
      markRefundChequeReceived: build.mutation<
        MarkRefundChequeReceivedApiResponse,
        MarkRefundChequeReceivedApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/cancellation/cheque-received`,
          method: "POST",
          body: queryArg.chequeReceivedRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      markRefundChequeGiven: build.mutation<
        MarkRefundChequeGivenApiResponse,
        MarkRefundChequeGivenApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/cancellation/cheque-given`,
          method: "POST",
          body: queryArg.chequeGivenRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      updateOrderPayment: build.mutation<
        UpdateOrderPaymentApiResponse,
        UpdateOrderPaymentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/payments/${queryArg.paymentId}`,
          method: "PATCH",
          body: queryArg.orderPaymentUpdate,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      removeOrderPayment: build.mutation<
        RemoveOrderPaymentApiResponse,
        RemoveOrderPaymentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/payments/${queryArg.paymentId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      getOrderPdi: build.query<GetOrderPdiApiResponse, GetOrderPdiApiArg>({
        query: (queryArg) => ({ url: `/api/sales/orders/${queryArg.id}/pdi` }),
        providesTags: ["SalesOrder"],
      }),
      recordOrderPdi: build.mutation<
        RecordOrderPdiApiResponse,
        RecordOrderPdiApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/pdi`,
          method: "PUT",
          body: queryArg.pdiRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      getAcceptanceNote: build.query<
        GetAcceptanceNoteApiResponse,
        GetAcceptanceNoteApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/acceptance-note`,
        }),
        providesTags: ["SalesOrder"],
      }),
      recordVehicleInvoice: build.mutation<
        RecordVehicleInvoiceApiResponse,
        RecordVehicleInvoiceApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/invoice`,
          method: "PUT",
          body: queryArg.vehicleInvoiceRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      clearVehicleInvoice: build.mutation<
        ClearVehicleInvoiceApiResponse,
        ClearVehicleInvoiceApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/invoice`,
          method: "DELETE",
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      setInvoiceDelivered: build.mutation<
        SetInvoiceDeliveredApiResponse,
        SetInvoiceDeliveredApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/invoice/delivered`,
          method: "PUT",
          body: queryArg.invoiceDeliveredRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      commentOnPdi: build.mutation<CommentOnPdiApiResponse, CommentOnPdiApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/sales/orders/${queryArg.id}/pdi-comments`,
            method: "POST",
            body: queryArg.pdiCommentRequest,
          }),
          invalidatesTags: ["SalesOrder"],
        },
      ),
      requestDeliveryClearance: build.mutation<
        RequestDeliveryClearanceApiResponse,
        RequestDeliveryClearanceApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/clearance-request`,
          method: "POST",
          body: queryArg.clearanceRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      decideDeliveryClearance: build.mutation<
        DecideDeliveryClearanceApiResponse,
        DecideDeliveryClearanceApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/clearance-decision`,
          method: "POST",
          body: queryArg.clearanceDecision,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      setOrderVehicle: build.mutation<
        SetOrderVehicleApiResponse,
        SetOrderVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/vehicle`,
          method: "PUT",
          body: queryArg.orderVehicleRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      listAllocatableVehicles: build.query<
        ListAllocatableVehiclesApiResponse,
        ListAllocatableVehiclesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/allocatable-vehicles`,
        }),
        providesTags: ["SalesOrder"],
      }),
      allocateVehicle: build.mutation<
        AllocateVehicleApiResponse,
        AllocateVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/allocation`,
          method: "PUT",
          body: queryArg.allocationRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      releaseVehicle: build.mutation<
        ReleaseVehicleApiResponse,
        ReleaseVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/allocation`,
          method: "DELETE",
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      advanceVehicleStatus: build.mutation<
        AdvanceVehicleStatusApiResponse,
        AdvanceVehicleStatusApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/vehicle-status`,
          method: "PATCH",
          body: queryArg.advanceVehicleStatusRequest,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      listOrderDeliveries: build.query<
        ListOrderDeliveriesApiResponse,
        ListOrderDeliveriesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/deliveries`,
        }),
        providesTags: ["SalesOrder"],
      }),
      deliverOrder: build.mutation<DeliverOrderApiResponse, DeliverOrderApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/sales/orders/${queryArg.id}/deliver`,
            method: "POST",
            body: queryArg.completeDeliveryRequest,
          }),
          invalidatesTags: ["SalesOrder"],
        },
      ),
      exportStockSheet: build.query<
        ExportStockSheetApiResponse,
        ExportStockSheetApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock/report`,
          params: {
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["StockVehicle"],
      }),
      listVehicleSwaps: build.query<
        ListVehicleSwapsApiResponse,
        ListVehicleSwapsApiArg
      >({
        query: () => ({ url: `/api/sales/stock/swaps` }),
        providesTags: ["StockVehicle"],
      }),
      swapStockVehicle: build.mutation<
        SwapStockVehicleApiResponse,
        SwapStockVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock/${queryArg.id}/swap`,
          method: "POST",
          body: queryArg.vehicleSwapRequest,
        }),
        invalidatesTags: ["StockVehicle"],
      }),
      receiveStockVehicle: build.mutation<
        ReceiveStockVehicleApiResponse,
        ReceiveStockVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock`,
          method: "POST",
          body: queryArg.stockVehicleCreate,
        }),
        invalidatesTags: ["StockVehicle"],
      }),
      listStockVehicles: build.query<
        ListStockVehiclesApiResponse,
        ListStockVehiclesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock`,
          params: {
            page: queryArg.page,
            pageSize: queryArg.pageSize,
            sort: queryArg.sort,
            q: queryArg.q,
            status: queryArg.status,
            modelId: queryArg.modelId,
            dealershipId: queryArg.dealershipId,
            incoming: queryArg.incoming,
            arrived: queryArg.arrived,
            pdiOpen: queryArg.pdiOpen,
            allocated: queryArg.allocated,
          },
        }),
        providesTags: ["StockVehicle"],
      }),
      recordStockVehiclePdi: build.mutation<
        RecordStockVehiclePdiApiResponse,
        RecordStockVehiclePdiApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock/${queryArg.id}/pdi`,
          method: "PUT",
          body: queryArg.pdiRequest,
        }),
        invalidatesTags: ["StockVehicle"],
      }),
      receiveIncomingVehicle: build.mutation<
        ReceiveIncomingVehicleApiResponse,
        ReceiveIncomingVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock/${queryArg.id}/receive`,
          method: "POST",
          body: queryArg.pdiRequest,
        }),
        invalidatesTags: ["StockVehicle"],
      }),
      getDeliveryNote: build.query<
        GetDeliveryNoteApiResponse,
        GetDeliveryNoteApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/deliveries/${queryArg.id}/note`,
        }),
        providesTags: ["Delivery"],
      }),
      completeDelivery: build.mutation<
        CompleteDeliveryApiResponse,
        CompleteDeliveryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/deliveries/${queryArg.id}/complete`,
          method: "POST",
          body: queryArg.completeDeliveryRequest,
        }),
        invalidatesTags: ["Delivery"],
      }),
      getDeliveryPipeline: build.query<
        GetDeliveryPipelineApiResponse,
        GetDeliveryPipelineApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/delivery-pipeline`,
          params: {
            stage: queryArg.stage,
            dealershipId: queryArg.dealershipId,
            q: queryArg.q,
            overdue: queryArg.overdue,
            from: queryArg["from"],
            to: queryArg.to,
            page: queryArg.page,
            pageSize: queryArg.pageSize,
          },
        }),
        providesTags: ["DeliveryPipeline"],
      }),
      getDeliveryReport: build.query<
        GetDeliveryReportApiResponse,
        GetDeliveryReportApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/delivery-report`,
          params: {
            dealershipId: queryArg.dealershipId,
            from: queryArg["from"],
            to: queryArg.to,
          },
        }),
        providesTags: ["DeliveryReport"],
      }),
      listAccessories: build.query<
        ListAccessoriesApiResponse,
        ListAccessoriesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessories`,
          params: {
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["Accessory"],
      }),
      createAccessory: build.mutation<
        CreateAccessoryApiResponse,
        CreateAccessoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessories`,
          method: "POST",
          body: queryArg.accessoryCreate,
        }),
        invalidatesTags: ["Accessory"],
      }),
      updateAccessory: build.mutation<
        UpdateAccessoryApiResponse,
        UpdateAccessoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessories/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.accessoryUpdate,
        }),
        invalidatesTags: ["Accessory"],
      }),
      listAccessoryStock: build.query<
        ListAccessoryStockApiResponse,
        ListAccessoryStockApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessories/${queryArg.id}/stock`,
        }),
        providesTags: ["Accessory"],
      }),
      addAccessoryStock: build.mutation<
        AddAccessoryStockApiResponse,
        AddAccessoryStockApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessories/${queryArg.id}/stock`,
          method: "POST",
          body: queryArg.accessoryStockCreate,
        }),
        invalidatesTags: ["Accessory"],
      }),
      lookupCustomers: build.query<
        LookupCustomersApiResponse,
        LookupCustomersApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/customer-lookup`,
          params: {
            dealershipId: queryArg.dealershipId,
            q: queryArg.q,
          },
        }),
        providesTags: ["CustomerLookup"],
      }),
      listAccessoryVouchers: build.query<
        ListAccessoryVouchersApiResponse,
        ListAccessoryVouchersApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessory-vouchers`,
          params: {
            dealershipId: queryArg.dealershipId,
            kind: queryArg.kind,
            q: queryArg.q,
            from: queryArg["from"],
            to: queryArg.to,
          },
        }),
        providesTags: ["AccessoryVoucher"],
      }),
      createAccessoryVoucher: build.mutation<
        CreateAccessoryVoucherApiResponse,
        CreateAccessoryVoucherApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessory-vouchers`,
          method: "POST",
          body: queryArg.accessoryVoucherCreate,
        }),
        invalidatesTags: ["AccessoryVoucher"],
      }),
      getAccessoryVoucher: build.query<
        GetAccessoryVoucherApiResponse,
        GetAccessoryVoucherApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessory-vouchers/${queryArg.id}`,
        }),
        providesTags: ["AccessoryVoucher"],
      }),
      updateAccessoryVoucher: build.mutation<
        UpdateAccessoryVoucherApiResponse,
        UpdateAccessoryVoucherApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessory-vouchers/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.accessoryVoucherUpdate,
        }),
        invalidatesTags: ["AccessoryVoucher"],
      }),
      convertAccessoryEstimate: build.mutation<
        ConvertAccessoryEstimateApiResponse,
        ConvertAccessoryEstimateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessory-vouchers/${queryArg.id}/convert`,
          method: "POST",
          body: queryArg.accessoryConvert,
        }),
        invalidatesTags: ["AccessoryVoucher"],
      }),
      addAccessoryPayment: build.mutation<
        AddAccessoryPaymentApiResponse,
        AddAccessoryPaymentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessory-vouchers/${queryArg.id}/payments`,
          method: "POST",
          body: queryArg.accessoryPaymentCreate,
        }),
        invalidatesTags: ["AccessoryVoucher"],
      }),
      removeAccessoryPayment: build.mutation<
        RemoveAccessoryPaymentApiResponse,
        RemoveAccessoryPaymentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/accessory-vouchers/${queryArg.id}/payments/${queryArg.paymentId}`,
          method: "DELETE",
        }),
        invalidatesTags: ["AccessoryVoucher"],
      }),
      listLeaveApplications: build.query<
        ListLeaveApplicationsApiResponse,
        ListLeaveApplicationsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leave`,
          params: {
            dealershipId: queryArg.dealershipId,
            status: queryArg.status,
            mine: queryArg.mine,
            page: queryArg.page,
            pageSize: queryArg.pageSize,
          },
        }),
        providesTags: ["LeaveApplication"],
      }),
      applyForLeave: build.mutation<
        ApplyForLeaveApiResponse,
        ApplyForLeaveApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leave`,
          method: "POST",
          body: queryArg.leaveApplicationCreate,
        }),
        invalidatesTags: ["LeaveApplication"],
      }),
      getLeaveApplication: build.query<
        GetLeaveApplicationApiResponse,
        GetLeaveApplicationApiArg
      >({
        query: (queryArg) => ({ url: `/api/sales/leave/${queryArg.id}` }),
        providesTags: ["LeaveApplication"],
      }),
      decideLeaveApplication: build.mutation<
        DecideLeaveApplicationApiResponse,
        DecideLeaveApplicationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leave/${queryArg.id}/decision`,
          method: "POST",
          body: queryArg.leaveDecision,
        }),
        invalidatesTags: ["LeaveApplication"],
      }),
      getLeaveDocument: build.query<
        GetLeaveDocumentApiResponse,
        GetLeaveDocumentApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leave/${queryArg.id}/document`,
        }),
        providesTags: ["LeaveApplication"],
      }),
      listCommission: build.query<
        ListCommissionApiResponse,
        ListCommissionApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/commission`,
          params: {
            from: queryArg["from"],
            to: queryArg.to,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["Commission"],
      }),
      receiveCommissionMonth: build.mutation<
        ReceiveCommissionMonthApiResponse,
        ReceiveCommissionMonthApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/commission/receive-month`,
          method: "POST",
          body: queryArg.commissionReceiveMonthRequest,
        }),
        invalidatesTags: ["Commission"],
      }),
      setCommissionRate: build.mutation<
        SetCommissionRateApiResponse,
        SetCommissionRateApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/commission/rates`,
          method: "PUT",
          body: queryArg.commissionRateRequest,
        }),
        invalidatesTags: ["Commission"],
      }),
      receiveCommission: build.mutation<
        ReceiveCommissionApiResponse,
        ReceiveCommissionApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/commission/${queryArg.id}/receive`,
          method: "POST",
          body: queryArg.commissionReceiveRequest,
        }),
        invalidatesTags: ["Commission"],
      }),
      undoCommissionReceived: build.mutation<
        UndoCommissionReceivedApiResponse,
        UndoCommissionReceivedApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/commission/${queryArg.id}/undo`,
          method: "POST",
        }),
        invalidatesTags: ["Commission"],
      }),
      listEmiPlans: build.query<ListEmiPlansApiResponse, ListEmiPlansApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/emi/plans`,
          params: {
            dealershipId: queryArg.dealershipId,
            modelId: queryArg.modelId,
            activeOnly: queryArg.activeOnly,
          },
        }),
        providesTags: ["EMI"],
      }),
      createEmiPlan: build.mutation<
        CreateEmiPlanApiResponse,
        CreateEmiPlanApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/emi/plans`,
          method: "POST",
          body: queryArg.emiPlanCreate,
        }),
        invalidatesTags: ["EMI"],
      }),
      updateEmiPlan: build.mutation<
        UpdateEmiPlanApiResponse,
        UpdateEmiPlanApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/emi/plans/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.emiPlanUpdate,
        }),
        invalidatesTags: ["EMI"],
      }),
      listEmiOrders: build.query<ListEmiOrdersApiResponse, ListEmiOrdersApiArg>(
        {
          query: (queryArg) => ({
            url: `/api/sales/emi/orders`,
            params: {
              dealershipId: queryArg.dealershipId,
            },
          }),
          providesTags: ["EMI"],
        },
      ),
      listCancellations: build.query<
        ListCancellationsApiResponse,
        ListCancellationsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/cancellations`,
          params: {
            q: queryArg.q,
            status: queryArg.status,
            from: queryArg["from"],
            to: queryArg.to,
            dealershipId: queryArg.dealershipId,
            page: queryArg.page,
            pageSize: queryArg.pageSize,
          },
        }),
        providesTags: ["Cancellation"],
      }),
      listLeads: build.query<ListLeadsApiResponse, ListLeadsApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/leads`,
          params: {
            page: queryArg.page,
            pageSize: queryArg.pageSize,
            sort: queryArg.sort,
            q: queryArg.q,
            status: queryArg.status,
            ownerId: queryArg.ownerId,
            source: queryArg.source,
            group: queryArg.group,
            escalated: queryArg.escalated,
            testDriveDone: queryArg.testDriveDone,
            open: queryArg.open,
            convertedFrom: queryArg.convertedFrom,
            convertedTo: queryArg.convertedTo,
            createdBefore: queryArg.createdBefore,
            vehicleStage: queryArg.vehicleStage,
            temperature: queryArg.temperature,
            followUpDue: queryArg.followUpDue,
            createdOn: queryArg.createdOn,
            activityFrom: queryArg.activityFrom,
            activityTo: queryArg.activityTo,
            everything: queryArg.everything,
            lost: queryArg.lost,
            appointmentOn: queryArg.appointmentOn,
            upcomingAppointment: queryArg.upcomingAppointment,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["Lead"],
      }),
      createLead: build.mutation<CreateLeadApiResponse, CreateLeadApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/leads`,
          method: "POST",
          body: queryArg.leadCreate,
        }),
        invalidatesTags: ["Lead"],
      }),
      getLeadWorkflow: build.query<
        GetLeadWorkflowApiResponse,
        GetLeadWorkflowApiArg
      >({
        query: () => ({ url: `/api/sales/leads/workflow` }),
        providesTags: ["Lead"],
      }),
      getLead: build.query<GetLeadApiResponse, GetLeadApiArg>({
        query: (queryArg) => ({ url: `/api/sales/leads/${queryArg.id}` }),
        providesTags: ["Lead"],
      }),
      updateLead: build.mutation<UpdateLeadApiResponse, UpdateLeadApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.leadUpdate,
        }),
        invalidatesTags: ["Lead"],
      }),
      getLeadHistory: build.query<
        GetLeadHistoryApiResponse,
        GetLeadHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/history`,
        }),
        providesTags: ["Lead"],
      }),
      transitionLead: build.mutation<
        TransitionLeadApiResponse,
        TransitionLeadApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/leads/${queryArg.id}/transitions`,
          method: "POST",
          body: queryArg.body,
        }),
        invalidatesTags: ["Lead"],
      }),
      listSalesOrders: build.query<
        ListSalesOrdersApiResponse,
        ListSalesOrdersApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders`,
          params: {
            page: queryArg.page,
            pageSize: queryArg.pageSize,
            sort: queryArg.sort,
            q: queryArg.q,
            status: queryArg.status,
            orderType: queryArg.orderType,
            customerId: queryArg.customerId,
            salespersonId: queryArg.salespersonId,
            modelId: queryArg.modelId,
            leadId: queryArg.leadId,
            live: queryArg.live,
            awaitingApproval: queryArg.awaitingApproval,
            vehicleStage: queryArg.vehicleStage,
            hasVehicle: queryArg.hasVehicle,
            invoice: queryArg.invoice,
            clearanceStatus: queryArg.clearanceStatus,
            bookedFrom: queryArg.bookedFrom,
            bookedTo: queryArg.bookedTo,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["SalesOrder"],
      }),
      createSalesOrder: build.mutation<
        CreateSalesOrderApiResponse,
        CreateSalesOrderApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders`,
          method: "POST",
          body: queryArg.salesOrderCreate,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      getSalesOrderWorkflow: build.query<
        GetSalesOrderWorkflowApiResponse,
        GetSalesOrderWorkflowApiArg
      >({
        query: () => ({ url: `/api/sales/orders/workflow` }),
        providesTags: ["SalesOrder"],
      }),
      getSalesOrder: build.query<GetSalesOrderApiResponse, GetSalesOrderApiArg>(
        {
          query: (queryArg) => ({ url: `/api/sales/orders/${queryArg.id}` }),
          providesTags: ["SalesOrder"],
        },
      ),
      updateSalesOrder: build.mutation<
        UpdateSalesOrderApiResponse,
        UpdateSalesOrderApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.salesOrderUpdate,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      getSalesOrderHistory: build.query<
        GetSalesOrderHistoryApiResponse,
        GetSalesOrderHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/history`,
        }),
        providesTags: ["SalesOrder"],
      }),
      transitionSalesOrder: build.mutation<
        TransitionSalesOrderApiResponse,
        TransitionSalesOrderApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/orders/${queryArg.id}/transitions`,
          method: "POST",
          body: queryArg.body,
        }),
        invalidatesTags: ["SalesOrder"],
      }),
      listDeliveries: build.query<
        ListDeliveriesApiResponse,
        ListDeliveriesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/deliveries`,
          params: {
            page: queryArg.page,
            pageSize: queryArg.pageSize,
            sort: queryArg.sort,
            q: queryArg.q,
            status: queryArg.status,
            salesOrderId: queryArg.salesOrderId,
            due: queryArg.due,
            deliveredFrom: queryArg.deliveredFrom,
            deliveredTo: queryArg.deliveredTo,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["Delivery"],
      }),
      getDeliveryWorkflow: build.query<
        GetDeliveryWorkflowApiResponse,
        GetDeliveryWorkflowApiArg
      >({
        query: () => ({ url: `/api/sales/deliveries/workflow` }),
        providesTags: ["Delivery"],
      }),
      getDelivery: build.query<GetDeliveryApiResponse, GetDeliveryApiArg>({
        query: (queryArg) => ({ url: `/api/sales/deliveries/${queryArg.id}` }),
        providesTags: ["Delivery"],
      }),
      getDeliveryHistory: build.query<
        GetDeliveryHistoryApiResponse,
        GetDeliveryHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/deliveries/${queryArg.id}/history`,
        }),
        providesTags: ["Delivery"],
      }),
      transitionDelivery: build.mutation<
        TransitionDeliveryApiResponse,
        TransitionDeliveryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/deliveries/${queryArg.id}/transitions`,
          method: "POST",
          body: queryArg.body,
        }),
        invalidatesTags: ["Delivery"],
      }),
      getStockVehicle: build.query<
        GetStockVehicleApiResponse,
        GetStockVehicleApiArg
      >({
        query: (queryArg) => ({ url: `/api/sales/stock/${queryArg.id}` }),
        providesTags: ["StockVehicle"],
      }),
      updateStockVehicle: build.mutation<
        UpdateStockVehicleApiResponse,
        UpdateStockVehicleApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.stockVehicleUpdate,
        }),
        invalidatesTags: ["StockVehicle"],
      }),
      getStockVehicleHistory: build.query<
        GetStockVehicleHistoryApiResponse,
        GetStockVehicleHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/stock/${queryArg.id}/history`,
        }),
        providesTags: ["StockVehicle"],
      }),
      listQuotations: build.query<
        ListQuotationsApiResponse,
        ListQuotationsApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/quotations`,
          params: {
            page: queryArg.page,
            pageSize: queryArg.pageSize,
            sort: queryArg.sort,
            q: queryArg.q,
            leadId: queryArg.leadId,
            ownerId: queryArg.ownerId,
            createdFrom: queryArg.createdFrom,
            createdTo: queryArg.createdTo,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["Quotation"],
      }),
      getQuotation: build.query<GetQuotationApiResponse, GetQuotationApiArg>({
        query: (queryArg) => ({ url: `/api/sales/quotations/${queryArg.id}` }),
        providesTags: ["Quotation"],
      }),
      updateQuotation: build.mutation<
        UpdateQuotationApiResponse,
        UpdateQuotationApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/quotations/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.quotationUpdate,
        }),
        invalidatesTags: ["Quotation"],
      }),
      getQuotationHistory: build.query<
        GetQuotationHistoryApiResponse,
        GetQuotationHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/quotations/${queryArg.id}/history`,
        }),
        providesTags: ["Quotation"],
      }),
      listPpfForms: build.query<ListPpfFormsApiResponse, ListPpfFormsApiArg>({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms`,
          params: {
            page: queryArg.page,
            pageSize: queryArg.pageSize,
            sort: queryArg.sort,
            q: queryArg.q,
            leadId: queryArg.leadId,
            ownerId: queryArg.ownerId,
            createdFrom: queryArg.createdFrom,
            createdTo: queryArg.createdTo,
            executive: queryArg.executive,
            dealershipId: queryArg.dealershipId,
          },
        }),
        providesTags: ["PPF form"],
      }),
      getPpfForm: build.query<GetPpfFormApiResponse, GetPpfFormApiArg>({
        query: (queryArg) => ({ url: `/api/sales/ppf-forms/${queryArg.id}` }),
        providesTags: ["PPF form"],
      }),
      updatePpfForm: build.mutation<
        UpdatePpfFormApiResponse,
        UpdatePpfFormApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.ppfFormUpdate,
        }),
        invalidatesTags: ["PPF form"],
      }),
      deletePpfForm: build.mutation<
        DeletePpfFormApiResponse,
        DeletePpfFormApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["PPF form"],
      }),
      getPpfFormHistory: build.query<
        GetPpfFormHistoryApiResponse,
        GetPpfFormHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/ppf-forms/${queryArg.id}/history`,
        }),
        providesTags: ["PPF form"],
      }),
      listVariantCodes: build.query<
        ListVariantCodesApiResponse,
        ListVariantCodesApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/variants`,
          params: {
            page: queryArg.page,
            pageSize: queryArg.pageSize,
            sort: queryArg.sort,
            q: queryArg.q,
            dealershipId: queryArg.dealershipId,
            modelId: queryArg.modelId,
            isActive: queryArg.isActive,
          },
        }),
        providesTags: ["Variant code"],
      }),
      createVariantCode: build.mutation<
        CreateVariantCodeApiResponse,
        CreateVariantCodeApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/variants`,
          method: "POST",
          body: queryArg.vehicleVariantCreate,
        }),
        invalidatesTags: ["Variant code"],
      }),
      getVariantCode: build.query<
        GetVariantCodeApiResponse,
        GetVariantCodeApiArg
      >({
        query: (queryArg) => ({ url: `/api/sales/variants/${queryArg.id}` }),
        providesTags: ["Variant code"],
      }),
      updateVariantCode: build.mutation<
        UpdateVariantCodeApiResponse,
        UpdateVariantCodeApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/variants/${queryArg.id}`,
          method: "PATCH",
          body: queryArg.vehicleVariantUpdate,
        }),
        invalidatesTags: ["Variant code"],
      }),
      getVariantCodeHistory: build.query<
        GetVariantCodeHistoryApiResponse,
        GetVariantCodeHistoryApiArg
      >({
        query: (queryArg) => ({
          url: `/api/sales/variants/${queryArg.id}/history`,
        }),
        providesTags: ["Variant code"],
      }),
    }),
    overrideExisting: false,
  });
export { injectedRtkApi as enhancedApi };
export type ExportLeadsApiResponse = /** status 200 Success */ ExportRows;
export type ExportLeadsApiArg = {
  dealershipId?: number;
  from?: string;
  to?: string;
  status?: string;
  group?: "social" | "salespeople" | "all";
  temperature?: "hot" | "warm" | "cold";
};
export type GetLeadSummaryApiResponse = /** status 200 Success */ LeadSummary;
export type GetLeadSummaryApiArg = {
  activityFrom?: string;
  activityTo?: string;
  ownerId?: number;
  source?:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  escalated?: "true" | "false";
  group?: "social" | "salespeople";
};
export type EscalateDuplicateLeadApiResponse =
  /** status 200 Success */ EscalationResult;
export type EscalateDuplicateLeadApiArg = {
  escalateDuplicateRequest: EscalateDuplicateRequest;
};
export type ListLeadFollowUpsApiResponse =
  /** status 200 Success */ LeadFollowUp[];
export type ListLeadFollowUpsApiArg = {
  id: number;
};
export type RecordLeadFollowUpApiResponse = /** status 201 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  ownerId: number;
  ownerName?: string | null;
  customerId: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | null;
  email: string | null;
  source:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number | null;
  modelName?: string | null;
  variant: string | null;
  preferredColor: string | null;
  expectedCloseDate: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes: string | null;
  paymentInstrument:
    | (
        | "pay_order"
        | "bank_draft"
        | "cheque"
        | "online_transfer"
        | "cash"
        | null
      )
    | null;
  paymentInstrumentRef: string | null;
  paymentInstrumentBank: string | null;
  paymentAmount: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  vehiclePrice?: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  dealtById?: number | null;
  dealtByName?: string | null;
  dealtAt?: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  testDriveDone?: boolean;
  testDriveOn?: string | null;
  escalatedAt: string | null;
  escalatedById: number | null;
  escalatedByName?: string | null;
  escalationNote: string | null;
  appointmentAt?: string | null;
  appointmentNote?: string | null;
  appointmentSetById?: number | null;
  appointmentSetByName?: string | null;
  lostAt?: string | null;
  lostById?: number | null;
  lostByName?: string | null;
  lostReason?: string | null;
  campaignName?: string | null;
  adName?: string | null;
  city?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  customerAddress?: string | null;
  leadNo?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerOccupation?: string | null;
  referredBy?: string | null;
  previousPurchases?: number;
  convertedAt: string | null;
  convertedById: number | null;
  convertedByName?: string | null;
  status:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  salesOrderId: number | null;
  orderNo?: string | null;
  vehicleStage?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  createdById: number | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type RecordLeadFollowUpApiArg = {
  id: number;
  leadFollowUpCreate: LeadFollowUpCreate;
};
export type AddLeadVisitRemarksApiResponse =
  /** status 201 Success */ LeadFollowUp[];
export type AddLeadVisitRemarksApiArg = {
  id: number;
  visitRemarksRequest: VisitRemarksRequest;
};
export type CommentOnFollowUpApiResponse =
  /** status 201 Success */ LeadFollowUp[];
export type CommentOnFollowUpApiArg = {
  id: number;
  followUpId: number;
  followUpCommentRequest: FollowUpCommentRequest;
};
export type CorrectLeadDetailsApiResponse = /** status 200 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  ownerId: number;
  ownerName?: string | null;
  customerId: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | null;
  email: string | null;
  source:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number | null;
  modelName?: string | null;
  variant: string | null;
  preferredColor: string | null;
  expectedCloseDate: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes: string | null;
  paymentInstrument:
    | (
        | "pay_order"
        | "bank_draft"
        | "cheque"
        | "online_transfer"
        | "cash"
        | null
      )
    | null;
  paymentInstrumentRef: string | null;
  paymentInstrumentBank: string | null;
  paymentAmount: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  vehiclePrice?: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  dealtById?: number | null;
  dealtByName?: string | null;
  dealtAt?: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  testDriveDone?: boolean;
  testDriveOn?: string | null;
  escalatedAt: string | null;
  escalatedById: number | null;
  escalatedByName?: string | null;
  escalationNote: string | null;
  appointmentAt?: string | null;
  appointmentNote?: string | null;
  appointmentSetById?: number | null;
  appointmentSetByName?: string | null;
  lostAt?: string | null;
  lostById?: number | null;
  lostByName?: string | null;
  lostReason?: string | null;
  campaignName?: string | null;
  adName?: string | null;
  city?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  customerAddress?: string | null;
  leadNo?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerOccupation?: string | null;
  referredBy?: string | null;
  previousPurchases?: number;
  convertedAt: string | null;
  convertedById: number | null;
  convertedByName?: string | null;
  status:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  salesOrderId: number | null;
  orderNo?: string | null;
  vehicleStage?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  createdById: number | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type CorrectLeadDetailsApiArg = {
  id: number;
  leadDetailsRequest: LeadDetailsRequest;
};
export type CorrectLeadConversionApiResponse = /** status 200 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  ownerId: number;
  ownerName?: string | null;
  customerId: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | null;
  email: string | null;
  source:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number | null;
  modelName?: string | null;
  variant: string | null;
  preferredColor: string | null;
  expectedCloseDate: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes: string | null;
  paymentInstrument:
    | (
        | "pay_order"
        | "bank_draft"
        | "cheque"
        | "online_transfer"
        | "cash"
        | null
      )
    | null;
  paymentInstrumentRef: string | null;
  paymentInstrumentBank: string | null;
  paymentAmount: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  vehiclePrice?: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  dealtById?: number | null;
  dealtByName?: string | null;
  dealtAt?: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  testDriveDone?: boolean;
  testDriveOn?: string | null;
  escalatedAt: string | null;
  escalatedById: number | null;
  escalatedByName?: string | null;
  escalationNote: string | null;
  appointmentAt?: string | null;
  appointmentNote?: string | null;
  appointmentSetById?: number | null;
  appointmentSetByName?: string | null;
  lostAt?: string | null;
  lostById?: number | null;
  lostByName?: string | null;
  lostReason?: string | null;
  campaignName?: string | null;
  adName?: string | null;
  city?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  customerAddress?: string | null;
  leadNo?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerOccupation?: string | null;
  referredBy?: string | null;
  previousPurchases?: number;
  convertedAt: string | null;
  convertedById: number | null;
  convertedByName?: string | null;
  status:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  salesOrderId: number | null;
  orderNo?: string | null;
  vehicleStage?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  createdById: number | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type CorrectLeadConversionApiArg = {
  id: number;
  conversionCorrectionRequest: ConversionCorrectionRequest;
};
export type CreateLeadQuotationApiResponse = /** status 201 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  quotationNo: string;
  leadId: number | null;
  customerName?: string | null;
  customerMobile?: string | null;
  customerEmail?: string | null;
  ownerId: number;
  ownerName?: string | null;
  modelId: number;
  modelName?: string | null;
  variantCode: string | null;
  billTo: string | null;
  variant: string | null;
  color: string | null;
  interiorColor?: string | null;
  employeeName?: string | null;
  employeeNo?: string | null;
  referredBy?: string | null;
  taxPaidByCustomer?: boolean;
  taxStatus: "filer" | "non_filer";
  quantity: number;
  unitPrice: string;
  discount: string;
  freightInsurance: string | null;
  withholdingTax: string | null;
  nevLevy?: string | null;
  cvt?: string | null;
  specs?: string | null;
  withholdingTaxNonFiler: string | null;
  totalAmount: string;
  bookingAmount: string | null;
  validUntil: string;
  issuedOn?: string | null;
  deliveryDays: number | null;
  deliveryPeriod: string | null;
  paymentMode: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  createdById: number | null;
  createdByName?: string | null;
  updatedById: number | null;
  updatedByName?: string | null;
};
export type CreateLeadQuotationApiArg = {
  id: number;
  quotationCreate: QuotationCreate;
};
export type GetLeadOrderVehicleApiResponse =
  /** status 200 Success */ LeadOrderVehicle;
export type GetLeadOrderVehicleApiArg = {
  id: number;
};
export type CreateLeadPpfFormApiResponse = /** status 201 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  formNo: string;
  leadId: number | null;
  customerName?: string | null;
  customerMobile?: string | null;
  modelId?: number | null;
  modelName?: string | null;
  variant?: string | null;
  color?: string | null;
  ownerId: number;
  ownerName?: string | null;
  pboNo: string | null;
  chassisNo: string | null;
  engineNo: string | null;
  coverage: string;
  coverageDetails: string | null;
  protectionPackage: string | null;
  customerEmail: string | null;
  customerAddress: string | null;
  customerCnic?: string | null;
  salespersonName?: string | null;
  referredBy?: string | null;
  referredAsExecutive?: boolean;
  salesExecutiveName?: string | null;
  extraAmount: string;
  addOns: {
    name: string;
    amount: string;
  }[];
  commissionAmount?: string | null;
  commissionStatus?: ("pending" | "unpaid" | "paid" | null) | null;
  commissionEarnedOn?: string | null;
  receivedAmount?: string;
  balanceAmount?: string;
  handoverOn?: string | null;
  handoverNote?: string | null;
  filmBrand: string | null;
  finish: string;
  warrantyYears: number | null;
  amount: string;
  discount: string;
  totalAmount: string;
  advancePaid: string;
  startDate?: string | null;
  bayStatus?: ("booked" | "received" | "done" | null) | null;
  receivedOn?: string | null;
  finishedOn?: string | null;
  installationDate: string | null;
  notes: string | null;
  extraFields: {
    [key: string]: string;
  };
  createdAt: string;
  updatedAt: string;
  createdById: number | null;
  createdByName?: string | null;
  updatedById: number | null;
  updatedByName?: string | null;
};
export type CreateLeadPpfFormApiArg = {
  id: number;
  ppfFormCreate: PpfFormCreate;
};
export type SetLeadAppointmentApiResponse = /** status 200 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  ownerId: number;
  ownerName?: string | null;
  customerId: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | null;
  email: string | null;
  source:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number | null;
  modelName?: string | null;
  variant: string | null;
  preferredColor: string | null;
  expectedCloseDate: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes: string | null;
  paymentInstrument:
    | (
        | "pay_order"
        | "bank_draft"
        | "cheque"
        | "online_transfer"
        | "cash"
        | null
      )
    | null;
  paymentInstrumentRef: string | null;
  paymentInstrumentBank: string | null;
  paymentAmount: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  vehiclePrice?: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  dealtById?: number | null;
  dealtByName?: string | null;
  dealtAt?: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  testDriveDone?: boolean;
  testDriveOn?: string | null;
  escalatedAt: string | null;
  escalatedById: number | null;
  escalatedByName?: string | null;
  escalationNote: string | null;
  appointmentAt?: string | null;
  appointmentNote?: string | null;
  appointmentSetById?: number | null;
  appointmentSetByName?: string | null;
  lostAt?: string | null;
  lostById?: number | null;
  lostByName?: string | null;
  lostReason?: string | null;
  campaignName?: string | null;
  adName?: string | null;
  city?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  customerAddress?: string | null;
  leadNo?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerOccupation?: string | null;
  referredBy?: string | null;
  previousPurchases?: number;
  convertedAt: string | null;
  convertedById: number | null;
  convertedByName?: string | null;
  status:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  salesOrderId: number | null;
  orderNo?: string | null;
  vehicleStage?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  createdById: number | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type SetLeadAppointmentApiArg = {
  id: number;
  leadAppointmentRequest: LeadAppointmentRequest;
};
export type BulkReassignLeadsApiResponse =
  /** status 200 Success */ BulkReassignResult;
export type BulkReassignLeadsApiArg = {
  bulkReassignRequest: BulkReassignRequest;
};
export type ReassignLeadApiResponse = /** status 200 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  ownerId: number;
  ownerName?: string | null;
  customerId: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | null;
  email: string | null;
  source:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number | null;
  modelName?: string | null;
  variant: string | null;
  preferredColor: string | null;
  expectedCloseDate: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes: string | null;
  paymentInstrument:
    | (
        | "pay_order"
        | "bank_draft"
        | "cheque"
        | "online_transfer"
        | "cash"
        | null
      )
    | null;
  paymentInstrumentRef: string | null;
  paymentInstrumentBank: string | null;
  paymentAmount: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  vehiclePrice?: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  dealtById?: number | null;
  dealtByName?: string | null;
  dealtAt?: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  testDriveDone?: boolean;
  testDriveOn?: string | null;
  escalatedAt: string | null;
  escalatedById: number | null;
  escalatedByName?: string | null;
  escalationNote: string | null;
  appointmentAt?: string | null;
  appointmentNote?: string | null;
  appointmentSetById?: number | null;
  appointmentSetByName?: string | null;
  lostAt?: string | null;
  lostById?: number | null;
  lostByName?: string | null;
  lostReason?: string | null;
  campaignName?: string | null;
  adName?: string | null;
  city?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  customerAddress?: string | null;
  leadNo?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerOccupation?: string | null;
  referredBy?: string | null;
  previousPurchases?: number;
  convertedAt: string | null;
  convertedById: number | null;
  convertedByName?: string | null;
  status:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  salesOrderId: number | null;
  orderNo?: string | null;
  vehicleStage?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  createdById: number | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type ReassignLeadApiArg = {
  id: number;
  reassignLeadRequest: ReassignLeadRequest;
};
export type ConvertLeadApiResponse = /** status 200 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  ownerId: number;
  ownerName?: string | null;
  customerId: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | null;
  email: string | null;
  source:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number | null;
  modelName?: string | null;
  variant: string | null;
  preferredColor: string | null;
  expectedCloseDate: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes: string | null;
  paymentInstrument:
    | (
        | "pay_order"
        | "bank_draft"
        | "cheque"
        | "online_transfer"
        | "cash"
        | null
      )
    | null;
  paymentInstrumentRef: string | null;
  paymentInstrumentBank: string | null;
  paymentAmount: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  vehiclePrice?: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  dealtById?: number | null;
  dealtByName?: string | null;
  dealtAt?: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  testDriveDone?: boolean;
  testDriveOn?: string | null;
  escalatedAt: string | null;
  escalatedById: number | null;
  escalatedByName?: string | null;
  escalationNote: string | null;
  appointmentAt?: string | null;
  appointmentNote?: string | null;
  appointmentSetById?: number | null;
  appointmentSetByName?: string | null;
  lostAt?: string | null;
  lostById?: number | null;
  lostByName?: string | null;
  lostReason?: string | null;
  campaignName?: string | null;
  adName?: string | null;
  city?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  customerAddress?: string | null;
  leadNo?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerOccupation?: string | null;
  referredBy?: string | null;
  previousPurchases?: number;
  convertedAt: string | null;
  convertedById: number | null;
  convertedByName?: string | null;
  status:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  salesOrderId: number | null;
  orderNo?: string | null;
  vehicleStage?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  createdById: number | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type ConvertLeadApiArg = {
  id: number;
  convertLeadRequest: ConvertLeadRequest;
};
export type RaiseSalesOrderApiResponse = /** status 201 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type RaiseSalesOrderApiArg = {
  id: number;
  raiseOrderRequest: RaiseOrderRequest;
};
export type CreateStandaloneQuotationApiResponse = /** status 201 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  quotationNo: string;
  leadId: number | null;
  customerName?: string | null;
  customerMobile?: string | null;
  customerEmail?: string | null;
  ownerId: number;
  ownerName?: string | null;
  modelId: number;
  modelName?: string | null;
  variantCode: string | null;
  billTo: string | null;
  variant: string | null;
  color: string | null;
  interiorColor?: string | null;
  employeeName?: string | null;
  employeeNo?: string | null;
  referredBy?: string | null;
  taxPaidByCustomer?: boolean;
  taxStatus: "filer" | "non_filer";
  quantity: number;
  unitPrice: string;
  discount: string;
  freightInsurance: string | null;
  withholdingTax: string | null;
  nevLevy?: string | null;
  cvt?: string | null;
  specs?: string | null;
  withholdingTaxNonFiler: string | null;
  totalAmount: string;
  bookingAmount: string | null;
  validUntil: string;
  issuedOn?: string | null;
  deliveryDays: number | null;
  deliveryPeriod: string | null;
  paymentMode: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  createdById: number | null;
  createdByName?: string | null;
  updatedById: number | null;
  updatedByName?: string | null;
};
export type CreateStandaloneQuotationApiArg = {
  standaloneQuotationCreate: StandaloneQuotationCreate;
};
export type GetQuotationDocumentApiResponse =
  /** status 200 Success */ QuotationDocument;
export type GetQuotationDocumentApiArg = {
  id: number;
};
export type ListReferrersApiResponse = /** status 200 Success */ {
  names: string[];
};
export type ListReferrersApiArg = void;
export type ListPpfCommissionApiResponse =
  /** status 200 Success */ PpfCommission;
export type ListPpfCommissionApiArg = {
  month?: string;
};
export type PayPpfCommissionApiResponse =
  /** status 200 Success */ PpfCommissionPayResult;
export type PayPpfCommissionApiArg = {
  ppfCommissionPayRequest: PpfCommissionPayRequest;
};
export type ReversePpfCommissionApiResponse = /** status 200 Success */ {
  id: number;
};
export type ReversePpfCommissionApiArg = {
  id: number;
  ppfCommissionReverseRequest: PpfCommissionReverseRequest;
};
export type GetPpfCommissionHistoryApiResponse =
  /** status 200 Success */ PpfCommissionHistory;
export type GetPpfCommissionHistoryApiArg = {
  id: number;
};
export type GetPpfPaymentsApiResponse = /** status 200 Success */ PpfPayments;
export type GetPpfPaymentsApiArg = {
  id: number;
};
export type AddPpfPaymentApiResponse = /** status 200 Success */ PpfPayments;
export type AddPpfPaymentApiArg = {
  id: number;
  ppfPaymentCreate: PpfPaymentCreate;
};
export type RemovePpfPaymentApiResponse = /** status 200 Success */ PpfPayments;
export type RemovePpfPaymentApiArg = {
  id: number;
  paymentId: number;
};
export type CreateStandalonePpfFormApiResponse = /** status 201 Success */ {
  id: number;
  dealershipId: number;
  branchId: number | null;
  formNo: string;
  leadId: number | null;
  customerName?: string | null;
  customerMobile?: string | null;
  modelId?: number | null;
  modelName?: string | null;
  variant?: string | null;
  color?: string | null;
  ownerId: number;
  ownerName?: string | null;
  pboNo: string | null;
  chassisNo: string | null;
  engineNo: string | null;
  coverage: string;
  coverageDetails: string | null;
  protectionPackage: string | null;
  customerEmail: string | null;
  customerAddress: string | null;
  customerCnic?: string | null;
  salespersonName?: string | null;
  referredBy?: string | null;
  referredAsExecutive?: boolean;
  salesExecutiveName?: string | null;
  extraAmount: string;
  addOns: {
    name: string;
    amount: string;
  }[];
  commissionAmount?: string | null;
  commissionStatus?: ("pending" | "unpaid" | "paid" | null) | null;
  commissionEarnedOn?: string | null;
  receivedAmount?: string;
  balanceAmount?: string;
  handoverOn?: string | null;
  handoverNote?: string | null;
  filmBrand: string | null;
  finish: string;
  warrantyYears: number | null;
  amount: string;
  discount: string;
  totalAmount: string;
  advancePaid: string;
  startDate?: string | null;
  bayStatus?: ("booked" | "received" | "done" | null) | null;
  receivedOn?: string | null;
  finishedOn?: string | null;
  installationDate: string | null;
  notes: string | null;
  extraFields: {
    [key: string]: string;
  };
  createdAt: string;
  updatedAt: string;
  createdById: number | null;
  createdByName?: string | null;
  updatedById: number | null;
  updatedByName?: string | null;
};
export type CreateStandalonePpfFormApiArg = {
  standalonePpfCreate: StandalonePpfCreate;
};
export type GetPpfDocumentApiResponse = /** status 200 Success */ PpfDocument;
export type GetPpfDocumentApiArg = {
  id: number;
};
export type GetPpfCarApiResponse = /** status 200 Success */ PpfCar;
export type GetPpfCarApiArg = {
  id: number;
};
export type GetPpfPhotoApiResponse = /** status 200 Success */ PpfPhotoData;
export type GetPpfPhotoApiArg = {
  id: number;
  photoId: number;
};
export type RemovePpfPhotoApiResponse = /** status 200 Success */ {
  ok: true;
};
export type RemovePpfPhotoApiArg = {
  id: number;
  photoId: number;
};
export type AddPpfPhotoApiResponse = /** status 201 Success */ {
  ok: true;
};
export type AddPpfPhotoApiArg = {
  id: number;
  ppfPhotoRequest: PpfPhotoRequest;
};
export type MarkPpfHandoverReceivedApiResponse = /** status 200 Success */ {
  ok: true;
};
export type MarkPpfHandoverReceivedApiArg = {
  id: number;
};
export type MarkPpfBayReceivedApiResponse = /** status 200 Success */ {
  ok: true;
};
export type MarkPpfBayReceivedApiArg = {
  id: number;
  ppfReceive: PpfReceive;
};
export type MarkPpfBayDoneApiResponse = /** status 200 Success */ {
  ok: true;
};
export type MarkPpfBayDoneApiArg = {
  id: number;
  ppfDone: PpfDone;
};
export type UndoPpfBayDoneApiResponse = /** status 200 Success */ {
  ok: true;
};
export type UndoPpfBayDoneApiArg = {
  id: number;
};
export type ClosePpfRoApiResponse = /** status 200 Success */ {
  ok: true;
};
export type ClosePpfRoApiArg = {
  id: number;
  ppfRoClose: PpfRoClose;
};
export type ReopenPpfRoApiResponse = /** status 200 Success */ {
  ok: true;
};
export type ReopenPpfRoApiArg = {
  id: number;
};
export type UndoPpfDeliveryApiResponse = /** status 200 Success */ {
  ok: true;
};
export type UndoPpfDeliveryApiArg = {
  id: number;
};
export type UndoPpfBayReceivedApiResponse = /** status 200 Success */ {
  ok: true;
};
export type UndoPpfBayReceivedApiArg = {
  id: number;
};
export type ListPpfSlotsApiResponse = /** status 200 Success */ PpfSlots;
export type ListPpfSlotsApiArg = {
  dealershipId: number;
  from?: string;
  days?: number;
  back?: number | null;
};
export type BookPpfSlotApiResponse = /** status 201 Success */ PpfSlotBooked;
export type BookPpfSlotApiArg = {
  ppfSlotBook: PpfSlotBook;
};
export type OpenPpfDayApiResponse = /** status 201 Success */ {
  ok: true;
};
export type OpenPpfDayApiArg = {
  ppfSlotOpen: PpfSlotOpen;
};
export type ListPpfDeliveriesApiResponse =
  /** status 200 Success */ PpfDeliveries;
export type ListPpfDeliveriesApiArg = void;
export type DeliverPpfCarApiResponse = /** status 201 Success */ {
  id: number;
};
export type DeliverPpfCarApiArg = {
  ppfDeliverRequest: PpfDeliverRequest;
};
export type MarkPpfMaintenanceApiResponse = /** status 200 Success */ {
  ok: true;
};
export type MarkPpfMaintenanceApiArg = {
  id: number;
  ppfMaintenanceRequest: PpfMaintenanceRequest;
};
export type UpdatePpfSlotApiResponse = /** status 200 Success */ {
  ok: true;
};
export type UpdatePpfSlotApiArg = {
  id: number;
  ppfSlotUpdate: PpfSlotUpdate;
};
export type CancelPpfSlotApiResponse = /** status 200 Success */ {
  ok: true;
};
export type CancelPpfSlotApiArg = {
  id: number;
};
export type ReceivePpfSlotApiResponse = /** status 200 Success */ {
  ok: true;
};
export type ReceivePpfSlotApiArg = {
  id: number;
  ppfReceive: PpfReceive;
};
export type UnreceivePpfSlotApiResponse = /** status 200 Success */ {
  ok: true;
};
export type UnreceivePpfSlotApiArg = {
  id: number;
};
export type FinishPpfSlotApiResponse = /** status 200 Success */ {
  ok: true;
};
export type FinishPpfSlotApiArg = {
  id: number;
  ppfDone: PpfDone;
};
export type ListDeliveryDocumentsApiResponse =
  /** status 200 Success */ DeliveryDocuments;
export type ListDeliveryDocumentsApiArg = {
  orderId?: number;
  kind?:
    "acceptance" | "note" | "undertakings" | "gatepass" | "ssi" | "nvd" | "all";
  q?: string;
};
export type SaveDeliveryDocumentApiResponse =
  /** status 201 Success */ DeliveryDocument;
export type SaveDeliveryDocumentApiArg = {
  deliveryDocumentRequest: DeliveryDocumentRequest;
};
export type GetDeliveryDocumentApiResponse =
  /** status 200 Success */ DeliveryDocument;
export type GetDeliveryDocumentApiArg = {
  id: number;
};
export type UpdateDeliveryDocumentApiResponse =
  /** status 200 Success */ DeliveryDocument;
export type UpdateDeliveryDocumentApiArg = {
  id: number;
  deliveryDocumentRequest: DeliveryDocumentRequest;
};
export type RemoveDeliveryDocumentApiResponse = /** status 200 Success */ {
  ok: true;
};
export type RemoveDeliveryDocumentApiArg = {
  id: number;
};
export type GetDocumentTemplateApiResponse =
  /** status 200 Success */ DocumentTemplate;
export type GetDocumentTemplateApiArg = {
  kind: "quotation" | "ppf" | "leave";
  dealershipId: number;
};
export type SaveDocumentTemplateApiResponse =
  /** status 200 Success */ DocumentTemplate;
export type SaveDocumentTemplateApiArg = {
  kind: "quotation" | "ppf" | "leave";
  documentTemplateUpdate: DocumentTemplateUpdate;
};
export type ImportVariantCodesApiResponse =
  /** status 200 Success */ VariantImportResult;
export type ImportVariantCodesApiArg = {
  variantImport: VariantImport;
};
export type GetSalesDashboardApiResponse =
  /** status 200 Success */ SalesDashboard;
export type GetSalesDashboardApiArg = {
  days?: number;
  from?: string;
  to?: string;
  ownerId?: number;
};
export type GetSalesActionItemsApiResponse =
  /** status 200 Success */ ActionItem[];
export type GetSalesActionItemsApiArg = void;
export type GetSalesTodayApiResponse = /** status 200 Success */ SalesToday;
export type GetSalesTodayApiArg = {
  dealershipId?: number;
};
export type ListSalesTeamMembersApiResponse =
  /** status 200 Success */ SalesTeamMember[];
export type ListSalesTeamMembersApiArg = {
  dealershipId: number;
};
export type ListDocumentOwnersApiResponse =
  /** status 200 Success */ DocumentOwner[];
export type ListDocumentOwnersApiArg = {
  kind: "ppf" | "quotation";
  dealershipId?: number;
};
export type ListPpfExecutivesApiResponse = /** status 200 Success */ string[];
export type ListPpfExecutivesApiArg = {
  dealershipId?: number;
};
export type GetSalesTeamReportApiResponse =
  /** status 200 Success */ SalesTeamReport;
export type GetSalesTeamReportApiArg = {
  dealershipId: number;
  from?: string;
  to?: string;
};
export type GetSalesTrackRecordApiResponse =
  /** status 200 Success */ TrackRecord;
export type GetSalesTrackRecordApiArg = {
  dealershipId: number;
  year: number;
  month?: number;
  from?: string;
  to?: string;
  userId?: number;
  group?: "salespeople" | "cros";
  details?: "true" | "false";
};
export type GetLeadsToHandOverApiResponse =
  /** status 200 Success */ LeadsToHandOver;
export type GetLeadsToHandOverApiArg = {
  dealershipId: number;
  userId: number;
};
export type HandOverLeadsApiResponse = /** status 200 Success */ HandOverResult;
export type HandOverLeadsApiArg = {
  handOverLeadsRequest: HandOverLeadsRequest;
};
export type GetOrderSummaryApiResponse = /** status 200 Success */ OrderSummary;
export type GetOrderSummaryApiArg = {
  bookedFrom?: string;
  bookedTo?: string;
  dealershipId?: number;
};
export type ExportSalesOrdersApiResponse = /** status 200 Success */ ExportRows;
export type ExportSalesOrdersApiArg = {
  dealershipId?: number;
  from?: string;
  to?: string;
  status?: string;
  group?: "social" | "salespeople" | "all";
  temperature?: "hot" | "warm" | "cold";
};
export type OrderIntakeApiResponse = /** status 200 Success */ OrderIntake;
export type OrderIntakeApiArg = {
  dealershipId: number;
  from: string;
  to: string;
};
export type ListOrderPaymentsApiResponse =
  /** status 200 Success */ OrderPayments;
export type ListOrderPaymentsApiArg = {
  id: number;
};
export type AddOrderPaymentApiResponse =
  /** status 201 Success */ OrderPayments;
export type AddOrderPaymentApiArg = {
  id: number;
  orderPaymentCreate: OrderPaymentCreate;
};
export type ClearOrderBalanceApiResponse =
  /** status 200 Success */ OrderPayments;
export type ClearOrderBalanceApiArg = {
  id: number;
};
export type GetOrderEmiApiResponse = /** status 200 Success */ OrderEmi;
export type GetOrderEmiApiArg = {
  id: number;
};
export type SetOrderEmiApiResponse = /** status 200 Success */ OrderEmi;
export type SetOrderEmiApiArg = {
  id: number;
  setOrderEmiRequest: SetOrderEmiRequest;
};
export type RecordEmiPayOrderApiResponse = /** status 200 Success */ OrderEmi;
export type RecordEmiPayOrderApiArg = {
  id: number;
  emiPayOrderRequest: EmiPayOrderRequest;
};
export type ClearEmiPayOrderApiResponse = /** status 200 Success */ OrderEmi;
export type ClearEmiPayOrderApiArg = {
  id: number;
  kind: "tpl_insurance" | "tpl_guarantee";
};
export type SetEmiScheduleApiResponse = /** status 200 Success */ OrderEmi;
export type SetEmiScheduleApiArg = {
  id: number;
  emiScheduleRequest: EmiScheduleRequest;
};
export type UpdateEmiInstallmentsApiResponse =
  /** status 200 Success */ OrderEmi;
export type UpdateEmiInstallmentsApiArg = {
  id: number;
  emiInstallmentsRequest: EmiInstallmentsRequest;
};
export type SetEmiChequeStatusApiResponse = /** status 200 Success */ OrderEmi;
export type SetEmiChequeStatusApiArg = {
  id: number;
  installmentId: number;
  emiChequeStatusRequest: EmiChequeStatusRequest;
};
export type CancelOrderApiResponse = /** status 201 Success */ Cancellation;
export type CancelOrderApiArg = {
  id: number;
  cancelOrderRequest: CancelOrderRequest;
};
export type GetOrderCancellationApiResponse =
  /** status 200 Success */ Cancellation & (any | null);
export type GetOrderCancellationApiArg = {
  id: number;
};
export type MarkRefundChequeReceivedApiResponse =
  /** status 200 Success */ Cancellation;
export type MarkRefundChequeReceivedApiArg = {
  id: number;
  chequeReceivedRequest: ChequeReceivedRequest;
};
export type MarkRefundChequeGivenApiResponse =
  /** status 200 Success */ Cancellation;
export type MarkRefundChequeGivenApiArg = {
  id: number;
  chequeGivenRequest: ChequeGivenRequest;
};
export type UpdateOrderPaymentApiResponse =
  /** status 200 Success */ OrderPayments;
export type UpdateOrderPaymentApiArg = {
  id: number;
  paymentId: number;
  orderPaymentUpdate: OrderPaymentUpdate;
};
export type RemoveOrderPaymentApiResponse =
  /** status 200 Success */ OrderPayments;
export type RemoveOrderPaymentApiArg = {
  id: number;
  paymentId: number;
};
export type GetOrderPdiApiResponse = /** status 200 Success */ Pdi;
export type GetOrderPdiApiArg = {
  id: number;
};
export type RecordOrderPdiApiResponse = /** status 200 Success */ Pdi;
export type RecordOrderPdiApiArg = {
  id: number;
  pdiRequest: PdiRequest;
};
export type GetAcceptanceNoteApiResponse =
  /** status 200 Success */ AcceptanceNote;
export type GetAcceptanceNoteApiArg = {
  id: number;
};
export type RecordVehicleInvoiceApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type RecordVehicleInvoiceApiArg = {
  id: number;
  vehicleInvoiceRequest: VehicleInvoiceRequest;
};
export type ClearVehicleInvoiceApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type ClearVehicleInvoiceApiArg = {
  id: number;
};
export type SetInvoiceDeliveredApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type SetInvoiceDeliveredApiArg = {
  id: number;
  invoiceDeliveredRequest: InvoiceDeliveredRequest;
};
export type CommentOnPdiApiResponse = /** status 201 Success */ Pdi;
export type CommentOnPdiApiArg = {
  id: number;
  pdiCommentRequest: PdiCommentRequest;
};
export type RequestDeliveryClearanceApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type RequestDeliveryClearanceApiArg = {
  id: number;
  clearanceRequest: ClearanceRequest;
};
export type DecideDeliveryClearanceApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type DecideDeliveryClearanceApiArg = {
  id: number;
  clearanceDecision: ClearanceDecision;
};
export type SetOrderVehicleApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type SetOrderVehicleApiArg = {
  id: number;
  orderVehicleRequest: OrderVehicleRequest;
};
export type ListAllocatableVehiclesApiResponse =
  /** status 200 Success */ AllocatableVehicle[];
export type ListAllocatableVehiclesApiArg = {
  id: number;
};
export type AllocateVehicleApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type AllocateVehicleApiArg = {
  id: number;
  allocationRequest: AllocationRequest;
};
export type ReleaseVehicleApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type ReleaseVehicleApiArg = {
  id: number;
};
export type AdvanceVehicleStatusApiResponse = /** status 200 Success */ {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type AdvanceVehicleStatusApiArg = {
  id: number;
  advanceVehicleStatusRequest: AdvanceVehicleStatusRequest;
};
export type ListOrderDeliveriesApiResponse = /** status 200 Success */ {
  id: number;
  deliveryNo: string;
  dealershipId: number;
  branchId: number | null;
  salesOrderId: number;
  orderNo?: string;
  vehicleId: number;
  vehicleLabel?: string;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  scheduledDate: string;
  deliveredByName?: string | null;
  deliveredByRole?: string | null;
  deliveredOn: string | null;
  deliveredAt: string | null;
  odometerKm: number | null;
  documentsHandedOver: (
    | "invoice"
    | "registration_book"
    | "warranty_card"
    | "owners_manual"
    | "insurance_cover_note"
  )[];
  accessoriesHandedOver: string[];
  checklist: ("pdi_done" | "documents_ready" | "accessories_fitted")[];
  customerAcknowledged: boolean;
  customerAcknowledgedAt: string | null;
  notes: string | null;
  status: "scheduled" | "delivered" | "cancelled";
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
}[];
export type ListOrderDeliveriesApiArg = {
  id: number;
};
export type DeliverOrderApiResponse = /** status 200 Success */ {
  id: number;
  deliveryNo: string;
  dealershipId: number;
  branchId: number | null;
  salesOrderId: number;
  orderNo?: string;
  vehicleId: number;
  vehicleLabel?: string;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  scheduledDate: string;
  deliveredByName?: string | null;
  deliveredByRole?: string | null;
  deliveredOn: string | null;
  deliveredAt: string | null;
  odometerKm: number | null;
  documentsHandedOver: (
    | "invoice"
    | "registration_book"
    | "warranty_card"
    | "owners_manual"
    | "insurance_cover_note"
  )[];
  accessoriesHandedOver: string[];
  checklist: ("pdi_done" | "documents_ready" | "accessories_fitted")[];
  customerAcknowledged: boolean;
  customerAcknowledgedAt: string | null;
  notes: string | null;
  status: "scheduled" | "delivered" | "cancelled";
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type DeliverOrderApiArg = {
  id: number;
  completeDeliveryRequest: CompleteDeliveryRequest;
};
export type ExportStockSheetApiResponse = /** status 200 Success */ ExportRows;
export type ExportStockSheetApiArg = {
  dealershipId?: number;
};
export type ListVehicleSwapsApiResponse =
  /** status 200 Success */ VehicleSwaps;
export type ListVehicleSwapsApiArg = void;
export type SwapStockVehicleApiResponse =
  /** status 200 Success */ VehicleSwapResult;
export type SwapStockVehicleApiArg = {
  id: number;
  vehicleSwapRequest: VehicleSwapRequest;
};
export type ReceiveStockVehicleApiResponse =
  /** status 201 Success */ StockVehicle;
export type ReceiveStockVehicleApiArg = {
  stockVehicleCreate: StockVehicleCreate;
};
export type ListStockVehiclesApiResponse =
  /** status 200 Success */ StockVehiclePage;
export type ListStockVehiclesApiArg = {
  page?: number;
  pageSize?: number;
  sort?: string;
  q?: string;
  status?:
    | "available"
    | "reserved"
    | "booked"
    | "in_transit"
    | "received"
    | "ready_for_delivery"
    | "delivered"
    | "transferred"
    | "hold";
  modelId?: number;
  dealershipId?: number;
  incoming?: "true" | "false";
  arrived?: "true" | "false";
  pdiOpen?: "true" | "false";
  allocated?: "true" | "false";
};
export type RecordStockVehiclePdiApiResponse =
  /** status 200 Success */ StockVehicle;
export type RecordStockVehiclePdiApiArg = {
  id: number;
  pdiRequest: PdiRequest;
};
export type ReceiveIncomingVehicleApiResponse =
  /** status 200 Success */ StockVehicle;
export type ReceiveIncomingVehicleApiArg = {
  id: number;
  pdiRequest: PdiRequest;
};
export type GetDeliveryNoteApiResponse = /** status 200 Success */ DeliveryNote;
export type GetDeliveryNoteApiArg = {
  id: number;
};
export type CompleteDeliveryApiResponse = /** status 200 Success */ {
  id: number;
  deliveryNo: string;
  dealershipId: number;
  branchId: number | null;
  salesOrderId: number;
  orderNo?: string;
  vehicleId: number;
  vehicleLabel?: string;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  scheduledDate: string;
  deliveredByName?: string | null;
  deliveredByRole?: string | null;
  deliveredOn: string | null;
  deliveredAt: string | null;
  odometerKm: number | null;
  documentsHandedOver: (
    | "invoice"
    | "registration_book"
    | "warranty_card"
    | "owners_manual"
    | "insurance_cover_note"
  )[];
  accessoriesHandedOver: string[];
  checklist: ("pdi_done" | "documents_ready" | "accessories_fitted")[];
  customerAcknowledged: boolean;
  customerAcknowledgedAt: string | null;
  notes: string | null;
  status: "scheduled" | "delivered" | "cancelled";
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type CompleteDeliveryApiArg = {
  id: number;
  completeDeliveryRequest: CompleteDeliveryRequest;
};
export type GetDeliveryPipelineApiResponse =
  /** status 200 Success */ DeliveryPipeline;
export type GetDeliveryPipelineApiArg = {
  stage?: "waiting" | "in_transit" | "received" | "delivered";
  dealershipId?: number;
  q?: string;
  overdue?: "true" | "false";
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
};
export type GetDeliveryReportApiResponse =
  /** status 200 Success */ DeliveryReport;
export type GetDeliveryReportApiArg = {
  dealershipId?: number;
  from?: string;
  to?: string;
};
export type ListAccessoriesApiResponse = /** status 200 Success */ Accessories;
export type ListAccessoriesApiArg = {
  dealershipId: number;
};
export type CreateAccessoryApiResponse = /** status 201 Success */ Accessory;
export type CreateAccessoryApiArg = {
  accessoryCreate: AccessoryCreate;
};
export type UpdateAccessoryApiResponse = /** status 200 Success */ Accessory;
export type UpdateAccessoryApiArg = {
  id: number;
  accessoryUpdate: AccessoryUpdate;
};
export type ListAccessoryStockApiResponse =
  /** status 200 Success */ AccessoryStockEntries;
export type ListAccessoryStockApiArg = {
  id: number;
};
export type AddAccessoryStockApiResponse =
  /** status 201 Success */ AccessoryStockResult;
export type AddAccessoryStockApiArg = {
  id: number;
  accessoryStockCreate: AccessoryStockCreate;
};
export type LookupCustomersApiResponse =
  /** status 200 Success */ CustomerLookup;
export type LookupCustomersApiArg = {
  dealershipId: number;
  q: string;
};
export type ListAccessoryVouchersApiResponse =
  /** status 200 Success */ AccessoryVouchers;
export type ListAccessoryVouchersApiArg = {
  dealershipId: number;
  kind?: "estimate" | "voucher";
  q?: string;
  from?: string;
  to?: string;
};
export type CreateAccessoryVoucherApiResponse =
  /** status 201 Success */ AccessoryVoucher;
export type CreateAccessoryVoucherApiArg = {
  accessoryVoucherCreate: AccessoryVoucherCreate;
};
export type GetAccessoryVoucherApiResponse =
  /** status 200 Success */ AccessoryVoucher;
export type GetAccessoryVoucherApiArg = {
  id: number;
};
export type UpdateAccessoryVoucherApiResponse =
  /** status 200 Success */ AccessoryVoucher;
export type UpdateAccessoryVoucherApiArg = {
  id: number;
  accessoryVoucherUpdate: AccessoryVoucherUpdate;
};
export type ConvertAccessoryEstimateApiResponse =
  /** status 200 Success */ AccessoryVoucher;
export type ConvertAccessoryEstimateApiArg = {
  id: number;
  accessoryConvert: AccessoryConvert;
};
export type AddAccessoryPaymentApiResponse =
  /** status 201 Success */ AccessoryVoucher;
export type AddAccessoryPaymentApiArg = {
  id: number;
  accessoryPaymentCreate: AccessoryPaymentCreate;
};
export type RemoveAccessoryPaymentApiResponse =
  /** status 200 Success */ AccessoryVoucher;
export type RemoveAccessoryPaymentApiArg = {
  id: number;
  paymentId: number;
};
export type ListLeaveApplicationsApiResponse =
  /** status 200 Success */ LeaveApplicationPage;
export type ListLeaveApplicationsApiArg = {
  dealershipId?: number;
  status?: "submitted" | "approved" | "rejected";
  mine?: "true" | "false";
  page?: number;
  pageSize?: number;
};
export type ApplyForLeaveApiResponse =
  /** status 201 Success */ LeaveApplication;
export type ApplyForLeaveApiArg = {
  leaveApplicationCreate: LeaveApplicationCreate;
};
export type GetLeaveApplicationApiResponse =
  /** status 200 Success */ LeaveApplication;
export type GetLeaveApplicationApiArg = {
  id: number;
};
export type DecideLeaveApplicationApiResponse =
  /** status 200 Success */ LeaveApplication;
export type DecideLeaveApplicationApiArg = {
  id: number;
  leaveDecision: LeaveDecision;
};
export type GetLeaveDocumentApiResponse =
  /** status 200 Success */ LeaveDocument;
export type GetLeaveDocumentApiArg = {
  id: number;
};
export type ListCommissionApiResponse =
  /** status 200 Success */ CommissionList;
export type ListCommissionApiArg = {
  from?: string;
  to?: string;
  dealershipId?: number;
};
export type ReceiveCommissionMonthApiResponse =
  /** status 200 Success */ CommissionReceiveMonthResult;
export type ReceiveCommissionMonthApiArg = {
  commissionReceiveMonthRequest: CommissionReceiveMonthRequest;
};
export type SetCommissionRateApiResponse =
  /** status 200 Success */ CommissionList;
export type SetCommissionRateApiArg = {
  commissionRateRequest: CommissionRateRequest;
};
export type ReceiveCommissionApiResponse = /** status 200 Success */ {
  id: number;
};
export type ReceiveCommissionApiArg = {
  id: number;
  commissionReceiveRequest: CommissionReceiveRequest;
};
export type UndoCommissionReceivedApiResponse = /** status 200 Success */ {
  id: number;
};
export type UndoCommissionReceivedApiArg = {
  id: number;
};
export type ListEmiPlansApiResponse = /** status 200 Success */ EmiPlans;
export type ListEmiPlansApiArg = {
  dealershipId: number;
  modelId?: number;
  activeOnly?: "true" | "false";
};
export type CreateEmiPlanApiResponse = /** status 201 Success */ EmiPlan;
export type CreateEmiPlanApiArg = {
  emiPlanCreate: EmiPlanCreate;
};
export type UpdateEmiPlanApiResponse = /** status 200 Success */ EmiPlan;
export type UpdateEmiPlanApiArg = {
  id: number;
  emiPlanUpdate: EmiPlanUpdate;
};
export type ListEmiOrdersApiResponse = /** status 200 Success */ EmiOrders;
export type ListEmiOrdersApiArg = {
  dealershipId: number;
};
export type ListCancellationsApiResponse =
  /** status 200 Success */ CancellationList;
export type ListCancellationsApiArg = {
  q?: string;
  status?: "none" | "pending" | "cheque_received" | "given";
  from?: string;
  to?: string;
  dealershipId?: number;
  page?: number;
  pageSize?: number;
};
export type ListLeadsApiResponse = /** status 200 Success */ LeadPage;
export type ListLeadsApiArg = {
  page?: number;
  pageSize?: number;
  sort?: string;
  q?: string;
  status?:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  ownerId?: number;
  source?: string;
  group?: "social" | "salespeople" | "all";
  escalated?: "true" | "false";
  testDriveDone?: "true" | "false";
  open?: "true" | "false";
  convertedFrom?: string;
  convertedTo?: string;
  createdBefore?: string;
  vehicleStage?:
    | "available"
    | "reserved"
    | "booked"
    | "in_transit"
    | "received"
    | "ready_for_delivery"
    | "delivered"
    | "transferred"
    | "hold";
  temperature?: "hot" | "warm" | "cold";
  followUpDue?: "true" | "false";
  createdOn?: string;
  activityFrom?: string;
  activityTo?: string;
  everything?: "true" | "false";
  lost?: "true" | "false";
  appointmentOn?: string;
  upcomingAppointment?: "true" | "false";
  dealershipId?: number;
};
export type CreateLeadApiResponse = /** status 201 Success */ Lead;
export type CreateLeadApiArg = {
  leadCreate: LeadCreate;
};
export type GetLeadWorkflowApiResponse =
  /** status 200 Success */ WorkflowDefinition;
export type GetLeadWorkflowApiArg = void;
export type GetLeadApiResponse = /** status 200 Success */ Lead;
export type GetLeadApiArg = {
  id: number;
};
export type UpdateLeadApiResponse = /** status 200 Success */ Lead;
export type UpdateLeadApiArg = {
  id: number;
  leadUpdate: LeadUpdate;
};
export type GetLeadHistoryApiResponse = /** status 200 Success */ EntityHistory;
export type GetLeadHistoryApiArg = {
  id: number;
};
export type TransitionLeadApiResponse = /** status 200 Success */ Lead;
export type TransitionLeadApiArg = {
  id: number;
  body: {
    action: string;
    comment?: string;
  };
};
export type ListSalesOrdersApiResponse =
  /** status 200 Success */ SalesOrderPage;
export type ListSalesOrdersApiArg = {
  page?: number;
  pageSize?: number;
  sort?: string;
  q?: string;
  status?: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  orderType?: "pbo" | "cbo";
  customerId?: number;
  salespersonId?: number;
  modelId?: number;
  leadId?: number;
  live?: "true" | "false";
  awaitingApproval?: "true" | "false";
  vehicleStage?:
    | "available"
    | "reserved"
    | "booked"
    | "in_transit"
    | "received"
    | "ready_for_delivery"
    | "delivered"
    | "transferred"
    | "hold";
  hasVehicle?: "true" | "false";
  invoice?: "received" | "pending";
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  bookedFrom?: string;
  bookedTo?: string;
  dealershipId?: number;
};
export type CreateSalesOrderApiResponse = /** status 201 Success */ SalesOrder;
export type CreateSalesOrderApiArg = {
  salesOrderCreate: SalesOrderCreate;
};
export type GetSalesOrderWorkflowApiResponse =
  /** status 200 Success */ WorkflowDefinition;
export type GetSalesOrderWorkflowApiArg = void;
export type GetSalesOrderApiResponse = /** status 200 Success */ SalesOrder;
export type GetSalesOrderApiArg = {
  id: number;
};
export type UpdateSalesOrderApiResponse = /** status 200 Success */ SalesOrder;
export type UpdateSalesOrderApiArg = {
  id: number;
  salesOrderUpdate: SalesOrderUpdate;
};
export type GetSalesOrderHistoryApiResponse =
  /** status 200 Success */ EntityHistory;
export type GetSalesOrderHistoryApiArg = {
  id: number;
};
export type TransitionSalesOrderApiResponse =
  /** status 200 Success */ SalesOrder;
export type TransitionSalesOrderApiArg = {
  id: number;
  body: {
    action: string;
    comment?: string;
  };
};
export type ListDeliveriesApiResponse = /** status 200 Success */ DeliveryPage;
export type ListDeliveriesApiArg = {
  page?: number;
  pageSize?: number;
  sort?: string;
  q?: string;
  status?: "scheduled" | "delivered" | "cancelled";
  salesOrderId?: number;
  due?: "true" | "false";
  deliveredFrom?: string;
  deliveredTo?: string;
  dealershipId?: number;
};
export type GetDeliveryWorkflowApiResponse =
  /** status 200 Success */ WorkflowDefinition;
export type GetDeliveryWorkflowApiArg = void;
export type GetDeliveryApiResponse = /** status 200 Success */ Delivery;
export type GetDeliveryApiArg = {
  id: number;
};
export type GetDeliveryHistoryApiResponse =
  /** status 200 Success */ EntityHistory;
export type GetDeliveryHistoryApiArg = {
  id: number;
};
export type TransitionDeliveryApiResponse = /** status 200 Success */ Delivery;
export type TransitionDeliveryApiArg = {
  id: number;
  body: {
    action: string;
    comment?: string;
  };
};
export type GetStockVehicleApiResponse = /** status 200 Success */ StockVehicle;
export type GetStockVehicleApiArg = {
  id: number;
};
export type UpdateStockVehicleApiResponse =
  /** status 200 Success */ StockVehicle;
export type UpdateStockVehicleApiArg = {
  id: number;
  stockVehicleUpdate: StockVehicleUpdate;
};
export type GetStockVehicleHistoryApiResponse =
  /** status 200 Success */ EntityHistory;
export type GetStockVehicleHistoryApiArg = {
  id: number;
};
export type ListQuotationsApiResponse = /** status 200 Success */ QuotationPage;
export type ListQuotationsApiArg = {
  page?: number;
  pageSize?: number;
  sort?: string;
  q?: string;
  leadId?: number;
  ownerId?: number;
  createdFrom?: string;
  createdTo?: string;
  dealershipId?: number;
};
export type GetQuotationApiResponse = /** status 200 Success */ Quotation;
export type GetQuotationApiArg = {
  id: number;
};
export type UpdateQuotationApiResponse = /** status 200 Success */ Quotation;
export type UpdateQuotationApiArg = {
  id: number;
  quotationUpdate: QuotationUpdate;
};
export type GetQuotationHistoryApiResponse =
  /** status 200 Success */ EntityHistory;
export type GetQuotationHistoryApiArg = {
  id: number;
};
export type ListPpfFormsApiResponse = /** status 200 Success */ Ppf20FormPage;
export type ListPpfFormsApiArg = {
  page?: number;
  pageSize?: number;
  sort?: string;
  q?: string;
  leadId?: number;
  ownerId?: number;
  createdFrom?: string;
  createdTo?: string;
  executive?: string;
  dealershipId?: number;
};
export type GetPpfFormApiResponse = /** status 200 Success */ PpfForm;
export type GetPpfFormApiArg = {
  id: number;
};
export type UpdatePpfFormApiResponse = /** status 200 Success */ PpfForm;
export type UpdatePpfFormApiArg = {
  id: number;
  ppfFormUpdate: PpfFormUpdate;
};
export type DeletePpfFormApiResponse = unknown;
export type DeletePpfFormApiArg = {
  id: number;
};
export type GetPpfFormHistoryApiResponse =
  /** status 200 Success */ EntityHistory;
export type GetPpfFormHistoryApiArg = {
  id: number;
};
export type ListVariantCodesApiResponse =
  /** status 200 Success */ Variant20CodePage;
export type ListVariantCodesApiArg = {
  page?: number;
  pageSize?: number;
  sort?: string;
  q?: string;
  dealershipId?: number;
  modelId?: number;
  isActive?: "true" | "false";
};
export type CreateVariantCodeApiResponse =
  /** status 201 Success */ VariantCode;
export type CreateVariantCodeApiArg = {
  vehicleVariantCreate: VehicleVariantCreate;
};
export type GetVariantCodeApiResponse = /** status 200 Success */ VariantCode;
export type GetVariantCodeApiArg = {
  id: number;
};
export type UpdateVariantCodeApiResponse =
  /** status 200 Success */ VariantCode;
export type UpdateVariantCodeApiArg = {
  id: number;
  vehicleVariantUpdate: VehicleVariantUpdate;
};
export type GetVariantCodeHistoryApiResponse =
  /** status 200 Success */ EntityHistory;
export type GetVariantCodeHistoryApiArg = {
  id: number;
};
export type ExportRows = {
  [key: string]: any | null;
}[];
export type ApiError = {
  error: {
    code: string;
    message: string;
    details?: any | null;
  };
};
export type LeadSummary = {
  total: number;
  byStatus: {
    [key: string]: number;
  };
};
export type EscalationResult = {
  leadId: number;
  escalatedAt: string;
};
export type EscalateDuplicateRequest = {
  dealershipId: number;
  prospectMobile: string;
  note?: string | null;
};
export type LeadFollowUp = {
  id: number;
  leadId: number;
  outcome: "interested" | "not_interested" | "visited";
  remarks: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  createdById: number;
  createdByName: string | null;
  createdAt: string;
  comments?: {
    id: number;
    body: string;
    createdById: number;
    createdByName: string | null;
    createdAt: string;
  }[];
};
export type LeadFollowUpCreate = {
  outcome: "interested" | "not_interested" | "visited";
  remarks?: string | null;
  temperature?: "hot" | "warm" | "cold";
  nextFollowUpOn?: string | null;
  markLost?: boolean;
  testDriveDone?: boolean;
};
export type VisitRemarksRequest = {
  remarks: string;
};
export type FollowUpCommentRequest = {
  body: string;
};
export type LeadDetailsRequest = {
  prospectName?: string;
  prospectMobile?: string;
  altPhone?: string | "" | (any | null);
  email?: (string | null) | "" | (any | null);
  preferredColor?: string | null;
  variant?: string;
  notes?: string | null;
};
export type ConversionCorrectionRequest = {
  prospectName?: string;
  prospectMobile?: string;
  email?: (string | null) | "" | (any | null);
  customerAddress?: string;
  customerOccupation?: string;
  referredBy?: string | null;
  filerStatus?: ("active" | "inactive" | null) | null;
  customerCnic?: string;
  ntn?: string | null;
  interestedModelId?: number;
  variant?: string;
  preferredColor?: string;
  paymentType?: "partial" | "full" | "emi";
  paymentInstrument?:
    "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  paymentAmount?: string;
  vehiclePrice?: string;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes?: string | null;
};
export type QuotationCreate = {
  unitPrice?: string;
  discount?: string;
  bookingAmount?: string;
  modelId?: number;
  variant?: string | null;
  color?: string | null;
  validDays?: number;
  notes?: string | null;
  taxStatus?: "filer" | "non_filer";
  variantCode?: string | null;
  billTo?: string | null;
  quantity?: number;
  freightInsurance?: string;
  withholdingTax?: string;
  nevLevy?: string;
  cvt?: string;
  withholdingTaxNonFiler?: string;
  deliveryDays?: number | null;
  deliveryPeriod?: string | null;
  paymentMode?: string | null;
  specs?: string | null;
  interiorColor?: string | null;
  employeeName?: string | null;
  employeeNo?: string | null;
  referredBy?: string | null;
  taxPaidByCustomer?: boolean;
};
export type LeadOrderVehicle = {
  orderNo: string | null;
  pboNo: string | null;
  chassisNo: string | null;
  engineNo: string | null;
};
export type PpfFormCreate = {
  pboNo?: string | null;
  chassisNo?: string | null;
  engineNo?: string | null;
  coverage: string;
  coverageDetails?: string | null;
  protectionPackage: string;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
  customerCnic: string;
  salespersonName?: string | null;
  referredBy?: string | null;
  referredAsExecutive?: boolean;
  handoverOn?: string | null;
  handoverNote?: string | null;
  filmBrand?: string | null;
  finish?: string;
  warrantyYears?: number | null;
  amount: string;
  discount?: string;
  extraAmount?: string;
  addOns?: {
    name: string;
    amount: string;
  }[];
  advancePaid?: string;
  installationDate?: string | null;
  notes?: string | null;
  extraFields?: {
    [key: string]: string;
  };
  slotDate?: string;
};
export type LeadAppointmentRequest = {
  appointmentAt: string | null;
  note?: string | null;
};
export type BulkReassignResult = {
  moved: number;
  toName: string;
  skipped: {
    leadId: number;
    reason: string;
  }[];
};
export type BulkReassignRequest = {
  leadIds: number[];
  ownerId: number;
  note?: string | null;
};
export type ReassignLeadRequest = {
  ownerId: number;
  note?: string | null;
};
export type ConvertLeadRequest = {
  prospectName?: string;
  prospectMobile?: string;
  interestedModelId: number;
  preferredColor: string;
  variant: string;
  email?: (string | null) | "" | (any | null);
  paymentType: "partial" | "full" | "emi";
  emiPlanId?: number | null;
  paymentInstrument:
    "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  paymentAmount: string;
  vehiclePrice?: string;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  bookedOn?: string | null;
  customerCnic?: string;
  ntn?: string | null;
  customerAddress: string;
  customerOccupation: string;
  referredBy?: string | null;
  filerStatus?: ("active" | "inactive" | null) | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  notes?: string | null;
};
export type RaiseOrderRequest = {
  orderType?: "pbo" | "cbo";
  pboNo: string;
  branchId?: number | null;
  unitPrice: string;
  discount?: string;
  bookingAmount?: string;
  paymentReference?: string | null;
  customerCnic?: string;
  filerStatus?: ("active" | "inactive" | null) | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes?: string | null;
};
export type StandaloneQuotationCreate = QuotationCreate & {
  dealershipId: number;
  customerName: string;
  customerMobile?: string | "" | (any | null);
  customerEmail?: string | null;
};
export type DocumentTemplate = {
  dealershipId: number;
  kind: "quotation" | "ppf" | "leave";
  companyName: string;
  refPrefix?: string | null;
  tagline?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  deliveryNotes: string[];
  deliveryStation?: string | null;
  defaultPaymentMode?: string | null;
  defaultValidityDays: number;
  defaultDeliveryDays?: number | null;
  highlightLine?: string | null;
  standardEquipment?: string | null;
  terms: string[];
  closingLines: string[];
  signOff: string[];
  title?: string | null;
  fieldLabels?: {
    [key: string]: string;
  };
  hiddenFields?: (
    | "email"
    | "phone"
    | "vehicle"
    | "salesExecutive"
    | "startDate"
    | "promiseDate"
    | "ppf"
    | "notes"
  )[];
  customFields?: string[];
  stampImage?: string | null;
  signatureImage?: string | null;
  isDefault: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
};
export type QuotationDocument = {
  quotationNo: string;
  validUntil: string;
  variantCode: string | null;
  billTo: string | null;
  deliveryDays: number | null;
  deliveryPeriod: string | null;
  paymentMode: string | null;
  specs?: string | null;
  interiorColor?: string | null;
  employeeName?: string | null;
  employeeNo?: string | null;
  referredBy?: string | null;
  taxPaidByCustomer?: boolean;
  template: DocumentTemplate;
  issuedAt: string;
  dealership: {
    name: string;
    code: string;
    brand: string;
    address: string | null;
    city: string | null;
    phone: string | null;
  };
  customer: {
    name: string;
    mobile: string;
    email: string | null;
    address?: string | null;
    cnic?: string | null;
  };
  salesperson: {
    name: string;
    phone: string | null;
    email: string;
  };
  vehicle: {
    model: string;
    variant: string | null;
    color: string | null;
    vin: string | null;
    engineNo: string | null;
  };
  orderNo: string | null;
  createdByName: string | null;
  updatedByName: string | null;
  updatedAt: string;
  notes: string | null;
  pricing: {
    quantity: number;
    unitPrice: string;
    discount: string;
    freightInsurance: string | null;
    withholdingTax: string | null;
    nevLevy?: string | null;
    cvt?: string | null;
    taxStatus: "filer" | "non_filer";
    withholdingTaxNonFiler: string | null;
    total: string;
    bookingAmount: string | null;
  };
};
export type PpfCommission = {
  month: string;
  all: boolean;
  structure: "old" | "new";
  rates: {
    upTo: number | null;
    amount: string;
  }[];
  canPay: boolean;
  count: number;
  total: string;
  paidTotal: string;
  unpaidTotal: string;
  owedCount: number;
  owedTotal: string;
  pendingCount: number;
  pendingTotal: string;
  staff: string[];
  names: string[];
  people: {
    key: string;
    name: string | null;
    sales: string;
    commission: string;
    paid: string;
    unpaid: string;
    pendingCommission: string;
    vouchers: {
      id: number;
      commissionId: number | null;
      formNo: string;
      soldOn: string;
      customer: string | null;
      dealershipId: number;
      dealershipName: string;
      amount: string;
      discount: string;
      extra: string;
      addOns: string;
      price: string;
      unpaid: string;
      commission: string;
      deliveredOn: string | null;
      status: "pending" | "unpaid" | "paid";
      blocked: string | null;
      canPay: boolean;
      paidOn: string | null;
      paidMethod: string | null;
      paidReference: string | null;
      paidByName: string | null;
      paidSource: ("individual" | "bulk" | "reconciliation" | null) | null;
      review: string | null;
    }[];
    pending: {
      id: number;
      commissionId: number | null;
      formNo: string;
      soldOn: string;
      customer: string | null;
      dealershipId: number;
      dealershipName: string;
      amount: string;
      discount: string;
      extra: string;
      addOns: string;
      price: string;
      unpaid: string;
      commission: string;
      deliveredOn: string | null;
      status: "pending" | "unpaid" | "paid";
      blocked: string | null;
      canPay: boolean;
      paidOn: string | null;
      paidMethod: string | null;
      paidReference: string | null;
      paidByName: string | null;
      paidSource: ("individual" | "bulk" | "reconciliation" | null) | null;
      review: string | null;
    }[];
  }[];
};
export type PpfCommissionPayResult = {
  count: number;
  total: string;
  batchId: string;
};
export type PpfCommissionPayRequest = {
  ids: number[];
  paidOn: string;
  method: "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
  reference?: string | null;
};
export type PpfCommissionReverseRequest = {
  reason: string;
};
export type PpfCommissionHistory = {
  formNo: string;
  salespersonName: string | null;
  entries: {
    id: number;
    action: "paid" | "reversed";
    source: "individual" | "bulk" | "reconciliation" | "reversal";
    batchId: string | null;
    amount: string;
    paidOn: string | null;
    method: string | null;
    reference: string | null;
    reason: string | null;
    at: string;
    byName: string | null;
  }[];
};
export type PpfPayments = {
  formNo: string;
  customerName: string | null;
  total: number;
  advance: number;
  advanceByName: string | null;
  advanceOn: string;
  received: number;
  balance: number;
  canAdd: boolean;
  canRemove: boolean;
  payments: {
    id: number;
    amount: number;
    method: "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
    reference: string | null;
    receivedOn: string;
    receivedByName: string | null;
  }[];
};
export type PpfPaymentCreate = {
  amount: number;
  method: "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
  reference?: string | null;
  receivedOn: string;
};
export type StandalonePpfCreate = PpfFormCreate & {
  dealershipId: number;
  customerMobile: string;
  modelId?: number;
  modelName?: string | null;
  variant?: string | null;
  color?: string | null;
};
export type PpfDocument = {
  formNo: string;
  pboNo: string | null;
  template: DocumentTemplate;
  ppfTemplate: DocumentTemplate;
  extraFields: {
    [key: string]: string;
  };
  issuedAt: string;
  dealership: {
    name: string;
    code: string;
    brand: string;
    address: string | null;
    city: string | null;
    phone: string | null;
  };
  customer: {
    name: string;
    mobile: string;
    email: string | null;
    address?: string | null;
    cnic?: string | null;
  };
  salesperson: {
    name: string;
    phone: string | null;
    email: string;
  };
  vehicle: {
    model: string;
    variant: string | null;
    color: string | null;
    vin: string | null;
    engineNo: string | null;
  };
  orderNo: string | null;
  createdByName: string | null;
  updatedByName: string | null;
  updatedAt: string;
  notes: string | null;
  coverage: string;
  coverageDetails: string | null;
  protectionPackage: string | null;
  filmBrand: string | null;
  finish: string;
  warrantyYears: number | null;
  startDate?: string | null;
  installationDate: string | null;
  pricing: {
    amount: string;
    discount: string;
    extra: string;
    addOns: {
      name: string;
      amount: string;
    }[];
    total: string;
    advancePaid: string;
    balance: string;
  };
};
export type PpfCar = {
  handoverOn: string | null;
  handoverNote: string | null;
  salesReceivedAt: string | null;
  salesReceivedByName: string | null;
  bayReceivedOn: string | null;
  bayReceivedByName: string | null;
  bayDoneOn: string | null;
  roClosedOn: string | null;
  roClosedByName: string | null;
  side: ("sales" | "ppf" | null) | null;
  maxPerSide: number;
  delivery: {
    id: number;
    deliveredOn: string;
    note: string | null;
    byName: string | null;
    visits: {
      visit: number;
      dueOn: string;
      doneOn: string | null;
      remind: boolean;
    }[];
  } | null;
  photos: {
    id: number;
    side: "sales" | "ppf";
    thumb: string | null;
    createdByName: string | null;
    createdAt: string;
    canRemove: boolean;
  }[];
};
export type PpfPhotoData = {
  data: string;
};
export type PpfPhotoRequest = {
  data: string;
  thumb: string;
};
export type PpfReceive = {
  receivedOn?: string | null;
};
export type PpfDone = {
  finishedOn?: string | null;
};
export type PpfRoClose = {
  closedOn?: string | null;
};
export type PpfSlots = {
  canManage: boolean;
  days: {
    date: string;
    booked: boolean;
    openPlaces: number;
    openingIds: number[];
    mine: boolean;
    estimateDate: string;
    bookingId: number | null;
    ppfFormId?: number | null;
    customerName: string | null;
    customerMobile: string | null;
    vehicle: string | null;
    formNo: string | null;
    dealershipName: string | null;
    bookedByName: string | null;
    blocked: boolean;
    receivedOn: string | null;
    finishedOn: string | null;
    past: boolean;
    salespersonName: string | null;
    chassisNo: string | null;
    engineNo: string | null;
    registrationNo: string | null;
    amount: string | null;
    extras: {
      bookingId: number;
      customerName: string;
      customerMobile: string | null;
      vehicle: string | null;
      salespersonName: string | null;
      chassisNo: string | null;
      engineNo: string | null;
      registrationNo: string | null;
      amount: string | null;
      dealershipName: string | null;
    }[];
  }[];
};
export type PpfSlotBooked = {
  id: number;
  slotDate: string;
  estimateDate: string;
};
export type PpfSlotBook = {
  dealershipId: number;
  slotDate: string;
  customerName?: string | null;
  customerMobile?: string | null;
  vehicle?: string | null;
  notes?: string | null;
  modelId?: number;
  variant?: string | null;
  chassisNo?: string | null;
  engineNo?: string | null;
  registrationNo?: string | null;
  salespersonName?: string | null;
  amount?: string;
  extra?: boolean;
  blocked?: boolean;
};
export type PpfSlotOpen = {
  dealershipId: number;
  slotDate: string;
};
export type PpfDeliveries = {
  waiting: {
    ppfFormId: number | null;
    bookingId: number | null;
    formNo: string | null;
    customerName: string | null;
    customerMobile: string | null;
    vehicle: string | null;
    chassisNo: string | null;
    coverage: string | null;
    protectionPackage: string | null;
    coverageDetails: string | null;
    filmBrand: string | null;
    receivedOn: string | null;
  }[];
  delivered: {
    id: number;
    ppfFormId: number | null;
    bookingId: number | null;
    formNo: string | null;
    customerName: string | null;
    customerMobile: string | null;
    vehicle: string | null;
    chassisNo: string | null;
    coverage: string | null;
    protectionPackage: string | null;
    coverageDetails: string | null;
    filmBrand: string | null;
    deliveredOn: string;
    note: string | null;
    byName: string | null;
    visits: {
      visit: number;
      dueOn: string;
      doneOn: string | null;
      remind: boolean;
    }[];
  }[];
};
export type PpfDeliverRequest = {
  ppfFormId?: number;
  bookingId?: number;
  deliveredOn?: string;
  note?: string | null;
};
export type PpfMaintenanceRequest = {
  visit: 1 | 2;
  doneOn?: string;
};
export type PpfSlotUpdate = {
  customerName?: string | null;
  customerMobile?: string | null;
  vehicle?: string | null;
  chassisNo?: string | null;
  engineNo?: string | null;
  registrationNo?: string | null;
  salespersonName?: string | null;
  amount?: string;
  notes?: string | null;
};
export type DeliveryDocument = {
  id: number;
  kind:
    "acceptance" | "note" | "undertakings" | "gatepass" | "ssi" | "nvd" | "all";
  dealershipId: number;
  orderId: number | null;
  orderNo: string | null;
  label: string;
  data: {
    [key: string]: string;
  };
  createdByName: string | null;
  createdAt: string;
  updatedByName: string | null;
  updatedAt: string;
};
export type DeliveryDocuments = DeliveryDocument[];
export type DeliveryDocumentRequest = {
  kind:
    "acceptance" | "note" | "undertakings" | "gatepass" | "ssi" | "nvd" | "all";
  dealershipId: number;
  orderId?: number | null;
  label?: string;
  data: {
    [key: string]: string;
  };
};
export type DocumentTemplateUpdate = {
  dealershipId: number;
  companyName: string;
  refPrefix?: string | null;
  tagline?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  deliveryNotes: string[];
  deliveryStation?: string | null;
  defaultPaymentMode?: string | null;
  defaultValidityDays: number;
  defaultDeliveryDays?: number | null;
  highlightLine?: string | null;
  standardEquipment?: string | null;
  terms: string[];
  closingLines: string[];
  signOff: string[];
  title?: string | null;
  fieldLabels?: {
    [key: string]: string;
  };
  hiddenFields?: (
    | "email"
    | "phone"
    | "vehicle"
    | "salesExecutive"
    | "startDate"
    | "promiseDate"
    | "ppf"
    | "notes"
  )[];
  customFields?: string[];
  stampImage?: string | null;
  signatureImage?: string | null;
};
export type VariantImportResult = {
  added: number;
  updated: number;
  unchanged: number;
};
export type VariantImport = {
  dealershipId: number;
  rows: {
    code: string;
    description: string;
  }[];
};
export type SalesDashboard = {
  period: {
    from: string;
    to: string;
    days: number;
  };
  leads?: {
    byStatus: {
      [key: string]: number;
    };
    total: number;
    loggedInPeriod: number;
    open: number;
    loggedToday: number;
    escalatedOpen: number;
    myFollowUpsToday: number;
    testDrivesInPeriod: number;
    testDrivesPending: number;
    daily: {
      date: string;
      logged: number;
      converted: number;
    }[];
  };
  social?: {
    byStatus: {
      [key: string]: number;
    };
    total: number;
    loggedInPeriod: number;
    open: number;
    loggedToday: number;
    testDrivesInPeriod: number;
    testDrivesPending: number;
    daily: {
      date: string;
      logged: number;
      converted: number;
    }[];
  };
  orders?: {
    byStatus: {
      [key: string]: number;
    };
    awaitingVehicle: number;
    invoicesPending: number;
    invoicesReceived: number;
  };
  stock?: {
    byStatus: {
      [key: string]: number;
    };
    free: number;
  };
  deliveries?: {
    scheduled: number;
    deliveredInPeriod: number;
  };
};
export type ActionItem = {
  key: string;
  title: string;
  count: number;
  to: string;
  urgent: boolean;
};
export type SalesToday = {
  today: string;
  tomorrow: string;
  appointmentsToday: {
    leadId: number;
    customerName: string;
    mobile: string;
    at: string;
    note: string | null;
    salespersonName: string | null;
    status: string;
  }[];
  appointmentsTomorrow: {
    leadId: number;
    customerName: string;
    mobile: string;
    at: string;
    note: string | null;
    salespersonName: string | null;
    status: string;
  }[];
  deliveriesToday: {
    orderId: number;
    orderNo: string;
    leadId: number | null;
    customerName: string | null;
    model: string | null;
    scheduledDate: string;
    deliveryId: number;
    clearanceStatus: "none" | "requested" | "approved" | "rejected";
    salespersonName: string | null;
  }[];
  deliveriesTomorrow: {
    orderId: number;
    orderNo: string;
    leadId: number | null;
    customerName: string | null;
    model: string | null;
    scheduledDate: string;
    deliveryId: number;
    clearanceStatus: "none" | "requested" | "approved" | "rejected";
    salespersonName: string | null;
  }[];
};
export type SalesTeamMember = {
  id: number;
  fullName: string;
  sellsCars: boolean;
  takesLeads: boolean;
};
export type DocumentOwner = {
  id: number;
  fullName: string;
};
export type SalesTeamReport = {
  dealershipId: number;
  period: {
    from: string;
    to: string;
  };
  totals: {
    leads: number;
    walkIns: number;
    converted: number;
    ordersRaised: number;
    ordersCompleted: number;
    salespeopleWithOrders: number;
  };
  members: {
    userId: number;
    fullName: string;
    roles: string;
    leads: number;
    walkIns: number;
    followUps: number;
    converted: number;
    escalationsConverted: number;
    ordersRaised: number;
    ordersCompleted: number;
  }[];
  daily: {
    date: string;
    walkIns: number;
    leads: number;
    converted: number;
  }[];
};
export type TrackRecord = {
  dealershipId: number;
  year: number;
  month: number | null;
  from: string | null;
  to: string | null;
  scope: "team" | "salespeople" | "own";
  people: {
    userId: number;
    fullName: string;
    kind: "salesperson" | "cro" | "leader";
  }[];
  userId: number | null;
  group: ("salespeople" | "cros" | null) | null;
  totals: {
    leadsLogged: number;
    converted: number;
    carsBooked: number;
    carsDelivered: number;
    ppfSold: number;
    ppfAmount: string;
    ppfAdvance: string;
    quotations: number;
  };
  members: {
    userId: number;
    fullName: string;
    isActive: boolean;
    leadsLogged: number;
    converted: number;
    carsBooked: number;
    carsDelivered: number;
    ppfSold: number;
    ppfAmount: string;
    ppfAdvance: string;
    quotations: number;
  }[];
  months: {
    month: string;
    leadsLogged: number;
    converted: number;
    carsBooked: number;
    carsDelivered: number;
    ppfSold: number;
    ppfAmount: string;
    ppfAdvance: string;
    quotations: number;
  }[];
  details?: {
    leads: {
      userId: number;
      customer: string;
      phone: string;
      vehicle: string | null;
      source: string;
      status: string;
      loggedOn: string;
      convertedOn: string | null;
      enteredBy: string | null;
      convertedBy: string | null;
    }[];
    converted: {
      userId: number;
      customer: string;
      phone: string;
      vehicle: string | null;
      source: string;
      status: string;
      loggedOn: string;
      convertedOn: string | null;
      enteredBy: string | null;
      convertedBy: string | null;
    }[];
    ppf: {
      userId: number;
      formNo: string;
      customer: string;
      phone: string;
      soldOn: string;
      coverage: string;
      price: string;
      paid: string;
      unpaid: string;
    }[];
  };
};
export type LeadsToHandOver = {
  open: number;
  inProgress: number;
};
export type HandOverResult = {
  moved: number;
  toName: string;
};
export type HandOverLeadsRequest = {
  dealershipId: number;
  fromUserId: number;
  toUserId: number;
  includeInProgress?: boolean;
};
export type OrderSummary = {
  total: number;
  processing: number;
  byStatus: {
    [key: string]: number;
  };
};
export type OrderIntake = {
  dealershipName: string | null;
  brand: string | null;
  from: string;
  to: string;
  days: string[];
  rows: {
    model: string;
    variant: string | null;
    intake: number[];
    balance: number[];
    balanceAmount: number;
  }[];
};
export type OrderPayments = {
  total: string;
  received: string;
  balance: string;
  items: {
    id: number;
    kind:
      "booking" | "partial" | "final" | "down_payment" | "installment" | "cpr";
    amount: string;
    instrument:
      | "pay_order"
      | "bank_draft"
      | "cheque"
      | "online_transfer"
      | "cash"
      | "cpr";
    reference: string | null;
    bank: string | null;
    receivedOn: string;
    paidOn: string | null;
    note: string | null;
    createdAt: string;
    createdByName: string | null;
  }[];
};
export type OrderPaymentCreate = {
  kind:
    "booking" | "partial" | "final" | "down_payment" | "installment" | "cpr";
  amount: string;
  instrument:
    "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash" | "cpr";
  reference?: string | null;
  bank?: string | null;
  receivedOn: string;
  paidOn?: string | null;
  note?: string | null;
};
export type EmiTerms = {
  planId: number;
  modelName: string;
  months: number;
  exDealershipPrice: number;
  downPaymentPct: number;
  advanceAmount: number;
  wht: number;
  freight: number;
  adminCharges: number;
  monthlyInstallment: number;
  deferredAmount: number;
  vehicleInsurance: number;
  trackerCharges: number;
  insuranceGuarantee: number;
  cashMargin: number;
  downPaymentTotal: number;
  carTotal: number;
  tplInsuranceTotal: number;
  tplGuaranteeTotal: number;
  lastInstallment: number;
};
export type EmiPaymentRow = {
  id: number;
  kind: "tpl_insurance" | "tpl_guarantee" | "installment";
  seq: number;
  amount: number;
  dueOn: string | null;
  instrument: string | null;
  reference: string | null;
  bank: string | null;
  receivedOn: string | null;
  status: "pending" | "realized" | "bounced";
  note: string | null;
};
export type OrderEmi = {
  orderId: number;
  orderNo: string;
  terms: EmiTerms;
  downPaymentReceived: number;
  payOrders: EmiPaymentRow[];
  installments: EmiPaymentRow[];
  realizedAmount: number;
  ready: boolean;
  missing: string[];
  canManage: boolean;
};
export type SetOrderEmiRequest = {
  planId: number;
};
export type EmiPayOrderRequest = {
  kind: "tpl_insurance" | "tpl_guarantee";
  amount: number;
  instrument?:
    "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
  reference: string;
  bank?: string | null;
  receivedOn: string;
  note?: string | null;
};
export type EmiScheduleRequest = {
  firstDueOn: string;
};
export type EmiInstallmentsRequest = {
  items: {
    id: number;
    reference?: string | null;
    bank?: string | null;
    dueOn?: string | null;
  }[];
};
export type EmiChequeStatusRequest = {
  status: "pending" | "realized" | "bounced";
  realizedOn?: string | null;
  note?: string | null;
};
export type Cancellation = {
  id: number;
  orderId: number;
  orderNo: string | null;
  pboNo: string | null;
  dealershipId: number;
  dealershipName: string | null;
  customerName: string | null;
  customerMobile: string | null;
  model: string | null;
  variant: string | null;
  color: string | null;
  totalAmount: string;
  received: string;
  recorded: boolean;
  cancelledBy: ("customer" | "dealership" | "head_office" | null) | null;
  reason: string | null;
  docDate: string | null;
  remarks: string | null;
  salespersonName: string | null;
  cancelledByName: string | null;
  cancelledAt: string | null;
  refundAmount: string;
  refundStatus: "none" | "pending" | "cheque_received" | "given";
  chequeNo: string | null;
  chequeBank: string | null;
  chequeReceivedOn: string | null;
  chequeReceivedByName: string | null;
  givenOn: string | null;
  givenByName: string | null;
  givenTo: string | null;
  givenNote: string | null;
};
export type CancelOrderRequest = {
  cancelledBy: "customer" | "dealership" | "head_office";
  reason: string;
  docDate?: string;
  salespersonId?: number | null;
  remarks?: string | null;
  refundAmount?: string;
};
export type ChequeReceivedRequest = {
  chequeNo: string;
  chequeBank?: string | null;
  receivedOn: string;
};
export type ChequeGivenRequest = {
  givenOn: string;
  givenTo?: string | null;
  note?: string | null;
};
export type OrderPaymentUpdate = {
  kind:
    "booking" | "partial" | "final" | "down_payment" | "installment" | "cpr";
  amount: string;
  instrument:
    "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash" | "cpr";
  reference?: string | null;
  bank?: string | null;
  receivedOn: string;
  paidOn?: string | null;
  note?: string | null;
  reason: string;
};
export type Pdi = {
  recorded: boolean;
  done: boolean;
  issue: boolean;
  notes: string | null;
  recordedAt: string | null;
  recordedByName: string | null;
  receivedAt: string | null;
  receivedOn?: string | null;
  receivedByName: string | null;
  deliveredAt: string | null;
  deliveredByName: string | null;
  carStatus: string | null;
  comments: {
    id: number;
    body: string;
    createdById: number;
    createdByName: string | null;
    createdAt: string;
  }[];
};
export type PdiRequest = {
  done: boolean;
  issue: boolean;
  notes?: string | null;
  receivedOn?: string | null;
};
export type AcceptanceNote = {
  dealership: {
    name: string;
    code: string;
    brand: string;
  };
  pboNo: string | null;
  orderNo: string | null;
  invoiceNo: string | null;
  owner: string | null;
  ownerContact: string | null;
  ownerCnic: string | null;
  address: string | null;
  ownerEmail: string | null;
  city: string | null;
  salesperson: string | null;
  deliveredOn: string | null;
  odometerKm: number | null;
  vehicle: {
    make: string | null;
    model: string | null;
    variant: string | null;
    year: number | null;
    color: string | null;
    chassisNo: string | null;
    engineNo: string | null;
    registrationNo: string | null;
  };
};
export type VehicleInvoiceRequest = {
  invoiceNo: string;
  invoiceDate?: string | null;
  receivedOn?: string | null;
  notes?: string | null;
};
export type InvoiceDeliveredRequest = {
  delivered: boolean;
  deliveredOn?: string | null;
  takenBy?: "customer" | "other";
  receiverName?: string | null;
  receiverContact?: string | null;
  receiverCnic?: string | null;
};
export type PdiCommentRequest = {
  body: string;
};
export type ClearanceRequest = {
  note?: string | null;
};
export type ClearanceDecision = {
  approve: boolean;
  note?: string | null;
};
export type OrderVehicleRequest = {
  vin?: string | null;
  engineNo?: string | null;
  registrationNo?: string | null;
  color?: string | null;
  modelYear?: number | null;
};
export type AllocatableVehicle = {
  id: number;
  vin: string | null;
  engineNo: string | null;
  registrationNo: string | null;
  variant: string | null;
  color: string | null;
  modelYear: number | null;
  receivedOn: string;
  daysInStock: number;
};
export type AllocationRequest = {
  vehicleId: number;
};
export type AdvanceVehicleStatusRequest = {
  status: "booked" | "in_transit" | "received" | "ready_for_delivery" | "hold";
  pdi?: PdiRequest;
};
export type CompleteDeliveryRequest = {
  deliveredOn?: string;
  odometerKm: number;
  registrationNo?: string | null;
  documentsHandedOver?: (
    | "invoice"
    | "registration_book"
    | "warranty_card"
    | "owners_manual"
    | "insurance_cover_note"
  )[];
  accessoriesHandedOver?: string[];
  checklist: ("pdi_done" | "documents_ready" | "accessories_fitted")[];
  customerAcknowledged: boolean;
  notes?: string | null;
};
export type VehicleSwaps = {
  items: {
    id: number;
    vehicleId: number;
    model: string | null;
    variant: string | null;
    modelYear: number | null;
    color: string | null;
    vin: string | null;
    engineNo: string | null;
    fromDealership: string | null;
    toDealership: string;
    receiverName: string;
    receiverMobile: string | null;
    receiverCnic: string | null;
    receivedOn: string | null;
    swappedOn: string;
    notes: string | null;
    swappedBy: string | null;
    createdAt: string;
  }[];
};
export type VehicleSwapResult = {
  id: number;
};
export type VehicleSwapRequest = {
  toDealership: string;
  receiverName: string;
  receiverMobile?: string | null;
  receiverCnic?: string | null;
  swappedOn?: string | null;
  notes?: string | null;
};
export type StockVehicle = {
  id: number;
  vin: string | null;
  engineNo: string | null;
  registrationNo: string | null;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  modelYear: number | null;
  status:
    | "available"
    | "reserved"
    | "booked"
    | "in_transit"
    | "received"
    | "ready_for_delivery"
    | "delivered"
    | "transferred"
    | "hold";
  notes: string | null;
  stockRemarks?: string | null;
  dealershipId?: number | null;
  dealershipName?: string | null;
  pdiStatus?: ("done" | "pending" | "issue" | null) | null;
  pdiIssue?: string | null;
  pdiRecordedAt?: string | null;
  orderId?: number | null;
  orderNo?: string | null;
  orderStatus?:
    | ("draft" | "submitted" | "approved" | "delivered" | "cancelled" | null)
    | null;
  customerName?: string | null;
  createdAt: string;
  updatedAt: string;
};
export type StockVehicleCreate = {
  dealershipId: number;
  vin: string;
  engineNo: string;
  modelId: number;
  variant?: string | null;
  color?: string | null;
  modelYear?: number | null;
  notes?: string | null;
  orderId?: number | null;
  pdi?: PdiRequest;
};
export type StockVehiclePage = {
  items: StockVehicle[];
  total: number;
  page: number;
  pageSize: number;
};
export type DeliveryNote = {
  deliveryNo: string;
  status: string;
  scheduledDate: string;
  deliveredAt: string | null;
  dealership: {
    name: string;
    code: string;
    brand: string;
  };
  customer: {
    name: string | null;
    cnic: string | null;
  };
  onBehalfOf?: string | null;
  pboNo: string | null;
  orderNo: string | null;
  vehicle: {
    brand: string | null;
    model: string | null;
    variant: string | null;
    color: string | null;
    chassisNo: string | null;
    engineNo: string | null;
  };
  accessories: string[];
};
export type DeliveryPipeline = {
  stage: "waiting" | "in_transit" | "received" | "delivered";
  counts: {
    waiting: number;
    in_transit: number;
    received: number;
    delivered: number;
  };
  items: {
    orderId: number;
    orderNo: string;
    pboNo: string | null;
    orderStatus: string;
    leadId: number | null;
    dealershipId: number;
    dealershipName: string;
    customerName: string | null;
    salespersonName: string | null;
    model: string | null;
    variant: string | null;
    color: string | null;
    vehicleId: number | null;
    chassisNo: string | null;
    engineNo: string | null;
    vehicleStatus: string | null;
    deliveryId: number | null;
    deliveryNo: string | null;
    scheduledDate: string | null;
    deliveredOn: string | null;
    approvedAt: string | null;
    expectedDeliveryDate: string | null;
    expectedDeliveryByMonth: boolean;
    bookedAt: string;
    clearanceStatus: "none" | "requested" | "approved" | "rejected";
    balanceDue: string;
    stage: "waiting" | "in_transit" | "received" | "delivered";
  }[];
  total: number;
  page: number;
  pageSize: number;
};
export type DeliveryReport = {
  asOf: string;
  period: {
    from: string;
    to: string;
  };
  dealerships: {
    id: number;
    code: string;
    name: string;
    brand: string;
    thisMonth: number;
    thisYear: number;
    last30Days: number;
    allTime: number;
    inPeriod: number;
    scheduled: number;
    avgDaysToDeliver: number | null;
  }[];
  total: {
    thisMonth: number;
    thisYear: number;
    last30Days: number;
    allTime: number;
    inPeriod: number;
    scheduled: number;
    avgDaysToDeliver: number | null;
  };
  byModel: {
    brand: string;
    model: string;
    delivered: number;
    avgDaysToDeliver: number | null;
  }[];
  byMonth: {
    month: string;
    booked: number;
    delivered: number;
  }[];
};
export type Accessory = {
  id: number;
  dealershipId: number;
  partNo: string | null;
  name: string;
  costPrice: number | null;
  price: number;
  installation: number;
  stock: number;
  waiting: number;
  isActive: boolean;
};
export type Accessories = {
  canManagePrices: boolean;
  items: Accessory[];
};
export type AccessoryCreate = {
  dealershipId: number;
  partNo?: string | null;
  name: string;
  costPrice?: number | null;
  price: number;
  installation?: number;
};
export type AccessoryUpdate = {
  partNo?: string | null;
  name?: string;
  costPrice?: number | null;
  price?: number;
  installation?: number;
  isActive?: boolean;
};
export type AccessoryStockEntries = {
  items: {
    id: number;
    quantity: number;
    receivedOn: string;
    note: string | null;
    byName: string | null;
    createdAt: string;
  }[];
};
export type AccessoryStockResult = {
  item: Accessory;
  filled: number;
};
export type AccessoryStockCreate = {
  quantity: number;
  receivedOn: string;
  note?: string | null;
};
export type CustomerLookup = {
  items: {
    key: string;
    source: "lead" | "order";
    ref: string | null;
    name: string;
    mobile: string;
    email: string | null;
    cnic: string | null;
    ntn: string | null;
    address: string | null;
    pboNo: string | null;
    chassisNo: string | null;
    engineNo: string | null;
    modelId: number | null;
    modelName: string | null;
    variant: string | null;
    color: string | null;
    referredBy: string | null;
    salespersonName: string | null;
    status: string | null;
  }[];
};
export type AccessoryVoucher = {
  id: number;
  dealershipId: number;
  kind: "estimate" | "voucher";
  voucherNo: string;
  estimateNo: string | null;
  voucherDate: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string | null;
  customerCnic: string | null;
  customerNtn: string | null;
  chassisNo: string | null;
  engineNo: string | null;
  referredBy: string | null;
  pboNo: string | null;
  vehicle: string;
  items: {
    accessoryId: number;
    partNo?: string | null;
    name: string;
    price: number;
    installation: number;
    discount: number;
    outOfStock?: boolean;
  }[];
  discountPricePct: number;
  discountInstallPct: number;
  discountAmount: number;
  advance: number;
  priceTotal: number;
  installationTotal: number;
  itemDiscount: number;
  priceDiscount: number;
  installationDiscount: number;
  installationTaxPct: number;
  installationTax: number;
  total: number;
  received: number;
  balance: number;
  payments: {
    id: number;
    amount: number;
    method: "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
    reference: string | null;
    receivedOn: string;
    receivedByName: string | null;
  }[];
  canRemovePayments: boolean;
  notes: string | null;
  ownerId: number;
  ownerName: string | null;
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
};
export type AccessoryVouchers = {
  items: AccessoryVoucher[];
};
export type AccessoryVoucherCreate = {
  dealershipId: number;
  kind?: "estimate" | "voucher";
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  customerCnic?: string | null;
  customerNtn?: string | null;
  chassisNo?: string | null;
  engineNo?: string | null;
  referredBy?: string | null;
  pboNo?: string | null;
  vehicle: string;
  items: {
    accessoryId: number;
    discount?: number;
  }[];
  discountPricePct?: number;
  discountInstallPct?: number;
  discountAmount?: number;
  advance?: number;
  notes?: string | null;
};
export type AccessoryVoucherUpdate = {
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  customerCnic?: string | null;
  customerNtn?: string | null;
  chassisNo?: string | null;
  engineNo?: string | null;
  referredBy?: string | null;
  pboNo?: string | null;
  vehicle: string;
  items: {
    accessoryId: number;
    discount?: number;
  }[];
  discountPricePct?: number;
  discountInstallPct?: number;
  discountAmount?: number;
  advance?: number;
  notes?: string | null;
};
export type AccessoryConvert = {
  advance: number;
};
export type AccessoryPaymentCreate = {
  amount: number;
  method: "pay_order" | "bank_draft" | "cheque" | "online_transfer" | "cash";
  reference?: string | null;
  receivedOn: string;
};
export type LeaveApplication = {
  id: number;
  dealershipId: number;
  dealershipName: string;
  applicationNo: string;
  employeeId: number;
  employeeName: string;
  employeeNo: string | null;
  department: string;
  leaveType: "sick" | "emergency";
  fromDate: string;
  toDate: string;
  days: number;
  reason: string | null;
  status: "submitted" | "approved" | "rejected";
  decidedAt: string | null;
  decidedByName: string | null;
  decisionNote: string | null;
  createdAt: string;
};
export type LeaveApplicationPage = {
  items: LeaveApplication[];
  total: number;
  page: number;
  pageSize: number;
};
export type LeaveApplicationCreate = {
  dealershipId: number;
  leaveType: "sick" | "emergency";
  fromDate: string;
  toDate: string;
  department: string;
  employeeNo?: string | null;
  reason?: string | null;
};
export type LeaveDecision = {
  approve: boolean;
  note?: string | null;
};
export type LeaveDocument = LeaveApplication & {
  template: DocumentTemplate;
};
export type CommissionEntry = {
  id: number;
  orderId: number;
  orderNo: string | null;
  pboNo: string | null;
  customerName: string | null;
  model: string | null;
  variant: string | null;
  color: string | null;
  invoiceNo: string | null;
  dealershipId: number;
  dealershipName: string | null;
  amount: string;
  earnedOn: string;
  dueOn: string;
  status: "pending" | "received";
  receivedOn: string | null;
  receivedAmount: string | null;
  reference: string | null;
};
export type CommissionList = {
  today: string;
  canManage: boolean;
  rates: {
    modelId: number;
    model: string;
    amount: string;
  }[];
  entries: CommissionEntry[];
};
export type CommissionReceiveMonthResult = {
  cars: number;
  total: string;
};
export type CommissionReceiveMonthRequest = {
  month: string;
  receivedOn: string;
  reference?: string | null;
  dealershipId?: number | null;
};
export type CommissionRateRequest = {
  modelId: number;
  amount: string;
};
export type CommissionReceiveRequest = {
  receivedOn: string;
  amount?: string;
  reference?: string | null;
};
export type EmiPlan = {
  id: number;
  dealershipId: number;
  modelId: number;
  modelName: string;
  months: number;
  exDealershipPrice: number;
  downPaymentPct: number;
  advanceAmount: number;
  wht: number;
  freight: number;
  adminCharges: number;
  monthlyInstallment: number;
  deferredAmount: number;
  vehicleInsurance: number;
  trackerCharges: number;
  insuranceGuarantee: number;
  cashMargin: number;
  downPaymentTotal: number;
  carTotal: number;
  tplInsuranceTotal: number;
  tplGuaranteeTotal: number;
  lastInstallment: number;
  isActive: boolean;
};
export type EmiPlans = {
  items: EmiPlan[];
};
export type EmiPlanCreate = {
  dealershipId: number;
  modelId: number;
  months: number;
  exDealershipPrice: number;
  downPaymentPct: number;
  advanceAmount: number;
  wht: number;
  freight: number;
  adminCharges: number;
  monthlyInstallment: number;
  deferredAmount: number;
  vehicleInsurance: number;
  trackerCharges: number;
  insuranceGuarantee: number;
  cashMargin: number;
  isActive?: boolean;
};
export type EmiPlanUpdate = {
  months?: number;
  exDealershipPrice?: number;
  downPaymentPct?: number;
  advanceAmount?: number;
  wht?: number;
  freight?: number;
  adminCharges?: number;
  monthlyInstallment?: number;
  deferredAmount?: number;
  vehicleInsurance?: number;
  trackerCharges?: number;
  insuranceGuarantee?: number;
  cashMargin?: number;
  isActive?: boolean;
};
export type EmiOrders = {
  items: {
    orderId: number;
    orderNo: string;
    pboNo: string | null;
    customerName: string;
    customerMobile: string | null;
    salespersonName: string | null;
    modelName: string;
    variant: string | null;
    months: number;
    monthlyInstallment: number;
    carTotal: number;
    downPaymentTotal: number;
    received: number;
    balance: number;
    status: string;
    vehicleStatus: string | null;
    bookedOn: string;
    ready: boolean;
    chequesRealized: number;
    chequesPending: number;
    chequesBounced: number;
    chequesWithoutNo: number;
    nextDueOn: string | null;
    nextDueAmount: number | null;
    overdue: number;
    installments: {
      id: number;
      seq: number;
      dueOn: string | null;
      amount: number;
      reference: string | null;
      status: "pending" | "realized" | "bounced";
    }[];
  }[];
  summary: {
    orders: number;
    byPlan: {
      modelName: string;
      months: number;
      orders: number;
    }[];
    carTotal: number;
    received: number;
    outstanding: number;
    dueThisMonth: number;
    dueThisMonthAmount: number;
    realizedThisMonth: number;
    overdue: number;
    bounced: number;
  };
};
export type CancellationList = {
  items: Cancellation[];
  total: number;
  page: number;
  pageSize: number;
};
export type Lead = {
  id: number;
  dealershipId: number;
  branchId: number | null;
  ownerId: number;
  ownerName?: string | null;
  customerId: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | null;
  email: string | null;
  source:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number | null;
  modelName?: string | null;
  variant: string | null;
  preferredColor: string | null;
  expectedCloseDate: string | null;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  notes: string | null;
  paymentInstrument:
    | (
        | "pay_order"
        | "bank_draft"
        | "cheque"
        | "online_transfer"
        | "cash"
        | null
      )
    | null;
  paymentInstrumentRef: string | null;
  paymentInstrumentBank: string | null;
  paymentAmount: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  vehiclePrice?: string | null;
  followUpCount: number;
  lastFollowUpAt: string | null;
  dealtById?: number | null;
  dealtByName?: string | null;
  dealtAt?: string | null;
  temperature?: ("hot" | "warm" | "cold" | null) | null;
  nextFollowUpOn?: string | null;
  testDriveDone?: boolean;
  testDriveOn?: string | null;
  escalatedAt: string | null;
  escalatedById: number | null;
  escalatedByName?: string | null;
  escalationNote: string | null;
  appointmentAt?: string | null;
  appointmentNote?: string | null;
  appointmentSetById?: number | null;
  appointmentSetByName?: string | null;
  lostAt?: string | null;
  lostById?: number | null;
  lostByName?: string | null;
  lostReason?: string | null;
  campaignName?: string | null;
  adName?: string | null;
  city?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  customerAddress?: string | null;
  leadNo?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerOccupation?: string | null;
  referredBy?: string | null;
  previousPurchases?: number;
  convertedAt: string | null;
  convertedById: number | null;
  convertedByName?: string | null;
  status:
    | "new"
    | "follow_up"
    | "visited"
    | "converted"
    | "processing"
    | "completed"
    | "exhausted"
    | "lost";
  salesOrderId: number | null;
  orderNo?: string | null;
  vehicleStage?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  createdById: number | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type LeadPage = {
  items: Lead[];
  total: number;
  page: number;
  pageSize: number;
};
export type LeadCreate = {
  dealershipId: number;
  branchId?: number | null;
  prospectName: string;
  prospectMobile: string;
  altPhone?: string | "" | (any | null);
  email?: (string | null) | "" | (any | null);
  source?:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId: number;
  variant?: string | null;
  preferredColor?: string | null;
  expectedCloseDate?: string | null;
  notes?: string | null;
  testDriveDone?: boolean;
  ownerId?: number;
  visitRemarks?: string | null;
};
export type WorkflowDefinition = {
  stateKey: string;
  initial: string;
  states: {
    key: string;
    label: string;
    terminal?: boolean;
  }[];
  transitions: {
    action: string;
    label: string;
    from: string[];
    to: string;
    requiresComment: boolean;
    system: boolean;
  }[];
};
export type LeadUpdate = {
  prospectName?: string;
  prospectMobile?: string;
  altPhone?: string | "" | (any | null);
  email?: (string | null) | "" | (any | null);
  source?:
    "walk_in" | "phone" | "website" | "social" | "referral" | "event" | "other";
  interestedModelId?: number;
  variant?: string | null;
  preferredColor?: string | null;
  expectedCloseDate?: string | null;
  notes?: string | null;
  testDriveDone?: boolean;
  branchId?: number | null;
  ownerId?: number;
};
export type AuditEntry = {
  id: number;
  occurredAt: string;
  actorId: number | null;
  actorName: string | null;
  entityType: string;
  entityId: string;
  action: string;
  dealershipId: number | null;
  branchId: number | null;
  changes?: any | null;
};
export type WorkflowTransition = {
  id: number;
  action: string;
  fromState: string;
  toState: string;
  comment: string | null;
  actorId: number;
  actorName: string | null;
  occurredAt: string;
};
export type EntityHistory = {
  audit: AuditEntry[];
  transitions: WorkflowTransition[];
};
export type SalesOrder = {
  id: number;
  orderNo: string;
  pboNo: string | null;
  orderType: "pbo" | "cbo";
  onLease: boolean;
  leaseHolder: string | null;
  dealershipId: number;
  branchId: number | null;
  legalEntityId: number | null;
  accountingEntityId: number | null;
  leadId: number | null;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  modelId: number;
  modelName?: string;
  variant: string | null;
  color: string | null;
  unitPrice: string;
  discount: string;
  totalAmount: string;
  bookingAmount: string;
  expectedDeliveryDate: string | null;
  expectedDeliveryByMonth: boolean;
  vehicleId: number | null;
  vehicleLabel?: string | null;
  vehicleStatus?:
    | (
        | "available"
        | "reserved"
        | "booked"
        | "in_transit"
        | "received"
        | "ready_for_delivery"
        | "delivered"
        | "transferred"
        | "hold"
        | null
      )
    | null;
  financingRef: string | null;
  paymentReference: string | null;
  vehicleVin?: string | null;
  vehicleEngineNo?: string | null;
  vehicleReceivedOn?: string | null;
  vehicleDaysInStock?: number | null;
  notes: string | null;
  status: "draft" | "submitted" | "approved" | "delivered" | "cancelled";
  amountReceived?: string;
  balanceDue?: string;
  clearanceStatus?: "none" | "requested" | "approved" | "rejected";
  clearanceRequestedAt?: string | null;
  clearanceRequestedByName?: string | null;
  clearanceRequestNote?: string | null;
  clearanceDecidedAt?: string | null;
  clearanceDecidedByName?: string | null;
  clearanceDecisionNote?: string | null;
  invoiceNo?: string | null;
  invoiceReceivedOn?: string | null;
  invoiceDate?: string | null;
  invoiceDeliveredAt?: string | null;
  invoiceTakenByName?: string | null;
  invoiceTakenByContact?: string | null;
  invoiceTakenByCnic?: string | null;
  invoiceReceivedByName?: string | null;
  invoiceNotes?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerFilerStatus?: string | null;
  customerEmail?: string | null;
  customerAddress?: string | null;
  customerOccupation?: string | null;
  leadNo?: string | null;
  contactName?: string | null;
  paymentInstrument?: string | null;
  paymentInstrumentRef?: string | null;
  paymentInstrumentBank?: string | null;
  conversionNotes?: string | null;
  customerMobile?: string | null;
  referredBy?: string | null;
  customerType?: "individual" | "corporate";
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  paymentType?: ("partial" | "full" | "emi" | null) | null;
  emiPlanId?: number | null;
  emiMonths?: number | null;
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type SalesOrderPage = {
  items: SalesOrder[];
  total: number;
  page: number;
  pageSize: number;
};
export type SalesOrderCreate = {
  dealershipId: number;
  branchId?: number | null;
  pboNo?: string | null;
  customerId: number;
  modelId: number;
  variant?: string | null;
  color?: string | null;
  unitPrice: string;
  discount?: string;
  bookingAmount?: string;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  salespersonId?: number;
  financingRef?: string | null;
  paymentReference?: string | null;
  orderType?: "pbo" | "cbo";
  notes?: string | null;
};
export type SalesOrderUpdate = {
  pboNo?: string | null;
  customerId?: number;
  modelId?: number;
  variant?: string | null;
  color?: string | null;
  unitPrice?: string;
  discount?: string;
  bookingAmount?: string;
  expectedDeliveryDate?: string | null;
  expectedDeliveryByMonth?: boolean;
  salespersonId?: number;
  financingRef?: string | null;
  paymentReference?: string | null;
  orderType?: "pbo" | "cbo";
  notes?: string | null;
  branchId?: number | null;
  filerStatus?: "active" | "inactive";
  customerName?: string | null;
  customerMobile?: string | null;
  customerCnic?: string | null;
  customerNtn?: string | null;
  customerAddress?: string | null;
  customerEmail?: string | null;
  customerOccupation?: string | null;
  companyName?: string | null;
  contactDesignation?: string | null;
  purchaseOrderNo?: string | null;
  referredBy?: string | null;
  bookedOn?: string;
  carReceivedOn?: string;
  onLease?: boolean;
  leaseHolder?: string | null;
};
export type Delivery = {
  id: number;
  deliveryNo: string;
  dealershipId: number;
  branchId: number | null;
  salesOrderId: number;
  orderNo?: string;
  vehicleId: number;
  vehicleLabel?: string;
  customerId: number;
  customerName?: string;
  salespersonId: number;
  salespersonName?: string;
  scheduledDate: string;
  deliveredByName?: string | null;
  deliveredByRole?: string | null;
  deliveredOn: string | null;
  deliveredAt: string | null;
  odometerKm: number | null;
  documentsHandedOver: (
    | "invoice"
    | "registration_book"
    | "warranty_card"
    | "owners_manual"
    | "insurance_cover_note"
  )[];
  accessoriesHandedOver: string[];
  checklist: ("pdi_done" | "documents_ready" | "accessories_fitted")[];
  customerAcknowledged: boolean;
  customerAcknowledgedAt: string | null;
  notes: string | null;
  status: "scheduled" | "delivered" | "cancelled";
  createdAt: string;
  updatedAt: string;
  availableActions: string[];
};
export type DeliveryPage = {
  items: Delivery[];
  total: number;
  page: number;
  pageSize: number;
};
export type StockVehicleUpdate = {
  vin?: string;
  engineNo?: string;
  modelId?: number;
  variant?: string | null;
  color?: string | null;
  modelYear?: number | null;
  notes?: string | null;
  stockRemarks?: string | null;
};
export type Quotation = {
  id: number;
  dealershipId: number;
  branchId: number | null;
  quotationNo: string;
  leadId: number | null;
  customerName?: string | null;
  customerMobile?: string | null;
  customerEmail?: string | null;
  ownerId: number;
  ownerName?: string | null;
  modelId: number;
  modelName?: string | null;
  variantCode: string | null;
  billTo: string | null;
  variant: string | null;
  color: string | null;
  interiorColor?: string | null;
  employeeName?: string | null;
  employeeNo?: string | null;
  referredBy?: string | null;
  taxPaidByCustomer?: boolean;
  taxStatus: "filer" | "non_filer";
  quantity: number;
  unitPrice: string;
  discount: string;
  freightInsurance: string | null;
  withholdingTax: string | null;
  nevLevy?: string | null;
  cvt?: string | null;
  specs?: string | null;
  withholdingTaxNonFiler: string | null;
  totalAmount: string;
  bookingAmount: string | null;
  validUntil: string;
  issuedOn?: string | null;
  deliveryDays: number | null;
  deliveryPeriod: string | null;
  paymentMode: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  createdById: number | null;
  createdByName?: string | null;
  updatedById: number | null;
  updatedByName?: string | null;
};
export type QuotationPage = {
  items: Quotation[];
  total: number;
  page: number;
  pageSize: number;
};
export type QuotationUpdate = {
  modelId?: number;
  customerName?: string;
  customerMobile?: string | "" | (any | null);
  customerEmail?: string | null;
  unitPrice?: string;
  discount?: string;
  bookingAmount?: string;
  variant?: string | null;
  color?: string | null;
  validUntil?: string;
  issuedOn?: string | null;
  notes?: string | null;
  taxStatus?: "filer" | "non_filer";
  variantCode?: string | null;
  billTo?: string | null;
  quantity?: number;
  freightInsurance?: string;
  withholdingTax?: string;
  nevLevy?: string;
  cvt?: string;
  withholdingTaxNonFiler?: string;
  deliveryDays?: number | null;
  deliveryPeriod?: string | null;
  paymentMode?: string | null;
  specs?: string | null;
  interiorColor?: string | null;
  employeeName?: string | null;
  employeeNo?: string | null;
  referredBy?: string | null;
  taxPaidByCustomer?: boolean;
};
export type PpfForm = {
  id: number;
  dealershipId: number;
  branchId: number | null;
  formNo: string;
  leadId: number | null;
  customerName?: string | null;
  customerMobile?: string | null;
  modelId?: number | null;
  modelName?: string | null;
  variant?: string | null;
  color?: string | null;
  ownerId: number;
  ownerName?: string | null;
  pboNo: string | null;
  chassisNo: string | null;
  engineNo: string | null;
  coverage: string;
  coverageDetails: string | null;
  protectionPackage: string | null;
  customerEmail: string | null;
  customerAddress: string | null;
  customerCnic?: string | null;
  salespersonName?: string | null;
  referredBy?: string | null;
  referredAsExecutive?: boolean;
  salesExecutiveName?: string | null;
  extraAmount: string;
  addOns: {
    name: string;
    amount: string;
  }[];
  commissionAmount?: string | null;
  commissionStatus?: ("pending" | "unpaid" | "paid" | null) | null;
  commissionEarnedOn?: string | null;
  receivedAmount?: string;
  balanceAmount?: string;
  handoverOn?: string | null;
  handoverNote?: string | null;
  filmBrand: string | null;
  finish: string;
  warrantyYears: number | null;
  amount: string;
  discount: string;
  totalAmount: string;
  advancePaid: string;
  startDate?: string | null;
  bayStatus?: ("booked" | "received" | "done" | null) | null;
  receivedOn?: string | null;
  finishedOn?: string | null;
  installationDate: string | null;
  notes: string | null;
  extraFields: {
    [key: string]: string;
  };
  createdAt: string;
  updatedAt: string;
  createdById: number | null;
  createdByName?: string | null;
  updatedById: number | null;
  updatedByName?: string | null;
};
export type Ppf20FormPage = {
  items: PpfForm[];
  total: number;
  page: number;
  pageSize: number;
};
export type PpfFormUpdate = {
  pboNo?: string | null;
  chassisNo?: string | null;
  engineNo?: string | null;
  coverage?: string;
  coverageDetails?: string | null;
  protectionPackage?: string;
  customerName?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerCnic?: string;
  salespersonName?: string | null;
  referredBy?: string | null;
  referredAsExecutive?: boolean;
  handoverOn?: string | null;
  handoverNote?: string | null;
  filmBrand?: string | null;
  finish?: string;
  warrantyYears?: number | null;
  amount?: string;
  discount?: string;
  extraAmount?: string;
  addOns?: {
    name: string;
    amount: string;
  }[];
  advancePaid?: string;
  installationDate?: string | null;
  notes?: string | null;
  extraFields?: {
    [key: string]: string;
  };
  modelId?: number | null;
  variant?: string | null;
  color?: string | null;
  slotDate?: string | null;
};
export type VariantCode = {
  id: number;
  dealershipId: number;
  modelId: number | null;
  modelName?: string | null;
  code: string;
  description: string;
  exFactoryPrice?: string | null;
  advanceTaxFiler?: string | null;
  advanceTaxNonFiler?: string | null;
  freightCharges?: string | null;
  nevLevy?: string | null;
  cvt?: string | null;
  specs?: string | null;
  bookingPrice?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};
export type Variant20CodePage = {
  items: VariantCode[];
  total: number;
  page: number;
  pageSize: number;
};
export type VehicleVariantCreate = {
  dealershipId: number;
  code: string;
  description: string;
  modelId?: number | null;
  exFactoryPrice?: string;
  advanceTaxFiler?: string;
  advanceTaxNonFiler?: string;
  freightCharges?: string;
  nevLevy?: string;
  cvt?: string;
  specs?: string | null;
  bookingPrice?: string;
  isActive?: boolean;
};
export type VehicleVariantUpdate = {
  code?: string;
  description?: string;
  modelId?: number | null;
  exFactoryPrice?: string;
  advanceTaxFiler?: string;
  advanceTaxNonFiler?: string;
  freightCharges?: string;
  nevLevy?: string;
  cvt?: string;
  specs?: string | null;
  bookingPrice?: string;
  isActive?: boolean;
};
export const {
  useExportLeadsQuery,
  useLazyExportLeadsQuery,
  useGetLeadSummaryQuery,
  useLazyGetLeadSummaryQuery,
  useEscalateDuplicateLeadMutation,
  useListLeadFollowUpsQuery,
  useLazyListLeadFollowUpsQuery,
  useRecordLeadFollowUpMutation,
  useAddLeadVisitRemarksMutation,
  useCommentOnFollowUpMutation,
  useCorrectLeadDetailsMutation,
  useCorrectLeadConversionMutation,
  useCreateLeadQuotationMutation,
  useGetLeadOrderVehicleQuery,
  useLazyGetLeadOrderVehicleQuery,
  useCreateLeadPpfFormMutation,
  useSetLeadAppointmentMutation,
  useBulkReassignLeadsMutation,
  useReassignLeadMutation,
  useConvertLeadMutation,
  useRaiseSalesOrderMutation,
  useCreateStandaloneQuotationMutation,
  useGetQuotationDocumentQuery,
  useLazyGetQuotationDocumentQuery,
  useListReferrersQuery,
  useLazyListReferrersQuery,
  useListPpfCommissionQuery,
  useLazyListPpfCommissionQuery,
  usePayPpfCommissionMutation,
  useReversePpfCommissionMutation,
  useGetPpfCommissionHistoryQuery,
  useLazyGetPpfCommissionHistoryQuery,
  useGetPpfPaymentsQuery,
  useLazyGetPpfPaymentsQuery,
  useAddPpfPaymentMutation,
  useRemovePpfPaymentMutation,
  useCreateStandalonePpfFormMutation,
  useGetPpfDocumentQuery,
  useLazyGetPpfDocumentQuery,
  useGetPpfCarQuery,
  useLazyGetPpfCarQuery,
  useGetPpfPhotoQuery,
  useLazyGetPpfPhotoQuery,
  useRemovePpfPhotoMutation,
  useAddPpfPhotoMutation,
  useMarkPpfHandoverReceivedMutation,
  useMarkPpfBayReceivedMutation,
  useMarkPpfBayDoneMutation,
  useUndoPpfBayDoneMutation,
  useClosePpfRoMutation,
  useReopenPpfRoMutation,
  useUndoPpfDeliveryMutation,
  useUndoPpfBayReceivedMutation,
  useListPpfSlotsQuery,
  useLazyListPpfSlotsQuery,
  useBookPpfSlotMutation,
  useOpenPpfDayMutation,
  useListPpfDeliveriesQuery,
  useLazyListPpfDeliveriesQuery,
  useDeliverPpfCarMutation,
  useMarkPpfMaintenanceMutation,
  useUpdatePpfSlotMutation,
  useCancelPpfSlotMutation,
  useReceivePpfSlotMutation,
  useUnreceivePpfSlotMutation,
  useFinishPpfSlotMutation,
  useListDeliveryDocumentsQuery,
  useLazyListDeliveryDocumentsQuery,
  useSaveDeliveryDocumentMutation,
  useGetDeliveryDocumentQuery,
  useLazyGetDeliveryDocumentQuery,
  useUpdateDeliveryDocumentMutation,
  useRemoveDeliveryDocumentMutation,
  useGetDocumentTemplateQuery,
  useLazyGetDocumentTemplateQuery,
  useSaveDocumentTemplateMutation,
  useImportVariantCodesMutation,
  useGetSalesDashboardQuery,
  useLazyGetSalesDashboardQuery,
  useGetSalesActionItemsQuery,
  useLazyGetSalesActionItemsQuery,
  useGetSalesTodayQuery,
  useLazyGetSalesTodayQuery,
  useListSalesTeamMembersQuery,
  useLazyListSalesTeamMembersQuery,
  useListDocumentOwnersQuery,
  useLazyListDocumentOwnersQuery,
  useListPpfExecutivesQuery,
  useLazyListPpfExecutivesQuery,
  useGetSalesTeamReportQuery,
  useLazyGetSalesTeamReportQuery,
  useGetSalesTrackRecordQuery,
  useLazyGetSalesTrackRecordQuery,
  useGetLeadsToHandOverQuery,
  useLazyGetLeadsToHandOverQuery,
  useHandOverLeadsMutation,
  useGetOrderSummaryQuery,
  useLazyGetOrderSummaryQuery,
  useExportSalesOrdersQuery,
  useLazyExportSalesOrdersQuery,
  useOrderIntakeQuery,
  useLazyOrderIntakeQuery,
  useListOrderPaymentsQuery,
  useLazyListOrderPaymentsQuery,
  useAddOrderPaymentMutation,
  useClearOrderBalanceMutation,
  useGetOrderEmiQuery,
  useLazyGetOrderEmiQuery,
  useSetOrderEmiMutation,
  useRecordEmiPayOrderMutation,
  useClearEmiPayOrderMutation,
  useSetEmiScheduleMutation,
  useUpdateEmiInstallmentsMutation,
  useSetEmiChequeStatusMutation,
  useCancelOrderMutation,
  useGetOrderCancellationQuery,
  useLazyGetOrderCancellationQuery,
  useMarkRefundChequeReceivedMutation,
  useMarkRefundChequeGivenMutation,
  useUpdateOrderPaymentMutation,
  useRemoveOrderPaymentMutation,
  useGetOrderPdiQuery,
  useLazyGetOrderPdiQuery,
  useRecordOrderPdiMutation,
  useGetAcceptanceNoteQuery,
  useLazyGetAcceptanceNoteQuery,
  useRecordVehicleInvoiceMutation,
  useClearVehicleInvoiceMutation,
  useSetInvoiceDeliveredMutation,
  useCommentOnPdiMutation,
  useRequestDeliveryClearanceMutation,
  useDecideDeliveryClearanceMutation,
  useSetOrderVehicleMutation,
  useListAllocatableVehiclesQuery,
  useLazyListAllocatableVehiclesQuery,
  useAllocateVehicleMutation,
  useReleaseVehicleMutation,
  useAdvanceVehicleStatusMutation,
  useListOrderDeliveriesQuery,
  useLazyListOrderDeliveriesQuery,
  useDeliverOrderMutation,
  useExportStockSheetQuery,
  useLazyExportStockSheetQuery,
  useListVehicleSwapsQuery,
  useLazyListVehicleSwapsQuery,
  useSwapStockVehicleMutation,
  useReceiveStockVehicleMutation,
  useListStockVehiclesQuery,
  useLazyListStockVehiclesQuery,
  useRecordStockVehiclePdiMutation,
  useReceiveIncomingVehicleMutation,
  useGetDeliveryNoteQuery,
  useLazyGetDeliveryNoteQuery,
  useCompleteDeliveryMutation,
  useGetDeliveryPipelineQuery,
  useLazyGetDeliveryPipelineQuery,
  useGetDeliveryReportQuery,
  useLazyGetDeliveryReportQuery,
  useListAccessoriesQuery,
  useLazyListAccessoriesQuery,
  useCreateAccessoryMutation,
  useUpdateAccessoryMutation,
  useListAccessoryStockQuery,
  useLazyListAccessoryStockQuery,
  useAddAccessoryStockMutation,
  useLookupCustomersQuery,
  useLazyLookupCustomersQuery,
  useListAccessoryVouchersQuery,
  useLazyListAccessoryVouchersQuery,
  useCreateAccessoryVoucherMutation,
  useGetAccessoryVoucherQuery,
  useLazyGetAccessoryVoucherQuery,
  useUpdateAccessoryVoucherMutation,
  useConvertAccessoryEstimateMutation,
  useAddAccessoryPaymentMutation,
  useRemoveAccessoryPaymentMutation,
  useListLeaveApplicationsQuery,
  useLazyListLeaveApplicationsQuery,
  useApplyForLeaveMutation,
  useGetLeaveApplicationQuery,
  useLazyGetLeaveApplicationQuery,
  useDecideLeaveApplicationMutation,
  useGetLeaveDocumentQuery,
  useLazyGetLeaveDocumentQuery,
  useListCommissionQuery,
  useLazyListCommissionQuery,
  useReceiveCommissionMonthMutation,
  useSetCommissionRateMutation,
  useReceiveCommissionMutation,
  useUndoCommissionReceivedMutation,
  useListEmiPlansQuery,
  useLazyListEmiPlansQuery,
  useCreateEmiPlanMutation,
  useUpdateEmiPlanMutation,
  useListEmiOrdersQuery,
  useLazyListEmiOrdersQuery,
  useListCancellationsQuery,
  useLazyListCancellationsQuery,
  useListLeadsQuery,
  useLazyListLeadsQuery,
  useCreateLeadMutation,
  useGetLeadWorkflowQuery,
  useLazyGetLeadWorkflowQuery,
  useGetLeadQuery,
  useLazyGetLeadQuery,
  useUpdateLeadMutation,
  useGetLeadHistoryQuery,
  useLazyGetLeadHistoryQuery,
  useTransitionLeadMutation,
  useListSalesOrdersQuery,
  useLazyListSalesOrdersQuery,
  useCreateSalesOrderMutation,
  useGetSalesOrderWorkflowQuery,
  useLazyGetSalesOrderWorkflowQuery,
  useGetSalesOrderQuery,
  useLazyGetSalesOrderQuery,
  useUpdateSalesOrderMutation,
  useGetSalesOrderHistoryQuery,
  useLazyGetSalesOrderHistoryQuery,
  useTransitionSalesOrderMutation,
  useListDeliveriesQuery,
  useLazyListDeliveriesQuery,
  useGetDeliveryWorkflowQuery,
  useLazyGetDeliveryWorkflowQuery,
  useGetDeliveryQuery,
  useLazyGetDeliveryQuery,
  useGetDeliveryHistoryQuery,
  useLazyGetDeliveryHistoryQuery,
  useTransitionDeliveryMutation,
  useGetStockVehicleQuery,
  useLazyGetStockVehicleQuery,
  useUpdateStockVehicleMutation,
  useGetStockVehicleHistoryQuery,
  useLazyGetStockVehicleHistoryQuery,
  useListQuotationsQuery,
  useLazyListQuotationsQuery,
  useGetQuotationQuery,
  useLazyGetQuotationQuery,
  useUpdateQuotationMutation,
  useGetQuotationHistoryQuery,
  useLazyGetQuotationHistoryQuery,
  useListPpfFormsQuery,
  useLazyListPpfFormsQuery,
  useGetPpfFormQuery,
  useLazyGetPpfFormQuery,
  useUpdatePpfFormMutation,
  useDeletePpfFormMutation,
  useGetPpfFormHistoryQuery,
  useLazyGetPpfFormHistoryQuery,
  useListVariantCodesQuery,
  useLazyListVariantCodesQuery,
  useCreateVariantCodeMutation,
  useGetVariantCodeQuery,
  useLazyGetVariantCodeQuery,
  useUpdateVariantCodeMutation,
  useGetVariantCodeHistoryQuery,
  useLazyGetVariantCodeHistoryQuery,
} = injectedRtkApi;
