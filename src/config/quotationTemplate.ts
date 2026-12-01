/**
 * Proforma invoice template -- company details, bank info, terms.
 * Edit these values to match your branding. Used by generateQuotationPdf.ts.
 */
export const quotationTemplate = {
  companyName: 'NYLOKING & CO .,',
  companyTagline: 'HOUSE OF ENGINEERING PLASTICS',
  companyAddress:
    'Factory / Godown : No.1, Khata No.16/1, Kumbaragundi Main Road, Behind SJP Police Station, Bengaluru - 560 002.',
  companyPhone: 'Mobile : 9448354795 222234795 / 22224200',
  companyEmail: 'nylokingandco@gmail.com',
  gstin: '29AABFN2443F1ZH',
  state: 'KARNATAKA',
  stateCode: 29,
  panNo: 'AAQPA3577J',
  msme: 'UDYAM-GJ-01-0042957',
  logoPath: '/logo/mainlogo.png',

  banks: [
    {
      bankName: 'CANARA BANK',
      accountNo: '0785261005233',
      ifsc: 'CNRB0002698',
      branch: 'RAJAJINAGAR 2ND BLOCK',
    },
  ],

  terms: [
    'We are not responsible for any breakage, damage or loss in transit.',
    'Our responsibility ceases the moment goods leave our premises.',
    'Subject to Karnataka Jurisdiction.',
  ],

  /** Proforma remark, from the price sheet. */
  defaultRemark: 'Delivery 100% Against Proforma Invoice',

  /** Tax invoice numbers print as `${invoicePrefix}/26-27/001`. */
  invoicePrefix: 'NK',

  units: ['NOS', 'KG', 'MTR', 'SET', 'PCS', 'LTR', 'SQM', 'PAIR'] as const,
} as const;

export type QuotationTemplate = typeof quotationTemplate;
