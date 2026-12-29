import { ColorSelect } from '../components/ColorSelect';
import { filerLabel } from './components/FilerStatusInput';
import { Link } from 'react-router';
import { z } from 'zod';
import { Badge, Button, StatusBadge } from '@/shared/components/ui';
import { usePermission } from '@/shared/hooks';
import {
  dealershipFilter,
  type EntityViewConfig,
  idField,
  muted,
  optionalId,
  optionalText,
  requiredText,
  strong,
} from '@/shared/entity';
import { formatDate, formatDateTime, formatMoney, humanize, isValidPhone, PHONE_ERROR, PHONE_HINT } from '@/shared/lib';
import { BulkTransfer } from './components/BulkTransfer';
import { DuplicateLeadNotice } from './components/DuplicateLeadNotice';
import { SocialVisitNotice } from './components/SocialVisitNotice';
import { formatAppointment, LeadAppointment } from './components/LeadAppointment';
import { LeadConversion } from './components/LeadConversion';
import { LeadConversionEdit } from './components/LeadConversionEdit';
import { LeadDetailsEditor } from './components/LeadDetailsEditor';
import { LeadFollowUps } from './components/LeadFollowUps';
import { LeadModelSelect } from './components/LeadModelSelect';
import { LeadOrder } from './components/LeadOrder';
import { LeadReassign } from './components/LeadReassign';
import { ExportButtons } from '../exports/ExportButtons';
import { PaymentTypeBadge } from './components/PaymentTypeBadge';
import { TemperatureBadge } from './components/TemperatureBadge';
import { LeadStatusSummary } from './components/LeadStatusSummary';
import { VariantPicker } from './components/VariantPicker';
import { LeadDocuments, LeadDocumentsButton } from '../documents';
import { WhatsAppButton } from './components/LeadWhatsApp/LeadWhatsApp';
import { formatExpectedDelivery } from '../orders/components/ExpectedDelivery';
import { useLeadOwnerOptions } from '../team/useLeadOwnerOptions';
import { useSalespersonOptionsFor } from '../team/useSalespersonOptions';
import { LAST_ACTIVITY, labelOf, LEAD_SOURCES, LEAD_STATES, LEAD_TEMPERATURES, OPEN_LEAD_STATES, P, PAYMENT_INSTRUMENTS, showsVisited } from '../permissions';
import {
  type Lead,
  useCreateLeadMutation,
  useGetLeadHistoryQuery,
  useGetLeadQuery,
  useGetLeadWorkflowQuery,
  useListLeadFollowUpsQuery,
  useListLeadsQuery,
  useListPpfFormsQuery,
  useListQuotationsQuery,
  useTransitionLeadMutation,
  useUpdateLeadMutation,
} from '../salesApi';

/**
 * The lead page's follow-ups and documents, requested while the lead loads (same args as
 * LeadFollowUps / LeadDocumentsPanel). Documents only for users who can see some; the server scopes them.
 */
function usePrefetchLeadSections(id: number) {
  const perm = usePermission();
  useListLeadFollowUpsQuery({ id });
  useListQuotationsQuery({ leadId: id, pageSize: 20 }, { skip: !perm.can([P.quotationsViewAll, P.quotationsViewOwn]) });
  useListPpfFormsQuery({ leadId: id, pageSize: 20 }, { skip: !perm.can([P.ppfViewAll, P.ppfViewOwn]) });
}

/** Who works leads before conversion (not the Sales Admin, who sees them only once converted). */
const WORKS_LEADS = [P.leadsViewAll, P.leadsViewOwn];
const AFTER_CONVERSION = ['converted', 'processing', 'completed'];

/**
 * Status filter options; "Visited" only for the CRO and team views (see showsVisited). The Sales Admin
 * sees leads only once converted, so only those statuses.
 */
function useLeadStatusOptions() {
  const perm = usePermission();
  const convertedOnly = !perm.can(WORKS_LEADS);
  return LEAD_STATES.filter((s) => (s !== 'visited' || showsVisited(perm)) && (!convertedOnly || AFTER_CONVERSION.includes(s))).map((s) => ({
    value: s,
    label: humanize(s),
  }));
}
const day = (v: string) => formatDate(v);

/** The day the next follow-up is due: red once due, "Today" on the day. Only for open leads. */
function nextFollowUp(l: Lead) {
  if (!l.nextFollowUpOn || !(OPEN_LEAD_STATES as readonly string[]).includes(l.status)) return muted(null);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const text = l.nextFollowUpOn === today ? 'Today' : formatDate(l.nextFollowUpOn);
  return l.nextFollowUpOn <= today ? <span className="font-semibold text-red-700">{text}{l.nextFollowUpOn < today ? ' (overdue)' : ''}</span> : <span className="text-slate-600">{text}</span>;
}

/** "Converted · Today 3:40 PM", "Logged · 20 Sep": what happened last, and when. */
function lastActivity(l: Lead) {
  const at = new Date(l.updatedAt);
  const day = at.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const yesterday = new Date(Date.now() - 86400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  const when =
    day === today || day === yesterday
      ? `${day === today ? 'Today' : 'Yesterday'} ${at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })}`
      : formatDate(l.updatedAt);
  return (
    <span className="text-slate-600">
      <span className="font-medium text-slate-800">{LAST_ACTIVITY[l.status] ?? 'Updated'}</span> · {when}
    </span>
  );
}

/** Walk-in / first contact: the customer's name, phone and model are required (variant, colour, email at conversion). */
const fields = {
  prospectName: requiredText(),
  prospectMobile: z.string().trim().refine(isValidPhone, PHONE_ERROR),
  altPhone: z.union([z.literal(''), z.string().trim().refine(isValidPhone, PHONE_ERROR)]).optional(),
  email: z.union([z.literal(''), z.email('Enter a valid email address')]).optional(),
  source: z.enum(LEAD_SOURCES.map((s) => s.value) as [string, ...string[]]),
  interestedModelId: idField('Model'),
  variant: optionalText(160),
  preferredColor: optionalText(40),
  notes: optionalText(2000),
  testDriveDone: z.boolean().optional(),
  branchId: optionalId(),
};
// Empty email -> null; no salesperson chosen -> the lead is yours (the server's default).
const nullIfEmpty = (v: Record<string, unknown>) => ({ ...v, email: v.email || null, altPhone: v.altPhone || null, ownerId: v.ownerId || undefined });

export const leadView: EntityViewConfig<Lead> = {
  singular: 'Lead',
  plural: 'Leads',
  basePath: '/sales/leads',
  entityType: 'sales.lead',
  permissions: { view: [P.leadsViewAll, P.leadsViewOwn, P.leadsViewConverted], create: P.leadsCreate, update: [P.leadsUpdate, P.leadsUpdateOwn] },
  scope: { dealershipKey: 'dealershipId', branchKey: 'branchId' },
  ownerKey: 'ownerId',
  // Details are fixed once converted (the Admin works from them).
  canEdit: (l, perm) =>
    (OPEN_LEAD_STATES as readonly string[]).includes(l.status) &&
    (perm.canIn(P.leadsUpdate, l.dealershipId, l.branchId) || (l.ownerId === perm.userId && perm.canIn(P.leadsUpdateOwn, l.dealershipId, l.branchId))),
  list: {
    createLabel: 'New Lead',
    // Latest activity first; the list opens on the last 30 days (an old lead converted today counts as today).
    defaultSort: '-updatedAt',
    dateRange: { label: 'Activity', fromParam: 'activityFrom', toParam: 'activityTo', defaultPreset: (perm) => (perm.can('core.roles.manage') ? 'today' : '30d') },
    searchPlaceholder: 'Search customer name, phone (e.g. 03001234567), PBO, CNIC or chassis',
    // Managers (who see every lead, not being CROs): Leads is the salespeople's leads; the social media ones have their own tab.
    defaults: (perm): Record<string, string> => (perm.can([P.leadsViewAll]) && !perm.can([P.leadsViewSocial]) ? { group: 'salespeople' } : {}),
    // Select several leads and give them to one salesperson / CRO. The Assistant Manager / Manager: any lead;
    // the CRO: own leads and social media ones.
    bulk: {
      // The administrator only looks (no selection boxes); the team leads hand leads over.
      canSelect: (l, perm) =>
        !perm.can('core.roles.manage') &&
        l.status !== 'completed' &&
        (perm.canIn(P.leadsReassign, l.dealershipId, l.branchId) ||
          (perm.canIn(P.leadsTransfer, l.dealershipId, l.branchId) && (l.ownerId === perm.userId || l.source === 'social'))),
      bar: ({ ids, clear }) => <BulkTransfer ids={ids} clear={clear} />,
    },
    // Total leads and the split by status for the chosen period and filters, above the search.
    header: ({ query, periodLabel }) => <LeadStatusSummary query={query} periodLabel={periodLabel} />,
    // The exports sit in the page header, to the left of "New Lead".
    headerActions: ({ query, periodLabel }) => (
      <div className="[&>div]:mb-0">
        <ExportButtons kind="leads" query={query} periodLabel={periodLabel} />
      </div>
    ),
    filters: [
      { param: 'lost', label: 'Lost leads', type: 'select', options: [{ value: 'true', label: 'Show lost leads' }], visible: (perm) => perm.can(WORKS_LEADS) },
      // Approved and completed leads live under Sales orders; this brings them back into the list.
      { param: 'everything', label: 'Approved & completed', type: 'select', options: [{ value: 'true', label: 'Include them' }] },
      { param: 'status', label: 'Status', type: 'select', useOptions: useLeadStatusOptions },
      { param: 'temperature', label: 'Interest', type: 'select', options: LEAD_TEMPERATURES.map((t) => ({ value: t.value, label: t.label })), visible: (perm) => perm.can(WORKS_LEADS) },
      { param: 'followUpDue', label: 'Follow-up due', type: 'boolean', visible: (perm) => perm.can(WORKS_LEADS) },
      { param: 'source', label: 'Source', type: 'select', options: LEAD_SOURCES },
      // The CRO's tabs: social media (Meta ad) leads, or the salespeople's leads.
      { param: 'group', label: 'Leads from', type: 'select', options: [{ value: 'social', label: 'Social media (Meta ads)' }, { value: 'salespeople', label: 'Salespeople (walk-in, calls…)' }, { value: 'all', label: 'All leads' }], visible: (perm) => perm.can([P.leadsViewSocial, P.leadsViewTeam, P.leadsViewAll]) },
      { param: 'ownerId', label: 'Salesperson', type: 'select', useFilteredOptions: useSalespersonOptionsFor, visible: (perm) => perm.can([P.leadsViewAll, P.leadsViewConverted, P.leadsViewTeam]) },
      { param: 'testDriveDone', label: 'Test drive done', type: 'boolean', visible: (perm) => perm.can(WORKS_LEADS) },
      { param: 'escalated', label: 'Sent to AM', type: 'boolean', visible: (perm) => perm.can(WORKS_LEADS) },
      { param: 'upcomingAppointment', label: 'Appointment (today on)', type: 'boolean', visible: (perm) => perm.can(WORKS_LEADS) },
      dealershipFilter,
      // Set by dashboard tiles and "Action needed" links (shown as removable chips).
      { param: 'open', label: 'Open leads only', type: 'hidden', chip: (v) => (v === 'true' ? 'Open leads only' : 'Closed leads only') },
      { param: 'createdOn', label: 'Logged on', type: 'hidden', chip: (v) => `Logged on ${day(v)}` },
      { param: 'createdBefore', label: 'Logged before', type: 'hidden', chip: (v) => `Logged before ${day(v)}` },
      { param: 'convertedFrom', label: 'Converted from', type: 'hidden', chip: (v) => `Converted from ${day(v)}` },
      { param: 'convertedTo', label: 'Converted to', type: 'hidden', chip: (v) => `Converted up to ${day(v)}` },
      { param: 'vehicleStage', label: 'Car', type: 'hidden', chip: (v) => `Car: ${humanize(v).toLowerCase()}` },
      { param: 'appointmentOn', label: 'Appointment on', type: 'hidden', chip: (v) => `Appointment on ${day(v)}` },
    ],
    columns: [
      { key: 'leadNo', header: 'Lead no.', render: (l) => <span className="font-mono text-xs whitespace-nowrap">{l.leadNo ?? '—'}</span> },
      {
        key: 'prospectName',
        header: 'Customer',
        sortKey: 'prospectName',
        render: (l) => (
          <span className="flex max-w-[18rem] flex-wrap items-center gap-x-2 gap-y-1">
            {strong(l.prospectName)}
            {l.escalatedAt && (OPEN_LEAD_STATES as readonly string[]).includes(l.status) && <Badge tone="amber">Sent to AM</Badge>}
            {!!l.previousPurchases && <Badge tone="green">{`Returning customer · ${l.previousPurchases} car${l.previousPurchases > 1 ? 's' : ''} before`}</Badge>}
            {l.customerType === 'corporate' && l.companyName && <Badge tone="blue">{l.companyName}</Badge>}
            {/* A social media lead whose customer visited: dealt with by a salesperson. */}
            {l.source === 'social' && l.dealtByName && <Badge tone="green">{`Social media · Deal by ${l.dealtByName}`}</Badge>}
            {l.appointmentAt && new Date(l.appointmentAt).getTime() >= Date.now() - 3_600_000 && <Badge tone="blue">{formatAppointment(l.appointmentAt)}</Badge>}
          </span>
        ),
      },
      { key: 'prospectMobile', header: 'Phone', render: (l) => l.prospectMobile },
      { key: 'modelName', header: 'Interested in', render: (l) => muted([l.modelName, l.preferredColor].filter(Boolean).join(' · ') || null) },
      { key: 'source', header: 'Source', render: (l) => labelOf(LEAD_SOURCES, l.source) },
      // Social media (Meta ad) leads: the campaign and the customer's city.
      { key: 'campaignName', header: 'Campaign', render: (l) => <span className="inline-block max-w-56 truncate align-bottom text-slate-600" title={l.campaignName ?? undefined}>{l.campaignName ?? '—'}</span>, visible: (perm) => perm.can([P.leadsViewSocial]) },
      { key: 'city', header: 'City', render: (l) => muted(l.city), visible: (perm) => perm.can([P.leadsViewSocial]) },
      // Only for team views: someone who sees only their own leads is always the salesperson.
      { key: 'ownerName', header: 'Salesperson', render: (l) => muted(l.ownerName), visible: (perm) => perm.can([P.leadsViewAll, P.leadsViewConverted, P.leadsViewTeam]) },
      { key: 'followUpCount', header: 'Follow-ups', sortKey: 'followUpCount', className: 'text-right tabular-nums', render: (l) => l.followUpCount },
      { key: 'status', header: 'Status', sortKey: 'status', render: (l) => <StatusBadge status={l.status} /> },
      { key: 'temperature', header: 'Interest', render: (l) => <TemperatureBadge value={l.temperature} /> },
      { key: 'testDriveDone', header: 'Test drive', render: (l) => (l.testDriveDone ? <Badge tone="green">Done</Badge> : <Badge tone="gray">Not yet</Badge>) },
      { key: 'nextFollowUpOn', header: 'Next follow-up', sortKey: 'nextFollowUpOn', render: (l) => nextFollowUp(l) },
      // Partial / full payment, once converted.
      { key: 'paymentType', header: 'Payment', render: (l) => <PaymentTypeBadge type={l.paymentType} /> },
      { key: 'updatedAt', header: 'Last activity', sortKey: 'updatedAt', render: lastActivity },
      // Last column: the lead's Vehicle Quotation / PPF form (issue, view, download, print).
      { key: 'documents', header: 'Documents', className: 'w-px text-right', render: (l) => <LeadDocumentsButton lead={l} /> },
      // At the end of every row: a WhatsApp chat with the customer's number, the message already written.
      { key: 'whatsapp', header: '', className: 'w-px text-right', render: (l) => <WhatsAppButton lead={l} /> },
    ],
  },
  detail: {
    title: (l) => l.prospectName,
    subtitle: (l) => `${l.prospectMobile} · ${labelOf(LEAD_SOURCES, l.source)}`,
    // Assistant Manager / Manager: a mistake made while converting is corrected here (until the order is raised).
    actions: (l, perm) => (
      <span className="flex flex-wrap items-center gap-2">
        <WhatsAppButton lead={l} label />
        {l.status === 'converted' && perm.canIn(P.leadsCorrectConversion, l.dealershipId, l.branchId) && (
          <Link to="?editConversion=1">
            <Button>Edit conversion details</Button>
          </Link>
        )}
      </span>
    ),
    fields: [
      { label: 'Lead no.', value: (l) => (l.leadNo ? <span className="font-mono">{l.leadNo}</span> : null) },
      { label: 'Status', value: (l) => <StatusBadge status={l.status} /> },
      { label: 'Phone', value: (l) => l.prospectMobile },
      { label: 'Other number', value: (l) => l.altPhone },
      { label: 'Email', value: (l) => l.email },
      { label: 'CNIC', value: (l) => l.customerCnic },
      { label: 'NTN', value: (l) => l.customerNtn },
      { label: 'Referred by', value: (l) => l.referredBy },
      { label: 'Filer status', value: (l) => filerLabel(l.customerFilerStatus) },
      { label: 'Address', value: (l) => l.customerAddress },
      { label: 'Occupation', value: (l) => l.customerOccupation },
      {
        label: 'Payment',
        value: (l) =>
          l.paymentType ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <PaymentTypeBadge type={l.paymentType} />
              {l.paymentAmount && <span className="font-medium">{formatMoney(l.paymentAmount)}{l.paymentType === 'partial' && l.vehiclePrice ? ` paid of ${formatMoney(l.vehiclePrice)} · balance ${formatMoney(String(Number(l.vehiclePrice) - Number(l.paymentAmount)))}` : ''}</span>}
              <span className="text-slate-500">{[labelOf(PAYMENT_INSTRUMENTS, l.paymentInstrument), l.paymentInstrumentRef, l.paymentInstrumentBank].filter(Boolean).join(' · ')}</span>
            </span>
          ) : null,
      },
      {
        label: 'Customer history',
        value: (l) =>
          l.previousPurchases ? (
            <Badge tone="green">{`Returning customer: bought ${l.previousPurchases} car${l.previousPurchases > 1 ? 's' : ''} from us before`}</Badge>
          ) : null,
      },
      { label: 'Customer type', value: (l) => (l.customerType === 'corporate' ? 'Corporate' : l.convertedAt ? 'Individual' : null) },
      { label: 'Company', value: (l) => (l.customerType === 'corporate' ? [l.companyName, l.contactDesignation && `contact: ${l.contactDesignation}`].filter(Boolean).join(' · ') : null) },
      { label: 'Purchase order', value: (l) => (l.customerType === 'corporate' ? l.purchaseOrderNo || 'Without a purchase order' : null) },
      { label: 'Lost', value: (l) => (l.lostAt ? `${formatDateTime(l.lostAt)} by ${l.lostByName ?? '—'}${l.lostReason ? ` — ${l.lostReason}` : ''}` : null) },
      { label: 'Salesperson', value: (l) => l.ownerName },
      {
        label: 'Deal by',
        value: (l) => (l.dealtByName ? <span className="inline-flex flex-wrap items-center gap-2"><Badge tone="green">Social media lead · Visited</Badge><span className="font-medium">{l.dealtByName}</span><span className="text-slate-500">dealt with the customer {formatDateTime(l.dealtAt)}</span></span> : null),
      },
      { label: 'Campaign (Meta ad)', value: (l) => l.campaignName },
      { label: 'Ad', value: (l) => l.adName },
      { label: 'City', value: (l) => l.city },
      { label: 'Interested in', value: (l) => [l.modelName, l.variant, l.preferredColor].filter(Boolean).join(' · ') || null },
      { label: 'Interest', value: (l) => <TemperatureBadge value={l.temperature} /> },
      { label: 'Test drive', value: (l) => (l.testDriveDone ? `Done${l.testDriveOn ? ` on ${formatDate(l.testDriveOn)}` : ''}` : 'Not done yet') },
      { label: 'Last follow-up', value: (l) => formatDateTime(l.lastFollowUpAt) },
      { label: 'Next follow-up', value: (l) => (l.nextFollowUpOn && (OPEN_LEAD_STATES as readonly string[]).includes(l.status) ? nextFollowUp(l) : null) },
      { label: 'Appointment', value: (l) => (l.appointmentAt ? `${formatAppointment(l.appointmentAt)}${l.appointmentNote ? ` — ${l.appointmentNote}` : ''}` : null) },
      {
        label: 'Sent to AM',
        value: (l) =>
          l.escalatedAt ? `${formatDateTime(l.escalatedAt)} by ${l.escalatedByName ?? '—'}${l.escalationNote ? ` — ${l.escalationNote}` : ''}` : null,
      },
      { label: 'Expected delivery', value: (l) => formatExpectedDelivery(l.expectedDeliveryDate, l.expectedDeliveryByMonth) },
      { label: 'Converted', value: (l) => (l.convertedAt ? `${formatDateTime(l.convertedAt)} by ${l.convertedByName ?? '—'}` : null) },
      { label: 'Notes', value: (l) => l.notes },
      { label: 'Logged', value: (l) => `${formatDateTime(l.createdAt)}${l.createdByName ? ` by ${l.createdByName}` : ''}` },
    ],
    sections: (l) => (
      <>
        <LeadConversion lead={l} />
        <LeadAppointment lead={l} />
        <LeadReassign lead={l} />
        <LeadConversionEdit lead={l} />
        <LeadDetailsEditor lead={l} />
        {/* Started afresh when the conversion details arrive or change, so the form is filled from them. */}
        <LeadOrder key={[l.id, l.status, l.vehiclePrice, l.paymentAmount, l.paymentInstrumentRef, l.expectedDeliveryDate, l.customerFilerStatus].join('|')} lead={l} />
        <LeadDocuments lead={l} />
        <LeadFollowUps lead={l} />
      </>
    ),
    usePrefetch: usePrefetchLeadSections,
  },
  form: {
    fields: [
      { name: 'dealershipId', label: 'Dealership', type: 'dealership', required: true, mode: 'create', scopePermission: P.leadsCreate },
      // Team leaders (Assistant Manager, Sales Manager) can log a lead for a salesperson.
      { name: 'ownerId', label: 'Salesperson', type: 'select', mode: 'create', useOptions: useLeadOwnerOptions, hint: 'Empty: the lead is yours', visible: (perm) => perm.can([P.leadsViewAll]) },
      { name: 'prospectName', label: 'Customer name', type: 'text', required: true },
      { name: 'prospectMobile', label: 'Contact number', type: 'tel', required: true, placeholder: '03001234567', hint: PHONE_HINT },
      { name: 'altPhone', label: 'Other number (optional)', type: 'tel', placeholder: '0511234567', hint: 'Office, home or a PTCL line' },
      { name: 'source', label: 'Source', type: 'select', required: true, options: LEAD_SOURCES },
      { name: 'email', label: 'Email', type: 'email' },
      // The dealership's own brand only (Hyundai Islamabad: Hyundai models).
      {
        name: 'interestedModelId',
        label: 'Model',
        type: 'custom',
        required: true,
        render: ({ id, value, onChange, invalid, values }) => (
          <LeadModelSelect id={id} value={String(value ?? '')} onChange={onChange} invalid={invalid} dealershipId={Number(values.dealershipId) || null} />
        ),
      },
      // The model's variant codes (Hyundai), or typed. Required only at conversion.
      {
        name: 'variant',
        label: 'Variant',
        type: 'custom',
        hint: 'Can be chosen later; needed to convert',
        render: ({ id, value, onChange, invalid, values }) => (
          <VariantPicker
            id={id}
            value={String(value ?? '')}
            onChange={onChange}
            invalid={invalid}
            modelId={Number(values.interestedModelId) || null}
            dealershipId={Number(values.dealershipId) || null}
          />
        ),
      },
      {
        name: 'preferredColor',
        label: 'Colour',
        type: 'custom',
        render: ({ id, value, onChange, invalid, values }) => (
          <ColorSelect id={id} value={String(value ?? '')} onChange={onChange} invalid={invalid} modelId={Number(values.interestedModelId) || null} modelName={String(values.variant || values.modelName || '')} dealershipId={Number(values.dealershipId) || null} />
        ),
      },
      { name: 'testDriveDone', label: 'Test drive', type: 'boolean', hint: 'Tick if the customer has taken a test drive' },
      { name: 'branchId', label: 'Branch', type: 'branch', dealershipField: 'dealershipId', scopePermission: P.leadsCreate, mode: 'create' },
      { name: 'notes', label: 'Notes', type: 'textarea', span: 2 },
    ],
    defaults: { source: 'walk_in' },
    // A CRO (who works the phone and social leads, without seeing every lead) enters phone calls: Phone is the default, Walk-in is one click away.
    userDefaults: (perm) => (perm.can(P.leadsViewSocial) && !perm.can(P.leadsViewAll) ? { source: 'phone' } : {}),
    // The customer is a social media lead (the CRO's): no new lead; it is now Visited and dealt by this salesperson.
    savedMessage: (saved) => (saved.source === 'social' && saved.dealtByName ? 'This customer is already a social media lead: it is now marked Visited and recorded as dealt with by you. The CRO enters the order details.' : null),
    createSchema: z.object({ dealershipId: idField('Dealership'), ownerId: optionalId(), ...fields }),
    updateSchema: z.object((({ branchId: _b, ...rest }) => rest)(fields)),
    renderConflict: (details, values) =>
      details.socialLead ? <SocialVisitNotice details={details} values={values} /> : <DuplicateLeadNotice details={details} values={values} />,
  },
  api: {
    useList: useListLeadsQuery,
    useGet: useGetLeadQuery,
    useHistory: useGetLeadHistoryQuery,
    create: { useMutation: useCreateLeadMutation, toArg: (v) => ({ leadCreate: nullIfEmpty(v) }) },
    update: { useMutation: useUpdateLeadMutation, toArg: (id, v) => ({ id, leadUpdate: nullIfEmpty(v) }) },
  },
  workflow: {
    useDefinition: useGetLeadWorkflowQuery,
    transition: { useMutation: useTransitionLeadMutation, toArg: (id, action, comment) => ({ id, body: { action, comment } }) },
    // Walk-in salespeople never record visits (the customer is already in the showroom).
    hiddenStates: (perm) => (showsVisited(perm) ? [] : ['visited']),
  },
};
