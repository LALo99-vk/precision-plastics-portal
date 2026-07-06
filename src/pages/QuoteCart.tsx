import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Plus, Minus, Send, ShoppingCart, ImageIcon, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import Layout from '@/components/layout/Layout';
import Breadcrumb from '@/components/navigation/Breadcrumb';
import { useQuoteCart } from '@/contexts/QuoteCartContext';
import { submitInquiry } from '@/lib/submitInquiry';
import { toast } from 'sonner';

export default function QuoteCart() {
  const { items, removeItem, updateQuantity, updateNotes, clearCart } = useQuoteCart();
  const [formData, setFormData] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    whatsapp: '',
    company_address: '',
    company_details: '',
    product_looking_for: '',
    size_requirements: '',
    delivery_required: true,
    message: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setAttachments([...attachments, ...files]);
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments(attachments.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const { inquiryNumber, attachmentsFailed } = await submitInquiry(formData, items, attachments);

      toast.success(`Quotation request submitted. Inquiry #${inquiryNumber}. We'll send the quotation to your email/WhatsApp.`);
      if (attachmentsFailed > 0) {
        toast.warning(`${attachmentsFailed} attachment(s) could not be uploaded, but your request was received.`);
      }
      clearCart();
      setFormData({
        name: '',
        company: '',
        email: '',
        phone: '',
        whatsapp: '',
        company_address: '',
        company_details: '',
        product_looking_for: '',
        size_requirements: '',
        delivery_required: true,
        message: '',
      });
      setAttachments([]);
    } catch (error: any) {
      toast.error('Failed to submit: ' + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Layout>
      <Breadcrumb items={[{ label: 'Quote Cart' }]} />

      <section className="industrial-section">
        <div className="industrial-container max-w-4xl mx-auto">
          <h1 className="text-2xl sm:text-3xl font-bold mb-2">Quotation Request</h1>
          <p className="text-muted-foreground text-sm sm:text-base mb-6">
            Fill in your details and requirements. We’ll send the quotation to your email or WhatsApp.
          </p>

          {/* Cart items - optional block */}
          {items.length > 0 && (
            <div className="mb-8 p-4 sm:p-6 rounded-xl border border-border bg-card">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <ShoppingCart className="w-5 h-5" /> Items in your quote ({items.length})
              </h2>
              <div className="space-y-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center gap-2 sm:gap-4 p-3 rounded-lg bg-muted/50 border border-border"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm sm:text-base truncate">{item.name}</div>
                      <div className="text-xs text-muted-foreground">{item.category}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button type="button" variant="outline" size="icon" className="h-8 w-8" onClick={() => updateQuantity(item.id, item.quantity - 1)}>
                        <Minus className="w-3 h-3" />
                      </Button>
                      <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                      <Button type="button" variant="outline" size="icon" className="h-8 w-8" onClick={() => updateQuantity(item.id, item.quantity + 1)}>
                        <Plus className="w-3 h-3" />
                      </Button>
                    </div>
                    <Input
                      placeholder="Notes..."
                      value={item.notes || ''}
                      onChange={(e) => updateNotes(item.id, e.target.value)}
                      className="flex-1 min-w-[120px] max-w-[200px] text-sm"
                    />
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive shrink-0" onClick={() => removeItem(item.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                <Button type="button" variant="outline" size="sm" onClick={clearCart}>Clear all</Button>
                <Button type="button" variant="outline" size="sm" asChild><Link to="/products">Add more products</Link></Button>
              </div>
            </div>
          )}

          {items.length === 0 && (
            <div className="mb-6 p-4 sm:p-5 rounded-xl border border-primary/20 bg-primary/5">
              <div className="flex items-start gap-3">
                <div className="rounded-lg bg-primary/10 p-2 shrink-0">
                  <Search className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="font-semibold text-foreground mb-1">Can&apos;t find your product?</h2>
                  <p className="text-sm text-muted-foreground mb-3">
                    Tell us what you need—name, grade, or description—and we&apos;ll check availability and send you a quote.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Single form - mobile first */}
          <div className="rounded-xl border border-border bg-card p-5 sm:p-8 md:p-10">
            <form onSubmit={handleSubmit} className="space-y-10">
              {/* Your details */}
              <fieldset className="space-y-5">
                <legend className="w-full text-base font-semibold mb-1 pb-2.5 border-b border-border">Your details</legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Name *</Label>
                    <Input id="name" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="company">Company name *</Label>
                    <Input id="company" required value={formData.company} onChange={(e) => setFormData({ ...formData, company: e.target.value })} className="h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email *</Label>
                    <Input id="email" type="email" required value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="h-11" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone</Label>
                    <Input id="phone" type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} className="h-11" placeholder="With country code" />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="whatsapp">WhatsApp number (for sending quotation)</Label>
                    <Input id="whatsapp" type="tel" value={formData.whatsapp} onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })} className="h-11" placeholder="e.g. 919448354795" />
                  </div>
                </div>
              </fieldset>

              {/* Company address & details */}
              <fieldset className="space-y-5">
                <legend className="w-full text-base font-semibold mb-1 pb-2.5 border-b border-border">Company address &amp; details</legend>
                <div className="space-y-1.5">
                  <Label htmlFor="company_address">Company / delivery address *</Label>
                  <Textarea id="company_address" required rows={3} value={formData.company_address} onChange={(e) => setFormData({ ...formData, company_address: e.target.value })} placeholder="Full address for delivery or correspondence" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="company_details">Company details (GSTIN, registration, etc.)</Label>
                  <Textarea id="company_details" rows={2} value={formData.company_details} onChange={(e) => setFormData({ ...formData, company_details: e.target.value })} placeholder="Optional" />
                </div>
              </fieldset>

              {/* Requirements */}
              <fieldset className="space-y-5">
                <legend className="w-full text-base font-semibold mb-1 pb-2.5 border-b border-border">Requirements</legend>
                <div className="space-y-1.5">
                  <Label htmlFor="size_requirements">Size, dimensions &amp; other requirements *</Label>
                  <Textarea id="size_requirements" required rows={3} value={formData.size_requirements} onChange={(e) => setFormData({ ...formData, size_requirements: e.target.value })} placeholder="e.g. thickness, width, length, material grade, colour" />
                </div>
                <div className="space-y-2">
                  <Label>Delivery needed?</Label>
                  <div className="flex flex-wrap gap-3">
                    <label className={`flex items-center gap-2 cursor-pointer rounded-lg border px-4 h-11 text-sm transition-colors ${formData.delivery_required ? 'border-primary bg-primary/5 font-medium' : 'border-border hover:bg-muted/50'}`}>
                      <input type="radio" name="delivery" checked={formData.delivery_required} onChange={() => setFormData({ ...formData, delivery_required: true })} />
                      Yes, deliver to my address
                    </label>
                    <label className={`flex items-center gap-2 cursor-pointer rounded-lg border px-4 h-11 text-sm transition-colors ${!formData.delivery_required ? 'border-primary bg-primary/5 font-medium' : 'border-border hover:bg-muted/50'}`}>
                      <input type="radio" name="delivery" checked={!formData.delivery_required} onChange={() => setFormData({ ...formData, delivery_required: false })} />
                      No, pickup / self-collect
                    </label>
                  </div>
                </div>
              </fieldset>

              {/* Product photos */}
              <fieldset className="space-y-3">
                <legend className="w-full text-base font-semibold mb-1 pb-2.5 border-b border-border flex items-center gap-2">
                  <ImageIcon className="w-4 h-4" /> Product photos (optional)
                </legend>
                <p className="text-sm text-muted-foreground">Upload photos so we can confirm availability and match your requirement.</p>
                <Input type="file" multiple accept="image/*" onChange={handleFileChange} className="cursor-pointer" />
                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {attachments.map((file, index) => (
                      <div key={index} className="flex items-center gap-2 text-sm py-1.5 pl-3 pr-1 bg-muted rounded-lg">
                        <span className="truncate max-w-[140px] sm:max-w-[200px]">{file.name}</span>
                        <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => handleRemoveAttachment(index)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </fieldset>

              {/* Additional message */}
              <div className="space-y-1.5">
                <Label htmlFor="message">Additional message</Label>
                <Textarea id="message" rows={3} value={formData.message} onChange={(e) => setFormData({ ...formData, message: e.target.value })} placeholder="Any other details or questions" />
              </div>

              <div className="pt-2 border-t border-border">
                <Button type="submit" className="w-full sm:w-auto mt-6" size="lg" disabled={isSubmitting}>
                  <Send className="w-4 h-4 mr-2" />
                  {isSubmitting ? 'Submitting...' : 'Submit quotation request'}
                </Button>
              </div>
            </form>
          </div>

          {items.length === 0 && (
            <p className="mt-4 text-center">
              <Link to="/products" className="text-sm font-medium text-primary hover:underline">Browse products</Link>
            </p>
          )}
        </div>
      </section>
    </Layout>
  );
}
