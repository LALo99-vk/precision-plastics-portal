import type jsPDF from 'jspdf';
import { quotationTemplate } from '@/config/quotationTemplate';

export type CompanyFont = 'VINET' | 'times';

let fontCache: Promise<string | null> | null = null;

async function fetchFont(): Promise<string | null> {
  try {
    const res = await fetch('/fonts/VINET.TTF');
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  } catch {
    return null;
  }
}

/** Registers the VINET trademark face on this document (fetched once per session). */
export async function registerVinet(doc: jsPDF): Promise<CompanyFont> {
  fontCache ??= fetchFont();
  const data = await fontCache;
  if (!data) return 'times';
  doc.addFileToVFS('VINET.ttf', data);
  doc.addFont('VINET.ttf', 'VINET', 'normal');
  return 'VINET';
}

/**
 * The company letterhead: the NYLOKING & CO wordmark (our trademark) set large
 * in VINET brand blue, then tagline, address and contact line. Returns its height.
 */
export function drawLetterhead(doc: jsPDF, font: CompanyFont, x: number, y: number, w: number): number {
  const t = quotationTemplate;
  const cx = x + w / 2;
  const h = 38;

  doc.setDrawColor(0);
  doc.setLineWidth(0.25);
  doc.rect(x, y, w, h);

  doc.setFont(font, font === 'VINET' ? 'normal' : 'bold');
  doc.setTextColor(46, 58, 168); // brand blue #2E3AA8
  let size = font === 'VINET' ? 34 : 26;
  doc.setFontSize(size);
  while (size > 12 && doc.getTextWidth(t.companyName) > w - 28) {
    size -= 0.5;
    doc.setFontSize(size);
  }
  doc.text(t.companyName, cx, y + 15.5, { align: 'center' });
  doc.setTextColor(0, 0, 0);

  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.text(t.companyTagline, cx, y + 22.5, { align: 'center', charSpace: 0.8 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(60);
  doc.text(t.companyAddress, cx, y + 28.8, { align: 'center' });
  doc.text(`${t.companyPhone}     |     Email : ${t.companyEmail}`, cx, y + 33.2, { align: 'center' });
  doc.setTextColor(0);

  return h;
}

/**
 * Footer: bank details, PAN/MSME and numbered terms on the left, signature block
 * on the right. Text wraps inside its box; the height grows to fit. Returns height.
 */
/** Height drawFooter will use, so callers can page-break before it. */
export function footerHeight(doc: jsPDF, w: number, opts: { pad?: number; gap?: number } = {}): number {
  const t = quotationTemplate;
  const pad = opts.pad ?? 3;
  const leftW = w - w * 0.34 - (opts.gap ?? 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const terms = t.terms.flatMap((term, i) => doc.splitTextToSize(`${i + 1}. ${term}`, leftW - pad * 2) as string[]).length;
  return Math.max(38, pad + 2.5 + 5 + t.banks.length * 2 * 4.2 + 7 + 5 + (terms - 1) * 4.2 + pad + 1.5);
}

export function drawFooter(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  { pad = 3, gap = 0 }: { pad?: number; gap?: number } = {},
): number {
  const t = quotationTemplate;
  const signW = w * 0.34;
  const leftW = w - signW - gap;
  const right = x + w;
  const line = 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  const bankLines = t.banks.flatMap((b) => [
    `${b.bankName}     Branch : ${b.branch}`,
    `A/c No. ${b.accountNo}     IFSC ${b.ifsc}`,
  ]);
  doc.setFontSize(7.5);
  const termLines = t.terms.flatMap((term, i) => doc.splitTextToSize(`${i + 1}. ${term}`, leftW - pad * 2) as string[]);
  const h = Math.max(38, pad + 2.5 + 5 + bankLines.length * line + 7 + 5 + (termLines.length - 1) * line + pad + 1.5);

  const heading = (text: string, yy: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(110);
    doc.text(text.toUpperCase(), x + pad, yy, { charSpace: 0.25 });
    doc.setTextColor(0);
    doc.setFont('helvetica', 'normal');
  };

  doc.setDrawColor(0);
  doc.setLineWidth(0.25);
  doc.rect(x, y, leftW, h);
  doc.rect(right - signW, y, signW, h);

  let fy = y + pad + 2.5;
  heading('Bank details', fy);
  fy += 5;
  doc.setFontSize(7.8);
  bankLines.forEach((l) => { doc.text(l, x + pad, fy); fy += line; });
  doc.text(`PAN : ${t.panNo}       MSME : ${t.msme}`, x + pad, fy);
  fy += 7;
  heading('Terms & conditions', fy);
  fy += 5;
  doc.setFontSize(7.5);
  termLines.forEach((l) => { doc.text(l, x + pad, fy); fy += line; });

  doc.setFontSize(7);
  doc.setTextColor(90);
  doc.text('E. & O.E.', right - pad, y + pad + 2.5, { align: 'right' });
  doc.setTextColor(0);
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.text(`For ${t.companyName.replace(' .,', '')}`, right - signW / 2, y + 14, { align: 'center' });
  doc.setDrawColor(150);
  doc.setLineWidth(0.2);
  doc.line(right - signW + 10, y + h - 9, right - 10, y + h - 9);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text('Authorised Signatory', right - signW / 2, y + h - 4.5, { align: 'center' });
  return h;
}
