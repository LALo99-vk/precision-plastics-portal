/** Shown until scripts/add-invoices.sql has been run in Supabase. */
export function SetupNotice() {
  return (
    <div className="max-w-2xl rounded-[2px] border border-border bg-card px-6 py-6">
      <h2 className="text-[17px] font-semibold text-crest-navy">One-time setup needed</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
        Invoices are stored in a new <code className="text-crest-maroon">invoices</code> table. Open the Supabase
        dashboard, go to SQL Editor, paste the contents of{' '}
        <code className="text-crest-maroon">scripts/add-invoices.sql</code> and press Run. Then reload this page.
      </p>
    </div>
  );
}
