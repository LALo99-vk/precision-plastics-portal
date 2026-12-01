import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, ChevronDown, Download, Loader2, Plus, Trash2 } from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { LoadingState } from '@/components/admin/LoadingState';
import { SetupNotice } from '@/components/admin/SetupNotice';
import { ProductPicker, type PickerProduct } from '@/components/admin/ProductPicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { quotationTemplate } from '@/config/quotationTemplate';
import { amountToWords } from '@/lib/amountToWords';
import { downloadBlob } from '@/lib/generateQuotationPdf';
import { generateInvoicePdf, INVOICE_COPIES, type InvoiceCopy } from '@/lib/generateInvoicePdf';
import {
  blankInvoice,
  computeTotals,
  financialYearOf,
  formatINR,
  formatInvoiceNumber,
  GST_RATES,
  INDIAN_STATES,
  isValidGstin,
  lineTaxable,
  newCharge,
  newItem,
  stateByCode,
  stateCodeFromGstin,
  suggestTaxMode,
  TAX_MODE_LABEL,
  type Invoice,
  type InvoiceCharge,
  type InvoiceItem,
  type InvoiceStatus,
  type Party,
  type TaxMode,
} from '@/lib/invoice';
import { getInvoice, InvoicesTableMissing, listInvoices, saveInvoice, suggestNumber } from '@/lib/invoiceApi';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

const nativeSelect =
  'h-10 w-full rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

function Field({ label, htmlFor, hint, error, className, children }: {
  label: string; htmlFor?: string; hint?: string; error?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-foreground">{label}</label>
      {children}
      {error ? (
        <p className="mt-1 text-[12.5px] text-destructive">{error}</p>
      ) : hint ? (
        <p className="mt-1 text-[12.5px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-[2px] border border-border bg-card">
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3">
        <h2 className="text-[15px] font-semibold text-crest-navy">{title}</h2>
        {aside}
      </div>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

function PartyFields({ idPrefix, party, onChange, buyers }: {
  idPrefix: string; party: Party; onChange: (p: Party) => void; buyers?: Party[];
}) {
  const gstinBad = party.gstin.trim() !== '' && !isValidGstin(party.gstin);
  const set = (patch: Partial<Party>) => onChange({ ...party, ...patch });

  const onName = (name: string) => {
    const match = buyers?.find((b) => b.name.toLowerCase() === name.toLowerCase());
    if (match && !party.address && !party.gstin) onChange({ ...match, name });
    else set({ name });
  };
  const onGstin = (raw: string) => {
    const gstin = raw.toUpperCase().replace(/\s/g, '');
    const code = stateCodeFromGstin(gstin);
    const st = code ? stateByCode(code) : undefined;
    set(st ? { gstin, stateCode: st.code, state: st.name } : { gstin });
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Party name" htmlFor={`${idPrefix}-name`} className="sm:col-span-2">
        <Input
          id={`${idPrefix}-name`}
          value={party.name}
          onChange={(e) => onName(e.target.value)}
          list={buyers ? `${idPrefix}-buyers` : undefined}
          placeholder="Company or customer name"
          autoComplete="off"
        />
        {buyers && (
          <datalist id={`${idPrefix}-buyers`}>
            {buyers.map((b) => <option key={b.name} value={b.name} />)}
          </datalist>
        )}
      </Field>
      <Field label="Address" htmlFor={`${idPrefix}-addr`} className="sm:col-span-2">
        <Textarea
          id={`${idPrefix}-addr`}
          rows={3}
          value={party.address}
          onChange={(e) => set({ address: e.target.value })}
          placeholder="Street, area, city, PIN"
        />
      </Field>
      <Field
        label="GSTIN"
        htmlFor={`${idPrefix}-gstin`}
        error={gstinBad ? 'This doesn’t look like a 15-character GSTIN.' : undefined}
        hint="The state fills in from the GSTIN."
      >
        <Input
          id={`${idPrefix}-gstin`}
          value={party.gstin}
          onChange={(e) => onGstin(e.target.value)}
          placeholder="29ABCDE1234F1Z5"
          maxLength={15}
          className="uppercase tracking-wide"
          aria-invalid={gstinBad}
        />
      </Field>
      <Field label="State" htmlFor={`${idPrefix}-state`}>
        <select
          id={`${idPrefix}-state`}
          className={nativeSelect}
          value={party.stateCode}
          onChange={(e) => {
            const st = stateByCode(e.target.value);
            set({ stateCode: e.target.value, state: st?.name ?? '' });
          }}
        >
          {INDIAN_STATES.map((s) => (
            <option key={s.code} value={s.code}>{s.code} · {s.name}</option>
          ))}
        </select>
      </Field>
      <Field label="Phone" htmlFor={`${idPrefix}-phone`}>
        <Input id={`${idPrefix}-phone`} value={party.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" />
      </Field>
    </div>
  );
}

export default function AdminInvoiceEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const isNew = !id;

  const [inv, setInv] = useState<Invoice>(blankInvoice);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [saving, setSaving] = useState<InvoiceStatus | null>(null);
  const [dirty, setDirty] = useState(false);
  const [buyers, setBuyers] = useState<Party[]>([]);
  const [products, setProducts] = useState<PickerProduct[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const autoNumber = useRef(true);

  // ─── Load ──────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const from = params.get('from');
        let base: Invoice;
        if (id) {
          base = await getInvoice(id);
          autoNumber.current = false;
        } else if (from) {
          const src = await getInvoice(from);
          const fresh = blankInvoice();
          base = { ...src, id: undefined, created_at: undefined, updated_at: undefined, status: 'draft', invoice_date: fresh.invoice_date, meta: { ...src.meta, poNumber: '', poDate: '', lrNumber: '', vehicleNumber: '', ewayBill: '' }, items: src.items.map((it) => ({ ...it, id: crypto.randomUUID() })) };
        } else {
          base = blankInvoice();
        }
        if (!id) {
          const s = await suggestNumber(base.invoice_date);
          base = { ...base, financial_year: s.fy, sequence: s.seq, invoice_number: s.number };
        }
        if (cancelled) return;
        setInv(base);

        // Autofill sources: past buyers and catalogue product names. Failures are non-fatal.
        listInvoices()
          .then((all) => {
            const seen = new Map<string, Party>();
            all.forEach((i) => i.buyer?.name && !seen.has(i.buyer.name.toLowerCase()) && seen.set(i.buyer.name.toLowerCase(), i.buyer));
            if (!cancelled) setBuyers([...seen.values()]);
          })
          .catch(() => {});
        supabase
          .from('products')
          .select('id, name, category')
          .is('deleted_at', null)
          .order('name')
          .then(({ data }) => !cancelled && setProducts((data ?? []) as PickerProduct[]));
      } catch (e) {
        if (e instanceof InvoicesTableMissing) setMissingTable(true);
        else toast.error((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, params]);

  // ─── Edit helpers ──────────────────────────────────────
  const update = useCallback((patch: Partial<Invoice>) => {
    setInv((cur) => ({ ...cur, ...patch }));
    setDirty(true);
  }, []);
  const updateMeta = (patch: Partial<Invoice['meta']>) => update({ meta: { ...inv.meta, ...patch } });
  const updateItem = (itemId: string, patch: Partial<InvoiceItem>) =>
    update({ items: inv.items.map((it) => (it.id === itemId ? { ...it, ...patch } : it)) });
  const addItem = () => {
    const last = inv.items[inv.items.length - 1];
    update({ items: [...inv.items, { ...newItem(), gst: last?.gst ?? 18, unit: last?.unit ?? 'MTR' }] });
  };
  const removeItem = (itemId: string) => update({ items: inv.items.filter((it) => it.id !== itemId) });
  const charges = inv.charges ?? [];
  const updateCharge = (cid: string, patch: Partial<InvoiceCharge>) =>
    update({ charges: charges.map((c) => (c.id === cid ? { ...c, ...patch } : c)) });

  const onDateChange = async (date: string) => {
    update({ invoice_date: date });
    const fy = financialYearOf(date);
    if (autoNumber.current && isNew && fy !== inv.financial_year) {
      try {
        const s = await suggestNumber(date);
        setInv((cur) => ({ ...cur, financial_year: s.fy, sequence: s.seq, invoice_number: s.number }));
      } catch {
        /* keep the typed number */
      }
    }
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const totals = useMemo(() => computeTotals(inv), [inv]);
  const suggested = suggestTaxMode(inv.buyer.stateCode);
  const buyerState = stateByCode(inv.buyer.stateCode)?.name ?? inv.buyer.state;

  // ─── Live preview (debounced; the PDF itself is the preview) ──
  useEffect(() => {
    if (loading || missingTable) return;
    let url: string | null = null;
    let stale = false;
    setPreviewBusy(true);
    const timer = setTimeout(async () => {
      try {
        const blob = await generateInvoicePdf(inv);
        if (stale) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      } finally {
        if (!stale) setPreviewBusy(false);
      }
    }, 450);
    return () => {
      stale = true;
      clearTimeout(timer);
      if (url) setTimeout(() => URL.revokeObjectURL(url!), 2000);
    };
  }, [inv, loading, missingTable]);

  // ─── Validation, save, download ────────────────────────
  const problems = useMemo(() => {
    const list: string[] = [];
    if (!inv.invoice_number.trim()) list.push('Invoice number is empty.');
    if (!inv.buyer.name.trim()) list.push('Add the party name under Billed to.');
    if (inv.buyer.gstin && !isValidGstin(inv.buyer.gstin)) list.push('Billed-to GSTIN is not valid.');
    const filled = inv.items.filter((it) => it.description.trim());
    if (filled.length === 0) list.push('Add at least one item.');
    if (inv.items.some((it) => it.description.trim() && (!it.qty || !it.rate))) list.push('Every item needs a quantity and rate.');
    return list;
  }, [inv]);

  const save = async (status: InvoiceStatus) => {
    if (status !== 'draft' && problems.length) {
      toast.error(problems[0]);
      return;
    }
    setSaving(status);
    try {
      const clean = { ...inv, status, items: inv.items.filter((it) => it.description.trim() || it.rate) };
      const saved = await saveInvoice(clean);
      setInv(saved);
      setDirty(false);
      if (saved.invoice_number !== inv.invoice_number) {
        toast.message(`${inv.invoice_number} was taken, so this was saved as ${saved.invoice_number}.`);
      } else {
        toast.success(status === 'draft' ? `Draft ${saved.invoice_number} saved.` : `${saved.invoice_number} issued.`);
      }
      if (isNew) navigate(`/admin/invoices/${saved.id}`, { replace: true });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(null);
    }
  };

  const download = async (copies: readonly InvoiceCopy[]) => {
    try {
      const blob = await generateInvoicePdf(inv, copies);
      downloadBlob(blob, `Invoice_${inv.invoice_number.replace(/\//g, '-') || 'draft'}.pdf`);
    } catch (e) {
      toast.error('Could not build the PDF: ' + (e as Error).message);
    }
  };

  if (loading) return <AdminLayout><LoadingState message="Opening invoice…" /></AdminLayout>;
  if (missingTable) return <AdminLayout><SetupNotice /></AdminLayout>;

  const taxModes: TaxMode[] = ['cgst_sgst', 'igst', 'none'];

  return (
    <AdminLayout wide>
      {/* Title + actions */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/admin/invoices" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> All invoices
          </Link>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.015em] text-crest-navy sm:text-[28px]">
              {isNew ? 'New Tax Invoice' : 'Tax Invoice'}
            </h1>
            <span className="text-[17px] font-semibold text-crest-maroon">{inv.invoice_number}</span>
            <StatusBadge status={inv.status} />
            {dirty && <span className="text-[13px] text-muted-foreground">Unsaved changes</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => save(inv.status === 'draft' ? 'draft' : inv.status)} disabled={!!saving}>
            {saving && saving !== 'issued' && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {inv.status === 'draft' ? 'Save draft' : 'Save changes'}
          </Button>
          {inv.status === 'draft' && (
            <Button onClick={() => save('issued')} disabled={!!saving}>
              {saving === 'issued' && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Save and issue
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">
                <Download className="mr-1.5 h-4 w-4" /> PDF <ChevronDown className="ml-1 h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem onClick={() => download(['Original for Recipient'])}>Original only</DropdownMenuItem>
              <DropdownMenuItem onClick={() => download(INVOICE_COPIES)}>Original, Duplicate and Triplicate</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Narrow screens: switch between form and preview */}
      <div className="mb-4 inline-flex rounded-[2px] border border-border bg-card p-0.5 xl:hidden" role="tablist">
        {(['edit', 'preview'] as const).map((v) => (
          <button
            key={v}
            role="tab"
            aria-selected={mobileView === v}
            onClick={() => setMobileView(v)}
            className={cn('rounded-[2px] px-4 py-1.5 text-sm', mobileView === v ? 'bg-crest-navy text-white' : 'text-muted-foreground')}
          >
            {v === 'edit' ? 'Details' : 'Preview'}
          </button>
        ))}
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,600px)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,680px)]">
        {/* ─── FORM ─── */}
        <div className={cn('space-y-5', mobileView === 'preview' && 'hidden xl:block')}>
          <Section title="Invoice">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field label="Invoice number" htmlFor="inv-no" hint={isNew ? 'Next number for this year. You can change it.' : undefined}>
                <Input
                  id="inv-no"
                  value={inv.invoice_number}
                  onChange={(e) => {
                    autoNumber.current = e.target.value === formatInvoiceNumber(inv.financial_year, inv.sequence);
                    update({ invoice_number: e.target.value });
                  }}
                  className="font-semibold text-crest-maroon"
                />
              </Field>
              <Field label="Invoice date" htmlFor="inv-date">
                <Input id="inv-date" type="date" value={inv.invoice_date} onChange={(e) => onDateChange(e.target.value)} />
              </Field>
              <Field label="Payment terms" htmlFor="inv-terms">
                <Input id="inv-terms" value={inv.meta.paymentTerms} onChange={(e) => updateMeta({ paymentTerms: e.target.value })} placeholder="e.g. 30 days" list="terms-list" />
                <datalist id="terms-list">
                  {['Immediate', '100% advance', '15 days', '30 days', '45 days', '60 days'].map((v) => <option key={v} value={v} />)}
                </datalist>
              </Field>
            </div>
          </Section>

          <Section title="Billed to">
            <PartyFields
              idPrefix="buyer"
              party={inv.buyer}
              buyers={buyers}
              onChange={(buyer) => {
                const patch: Partial<Invoice> = { buyer };
                if (!inv.meta.placeOfSupply || inv.meta.placeOfSupply === (stateByCode(inv.buyer.stateCode)?.name ?? '').toUpperCase()) {
                  patch.meta = { ...inv.meta, placeOfSupply: (stateByCode(buyer.stateCode)?.name ?? '').toUpperCase() };
                }
                update(patch);
              }}
            />
          </Section>

          <Section
            title="Shipped to"
            aside={
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Checkbox checked={inv.same_as_buyer} onCheckedChange={(v) => update({ same_as_buyer: v === true, consignee: v === true ? inv.consignee : { ...inv.buyer } })} />
                Same as billed to
              </label>
            }
          >
            {inv.same_as_buyer ? (
              <p className="text-sm text-muted-foreground">Goods go to the billing address. Untick to enter a different consignee.</p>
            ) : (
              <PartyFields idPrefix="ship" party={inv.consignee} onChange={(consignee) => update({ consignee })} />
            )}
          </Section>

          <Section title="Order and transport">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Buyer’s P.O. number" htmlFor="po"><Input id="po" value={inv.meta.poNumber} onChange={(e) => updateMeta({ poNumber: e.target.value })} /></Field>
              <Field label="P.O. date" htmlFor="po-date"><Input id="po-date" type="date" value={inv.meta.poDate} onChange={(e) => updateMeta({ poDate: e.target.value })} /></Field>
              <Field label="Place of supply" htmlFor="pos"><Input id="pos" value={inv.meta.placeOfSupply} onChange={(e) => updateMeta({ placeOfSupply: e.target.value.toUpperCase() })} /></Field>
              <Field label="Transport" htmlFor="transport"><Input id="transport" value={inv.meta.transport} onChange={(e) => updateMeta({ transport: e.target.value })} placeholder="Transporter name" /></Field>
              <Field label="L.R. number" htmlFor="lr"><Input id="lr" value={inv.meta.lrNumber} onChange={(e) => updateMeta({ lrNumber: e.target.value })} /></Field>
              <Field label="Vehicle number" htmlFor="vehicle"><Input id="vehicle" value={inv.meta.vehicleNumber} onChange={(e) => updateMeta({ vehicleNumber: e.target.value.toUpperCase() })} placeholder="KA 01 AB 1234" /></Field>
              <Field label="E-way bill number" htmlFor="eway"><Input id="eway" value={inv.meta.ewayBill} onChange={(e) => updateMeta({ ewayBill: e.target.value })} inputMode="numeric" /></Field>
              <Field label="Delivery" htmlFor="delivery" className="lg:col-span-2"><Input id="delivery" value={inv.meta.delivery} onChange={(e) => updateMeta({ delivery: e.target.value })} placeholder="e.g. Ready stock, door delivery" /></Field>
            </div>
          </Section>

          <Section title="Items" aside={<span className="text-[13px] text-muted-foreground">{inv.items.length} line{inv.items.length === 1 ? '' : 's'}</span>}>
            {/* Two lines per item so every column fits beside the A4 preview, no sideways scroll. */}
            <ol className="divide-y divide-border/70">
              {inv.items.map((it, i) => {
                const u = it.unit || 'unit';
                const small = 'mb-1 block text-[12px] text-muted-foreground';
                return (
                  <li key={it.id} className="py-4 first:pt-0 last:pb-1">
                    <div className="flex items-end gap-3">
                      <span className="w-5 pb-2.5 text-sm text-muted-foreground">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <span className={small}>Product / description</span>
                        <ProductPicker
                          value={it.description}
                          onChange={(description) => updateItem(it.id, { description })}
                          products={products}
                          onCreated={(p) => setProducts((list) => [...list, p].sort((a, b) => a.name.localeCompare(b.name)))}
                          placeholder="Search products, e.g. nylon rod"
                          aria-label={`Item ${i + 1} product`}
                        />
                      </div>
                      <label className="w-28 shrink-0">
                        <span className={small}>HSN</span>
                        <Input value={it.hsn} onChange={(e) => updateItem(it.id, { hsn: e.target.value })} inputMode="numeric" placeholder="3916" />
                      </label>
                      <Button variant="ghost" size="icon" className="h-10 w-9 shrink-0 text-muted-foreground hover:text-destructive" onClick={() => removeItem(it.id)} disabled={inv.items.length === 1} aria-label={`Remove item ${i + 1}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 pl-8 sm:grid-cols-[0.9fr_1.8fr_1.3fr_0.7fr_0.9fr_1.5fr]">
                      <label>
                        <span className={small} title="Number of pieces. Printed for reference; the amount uses the next column.">Qty in Nos</span>
                        <Input type="number" min={0} step="1" value={it.pcs || ''} placeholder="—" onChange={(e) => updateItem(it.id, { pcs: e.target.valueAsNumber || 0 })} />
                      </label>
                      <div>
                        <span className={small}>Qty in {u}</span>
                        <div className="flex">
                          <Input type="number" min={0} step="any" value={it.qty} onChange={(e) => updateItem(it.id, { qty: e.target.valueAsNumber || 0 })} className="rounded-r-none" aria-label={`Item ${i + 1} quantity in ${u}`} />
                          <select className={cn(nativeSelect, 'w-[76px] shrink-0 rounded-l-none border-l-0')} value={it.unit} onChange={(e) => updateItem(it.id, { unit: e.target.value })} aria-label={`Item ${i + 1} unit`}>
                            {quotationTemplate.units.map((x) => <option key={x}>{x}</option>)}
                          </select>
                        </div>
                      </div>
                      <label>
                        <span className={small}>Rate per {u} (₹)</span>
                        <Input type="number" min={0} step="any" value={it.rate || ''} placeholder="0" onChange={(e) => updateItem(it.id, { rate: e.target.valueAsNumber || 0 })} />
                      </label>
                      <label>
                        <span className={small}>Disc %</span>
                        <Input type="number" min={0} max={100} step="any" value={it.discount || ''} placeholder="0" onChange={(e) => updateItem(it.id, { discount: e.target.valueAsNumber || 0 })} />
                      </label>
                      <label>
                        <span className={small}>GST %</span>
                        <select className={nativeSelect} value={it.gst} disabled={inv.tax_mode === 'none'} onChange={(e) => updateItem(it.id, { gst: Number(e.target.value) })}>
                          {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                        </select>
                      </label>
                      <div className="text-right">
                        <span className={small}>Amount</span>
                        <p className="flex h-10 items-center justify-end text-[15px] font-semibold tabular-nums">₹ {formatINR(lineTaxable(it))}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            <Button variant="outline" size="sm" className="mt-3" onClick={addItem}>
              <Plus className="mr-1 h-4 w-4" /> Add item
            </Button>
          </Section>

          <Section title="GST and totals">
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-5">
                <div>
                  <p className="mb-1.5 text-[13px] font-medium">Tax type</p>
                  <div className="inline-flex rounded-[2px] border border-input bg-background p-0.5" role="radiogroup" aria-label="Tax type">
                    {taxModes.map((m) => (
                      <button
                        key={m}
                        role="radio"
                        aria-checked={inv.tax_mode === m}
                        onClick={() => update({ tax_mode: m })}
                        className={cn('rounded-[2px] px-3.5 py-1.5 text-sm transition-colors', inv.tax_mode === m ? 'bg-crest-navy text-white' : 'text-muted-foreground hover:text-foreground')}
                      >
                        {TAX_MODE_LABEL[m]}
                      </button>
                    ))}
                  </div>
                  <p className={cn('mt-2 text-[13px]', inv.tax_mode !== suggested && inv.tax_mode !== 'none' ? 'text-[#76500F]' : 'text-muted-foreground')}>
                    {inv.tax_mode !== suggested && inv.tax_mode !== 'none' ? (
                      <>
                        Buyer is in {buyerState} ({inv.buyer.stateCode}). Usually that’s {TAX_MODE_LABEL[suggested]}.{' '}
                        <button className="font-medium underline" onClick={() => update({ tax_mode: suggested })}>Switch</button>
                      </>
                    ) : inv.tax_mode === 'none' ? (
                      'No GST is charged. Use this for exempt or nil-rated supplies.'
                    ) : (
                      `Buyer is in ${buyerState} (${inv.buyer.stateCode}), so ${TAX_MODE_LABEL[suggested]} applies.`
                    )}
                  </p>
                </div>
                <label className="flex items-center gap-3 text-sm">
                  <Switch checked={inv.round_off} onCheckedChange={(v) => update({ round_off: v })} />
                  Round off grand total to the nearest rupee
                </label>
                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-medium">Other charges</p>
                    <Button variant="outline" size="sm" onClick={() => update({ charges: [...charges, newCharge(charges.length ? 'Freight' : 'P/F by Courier')] })}>
                      <Plus className="mr-1 h-4 w-4" /> Add charge
                    </Button>
                  </div>
                  {charges.length === 0 ? (
                    <p className="mt-1.5 text-[13px] text-muted-foreground">Packing &amp; forwarding, courier or freight. Added before GST.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {charges.map((c) => (
                        <div key={c.id} className="flex items-center gap-2">
                          <Input value={c.label} onChange={(e) => updateCharge(c.id, { label: e.target.value })} className="flex-1" aria-label="Charge name" />
                          <Input type="number" min={0} step="any" value={c.amount || ''} placeholder="₹" onChange={(e) => updateCharge(c.id, { amount: e.target.valueAsNumber || 0 })} className="w-28" aria-label={`${c.label} amount`} />
                          <select className={cn(nativeSelect, 'w-20')} value={c.gst} disabled={inv.tax_mode === 'none'} onChange={(e) => updateCharge(c.id, { gst: Number(e.target.value) })} aria-label={`${c.label} GST rate`}>
                            {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                          </select>
                          <Button variant="ghost" size="icon" className="h-10 w-9 text-muted-foreground hover:text-destructive" onClick={() => update({ charges: charges.filter((x) => x.id !== c.id) })} aria-label={`Remove ${c.label}`}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <Field label="Remark" htmlFor="remark">
                  <Input id="remark" value={inv.meta.remark} onChange={(e) => updateMeta({ remark: e.target.value })} />
                </Field>
              </div>

              <dl className="space-y-2 text-[14.5px] tabular-nums">
                {totals.chargesTotal > 0 && (
                  <>
                    <div className="flex justify-between"><dt className="text-muted-foreground">Items total</dt><dd>₹ {formatINR(totals.itemsTotal)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">Charges</dt><dd>₹ {formatINR(totals.chargesTotal)}</dd></div>
                  </>
                )}
                <div className="flex justify-between"><dt className="text-muted-foreground">Taxable amount</dt><dd>₹ {formatINR(totals.taxable)}</dd></div>
                {inv.tax_mode === 'cgst_sgst' && (
                  <>
                    <div className="flex justify-between"><dt className="text-muted-foreground">CGST</dt><dd>₹ {formatINR(totals.cgst)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">SGST</dt><dd>₹ {formatINR(totals.sgst)}</dd></div>
                  </>
                )}
                {inv.tax_mode === 'igst' && (
                  <div className="flex justify-between"><dt className="text-muted-foreground">IGST</dt><dd>₹ {formatINR(totals.igst)}</dd></div>
                )}
                {inv.round_off && (
                  <div className="flex justify-between"><dt className="text-muted-foreground">Round off</dt><dd>{totals.roundOff >= 0 ? '+' : '−'} {formatINR(Math.abs(totals.roundOff))}</dd></div>
                )}
                <div className="mt-3 flex items-baseline justify-between border-t-2 border-crest-rule pt-3">
                  <dt className="font-semibold text-crest-navy">Grand total</dt>
                  <dd className="text-[26px] font-semibold leading-none text-crest-gold">₹ {formatINR(totals.grand)}</dd>
                </div>
                <p className="pt-1 text-right text-[12.5px] leading-snug text-muted-foreground">{amountToWords(totals.grand)}</p>
              </dl>
            </div>
          </Section>

          {problems.length > 0 && (
            <p className="text-[13px] text-muted-foreground">
              Before issuing: {problems.join(' ')}
            </p>
          )}
        </div>

        {/* ─── LIVE A4 PREVIEW ─── */}
        <aside className={cn('xl:sticky xl:top-[88px] xl:self-start', mobileView === 'edit' && 'hidden xl:block')}>
          <div className="mb-2 flex items-center justify-between text-[13px] text-muted-foreground">
            <span>Print preview · A4</span>
            <span className="flex items-center gap-1.5" aria-live="polite">
              {previewBusy ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Updating</> : 'Up to date'}
            </span>
          </div>
          <div className="aspect-[210/297] w-full overflow-hidden rounded-[2px] border border-border bg-white shadow-[0_1px_2px_rgba(20,26,60,0.06),0_8px_24px_-12px_rgba(20,26,60,0.18)]">
            {previewUrl ? (
              <iframe
                title="Invoice preview"
                src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`}
                className="h-full w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Preparing preview…</div>
            )}
          </div>
        </aside>
      </div>
    </AdminLayout>
  );
}
