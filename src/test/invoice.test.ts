import { describe, expect, it } from 'vitest';
import {
  computeTotals,
  financialYearOf,
  formatInvoiceNumber,
  stateCodeFromGstin,
  suggestTaxMode,
} from '@/lib/invoice';

const items = [
  { id: 'a', description: 'Acrylic Tubes', hsn: '3917', qty: 1, unit: 'NOS', rate: 5000, discount: 0, gst: 18 },
  { id: 'b', description: 'Delrin Rod', hsn: '3916', qty: 2, unit: 'NOS', rate: 300, discount: 10, gst: 18 },
  { id: 'c', description: 'PTFE sheet', hsn: '3920', qty: 1.5, unit: 'KG', rate: 1233.33, discount: 0, gst: 12 },
];

describe('invoice maths', () => {
  it('splits CGST/SGST per HSN group and rounds off', () => {
    const t = computeTotals({ items, tax_mode: 'cgst_sgst', round_off: true });
    expect(t.taxable).toBe(5000 + 540 + 1850);
    expect(t.cgst).toBe(t.sgst);
    expect(t.cgst).toBe(450 + 48.6 + 111);
    expect(t.igst).toBe(0);
    expect(Number.isInteger(t.grand)).toBe(true);
    expect(Math.abs(t.grand - (t.taxable + t.tax))).toBeLessThanOrEqual(0.5);
    expect(t.hsnRows).toHaveLength(3);
  });
  it('charges IGST inter-state and nothing for No GST', () => {
    expect(computeTotals({ items, tax_mode: 'igst', round_off: false }).igst).toBe(900 + 97.2 + 222);
    const none = computeTotals({ items, tax_mode: 'none', round_off: false });
    expect(none.tax).toBe(0);
    expect(none.grand).toBe(none.taxable);
  });
  it('numbers by Indian financial year', () => {
    expect(financialYearOf('2026-12-01')).toBe('2026-27');
    expect(financialYearOf('2027-03-31')).toBe('2026-27');
    expect(financialYearOf('2027-04-01')).toBe('2027-28');
    expect(formatInvoiceNumber('2026-27', 7)).toBe('NK/26-27/007');
  });
  it('reads state from GSTIN and suggests tax mode', () => {
    expect(stateCodeFromGstin('33AAFFS8821M1Z2')).toBe('33');
    expect(stateCodeFromGstin('bad')).toBeNull();
    expect(suggestTaxMode('29')).toBe('cgst_sgst');
    expect(suggestTaxMode('33')).toBe('igst');
  });
});


describe('alternate units', () => {
  it('bills on qty, not on piece count', () => {
    const t = computeTotals({
      items: [{ id: 's', description: 'Nylon rod 40 mm', hsn: '3916', pcs: 1, qty: 400, unit: 'MTR', rate: 500, discount: 0, gst: 18 }],
      tax_mode: 'cgst_sgst',
      round_off: true,
    });
    expect(t.taxable).toBe(200000);
    expect(t.totalPcs).toBe(1);
  });
});

describe('price sheet (alter.xlsm) example', () => {
  it('adds P/F before GST, like the sheet', () => {
    const t = computeTotals({
      items: [
        { id: '1', description: 'speaker', hsn: '', pcs: 1, qty: 400, unit: 'MTR', rate: 500, discount: 0, gst: 18 },
        { id: '2', description: 'woofers', hsn: '', pcs: 1, qty: 500, unit: 'MTR', rate: 600, discount: 0, gst: 18 },
      ],
      charges: [{ id: 'c', label: 'P/F by Courier', amount: 40, gst: 18 }],
      tax_mode: 'igst',
      round_off: false,
    });
    expect(t.itemsTotal).toBe(500000);
    expect(t.chargesTotal).toBe(40);
    expect(t.taxable).toBe(500040);
    expect(t.igst).toBe(90007.2);
    expect(t.grand).toBe(590047.2); // sheet: GRAND TOTAL = 590047.2
  });
});
