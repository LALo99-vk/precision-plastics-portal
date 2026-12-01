import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import AdminLayout from '@/components/admin/AdminLayout';
import { PageHeader } from '@/components/admin/PageHeader';
import { StatCard, StatStrip } from '@/components/admin/StatCard';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { LoadingState } from '@/components/admin/LoadingState';
import { supabase, QuotationInquiry } from '@/lib/supabase';
import { formatDateIN, formatINR, todayIso, type Invoice } from '@/lib/invoice';

interface Stats {
  products: number;
  categories: number;
  openInquiries: number;
  priceListItems: number;
}

const formatDate = (dateStr?: string) =>
  dateStr ? new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

function Panel({ title, to, linkLabel, children }: { title: string; to: string; linkLabel: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[2px] border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-crest-navy">{title}</h2>
        <Link to={to} className="flex items-center gap-1 text-[13.5px] text-primary hover:underline">
          {linkLabel} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats>({ products: 0, categories: 0, openInquiries: 0, priceListItems: 0 });
  const [recentInquiries, setRecentInquiries] = useState<QuotationInquiry[]>([]);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [
          { count: products },
          { count: categories },
          { count: openQuotes },
          { count: newContacts },
          { count: priceListItems },
          { data: recent },
          invoiceRes,
        ] = await Promise.all([
          supabase.from('products').select('*', { count: 'exact', head: true }).is('deleted_at', null),
          supabase.from('product_categories').select('*', { count: 'exact', head: true }),
          supabase.from('quotation_inquiries').select('*', { count: 'exact', head: true }).in('status', ['new', 'in_review']),
          supabase.from('contact_submissions').select('*', { count: 'exact', head: true }).in('status', ['new', 'in_review']),
          supabase.from('price_list_sheets').select('*', { count: 'exact', head: true }),
          supabase.from('quotation_inquiries').select('*').order('created_at', { ascending: false }).limit(6),
          supabase.from('invoices').select('*').order('invoice_date', { ascending: false }).limit(50),
        ]);
        setStats({
          products: products ?? 0,
          categories: categories ?? 0,
          openInquiries: (openQuotes ?? 0) + (newContacts ?? 0),
          priceListItems: priceListItems ?? 0,
        });
        setRecentInquiries(recent ?? []);
        // A missing invoices table just hides invoice figures.
        setInvoices(invoiceRes.error ? null : ((invoiceRes.data ?? []) as Invoice[]));
      } catch {
        // figures stay at zero
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const month = todayIso().slice(0, 7);
  const billedMonth = (invoices ?? [])
    .filter((i) => i.invoice_date.startsWith(month) && (i.status === 'issued' || i.status === 'paid'))
    .reduce((s, i) => s + Number(i.grand_total ?? 0), 0);
  const unpaid = (invoices ?? []).filter((i) => i.status === 'issued');
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <AdminLayout>
      <PageHeader
        title="Dashboard"
        description={today}
        action={
          <Button asChild>
            <Link to="/admin/invoices/new"><Plus className="mr-1.5 h-4 w-4" /> New invoice</Link>
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState />
      ) : (
        <>
          <StatStrip className="mb-8">
            <StatCard title="Billed this month" value={invoices ? `₹ ${formatINR(billedMonth)}` : '—'} tone="money" to="/admin/invoices" description={invoices ? `${unpaid.length} awaiting payment` : 'Invoices not set up yet'} />
            <StatCard title="Open inquiries" value={stats.openInquiries} description="New or in review" to="/admin/inquiries" />
            <StatCard title="Products in catalogue" value={stats.products} description={`${stats.categories} categories`} to="/admin/products" />
            <StatCard title="Price sheets" value={stats.priceListItems} description="Published PDFs" to="/admin/price-list" />
          </StatStrip>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Panel title="Latest quotation inquiries" to="/admin/inquiries" linkLabel="All inquiries">
              {recentInquiries.length === 0 ? (
                <p className="px-5 py-12 text-center text-sm text-muted-foreground">No inquiries yet. They appear here when a buyer requests a quote.</p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {recentInquiries.map((inq) => (
                    <li key={inq.id}>
                      <Link to="/admin/inquiries" className="flex items-center gap-4 px-5 py-3.5 hover:bg-[#FBFAF7]">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">
                            {inq.customer_name}
                            {inq.customer_company && <span className="font-normal text-muted-foreground"> · {inq.customer_company}</span>}
                          </p>
                          <p className="mt-0.5 text-[13px] font-medium text-crest-maroon">{inq.inquiry_number}</p>
                        </div>
                        <StatusBadge status={inq.status} />
                        <span className="hidden w-28 text-right text-[13px] text-muted-foreground sm:block">{formatDate(inq.created_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Recent invoices" to="/admin/invoices" linkLabel="All invoices">
              {!invoices ? (
                <p className="px-5 py-10 text-sm leading-relaxed text-muted-foreground">
                  Run <code className="text-crest-maroon">scripts/add-invoices.sql</code> in Supabase to turn on tax invoices.
                </p>
              ) : invoices.length === 0 ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm text-muted-foreground">No invoices yet.</p>
                  <Button asChild variant="outline" size="sm" className="mt-4">
                    <Link to="/admin/invoices/new">Create the first one</Link>
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {invoices.slice(0, 6).map((inv) => (
                    <li key={inv.id}>
                      <Link to={`/admin/invoices/${inv.id}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-[#FBFAF7]">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{inv.buyer?.name || 'No name'}</p>
                          <p className="mt-0.5 text-[13px]">
                            <span className="font-medium text-crest-maroon">{inv.invoice_number}</span>
                            <span className="text-muted-foreground"> · {formatDateIN(inv.invoice_date)}</span>
                          </p>
                        </div>
                        <span className="text-right font-semibold tabular-nums">₹ {formatINR(Number(inv.grand_total ?? 0))}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
