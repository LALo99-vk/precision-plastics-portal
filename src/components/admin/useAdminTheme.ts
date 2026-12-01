import { useEffect } from 'react';

/** Puts the admin palette on <body> so dialogs and popovers (portals) inherit it. */
export function useAdminTheme() {
  useEffect(() => {
    document.body.classList.add('admin-theme');
    return () => document.body.classList.remove('admin-theme');
  }, []);
}
