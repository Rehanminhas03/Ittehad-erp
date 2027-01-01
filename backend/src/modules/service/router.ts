import { buildEntityRouter } from '../../entity/buildEntityRouter';
import { buildLineRouter } from '../../entity/lines';
import { ApiRouter } from '../../http/apiRouter';
import { IdParam, IdQuery, z } from '../../lib/zod';
import {
  estimateEntity,
  estimates,
  inspectionTemplateEntity,
  jobCardEntity,
  jobCards,
  scheduleItemEntity,
  visitEntity,
  visits,
} from './entities';
import { ServicePerm as P } from './permissions';
import {
  AddServiceBody,
  AddServiceResultSchema,
  CheckInCustomerSchema,
  PackageLineSchema,
  PackageLinesBody,
  EstimateCreate,
  EstimateSchema,
  StandaloneEstimateCreate,
  EstimateWorkTypesQuery,
  InspectionBase,
  InspectionItemsUpdate,
  InspectionSchema,
  JobCardLineSchema,
  PartNotIssuedSchema,
  JobCardSchema,
  VehicleScheduleEntrySchema,
  AppointmentRowSchema,
  AppointmentsQuery,
  ReminderCallBody,
  ReminderCallSchema,
  RegisterVehicleBody,
  ServicesDueQuery,
  ServicesDueSchema,
  RegisterVehicleResultSchema,
  VisitPreviewSchema,
} from './schemas';
import * as packages from './packages';
import * as remindersSvc from './reminders';
import * as svc from './service';
import './subscriptions';

const JobCardRead = JobCardSchema.extend({ availableActions: z.array(z.string()) });
const EstimateRead = EstimateSchema.extend({ availableActions: z.array(z.string()) });

const visitActions = new ApiRouter('/service/visits', 'Visit')
  .route({
    method: 'get',
    path: '/find-customer',
    operationId: 'findCheckInCustomer',
    summary: 'Is the customer already known to the dealership? Customers matching a name, phone or CNIC, with their cars',
    permission: P.visitsCreate,
    query: z.object({ dealershipId: IdQuery, q: z.string().trim().max(60) }),
    response: z.array(CheckInCustomerSchema),
    handler: (ctx) => svc.findCustomers(ctx, ctx.query.dealershipId, ctx.query.q),
  })
  .route({
    method: 'get',
    path: '/check-in-preview',
    operationId: 'previewCheckIn',
    summary: 'What check-in would compute for a vehicle (service number, entitlements, owner)',
    permission: P.visitsCreate,
    query: z.object({ vehicleId: IdQuery, dealershipId: IdQuery, customerId: IdQuery.optional() }),
    response: VisitPreviewSchema,
    handler: (ctx) => svc.checkInPreview(ctx, ctx.query.vehicleId, ctx.query.dealershipId, ctx.query.customerId),
  })
  .route({
    method: 'post',
    path: '/:id/job-card',
    operationId: 'openJobCard',
    summary: 'Open the job card for a checked-in visit',
    permission: P.jobCardsCreate,
    params: IdParam,
    response: JobCardRead,
    status: 201,
    handler: (ctx) => svc.openJobCard(ctx, ctx.params.id),
  });

const reminderRouter = new ApiRouter('/service/reminders', 'ServiceReminder')
  .route({
    method: 'get',
    path: '/',
    operationId: 'listServicesDue',
    summary: 'Cars whose next service is due soon or overdue, with the owner, the phone and the calls made',
    permission: P.remindersView,
    query: ServicesDueQuery,
    response: ServicesDueSchema,
    handler: (ctx) => remindersSvc.servicesDue(ctx, ctx.query),
  })
  .route({
    method: 'get',
    path: '/appointments',
    operationId: 'listAppointments',
    summary: 'Appointments booked by the CRO for cars to come in for their service (for the service advisors)',
    permission: P.remindersView,
    query: AppointmentsQuery,
    response: z.array(AppointmentRowSchema),
    handler: (ctx) => remindersSvc.appointments(ctx, ctx.query),
  })
  .route({
    method: 'post',
    path: '/calls',
    operationId: 'recordReminderCall',
    summary: 'Record a call to the customer about a due service',
    permission: P.remindersUpdate,
    body: ReminderCallBody,
    response: z.object({ id: z.number().int() }),
    status: 201,
    handler: (ctx) => remindersSvc.recordReminderCall(ctx, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/calls',
    operationId: 'listReminderCalls',
    summary: 'The calls made about one due service',
    permission: P.remindersView,
    params: IdParam,
    response: z.array(ReminderCallSchema),
    handler: (ctx) => remindersSvc.reminderCalls(ctx, ctx.params.id),
  });

const scheduleRouter = new ApiRouter('/service/vehicles', 'VehicleSchedule')
  .route({
    method: 'post',
    path: '/register',
    operationId: 'registerVehicleAtCheckIn',
    summary: 'Register a car bought elsewhere (and its owner) at check-in, so a visit can be opened',
    permission: P.visitsCreate,
    body: RegisterVehicleBody,
    response: RegisterVehicleResultSchema,
    status: 201,
    handler: (ctx) => svc.registerVehicleAtCheckIn(ctx, ctx.body),
  })
  .route({
  method: 'get',
  path: '/:id/schedule',
  operationId: 'getVehicleServiceSchedule',
  summary: "A vehicle's service schedule (bounded)",
  permission: ['master.vehicles.view', P.visitsView, P.visitsViewOwn, P.visitsCreate],
  params: IdParam,
  response: z.array(VehicleScheduleEntrySchema),
  handler: (ctx) => svc.vehicleServiceSchedule(ctx, ctx.params.id),
});

const packageRouter = new ApiRouter('/service/schedule-items', 'ServicePackage')
  .route({
    method: 'get',
    path: '/:id/includes',
    operationId: 'listServicePackage',
    summary: 'What a periodic service includes: its labour and the parts to replace',
    permission: [P.setupView, P.jobCardsUpdate],
    params: IdParam,
    response: z.array(PackageLineSchema),
    handler: (ctx) => packages.packageLines(ctx, ctx.params.id),
  })
  .route({
    method: 'put',
    path: '/:id/includes',
    operationId: 'setServicePackage',
    summary: 'Replace what a periodic service includes (global service-setup right)',
    permission: P.setupManage,
    params: IdParam,
    body: PackageLinesBody,
    response: z.array(PackageLineSchema),
    handler: (ctx) => packages.setPackageLines(ctx, ctx.params.id, ctx.body.lines),
  });

const jobCardActions = new ApiRouter('/service/job-cards', 'JobCard')
  .route({
    method: 'post',
    path: '/:id/add-service',
    operationId: 'addServiceToJobCard',
    summary: 'Add a periodic service (5,000 km ...) to the job card: its labour, and a parts request for the parts to replace',
    permission: P.jobCardsUpdate,
    params: IdParam,
    body: AddServiceBody,
    response: AddServiceResultSchema,
    handler: (ctx) => packages.addService(ctx, ctx.params.id, ctx.body),
  })
  .route({
    method: 'get',
    path: '/:id/technicians',
    operationId: 'listJobCardTechnicians',
    summary: "Users who can work job cards at the job card's dealership (bounded)",
    permission: P.jobCardsUpdate,
    params: IdParam,
    response: z.array(z.object({ id: z.number().int(), fullName: z.string() })),
    handler: (ctx) => svc.technicianOptions(ctx, ctx.params.id),
  })
  .route({
    method: 'get',
    path: '/:id/parts-not-issued',
    operationId: 'listPartsNotIssued',
    summary: 'Parts of the job card the store has not issued: it cannot be closed or invoiced while there are any',
    permission: P.jobCardsView,
    params: IdParam,
    response: z.array(PartNotIssuedSchema),
    handler: async (ctx) => {
      await jobCards.findVisible(ctx, ctx.params.id);
      return (await import('../parts/autoRequest')).partsNotIssued(ctx, ctx.params.id);
    },
  })
  .route({
    method: 'post',
    path: '/:id/lines/:lineId/done',
    operationId: 'setJobCardLineDone',
    summary: 'Mark a job card line done / not done',
    permission: P.jobCardsWork,
    params: IdParam.extend({ lineId: z.coerce.number().int().positive() }),
    body: z.object({ done: z.boolean() }),
    response: JobCardLineSchema,
    handler: (ctx) => svc.setLineDone(ctx, ctx.params.id, ctx.params.lineId, ctx.body.done),
  })
  .route({
    method: 'get',
    path: '/:id/inspection',
    operationId: 'getJobCardInspection',
    summary: "The job card's inspection with its checklist (null if not started)",
    permission: P.inspectionsView,
    params: IdParam,
    response: InspectionBase.nullable(),
    handler: (ctx) => svc.getInspection(ctx, ctx.params.id),
  })
  .route({
    method: 'post',
    path: '/:id/inspection',
    operationId: 'startInspection',
    summary: 'Start the inspection (checklist seeded from the template)',
    permission: P.inspectionsCreate,
    params: IdParam,
    response: InspectionSchema,
    status: 201,
    handler: async (ctx) => (await svc.startInspection(ctx, ctx.params.id))!,
  })
  .route({
    method: 'put',
    path: '/:id/inspection/items',
    operationId: 'recordInspection',
    summary: 'Record inspection findings',
    permission: P.inspectionsUpdate,
    params: IdParam,
    body: InspectionItemsUpdate,
    response: InspectionSchema,
    handler: async (ctx) => (await svc.recordInspection(ctx, ctx.params.id, ctx.body))!,
  })
  .route({
    method: 'post',
    path: '/:id/inspection/complete',
    operationId: 'completeInspection',
    summary: 'Complete the inspection (all items checked)',
    permission: P.inspectionsUpdate,
    params: IdParam,
    response: InspectionSchema,
    handler: async (ctx) => (await svc.completeInspection(ctx, ctx.params.id))!,
  })
  .route({
    method: 'post',
    path: '/:id/estimates',
    operationId: 'createEstimate',
    summary: 'Create a draft estimate for a job card (optionally from inspection findings)',
    permission: P.estimatesCreate,
    params: IdParam,
    body: EstimateCreate.omit({ jobCardId: true }),
    response: EstimateRead,
    status: 201,
    handler: (ctx) => svc.createEstimate(ctx, ctx.params.id, { ...ctx.body, jobCardId: ctx.params.id }),
  });

/** An estimate made on its own, without a job card. */
const estimateActions = new ApiRouter('/service/estimates', 'Estimate').route({
  method: 'post',
  path: '/standalone',
  operationId: 'createStandaloneEstimate',
  summary: 'Create a draft estimate without a job card (the customer and the car are typed on it)',
  permission: P.estimatesCreate,
  body: StandaloneEstimateCreate,
  response: EstimateRead,
  status: 201,
  handler: (ctx) => svc.createStandaloneEstimate(ctx, ctx.body),
}).route({
  method: 'get',
  path: '/work-types',
  operationId: 'listEstimateWorkTypes',
  summary: 'The work types used on the dealership\'s estimates (General repair, Periodic maintenance, Body shop and those typed in)',
  permission: [P.estimatesCreate, P.estimatesView],
  query: EstimateWorkTypesQuery,
  response: z.array(z.string()),
  handler: (ctx) => svc.estimateWorkTypes(ctx, ctx.query.dealershipId),
});

export const serviceRouters = [
  visitActions,
  scheduleRouter,
  reminderRouter,
  jobCardActions,
  packageRouter,
  buildEntityRouter(scheduleItemEntity).router,
  buildEntityRouter(inspectionTemplateEntity).router,
  buildEntityRouter(visitEntity, visits).router,
  buildLineRouter(svc.jobCardLines.config, svc.jobCardLines).router,
  buildEntityRouter(jobCardEntity, jobCards).router,
  estimateActions,
  buildLineRouter(svc.estimateLines.config, svc.estimateLines).router,
  buildEntityRouter(estimateEntity, estimates).router,
];
