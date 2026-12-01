/**
 * Tax invoice model, GST maths and numbering.
 * Shared by the invoice editor, the invoices list and the PDF generator.
 */
import { quotationTemplate } from '@/config/quotationTemplate';

export type TaxMode = 'cgst_sgst' | 'igst' | 'none';
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'cancelled';

export interface Party {
  name: string;
  address: string;
  gstin: string;
  state: string;
  stateCode: string;
  phone: string;
}

export interface InvoiceMeta {
  poNumber: string;
  poDate: string;
  placeOfSupply: string;
  transport: string;
  lrNumber: string;
  vehicleNumber: string;
  ewayBill: string;
  delivery: string;
  paymentTerms: string;
  remark: string;
}

export interface InvoiceItem {
  id: string;
  description: string;
  hsn: string;
  /** Piece count (Qty in Nos). Optional, informational; the amount uses qty. */
  pcs?: number;
  /** Billed quantity in `unit`; rate applies to this. */
  qty: number;
  unit: string;
  rate: number;
  discount: number; // percent
  gst: number; // percent
}

/** Packing & forwarding, courier, freight… Taxable; added before GST (as on the price sheet). */
export interface InvoiceCharge {
  id: string;
  label: string;
  amount: number;
  gst: number; // percent
}

export type DocKind = 'tax_invoice' | 'proforma';

export interface Invoice {
  id?: string;
  invoice_number: string;
  financial_year: string;
  sequence: number;
  invoice_date: string; // yyyy-mm-dd
  status: InvoiceStatus;
  buyer: Party;
  consignee: Party;
  same_as_buyer: boolean;
  meta: InvoiceMeta;
  tax_mode: TaxMode;
  items: InvoiceItem[];
  charges?: InvoiceCharge[];
  round_off: boolean;
  taxable_total?: number;
  tax_total?: number;
  grand_total?: number;
  created_at?: string;
  updated_at?: string;
}

export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28] as const;

export const TAX_MODE_LABEL: Record<TaxMode, string> = {
  cgst_sgst: 'CGST + SGST',
  igst: 'IGST',
  none: 'No GST',
};

/** GST state codes (as printed on GSTINs). */
export const INDIAN_STATES: { code: string; name: string }[] = [
  { code: '01', name: 'Jammu & Kashmir' }, { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' }, { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' }, { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' }, { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' }, { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' }, { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' }, { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' }, { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' }, { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' }, { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' }, { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' }, { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu' }, { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' }, { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' }, { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' }, { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman & Nicobar Islands' }, { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' }, { code: '38', name: 'Ladakh' },
  { code: '97', name: 'Other Territory' },
];

export const stateByCode = (code: string) => INDIAN_STATES.find((s) => s.code === code);

export const SELLER_STATE_CODE = String(quotationTemplate.stateCode).padStart(2, '0');

/** Tally-style suggestion: same state as seller → CGST+SGST, otherwise IGST. */
export function suggestTaxMode(buyerStateCode: string): TaxMode {
  if (!buyerStateCode) return 'cgst_sgst';
  return buyerStateCode === SELLER_STATE_CODE ? 'cgst_sgst' : 'igst';
}

/** First two digits of a GSTIN are the state code. */
export function stateCodeFromGstin(gstin: string): string | null {
  const m = gstin.trim().match(/^(\d{2})[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i);
  return m ? m[1] : null;
}

export function isValidGstin(gstin: string): boolean {
  return stateCodeFromGstin(gstin) !== null;
}

/** Indian FY: April to March. 2026-12-01 → '2026-27'. */
export function financialYearOf(dateIso: string): string {
  const d = new Date(dateIso + 'T00:00:00');
  const y = d.getFullYear();
  const start = d.getMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function formatInvoiceNumber(fy: string, seq: number): string {
  const short = fy.slice(2); // '26-27'
  return `${quotationTemplate.invoicePrefix}/${short}/${String(seq).padStart(3, '0')}`;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function lineTaxable(it: InvoiceItem): number {
  const gross = (Number(it.qty) || 0) * (Number(it.rate) || 0);
  return r2(gross * (1 - (Number(it.discount) || 0) / 100));
}

export interface TaxRow {
  hsn: string;
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface InvoiceTotals {
  /** Goods only. */
  itemsTotal: number;
  /** P/F, courier, freight. */
  chargesTotal: number;
  /** Goods + charges: the value GST is charged on. */
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  roundOff: number;
  grand: number;
  totalQty: number;
  totalPcs: number;
  hsnRows: TaxRow[];
}

export function computeTotals(inv: Pick<Invoice, 'items' | 'tax_mode' | 'round_off' | 'charges'>): InvoiceTotals {
  const map = new Map<string, TaxRow>();
  let totalQty = 0;
  let totalPcs = 0;
  for (const it of inv.items) {
    totalPcs += Number(it.pcs) || 0;
    const taxable = lineTaxable(it);
    totalQty += Number(it.qty) || 0;
    const rate = inv.tax_mode === 'none' ? 0 : Number(it.gst) || 0;
    const key = `${it.hsn.trim()}|${rate}`;
    const row = map.get(key) ?? { hsn: it.hsn.trim(), rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    row.taxable = r2(row.taxable + taxable);
    map.set(key, row);
  }
  let itemsTotal = 0;
  map.forEach((r) => (itemsTotal += r.taxable));
  let chargesTotal = 0;
  for (const c of inv.charges ?? []) {
    const amount = r2(Number(c.amount) || 0);
    if (!amount) continue;
    chargesTotal += amount;
    const rate = inv.tax_mode === 'none' ? 0 : Number(c.gst) || 0;
    const key = `charge:${c.label.trim()}|${rate}`;
    const row = map.get(key) ?? { hsn: c.label.trim() || 'Charges', rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    row.taxable = r2(row.taxable + amount);
    map.set(key, row);
  }
  // Tax is computed per HSN/rate group (as on GSTR-1), not per line.
  const hsnRows = [...map.values()].map((row) => {
    if (inv.tax_mode === 'cgst_sgst') {
      const half = r2((row.taxable * row.rate) / 200);
      return { ...row, cgst: half, sgst: half };
    }
    if (inv.tax_mode === 'igst') return { ...row, igst: r2((row.taxable * row.rate) / 100) };
    return row;
  });
  const sum = (k: keyof TaxRow) => r2(hsnRows.reduce((s, r) => s + (r[k] as number), 0));
  const taxable = sum('taxable');
  const cgst = sum('cgst');
  const sgst = sum('sgst');
  const igst = sum('igst');
  const tax = r2(cgst + sgst + igst);
  const exact = r2(taxable + tax);
  const grand = inv.round_off ? Math.round(exact) : exact;
  return { itemsTotal: r2(itemsTotal), chargesTotal: r2(chargesTotal), taxable, cgst, sgst, igst, tax, roundOff: r2(grand - exact), grand, totalQty, totalPcs, hsnRows };
}

export const emptyParty = (): Party => ({
  name: '', address: '', gstin: '', state: 'Karnataka', stateCode: SELLER_STATE_CODE, phone: '',
});

export const newItem = (): InvoiceItem => ({
  id: crypto.randomUUID(), description: '', hsn: '', pcs: 0, qty: 1, unit: 'MTR', rate: 0, discount: 0, gst: 18,
});

export const newCharge = (label = 'P/F by Courier', amount = 0): InvoiceCharge => ({
  id: crypto.randomUUID(), label, amount, gst: 18,
});

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function blankInvoice(): Invoice {
  const date = todayIso();
  return {
    invoice_number: '',
    financial_year: financialYearOf(date),
    sequence: 0,
    invoice_date: date,
    status: 'draft',
    buyer: emptyParty(),
    consignee: emptyParty(),
    same_as_buyer: true,
    meta: {
      poNumber: '', poDate: '', placeOfSupply: '', transport: '', lrNumber: '',
      vehicleNumber: '', ewayBill: '', delivery: '', paymentTerms: '', remark: '',
    },
    tax_mode: 'cgst_sgst',
    items: [newItem()],
    charges: [],
    round_off: true,
  };
}

const INR = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatINR = (n: number) => INR.format(n || 0);

export function formatDateIN(iso: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}
