import { supabase } from '@/lib/supabase';
import {
  computeTotals,
  financialYearOf,
  formatInvoiceNumber,
  type Invoice,
  type InvoiceStatus,
} from '@/lib/invoice';

/** Thrown when the invoices table has not been created yet. */
export class InvoicesTableMissing extends Error {
  constructor() {
    super('The invoices table does not exist yet. Run scripts/add-invoices.sql in Supabase.');
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function check(error: any) {
  if (!error) return;
  if (error.code === '42P01' || error.code === 'PGRST205' || /invoices/.test(error.message ?? '') && /exist|schema cache/.test(error.message ?? '')) {
    throw new InvoicesTableMissing();
  }
  throw new Error(error.message);
}

export async function listInvoices(): Promise<Invoice[]> {
  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .order('invoice_date', { ascending: false })
    .order('sequence', { ascending: false });
  check(error);
  return (data ?? []) as Invoice[];
}

export async function getInvoice(id: string): Promise<Invoice> {
  const { data, error } = await supabase.from('invoices').select('*').eq('id', id).single();
  check(error);
  return data as Invoice;
}

export async function nextSequence(fy: string): Promise<number> {
  const { data, error } = await supabase
    .from('invoices')
    .select('sequence')
    .eq('financial_year', fy)
    .order('sequence', { ascending: false })
    .limit(1);
  check(error);
  return ((data?.[0]?.sequence as number | undefined) ?? 0) + 1;
}

export async function suggestNumber(dateIso: string) {
  const fy = financialYearOf(dateIso);
  const seq = await nextSequence(fy);
  return { fy, seq, number: formatInvoiceNumber(fy, seq) };
}

function toRow(inv: Invoice) {
  const totals = computeTotals(inv);
  const { id, created_at, updated_at, ...rest } = inv;
  return {
    ...rest,
    financial_year: financialYearOf(inv.invoice_date),
    taxable_total: totals.taxable,
    tax_total: totals.tax,
    grand_total: totals.grand,
  };
}

/** Inserts or updates. A new invoice whose number collides gets the next free one. */
export async function saveInvoice(inv: Invoice): Promise<Invoice> {
  if (inv.id) {
    const { data, error } = await supabase.from('invoices').update(toRow(inv)).eq('id', inv.id).select().single();
    if (error?.code === '23505') throw new Error(`Invoice number ${inv.invoice_number} is already used.`);
    check(error);
    return data as Invoice;
  }
  let attempt = { ...inv };
  for (let i = 0; i < 3; i++) {
    const { data, error } = await supabase.from('invoices').insert(toRow(attempt)).select().single();
    if (!error) return data as Invoice;
    if (error.code !== '23505') check(error);
    // Number taken (e.g. saved from another tab). Only auto-advance numbers we generated.
    const fy = financialYearOf(attempt.invoice_date);
    const auto = attempt.invoice_number === formatInvoiceNumber(fy, attempt.sequence);
    if (!auto) throw new Error(`Invoice number ${attempt.invoice_number} is already used.`);
    const seq = await nextSequence(fy);
    attempt = { ...attempt, sequence: seq, invoice_number: formatInvoiceNumber(fy, seq) };
  }
  throw new Error('Could not allocate an invoice number. Try again.');
}

export async function setInvoiceStatus(id: string, status: InvoiceStatus) {
  const { error } = await supabase.from('invoices').update({ status }).eq('id', id);
  check(error);
}

export async function deleteInvoice(id: string) {
  const { error } = await supabase.from('invoices').delete().eq('id', id);
  check(error);
}
