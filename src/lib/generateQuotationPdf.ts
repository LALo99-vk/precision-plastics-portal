import { generateInvoicePdf } from '@/lib/generateInvoicePdf';
import {
  blankInvoice,
  SELLER_STATE_CODE,
  stateByCode,
  stateCodeFromGstin,
  type Invoice,
  type InvoiceCharge,
  type TaxMode,
} from '@/lib/invoice';
import type { QuotationInquiry, QuotationPdfLineItem } from '@/lib/supabase';

export interface QuotationPdfFormData {
  proformaNumber: string;
  date: string; // dd/mm/yyyy
  poNumber: string;
  placeOfSupply: string;
  transport: string;
  delivery: string;
  items: QuotationPdfLineItem[];
  remark: string;
  taxMode?: TaxMode;
  charges?: InvoiceCharge[];
}

/** dd/mm/yyyy (as typed in the proforma dialog) → yyyy-mm-dd. */
function toIso(date: string): string {
  const m = date.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
}

/** Maps a proforma (inquiry + dialog fields) onto the shared invoice model. */
export function proformaToInvoice(inquiry: QuotationInquiry, f: QuotationPdfFormData): Invoice {
  const base = blankInvoice();
  const gstin = (inquiry.company_details ?? '').trim().toUpperCase();
  const code = stateCodeFromGstin(gstin) ?? SELLER_STATE_CODE;
  return {
    ...base,
    invoice_number: f.proformaNumber,
    invoice_date: toIso(f.date),
    buyer: {
      name: inquiry.customer_company || inquiry.customer_name || '',
      address: inquiry.company_address ?? '',
      gstin: stateCodeFromGstin(gstin) ? gstin : '',
      stateCode: code,
      state: stateByCode(code)?.name ?? '',
      phone: inquiry.customer_phone ?? '',
    },
    meta: {
      ...base.meta,
      poNumber: f.poNumber,
      placeOfSupply: f.placeOfSupply,
      transport: f.transport,
      delivery: f.delivery,
      remark: f.remark,
    },
    tax_mode: f.taxMode ?? 'cgst_sgst',
    items: f.items.map((it, i) => ({
      id: String(i),
      description: it.description,
      hsn: it.hsn_code,
      pcs: it.pcs ?? 0,
      qty: it.qty,
      unit: it.unit,
      rate: it.rate,
      discount: it.discount_percent,
      gst: it.gst_percent,
    })),
    charges: f.charges ?? [],
  };
}

export async function generateQuotationPdf(inquiry: QuotationInquiry, formData: QuotationPdfFormData): Promise<Blob> {
  return generateInvoicePdf(proformaToInvoice(inquiry, formData), ['Original for Recipient'], 'proforma');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
