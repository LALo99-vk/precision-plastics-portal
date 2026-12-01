import { ReactNode, useEffect, useState } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { LogOut, Menu, X, ExternalLink } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { useAdminTheme } from '@/components/admin/useAdminTheme';

interface AdminLayoutProps {
  children: ReactNode;
  /** Full-bleed pages (the invoice editor) manage their own width. */
  wide?: boolean;
}

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', exact: true },
  { to: '/admin/invoices', label: 'Invoices', exact: false },
  { to: '/admin/inquiries', label: 'Inquiries', exact: false },
  { to: '/admin/products', label: 'Products', exact: false },
  { to: '/admin/categories', label: 'Categories', exact: false },
  { to: '/admin/price-list', label: 'Price list', exact: false },
];

export default function AdminLayout({ children, wide }: AdminLayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useAdminTheme();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) navigate('/admin/login');
      else setEmail(session.user.email ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) setEmail(session.user.email ?? null);
      else navigate('/admin/login');
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/admin/login');
  };

  const isActive = (item: (typeof NAV_ITEMS)[number]) =>
    item.exact ? location.pathname === item.to : location.pathname.startsWith(item.to);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 bg-crest-navy text-white border-b-[3px] border-crest-rule print:hidden">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-8 px-5 lg:px-9">
          <Link
            to="/admin"
            className="font-vinet text-[21px] leading-none tracking-[0.02em] text-white whitespace-nowrap"
            aria-label="Nyloking & Co. admin home"
          >
            NYLOKING &amp; CO.,
          </Link>

          <nav className="hidden lg:flex h-full items-stretch gap-1" aria-label="Admin">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex items-center px-3 text-[14.5px] transition-colors',
                    active ? 'text-white font-semibold' : 'text-[#C3C8E4] hover:text-white',
                  )}
                >
                  {item.label}
                  {active && <span className="absolute inset-x-3 -bottom-[3px] h-[3px] bg-[#E0B65A]" />}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto hidden lg:flex items-center gap-5 text-[13.5px]">
            {email && <span className="text-[#C3C8E4] max-w-[220px] truncate" title={email}>{email}</span>}
            <Link to="/" className="flex items-center gap-1.5 text-[#C3C8E4] hover:text-white">
              View site <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
            </Link>
            <button onClick={handleLogout} className="flex items-center gap-1.5 text-[#C3C8E4] hover:text-white">
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} /> Sign out
            </button>
          </div>

          <button
            className="ml-auto lg:hidden -mr-2 p-2 text-white"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {menuOpen && (
          <nav className="lg:hidden border-t border-white/10 px-5 pb-4 pt-2" aria-label="Admin">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'block py-2.5 text-[15px]',
                  isActive(item) ? 'text-white font-semibold' : 'text-[#C3C8E4]',
                )}
              >
                {item.label}
              </Link>
            ))}
            <div className="mt-3 flex gap-5 border-t border-white/10 pt-3 text-sm text-[#C3C8E4]">
              <Link to="/">View site</Link>
              <button onClick={handleLogout}>Sign out</button>
            </div>
          </nav>
        )}
      </header>

      <main className={cn('mx-auto px-5 py-8 lg:px-9 lg:py-10', wide ? 'max-w-[1600px]' : 'max-w-[1320px]')}>
        {children}
      </main>
    </div>
  );
}
