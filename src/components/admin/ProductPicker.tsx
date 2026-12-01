import { useEffect, useId, useMemo, useRef, useState } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, ChevronDown, Loader2, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PRODUCT_CATEGORIES } from '@/data/productCategories';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

export interface PickerProduct {
  id: string;
  name: string;
  category: string;
}

interface ProductPickerProps {
  value: string;
  onChange: (description: string) => void;
  products: PickerProduct[];
  /** Called after a product is created so the parent can add it to its list. */
  onCreated: (p: PickerProduct) => void;
  placeholder?: string;
  className?: string;
  'aria-label'?: string;
}

/** Lowercase words of the query must all appear in the name, in any order. */
function matches(name: string, q: string) {
  const n = name.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => n.includes(w));
}

/**
 * Searchable product field. Type to filter the catalogue, pick with mouse or
 * arrow keys + Enter, or keep the typed text as a one-off description. When
 * nothing matches, the typed name can be saved as a new (draft) product.
 * The text stays editable after picking, so sizes can be appended.
 */
export function ProductPicker({ value, onChange, products, onCreated, placeholder, className, ...rest }: ProductPickerProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [creating, setCreating] = useState(false);
  const [category, setCategory] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);

  const q = query.trim();
  const results = useMemo(() => {
    const list = q ? products.filter((p) => matches(p.name, q)) : products;
    return list.slice(0, 60);
  }, [products, q]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    if (!open) setCreating(false);
  }, [open]);

  const pick = (name: string) => {
    onChange(name);
    setQuery(name);
    setOpen(false);
    // Leave the caret at the end so a size can be typed straight after.
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(name.length, name.length);
      }
    });
  };

  const startCreate = () => {
    setNewName(q);
    setCreating(true);
  };

  const create = async () => {
    const name = newName.trim();
    if (name.length < 2) {
      toast.error('Type the product name.');
      return;
    }
    if (products.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      toast.error(`“${name}” is already in Products. Pick it from the list.`);
      return;
    }
    if (!category) {
      toast.error('Pick a category for the new product.');
      return;
    }
    setSaving(true);
    const { data, error } = await supabase
      .from('products')
      .insert([{ name, category, description: name, status: 'draft' }])
      .select('id, name, category')
      .single();
    setSaving(false);
    if (error) {
      toast.error('Could not create the product: ' + error.message);
      return;
    }
    onCreated(data as PickerProduct);
    toast.success(`“${name}” added to Products as a draft.`);
    pick(name);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (results[active]) pick(results[active].name);
      else setOpen(false);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Anchor asChild>
        <div className={cn('relative', className)}>
          <Input
            ref={inputRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => {
              setQuery('');
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            className="pr-9"
            {...rest}
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              setQuery('');
              setOpen((o) => !o);
              inputRef.current?.focus();
            }}
            className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-muted-foreground hover:text-foreground"
            aria-label="Show products"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </PopoverPrimitive.Anchor>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if (inputRef.current?.parentElement?.contains(e.target as Node)) e.preventDefault();
          }}
          className="admin-theme z-50 w-[max(var(--radix-popover-trigger-width),340px)] overflow-hidden rounded-[2px] border border-border bg-white text-foreground shadow-[0_2px_4px_rgba(20,26,60,0.06),0_12px_32px_-8px_rgba(20,26,60,0.22)]"
        >
          {/* Pinned first: create a product without leaving the invoice. */}
          <div className="border-b border-border bg-[#FBFAF7]">
            {!creating ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={startCreate}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[14px] font-medium text-primary hover:bg-[#F1EEE6]"
              >
                <Plus className="h-4 w-4" />
                {q ? <>Create product “{q}”</> : 'Create a new product'}
              </button>
            ) : (
              <div className="space-y-2 px-3 py-3">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      create();
                    }
                  }}
                  placeholder="Product name, e.g. Nylon 6 Rod"
                  className="h-9"
                  aria-label="New product name"
                  autoFocus
                />
                <div className="flex items-center gap-2">
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-9 flex-1 rounded-md border border-input bg-white px-2 text-sm"
                    aria-label="Category for the new product"
                  >
                    <option value="">Choose category…</option>
                    {PRODUCT_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                  </select>
                  <Button size="sm" onClick={create} disabled={saving}>
                    {saving && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />} Create
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
                </div>
                <p className="text-[12.5px] text-muted-foreground">Saved as a draft: it stays off the website until you publish it in Products.</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-[12.5px] text-muted-foreground">
            <Search className="h-3.5 w-3.5" />
            {q ? <>Matching “{q}”</> : <>Type to search {products.length} products</>}
          </div>

          <ul id={listId} role="listbox" className="max-h-[280px] overflow-y-auto py-1">
            {results.map((p, i) => (
              <li
                key={p.id}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p.name)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-[14px]',
                  i === active && 'bg-[#F1EEE6]',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Check className={cn('h-3.5 w-3.5 shrink-0 text-primary', value === p.name ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{p.name}</span>
                </span>
                <span className="shrink-0 text-[12px] text-muted-foreground">{p.category}</span>
              </li>
            ))}
            {results.length === 0 && (
              <li className="px-3 py-3 text-[13.5px] text-muted-foreground">
                No product matches. Create it above, or keep the typed text as a one-off description.
              </li>
            )}
          </ul>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
