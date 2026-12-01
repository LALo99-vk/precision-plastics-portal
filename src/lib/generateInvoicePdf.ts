import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { quotationTemplate } from '@/config/quotationTemplate';
import { amountToWords } from '@/lib/amountToWords';
import { drawFooter, drawLetterhead, footerHeight, registerVinet, type CompanyFont } from '@/lib/pdfLetterhead';
import {
  computeTotals,
  formatDateIN,
  lineTaxable,
  stateByCode,
  type DocKind,
  type Invoice,
  type InvoiceItem,
  type Party,
} from '@/lib/invoice';

export const INVOICE_COPIES = [
  'Original for Recipient',
  'Duplicate for Transporter',
  'Triplicate for Supplier',
] as const;
export type InvoiceCopy = (typeof INVOICE_COPIES)[number];

// Indian digit grouping (2,53,494.00), as Tally prints it.
const INR = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n: number) => INR.format(n || 0);

/**
 * Renders a tax invoice or a proforma invoice / quotation. Both share one
 * template; the proforma differs only in its title, number label and copy line.
 */
export async function generateInvoicePdf(
  inv: Invoice,
  copies: readonly InvoiceCopy[] = ['Original for Recipient'],
  kind: DocKind = 'tax_invoice',
): Promise<Blob> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const font = await registerVinet(doc);
  copies.forEach((copy, i) => {
    if (i > 0) doc.addPage();
    drawInvoice(doc, inv, kind === 'proforma' ? '' : copy, font, kind);
  });
  return doc.output('blob');
}

// Spacing system (mm). The page has room to spare; spend it on air, not on more content.
const MARGIN = 12; // page margin
const PAD = 3.5; // inner padding of every box
const GAP = 3; // space between sections
const RULE = 0.25; // outer box line
const GRID: [number, number, number] = [150, 150, 150]; // table inner grid, softer than the boxes

function drawInvoice(doc: jsPDF, inv: Invoice, copyLabel: string, font: CompanyFont, kind: DocKind) {
  const t = quotationTemplate;
  const title = kind === 'proforma' ? 'PROFORMA INVOICE / QUOTATION' : 'TAX INVOICE';
  const titleCase = kind === 'proforma' ? 'Proforma Invoice' : 'Tax Invoice';
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const contentW = pageW - MARGIN * 2;
  const left = MARGIN;
  const right = pageW - MARGIN;
  const totals = computeTotals(inv);
  const showGst = inv.tax_mode !== 'none';
  const shipDiffers = !inv.same_as_buyer && inv.consignee.name.trim() !== '';
  let y = MARGIN;

  const box = (x: number, yy: number, w: number, h: number) => {
    doc.setDrawColor(0);
    doc.setLineWidth(RULE);
    doc.rect(x, yy, w, h);
  };
  const set = (size: number, style: 'normal' | 'bold' = 'normal', face = 'helvetica') => {
    doc.setFont(face, style);
    doc.setFontSize(size);
  };
  const label = (text: string, x: number, yy: number) => {
    set(6.8, 'bold');
    doc.setTextColor(110);
    doc.text(text.toUpperCase(), x, yy, { charSpace: 0.25 });
    doc.setTextColor(0);
  };
  const ensure = (h: number) => {
    if (y + h > pageH - MARGIN) {
      doc.addPage();
      y = MARGIN;
      continued();
    }
  };
  // Continuation pages carry the invoice number so loose sheets stay matched.
  const continued = () => {
    set(7.5);
    doc.setTextColor(110);
    doc.text(`${titleCase} ${inv.invoice_number}  (continued)`, left, y + 3);
    doc.text(copyLabel, right, y + 3, { align: 'right' });
    doc.setTextColor(0);
    y += 7;
  };
  const tableBase = {
    theme: 'grid' as const,
    headStyles: {
      fillColor: [246, 244, 239] as [number, number, number],
      textColor: 0,
      fontStyle: 'bold' as const,
      fontSize: 7.5,
      halign: 'center' as const,
      valign: 'middle' as const,
      lineWidth: 0.2,
      lineColor: GRID,
      cellPadding: { top: 2.6, bottom: 2.6, left: 2.5, right: 2.5 },
    },
    bodyStyles: {
      fontSize: 8,
      textColor: 0,
      lineWidth: 0.2,
      lineColor: GRID,
      valign: 'middle' as const,
      cellPadding: { top: 2.8, bottom: 2.8, left: 2.5, right: 2.5 },
    },
    tableLineWidth: RULE,
    tableLineColor: 0,
  };

  // ─── LETTERHEAD + TITLE ──────────────────────────────
  y += drawLetterhead(doc, font, left, y, contentW);
  const titleH = 10;
  box(left, y, contentW, titleH);
  set(7.8, 'bold');
  doc.text(`GSTIN : ${t.gstin}`, left + PAD, y + 6.3);
  set(12, 'bold');
  doc.text(title, pageW / 2, y + 6.8, { align: 'center', charSpace: 0.6 });
  set(7.5);
  doc.text(copyLabel, right - PAD, y + 6.3, { align: 'right' });
  y += titleH + GAP;

  // ─── PARTIES + INVOICE DETAILS ───────────────────────
  // One party box when goods ship to the billing address, two when they differ.
  const detailsW = contentW * 0.36;
  const partyArea = contentW - detailsW - GAP;
  const partyW = shipDiffers ? (partyArea - GAP) / 2 : partyArea;
  const lineH = 4.3;

  const partyLines = (p: Party, w: number) => {
    set(8);
    const lines: { text: string; bold?: boolean; size?: number }[] = [];
    (doc.splitTextToSize(p.name || '', w - PAD * 2) as string[]).forEach((l) => lines.push({ text: l, bold: true, size: 9 }));
    (doc.splitTextToSize(p.address || '', w - PAD * 2) as string[]).forEach((l) => lines.push({ text: l }));
    const st = stateByCode(p.stateCode)?.name ?? p.state;
    if (st) lines.push({ text: `State : ${st} (${p.stateCode})` });
    if (p.gstin) lines.push({ text: `GSTIN : ${p.gstin}`, bold: true });
    if (p.phone) lines.push({ text: `Ph. : ${p.phone}` });
    return lines;
  };

  const details: [string, string][] = (
    [
      [kind === 'proforma' ? 'Proforma No.' : 'Invoice No.', inv.invoice_number],
      ['Date', formatDateIN(inv.invoice_date)],
      ['Place of Supply', inv.meta.placeOfSupply],
      ['P.O. No.', inv.meta.poNumber],
      ['P.O. Date', formatDateIN(inv.meta.poDate)],
      ['Payment Terms', inv.meta.paymentTerms],
      ['Delivery', inv.meta.delivery],
      ['Transport', inv.meta.transport],
      ['L.R. No.', inv.meta.lrNumber],
      ['Vehicle No.', inv.meta.vehicleNumber],
      ['E-Way Bill No.', inv.meta.ewayBill],
    ] as [string, string][]
  ).filter(([, v], i) => i < 2 || v.trim() !== '');

  const buyerLines = partyLines(inv.buyer, partyW);
  const shipLines = shipDiffers ? partyLines(inv.consignee, partyW) : [];
  const detailRowH = 5;
  const blockH = Math.max(
    PAD + 4 + 4 + Math.max(buyerLines.length, shipLines.length) * lineH + PAD,
    PAD + details.length * detailRowH + PAD - 1,
    34,
  );

  const drawParty = (title: string, lines: ReturnType<typeof partyLines>, x: number, w: number) => {
    box(x, y, w, blockH);
    label(title, x + PAD, y + PAD + 2.5);
    let ly = y + PAD + 9;
    lines.forEach((l) => {
      set(l.size ?? 8, l.bold ? 'bold' : 'normal');
      doc.text(l.text, x + PAD, ly);
      ly += l.size ? lineH + 0.8 : lineH;
    });
  };
  drawParty(shipDiffers ? 'Billed to' : 'Billed & shipped to', buyerLines, left, partyW);
  if (shipDiffers) drawParty('Shipped to', shipLines, left + partyW + GAP, partyW);

  const dx = right - detailsW;
  box(dx, y, detailsW, blockH);
  let dy = y + PAD + 3;
  details.forEach(([k, v]) => {
    set(7.8);
    doc.setTextColor(80);
    doc.text(k, dx + PAD, dy);
    doc.setTextColor(0);
    set(8, 'bold');
    doc.text(doc.splitTextToSize(v, detailsW * 0.54)[0] ?? '', dx + detailsW * 0.42, dy);
    dy += detailRowH;
  });
  y += blockH + GAP;

  // ─── ITEMS ───────────────────────────────────────────
  const showDisc = inv.items.some((it) => Number(it.discount) > 0);
  const units = new Set(inv.items.map((it) => it.unit));
  const oneUnit = units.size === 1 ? [...units][0] : null;
  type Col = { head: string; w: number; align: 'left' | 'center' | 'right'; cell: (it: InvoiceItem, i: number) => string; total?: string };
  const cols: Col[] = [
    { head: 'Sr', w: 8, align: 'center', cell: (_, i) => String(i + 1) },
    { head: 'Description of Goods', w: 0, align: 'left', cell: (it) => it.description, total: 'Total' },
    { head: 'HSN', w: 15, align: 'center', cell: (it) => it.hsn },
    // Always printed, like the price sheet's QTY IN NOS column (blank when not given).
    { head: 'Qty\n(Nos)', w: 13, align: 'center', cell: (it) => (it.pcs ? String(it.pcs) : ''), total: totals.totalPcs ? String(totals.totalPcs) : '' },
    // One unit on every line (like a spreadsheet's QTY IN MTR column): name it in the
    // headers and drop the Unit column. Mixed units keep a Unit column, and no qty total.
    ...(oneUnit
      ? [
          { head: `Qty\n(${oneUnit})`, w: 16, align: 'center' as const, cell: (it: InvoiceItem) => String(it.qty), total: String(totals.totalQty) },
          { head: `Rate per\n${oneUnit}`, w: 23, align: 'right' as const, cell: (it: InvoiceItem) => money(Number(it.rate)) },
        ]
      : [
          { head: 'Qty', w: 14, align: 'center' as const, cell: (it: InvoiceItem) => String(it.qty) },
          { head: 'Unit', w: 12, align: 'center' as const, cell: (it: InvoiceItem) => it.unit },
          { head: 'Rate per\nUnit', w: 21, align: 'right' as const, cell: (it: InvoiceItem) => money(Number(it.rate)) },
        ]),
    ...(showDisc ? [{ head: 'Disc\n%', w: 11, align: 'center' as const, cell: (it: InvoiceItem) => (it.discount ? Number(it.discount).toFixed(1) : '') }] : []),
    ...(showGst ? [{ head: 'GST\n%', w: 11, align: 'center' as const, cell: (it: InvoiceItem) => String(Number(it.gst)) }] : []),
    { head: 'Amount', w: 26, align: 'right', cell: (it) => money(lineTaxable(it)), total: money(totals.itemsTotal) },
  ];
  cols[1].w = contentW - cols.reduce((sum, c) => sum + c.w, 0);

  const body = inv.items.map((it, i) => cols.map((c) => c.cell(it, i)));
  body.push(cols.map((c) => c.total ?? ''));

  autoTable(doc, {
    ...tableBase,
    startY: y,
    margin: { left, right: MARGIN, top: MARGIN + 7, bottom: MARGIN },
    head: [cols.map((c) => c.head)],
    willDrawPage: (data) => {
      if (data.pageNumber > 1) {
        const keep = y;
        y = MARGIN;
        continued();
        y = keep;
      }
    },
    body,
    columnStyles: Object.fromEntries(cols.map((c, i) => [i, { cellWidth: c.w, halign: c.align }])),
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === body.length - 1) data.cell.styles.fontStyle = 'bold';
    },
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + GAP;

  // ─── TOTALS ──────────────────────────────────────────
  // One box: amount in words on the left, a short running total on the right
  // (as on the price sheet). Tax lines name the rate when every line shares it.
  const rates = [...new Set(totals.hsnRows.map((r) => r.rate))];
  const one = rates.length === 1 ? rates[0] : null;
  const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)}%`;
  const charges = (inv.charges ?? []).filter((c) => Number(c.amount));
  const tRows: [string, string][] = [];
  if (charges.length) {
    tRows.push(['Items Total', money(totals.itemsTotal)]);
    charges.forEach((c) => tRows.push([`Add : ${c.label || 'Charges'}`, money(Number(c.amount))]));
  }
  tRows.push(['Taxable Amount', money(totals.taxable)]);
  if (inv.tax_mode === 'cgst_sgst') {
    tRows.push([one !== null ? `CGST @ ${pct(one / 2)}` : 'CGST', money(totals.cgst)]);
    tRows.push([one !== null ? `SGST @ ${pct(one / 2)}` : 'SGST', money(totals.sgst)]);
  } else if (inv.tax_mode === 'igst') {
    tRows.push([one !== null ? `IGST @ ${pct(one)}` : 'IGST', money(totals.igst)]);
  }
  if (inv.round_off && totals.roundOff !== 0) tRows.push(['Round Off', (totals.roundOff > 0 ? '+' : '') + money(totals.roundOff)]);

  const totW = contentW * 0.4;
  const tx = right - totW;
  const rowH = 5.6;
  set(8, 'bold');
  const words = doc.splitTextToSize(amountToWords(totals.grand), contentW - totW - PAD * 3) as string[];
  const gtH = 11;
  const boxH = Math.max(PAD + 2 + tRows.length * rowH + gtH, PAD + 10 + words.length * 4.2 + PAD);
  ensure(boxH + GAP);

  box(left, y, contentW, boxH);
  // words, bottom-aligned with the grand total line
  const wordsTop = y + boxH - gtH / 2 - (words.length - 1) * 4.2 + 1.5;
  label('Amount in words', left + PAD, wordsTop - 5);
  set(8, 'bold');
  words.forEach((w, i) => doc.text(w, left + PAD, wordsTop + i * 4.2));
  if (showGst === false) {
    set(7.5);
    doc.setTextColor(110);
    doc.text('GST not applicable.', left + PAD, y + PAD + 3);
    doc.setTextColor(0);
  }

  let ty = y + PAD + 3;
  tRows.forEach(([k, v]) => {
    set(8);
    doc.setTextColor(80);
    doc.text(k, tx, ty);
    doc.setTextColor(0);
    doc.text(v, right - PAD, ty, { align: 'right' });
    ty += rowH;
  });
  // grand total band
  const gy = y + boxH - gtH;
  doc.setDrawColor(0);
  doc.setLineWidth(RULE);
  doc.line(tx - PAD, gy, right, gy);
  doc.line(tx - PAD, y, tx - PAD, y + boxH);
  set(9, 'bold');
  doc.text('Grand Total', tx, gy + 7);
  set(12, 'bold');
  doc.text(`Rs. ${money(totals.grand)}`, right - PAD, gy + 7.3, { align: 'right' });
  y += boxH + GAP;

  if (inv.meta.remark.trim()) {
    box(left, y, contentW, 9);
    set(8);
    doc.text(`Remark : ${inv.meta.remark}`, left + PAD, y + 5.8);
    y += 9 + GAP;
  }

  // ─── BANK + TERMS | SIGNATURE ────────────────────────
  ensure(footerHeight(doc, contentW, { pad: PAD, gap: GAP }));
  y += drawFooter(doc, left, y, contentW, { pad: PAD, gap: GAP });
}
