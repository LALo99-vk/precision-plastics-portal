import { supabase } from '@/lib/supabase';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Shared shape of the quotation-request form (Quote Cart + Custom Quote). */
export interface InquiryFormData {
  name: string;
  company: string;
  email: string;
  phone: string;
  whatsapp: string;
  company_address: string;
  company_details: string;
  product_looking_for: string;
  size_requirements: string;
  delivery_required: boolean;
  message: string;
}

/** A product line carried from the quote cart. */
export interface InquiryCartItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  notes?: string;
}

export interface SubmitInquiryResult {
  inquiryNumber: string;
  /** Number of attachments that failed to upload (submission still succeeds). */
  attachmentsFailed: number;
}

/**
 * Creates a quotation inquiry with its optional cart items and attachments.
 * Shared by the Quote Cart and Custom Quote pages so the write path stays in one place.
 *
 * The inquiry + items are the source of truth; attachment upload failures are
 * reported but never discard an otherwise-successful submission.
 */
export async function submitInquiry(
  formData: InquiryFormData,
  items: InquiryCartItem[] = [],
  attachments: File[] = [],
): Promise<SubmitInquiryResult> {
  const { data: inquiry, error: inquiryError } = await supabase
    .from('quotation_inquiries')
    .insert([{
      customer_name: formData.name,
      customer_company: formData.company,
      customer_email: formData.email,
      customer_phone: formData.phone || null,
      message: formData.message || null,
      size_requirements: formData.size_requirements || null,
      delivery_required: formData.delivery_required,
      company_address: formData.company_address || null,
      company_details: formData.company_details || null,
      whatsapp_number: formData.whatsapp || null,
      product_looking_for: formData.product_looking_for || null,
    }])
    .select()
    .single();

  if (inquiryError) throw inquiryError;
  if (!inquiry) throw new Error('Failed to create inquiry');

  if (items.length > 0) {
    // Cart item ids are product UUIDs. Only link to products that still exist;
    // otherwise keep the name/category snapshot and leave product_id null.
    const candidateIds = items.map((i) => i.id).filter((id) => UUID_RE.test(id));
    let existingIds = new Set<string>();
    if (candidateIds.length > 0) {
      const { data } = await supabase.from('products').select('id').in('id', candidateIds);
      existingIds = new Set((data || []).map((p) => p.id));
    }

    const rows = items.map((item) => ({
      inquiry_id: inquiry.id,
      product_id: existingIds.has(item.id) ? item.id : null,
      product_name: item.name,
      product_category: item.category,
      quantity: item.quantity,
      notes: item.notes || null,
    }));
    const { error: itemsError } = await supabase.from('quotation_items').insert(rows);
    if (itemsError) throw itemsError;
  }

  let attachmentsFailed = 0;
  for (const file of attachments) {
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${fileExt}`;
      const filePath = `inquiries/${inquiry.id}/${fileName}`;
      const { error: uploadError } = await supabase.storage
        .from('inquiry-attachments')
        .upload(filePath, file);
      if (uploadError) throw uploadError;
      const { data: urlData } = supabase.storage.from('inquiry-attachments').getPublicUrl(filePath);
      const { error: insertError } = await supabase.from('inquiry_attachments').insert([{
        inquiry_id: inquiry.id,
        file_path: urlData.publicUrl,
        bucket_name: 'inquiry-attachments',
        file_name: file.name,
        file_size: file.size,
        file_type: file.type,
      }]);
      if (insertError) throw insertError;
    } catch {
      attachmentsFailed += 1;
    }
  }

  return { inquiryNumber: inquiry.inquiry_number, attachmentsFailed };
}
