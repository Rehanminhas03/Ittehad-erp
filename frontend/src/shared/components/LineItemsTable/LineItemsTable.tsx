import { type ReactNode, useState } from 'react';
import { Button, Input, Select } from '@/shared/components/ui';
import { formatMoney } from '@/shared/lib';

/** The common shape of document lines (estimate, job card, purchase order, transfer, invoice...). */
export interface DocumentLine {
  id: number;
  kind?: string;
  description: string;
  partNo?: string | null;
  quantity: string;
  unitPrice?: string | null;
  /** A discount on the line in percent (the amount is already net of it). */
  discountPercent?: string | null;
  amount?: string | null;
}

export interface LineDraft {
  kind: string;
  description: string;
  partNo: string;
  quantity: string;
  unitPrice: string;
  /** Discount in percent, e.g. "2" or "2.5"; empty: none. */
  discountPercent: string;
}

export interface LineItemsTableProps<L extends DocumentLine> {
  lines: L[];
  /** Line kinds offered in the add row (omit to hide the kind column). */
  kinds?: { value: string; label: string }[];
  editable: boolean;
  /** Price and amount columns (false for quantity-only documents such as transfers). Default true. */
  priced?: boolean;
  /** Price is optional (e.g. adjustment cost defaults to the average cost). */
  priceOptional?: boolean;
  priceLabel?: string;
  /** Lines are entered by part number; the server fills the description from the catalogue. */
  descriptionFromPart?: boolean;
  /** Allow negative quantities (e.g. stock adjustments). */
  allowNegative?: boolean;
  /** Price offered for a new line of this kind (e.g. the labour rate). */
  defaultPrice?: (kind: string) => string;
  onAdd?: (draft: LineDraft) => Promise<unknown>;
  onUpdate?: (id: number, draft: LineDraft) => Promise<unknown>;
  onRemove?: (id: number) => Promise<unknown>;
  /** Per-line lock (e.g. customer-approved work); locked lines show the reason instead of actions. */
  lineLocked?: (line: L) => string | null;
  /** A locked line that can still be removed (e.g. an approved part the store never issued). */
  lockedRemovable?: (line: L) => boolean;
  /** Extra trailing cell per line (status, done toggle, received quantity...). */
  renderExtra?: (line: L) => ReactNode;
  extraHeader?: string;
  /** A note under the description (source, free/warranty...). */
  rowNote?: (line: L) => ReactNode;
  showTotal?: boolean;
  /** A helper above the add row for the chosen kind (e.g. search the parts catalogue, pick a scheduled service); it fills the draft. */
  addHelper?: (kind: string, fill: (patch: Partial<LineDraft>) => void) => ReactNode;
  /** How the part number is filled for a kind: 'auto' (from the store, when the part is picked), 'none' (no part: labour, outside work) or 'manual' (default). */
  partNoField?: (kind: string) => 'auto' | 'none' | 'manual';
  /** The description's hint for a kind. */
  descriptionHint?: (kind: string) => string;
  /** A "Disc. %" column: type 1, 2, 3 ... and the amount is worked out less that discount. */
  discountable?: boolean;
  /**
   * "+ Add row" under the lines: opens a row to search a part (by number or name) and pick it. Picking adds the line
   * straight away, filled from the store, and leaves a fresh empty row for the next part.
   */
  partRows?: {
    /** The kinds a picked item can be (part, lubricant, accessory), chosen in the row; omit to take the kind from the picked part. */
    kinds?: { value: string; label: string }[];
    /** The search box; `onPick` gets the part number, description and price (and the kind, when the part tells it). */
    picker: (kind: string, onPick: (patch: Pick<LineDraft, 'partNo' | 'description' | 'unitPrice'> & { kind?: string }) => void) => ReactNode;
    /** Always shown, right under the lines and above the add row (no "+ Add row" button). */
    alwaysOpen?: boolean;
  };
  /** The add helper (e.g. "+ Add a periodic service") under the add row instead of above it. */
  helperBelow?: boolean;
  /** A note under a line's price / amount (e.g. the price without tax). */
  priceNote?: (line: L) => ReactNode;
  amountNote?: (line: L) => ReactNode;
  /**
   * The price in three columns: without tax | sales tax | with tax. The price entered and kept is the one with tax;
   * `split` works out the two others for a kind (null: no sales tax on it, e.g. labour).
   */
  /** Goods priced without tax: the tax and the price with tax are shown after the price (null: no tax on this kind). */
  taxSplit?: { label: string; /** What the price is, for the headings (default "Price"), e.g. "Unit cost". */ priceName?: string; split: (kind: string, withoutTax: number) => { tax: number; total: number } | null };
  /** The footer shows the total without tax, the sales tax and the total with it (instead of one total). */
  taxTotals?: { label: string; of: (lines: L[]) => { net: number; tax: number; total: number } };
}

/** "Lubricants (engine oil, oil filter ...)" -> "Lubricants": the kind column stays narrow. */
const shortKind = (label: string) => label.replace(/\s*\(.*$/, '');

const empty = (kind = ''): LineDraft => ({ kind, description: '', partNo: '', quantity: '1', unitPrice: '', discountPercent: '' });
const toDraft = (l: DocumentLine): LineDraft => ({
  kind: l.kind ?? '',
  description: l.description,
  partNo: l.partNo ?? '',
  quantity: l.quantity,
  unitPrice: l.unitPrice ?? '',
  discountPercent: Number(l.discountPercent ?? 0) > 0 ? String(Number(l.discountPercent)) : '',
});
const pctOk = (v: string) => v.trim() === '' || (/^\d{1,3}(\.\d{1,2})?$/.test(v.trim().replace('%', '')) && Number(v.replace('%', '')) <= 100);
const clean = (v: string) => v.replace(/,/g, '').trim();

/**
 * Editable document lines. Amounts shown while typing are a preview; the server computes the
 * stored amount (exact decimal arithmetic) and the document total.
 */
export function LineItemsTable<L extends DocumentLine>(props: LineItemsTableProps<L>) {
  const {
    lines,
    kinds,
    editable,
    priced = true,
    priceOptional,
    priceLabel = 'Price',
    descriptionFromPart,
    allowNegative,
    onAdd,
    onUpdate,
    onRemove,
    lineLocked,
    renderExtra,
    extraHeader,
    rowNote,
    discountable,
  } = props;
  const showTotal = (props.showTotal ?? true) && priced;
  const [draft, setDraft] = useState<LineDraft>(empty(kinds?.[0]?.value));
  const [editing, setEditing] = useState<{ id: number; draft: LineDraft } | null>(null);
  const [busy, setBusy] = useState(false);
  // The part row opened by "+ Add row": its kind, and the quantity / discount typed before the part is picked.
  const freshPartRow = () => ({ kind: props.partRows?.kinds?.[0]?.value ?? 'part', quantity: '1', discountPercent: '' });
  const [openRow, setPartRow] = useState<{ kind: string; quantity: string; discountPercent: string } | null>(null);
  const partRow = openRow ?? (props.partRows?.alwaysOpen ? freshPartRow() : null);
  const openPartRow = () => setPartRow(freshPartRow());
  const total = lines.reduce((s, l) => s + Math.round(Number(l.amount ?? 0) * 100), 0) / 100;

  const taxed = props.taxTotals?.of(lines);
  const footer = taxed
    ? [
        { label: 'Total without tax', value: taxed.net },
        { label: props.taxTotals!.label, value: taxed.tax },
        { label: 'Total with tax', value: taxed.total },
      ]
    : [{ label: 'Total', value: total }];

  const qtyOk = (q: string) => /^-?\d+(\.\d{1,2})?$/.test(q.trim()) && (allowNegative ? Number(q) !== 0 : Number(q) > 0);
  const priceOk = (p: string) => (priceOptional && clean(p) === '') || /^\d+(\.\d{1,2})?$/.test(clean(p));
  const valid = (d: LineDraft) =>
    (descriptionFromPart ? d.partNo.trim().length >= 2 : d.description.trim().length >= 2) && (props.partNoField?.(d.kind) !== 'auto' || d.partNo.trim().length >= 2) && qtyOk(d.quantity) && (!priced || priceOk(d.unitPrice)) && (!discountable || pctOk(d.discountPercent));
  const preview = (d: LineDraft) => {
    const v = Number(d.quantity) * Number(clean(d.unitPrice)) * (1 - (Number(d.discountPercent.replace('%', '')) || 0) / 100);
    return Number.isFinite(v) && clean(d.unitPrice) !== '' ? v.toFixed(2) : '';
  };

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    try {
      await fn();
      after?.();
    } catch {
      // The caller shows the error (toast); keep the user's input.
    } finally {
      setBusy(false);
    }
  }

  // Switching kind in the add row offers that kind's default price (e.g. the labour rate) if none typed.
  const setKind = (kind: string) => setDraft({ ...draft, kind, description: '', partNo: '', unitPrice: props.defaultPrice?.(kind) || '' });

  const editorCells = (d: LineDraft, set: (d: LineDraft) => void, onKind?: (kind: string) => void, isNew = false) => (
    <>
      {kinds && (
        <td className="py-1.5 pr-2">
          <Select value={d.kind} onChange={(e) => (onKind ? onKind(e.target.value) : set({ ...d, kind: e.target.value }))} className="w-28 py-1 text-xs" aria-label="Kind">
            {kinds.map((k) => (
              <option key={k.value} value={k.value}>
                {shortKind(k.label)}
              </option>
            ))}
          </Select>
        </td>
      )}
      <td className="py-1.5 pr-2">
        {descriptionFromPart ? (
          <span className="text-xs text-slate-400">{isNew ? 'From the catalogue' : d.description}</span>
        ) : (
          <Input value={d.description} onChange={(e) => set({ ...d, description: e.target.value })} className="py-1 text-xs" placeholder={props.descriptionHint?.(d.kind) ?? 'Description'} aria-label="Description" />
        )}
      </td>
      <td className="py-1.5 pr-2">
        {props.partNoField?.(d.kind) === 'none' ? (
          <span className="text-xs text-slate-300">—</span>
        ) : props.partNoField?.(d.kind) === 'auto' ? (
          <span className="block font-mono text-xs text-slate-600">{d.partNo || <span className="font-sans text-slate-400">From the store</span>}</span>
        ) : (
          <Input
            value={d.partNo}
            onChange={(e) => set({ ...d, partNo: e.target.value })}
            className="py-1 text-xs"
            placeholder={descriptionFromPart ? 'Part no. *' : 'Part no.'}
            aria-label="Part number"
          />
        )}
      </td>
      <td className="py-1.5 pr-2">
        <Input value={d.quantity} onChange={(e) => set({ ...d, quantity: e.target.value })} className="w-20 py-1 text-right text-xs" inputMode="decimal" aria-label="Quantity" />
      </td>
      {priced && (
        <>
          <td className="py-1.5 pr-2">
            <Input
              value={d.unitPrice}
              onChange={(e) => set({ ...d, unitPrice: e.target.value })}
              className="w-28 py-1 text-right text-xs"
              inputMode="decimal"
              placeholder={priceOptional ? 'Average' : '0.00'}
              aria-label={priceLabel}
            />
          </td>
          {props.taxSplit && <TaxCells split={props.taxSplit.split(d.kind, Number(clean(d.unitPrice)))} price={clean(d.unitPrice)} muted />}
          {discountable && (
            <td className="py-1.5 pr-2">
              <Input
                value={d.discountPercent}
                onChange={(e) => set({ ...d, discountPercent: e.target.value })}
                className="w-16 py-1 text-right text-xs"
                inputMode="decimal"
                placeholder="%"
                aria-label="Discount in percent"
              />
            </td>
          )}
          <td className="py-1.5 pr-2 text-right text-xs text-slate-400 tabular-nums">{preview(d) && formatMoney(preview(d))}</td>
        </>
      )}
    </>
  );

  // A part picked in the part row: added at once, then the row is empty again for the next one.
  const addPicked = ({ kind, ...patch }: Pick<LineDraft, 'partNo' | 'description' | 'unitPrice'> & { kind?: string }) => {
    if (!partRow || !onAdd) return;
    const d: LineDraft = { kind: props.partRows?.kinds ? partRow.kind : (kind ?? partRow.kind), quantity: qtyOk(partRow.quantity) ? partRow.quantity : '1', discountPercent: pctOk(partRow.discountPercent) ? partRow.discountPercent : '', ...patch };
    if (!valid(d)) return;
    void run(() => onAdd(d), () => setPartRow((r) => r && { ...r, quantity: '1', discountPercent: '' }));
  };

  const cols = (kinds ? 1 : 0) + 3 + (priced ? (props.taxSplit ? 4 : 2) : 0) + (priced && discountable ? 1 : 0) + (renderExtra ? 1 : 0) + (editable ? 1 : 0);

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs font-medium tracking-wide text-slate-500">
            {kinds && <th className="w-28 py-1.5 pr-2 font-medium">Kind</th>}
            <th className="py-1.5 pr-2 font-medium">Description</th>
            <th className="py-1.5 pr-2 font-medium">Part no.</th>
            <th className="py-1.5 pr-2 text-right font-medium">Qty</th>
            {priced && (
              <>
                <th className="py-1.5 pr-2 text-right font-medium">{props.taxSplit ? `${props.taxSplit.priceName ?? 'Price'} without tax` : priceLabel}</th>
                {props.taxSplit && (
                  <>
                    <th className="py-1.5 pr-2 text-right font-medium">{props.taxSplit.label}</th>
                    <th className="py-1.5 pr-2 text-right font-medium">{`${props.taxSplit.priceName ?? 'Price'} with tax`}</th>
                  </>
                )}
                {discountable && <th className="py-1.5 pr-2 text-right font-medium">Disc. %</th>}
                <th className="py-1.5 pr-2 text-right font-medium">{props.taxTotals ? 'Amount without tax' : 'Amount'}</th>
              </>
            )}
            {renderExtra && <th className="py-1.5 pr-2 font-medium">{extraHeader}</th>}
            {editable && <th className="py-1.5" />}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map((l) => {
            const locked = lineLocked?.(l) ?? null;
            if (editing?.id === l.id) {
              return (
                <tr key={l.id}>
                  {editorCells(editing.draft, (d) => setEditing({ id: l.id, draft: d }))}
                  {renderExtra && <td />}
                  <td className="py-1.5 whitespace-nowrap">
                    <Button size="sm" disabled={!valid(editing.draft) || busy} onClick={() => void run(() => onUpdate!(l.id, editing.draft), () => setEditing(null))}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </td>
                </tr>
              );
            }
            return (
              <tr key={l.id} className="align-top">
                {kinds && <td className="py-1.5 pr-2 text-xs whitespace-nowrap text-slate-500">{shortKind(kinds.find((k) => k.value === l.kind)?.label ?? l.kind ?? '')}</td>}
                <td className="py-1.5 pr-2 text-slate-800">
                  {l.description}
                  {rowNote?.(l) && <div className="text-xs text-slate-500">{rowNote(l)}</div>}
                </td>
                <td className="py-1.5 pr-2 font-mono text-xs text-slate-500">{l.partNo ?? ''}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{Number(l.quantity)}</td>
                {priced && (
                  <>
                    <td className="py-1.5 pr-2 text-right tabular-nums">
                      {l.unitPrice == null ? '—' : formatMoney(l.unitPrice)}
                      {props.priceNote?.(l) && <div className="text-[11px] whitespace-nowrap text-slate-500">{props.priceNote(l)}</div>}
                    </td>
                    {props.taxSplit && <TaxCells split={l.unitPrice == null ? null : props.taxSplit.split(l.kind ?? '', Number(l.unitPrice))} price={l.unitPrice ?? ''} />}
                    {discountable && <td className="py-1.5 pr-2 text-right tabular-nums text-slate-600">{Number(l.discountPercent ?? 0) > 0 ? `${Number(l.discountPercent)}%` : ''}</td>}
                    <td className="py-1.5 pr-2 text-right font-medium tabular-nums">
                      {l.amount == null ? '—' : formatMoney(l.amount)}
                      {props.amountNote?.(l) && <div className="text-[11px] font-normal whitespace-nowrap text-slate-500">{props.amountNote(l)}</div>}
                    </td>
                  </>
                )}
                {renderExtra && <td className="py-1.5 pr-2">{renderExtra(l)}</td>}
                {editable && (
                  <td className="py-1.5 whitespace-nowrap text-right">
                    {locked ? (
                      <>
                        <span className="text-xs text-slate-400" title={locked}>
                          Locked
                        </span>
                        {onRemove && props.lockedRemovable?.(l) && (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => onRemove(l.id))}>
                            Remove
                          </Button>
                        )}
                      </>
                    ) : (
                      <>
                        {onUpdate && (
                          <Button size="sm" variant="ghost" onClick={() => setEditing({ id: l.id, draft: toDraft(l) })}>
                            Edit
                          </Button>
                        )}
                        {onRemove && (
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => onRemove(l.id))}>
                            Remove
                          </Button>
                        )}
                      </>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
          {lines.length === 0 && (
            <tr>
              <td colSpan={cols} className="py-4 text-center text-sm text-slate-500">
                No lines yet.
              </td>
            </tr>
          )}
          {props.partRows?.alwaysOpen && (
            <>
          {editable && onAdd && props.partRows && partRow && (
            <tr className="bg-brand-50/40">
              {kinds && props.partRows.kinds && (
                <td className="py-1.5 pr-2">
                  <Select value={partRow.kind} onChange={(e) => setPartRow({ ...partRow, kind: e.target.value })} className="py-1 text-xs" aria-label="Kind of item">
                    {props.partRows.kinds.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </Select>
                </td>
              )}
              <td className="py-1.5 pr-2" colSpan={2 + (kinds && !props.partRows.kinds ? 1 : 0)}>
                {props.partRows.picker(partRow.kind, addPicked)}
              </td>
              <td className="py-1.5 pr-2">
                <Input value={partRow.quantity} onChange={(e) => setPartRow({ ...partRow, quantity: e.target.value })} className="w-20 py-1 text-right text-xs" inputMode="decimal" aria-label="Quantity of the part" />
              </td>
              {priced && (
                <>
                  <td className="py-1.5 pr-2 text-right text-xs text-slate-400" colSpan={props.taxSplit ? 3 : 1}>From the store</td>
                  {discountable && (
                    <td className="py-1.5 pr-2">
                      <Input value={partRow.discountPercent} onChange={(e) => setPartRow({ ...partRow, discountPercent: e.target.value })} className="w-16 py-1 text-right text-xs" inputMode="decimal" placeholder="%" aria-label="Discount on the part in percent" />
                    </td>
                  )}
                  <td />
                </>
              )}
              {renderExtra && <td />}
              <td className="py-1.5 text-right">
                {!props.partRows.alwaysOpen && (
                  <Button size="sm" variant="ghost" onClick={() => setPartRow(null)} aria-label="Close the part row">
                    ×
                  </Button>
                )}
              </td>
            </tr>
          )}
            </>
          )}
          {!props.helperBelow && (
            <>
          {editable && onAdd && props.addHelper && (
            <tr className="bg-slate-50/60">
              <td colSpan={cols} className="pt-2 pb-0">
                {props.addHelper(draft.kind, (patch) => setDraft((d) => ({ ...d, ...patch })))}
              </td>
            </tr>
          )}
            </>
          )}
          {editable && onAdd && (
            <tr className="bg-slate-50/60">
              {editorCells(draft, setDraft, setKind, true)}
              {renderExtra && <td />}
              <td className="py-1.5">
                <Button size="sm" disabled={!valid(draft) || busy} onClick={() => void run(() => onAdd(draft), () => setDraft(empty(draft.kind)))}>
                  Add
                </Button>
              </td>
            </tr>
          )}
          {props.helperBelow && (
            <>
          {editable && onAdd && props.addHelper && (
            <tr className="bg-slate-50/60">
              <td colSpan={cols} className="pt-2 pb-0">
                {props.addHelper(draft.kind, (patch) => setDraft((d) => ({ ...d, ...patch })))}
              </td>
            </tr>
          )}
            </>
          )}
          {!props.partRows?.alwaysOpen && (
            <>
          {editable && onAdd && props.partRows && partRow && (
            <tr className="bg-brand-50/40">
              {kinds && props.partRows.kinds && (
                <td className="py-1.5 pr-2">
                  <Select value={partRow.kind} onChange={(e) => setPartRow({ ...partRow, kind: e.target.value })} className="py-1 text-xs" aria-label="Kind of item">
                    {props.partRows.kinds.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </Select>
                </td>
              )}
              <td className="py-1.5 pr-2" colSpan={2 + (kinds && !props.partRows.kinds ? 1 : 0)}>
                {props.partRows.picker(partRow.kind, addPicked)}
              </td>
              <td className="py-1.5 pr-2">
                <Input value={partRow.quantity} onChange={(e) => setPartRow({ ...partRow, quantity: e.target.value })} className="w-20 py-1 text-right text-xs" inputMode="decimal" aria-label="Quantity of the part" />
              </td>
              {priced && (
                <>
                  <td className="py-1.5 pr-2 text-right text-xs text-slate-400" colSpan={props.taxSplit ? 3 : 1}>From the store</td>
                  {discountable && (
                    <td className="py-1.5 pr-2">
                      <Input value={partRow.discountPercent} onChange={(e) => setPartRow({ ...partRow, discountPercent: e.target.value })} className="w-16 py-1 text-right text-xs" inputMode="decimal" placeholder="%" aria-label="Discount on the part in percent" />
                    </td>
                  )}
                  <td />
                </>
              )}
              {renderExtra && <td />}
              <td className="py-1.5 text-right">
                {!props.partRows.alwaysOpen && (
                  <Button size="sm" variant="ghost" onClick={() => setPartRow(null)} aria-label="Close the part row">
                    ×
                  </Button>
                )}
              </td>
            </tr>
          )}
          {editable && onAdd && props.partRows && !props.partRows.alwaysOpen && (
            <tr>
              <td colSpan={cols} className="pt-2 pb-1 text-left">
                <Button size="sm" variant="secondary" disabled={busy} onClick={openPartRow}>
                  + Add row
                </Button>
                <span className="ml-2 text-xs text-slate-500">{partRow ? 'Search the part by number or name and choose it: it is added with its price, and a new empty row is ready for the next one.' : 'Add a part: search it by number or name.'}</span>
              </td>
            </tr>
          )}
            </>
          )}
        </tbody>
        {showTotal && (
          <tfoot>
            {footer.map((f, i) => (
              <tr key={f.label} className={i === 0 ? 'border-t border-slate-200' : undefined}>
                <td colSpan={(kinds ? 1 : 0) + 4 + (discountable ? 1 : 0) + (props.taxSplit ? 2 : 0)} className="py-1.5 pr-2 text-right text-xs font-medium tracking-wide text-slate-500">
                  {f.label}
                </td>
                <td className={`py-1.5 pr-2 text-right tabular-nums ${i === footer.length - 1 ? 'font-semibold' : ''}`}>{formatMoney(f.value.toFixed(2))}</td>
              </tr>
            ))}
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Price without tax and the sales tax, worked out from the price with tax (blank for a kind without sales tax). */
/** After the price (without tax): the sales tax, and the price with it. */
function TaxCells({ split, price, muted }: { split: { tax: number; total: number } | null; price: string; muted?: boolean }) {
  const has = price !== '' && Number.isFinite(Number(price));
  const cls = `py-1.5 pr-2 text-right tabular-nums ${muted ? 'text-xs text-slate-400' : ''}`;
  return (
    <>
      <td className={`${cls} ${muted ? '' : 'text-slate-500'}`}>{!has ? '' : split ? formatMoney(String(split.tax)) : '—'}</td>
      <td className={cls}>{!has ? '' : formatMoney(String(split ? split.total : Number(price)))}</td>
    </>
  );
}
