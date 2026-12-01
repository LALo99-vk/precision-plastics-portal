import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Copy, Download, FileText, MoreHorizontal, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { PageHeader } from '@/components/admin/PageHeader';
import { StatCard, StatStrip } from '@/components/admin/StatCard';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { EmptyState } from '@/components/admin/EmptyState';
import { LoadingState } from '@/components/admin/LoadingState';
import { ConfirmDeleteModal } from '@/components/admin/ConfirmDeleteModal';
import { SetupNotice } from '@/components/admin/SetupNotice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { downloadBlob } from '@/lib/generateQuotationPdf';
import { generateInvoicePdf } from '@/lib/generateInvoicePdf';
import {
  financialYearOf,
  formatDateIN,
  formatINR,
  TAX_MODE_LABEL,
  todayIso,
  type Invoice,
  type InvoiceStatus,
} from '@/lib/invoice';
import { deleteInvoice, InvoicesTableMissing, listInvoices, setInvoiceStatus } from '@/lib/invoiceApi';
import { cn } from '@/lib/utils';

const FILTERS: { id: 'all' | InvoiceStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Drafts' },
  { id: 'issued', label: 'Unpaid' },
  { id: 'paid', label: 'Paid' },
  { id: 'cancelled', label: 'Cancelled' },
];

export default function AdminInvoices() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [query, setQuery] = useState('');
  const [toDelete, setToDelete] = useState<Invoice | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    try {
      setInvoices(await listInvoices());
    } catch (e) {
      if (e instanceof InvoicesTableMissing) setMissingTable(true);
      else toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const fy = financialYearOf(todayIso());
  const month = todayIso().slice(0, 7);
  const stats = useMemo(() => {
    const live = invoices.filter((i) => i.status !== 'cancelled' && i.status !== 'draft');
    const thisMonth = live.filter((i) => i.invoice_date.startsWith(month));
    return {
      billedMonth: thisMonth.reduce((s, i) => s + Number(i.grand_total ?? 0), 0),
      gstMonth: thisMonth.reduce((s, i) => s + Number(i.tax_total ?? 0), 0),
      unpaid: live.filter((i) => i.status === 'issued'),
      fyCount: live.filter((i) => i.financial_year === fy).length,
    };
  }, [invoices, month, fy]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((i) => {
      if (filter !== 'all' && i.status !== filter) return false;
      if (!q) return true;
      return [i.invoice_number, i.buyer?.name, i.buyer?.gstin].some((v) => v?.toLowerCase().includes(q));
    });
  }, [invoices, filter, query]);

  const download = async (inv: Invoice) => {
    try {
      const blob = await generateInvoicePdf(inv);
      downloadBlob(blob, `Invoice_${inv.invoice_number.replace(/\//g, '-')}.pdf`);
    } catch (e) {
      toast.error('Could not build the PDF: ' + (e as Error).message);
    }
  };

  const changeStatus = async (inv: Invoice, status: InvoiceStatus) => {
    try {
      await setInvoiceStatus(inv.id!, status);
      setInvoices((list) => list.map((i) => (i.id === inv.id ? { ...i, status } : i)));
      toast.success(`${inv.invoice_number} marked ${status}.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteInvoice(toDelete.id!);
      setInvoices((list) => list.filter((i) => i.id !== toDelete.id));
      toast.success(`${toDelete.invoice_number} deleted.`);
      setToDelete(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout>
      <PageHeader
        title="Tax Invoices"
        description={`Financial year ${fy}`}
        action={
          !missingTable && (
            <Button onClick={() => navigate('/admin/invoices/new')}>
              <Plus className="mr-1.5 h-4 w-4" /> New invoice
            </Button>
          )
        }
      />

      {loading ? (
        <LoadingState />
      ) : missingTable ? (
        <SetupNotice />
      ) : (
        <>
          <StatStrip className="mb-8">
            <StatCard title="Billed this month" value={`₹ ${formatINR(stats.billedMonth)}`} tone="money" />
            <StatCard
              title="Awaiting payment"
              value={`₹ ${formatINR(stats.unpaid.reduce((s, i) => s + Number(i.grand_total ?? 0), 0))}`}
              description={`${stats.unpaid.length} invoice${stats.unpaid.length === 1 ? '' : 's'}`}
              tone="money"
            />
            <StatCard title="GST this month" value={`₹ ${formatINR(stats.gstMonth)}`} />
            <StatCard title={`Issued in FY ${fy}`} value={stats.fyCount} />
          </StatStrip>

          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter by status">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  role="tab"
                  aria-selected={filter === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    'rounded-[2px] px-3 py-1.5 text-sm transition-colors',
                    filter === f.id
                      ? 'bg-crest-navy text-white'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="relative ml-auto w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search number, party or GSTIN"
                className="bg-card pl-9"
                aria-label="Search invoices"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-[2px] border border-border bg-card">
            {invoices.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No invoices yet"
                description="Your company details are already filled in. Add the customer and items, and the invoice is ready to print."
                action={{ label: 'Create the first invoice', onClick: () => navigate('/admin/invoices/new') }}
              />
            ) : shown.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-muted-foreground">
                Nothing matches. Try another filter or search.
              </p>
            ) : (
              <table className="w-full min-w-[820px] text-[14.5px]">
                <thead>
                  <tr className="border-b border-border text-left text-[12.5px] text-muted-foreground">
                    <th className="px-5 py-3 font-medium">Invoice</th>
                    <th className="px-3 py-3 font-medium">Date</th>
                    <th className="px-3 py-3 font-medium">Billed to</th>
                    <th className="px-3 py-3 font-medium">Tax</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 text-right font-medium">Amount</th>
                    <th className="w-12 px-3 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((inv) => (
                    <tr key={inv.id} className="border-b border-border/70 last:border-0 hover:bg-[#FBFAF7]">
                      <td className="px-5 py-3.5">
                        <Link
                          to={`/admin/invoices/${inv.id}`}
                          className="font-semibold text-crest-maroon hover:underline"
                        >
                          {inv.invoice_number}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-muted-foreground">{formatDateIN(inv.invoice_date)}</td>
                      <td className="px-3 py-3.5">
                        <div className="font-medium">{inv.buyer?.name || 'No name'}</div>
                        {inv.buyer?.gstin && <div className="text-[12.5px] text-muted-foreground">{inv.buyer.gstin}</div>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-muted-foreground">{TAX_MODE_LABEL[inv.tax_mode]}</td>
                      <td className="px-3 py-3.5"><StatusBadge status={inv.status} /></td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold tabular-nums">
                        ₹ {formatINR(Number(inv.grand_total ?? 0))}
                      </td>
                      <td className="px-3 py-3.5">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${inv.invoice_number}`}>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onClick={() => navigate(`/admin/invoices/${inv.id}`)}>
                              <Pencil className="mr-2 h-4 w-4" /> Open and edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => download(inv)}>
                              <Download className="mr-2 h-4 w-4" /> Download PDF
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigate(`/admin/invoices/new?from=${inv.id}`)}>
                              <Copy className="mr-2 h-4 w-4" /> Duplicate
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {inv.status !== 'paid' && inv.status !== 'cancelled' && (
                              <DropdownMenuItem onClick={() => changeStatus(inv, 'paid')}>Mark as paid</DropdownMenuItem>
                            )}
                            {inv.status === 'draft' && (
                              <DropdownMenuItem onClick={() => changeStatus(inv, 'issued')}>Mark as issued</DropdownMenuItem>
                            )}
                            {inv.status === 'paid' && (
                              <DropdownMenuItem onClick={() => changeStatus(inv, 'issued')}>Mark as unpaid</DropdownMenuItem>
                            )}
                            {inv.status !== 'cancelled' && (
                              <DropdownMenuItem onClick={() => changeStatus(inv, 'cancelled')}>Cancel invoice</DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setToDelete(inv)}>
                              <Trash2 className="mr-2 h-4 w-4" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      <ConfirmDeleteModal
        isOpen={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={confirmDelete}
        isLoading={deleting}
        title={`Delete ${toDelete?.invoice_number ?? 'invoice'}?`}
        description="This removes the invoice permanently. If it was already sent to the customer, cancel it instead so the number stays on record."
      />
    </AdminLayout>
  );
}
