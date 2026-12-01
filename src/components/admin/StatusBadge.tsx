import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info' | 'gold';

const TONES: Record<Tone, string> = {
  neutral: 'bg-[#EEEBE4] text-[#4B4F63]',
  good: 'bg-[#E2EEE5] text-[#22573A]',
  warn: 'bg-[#F5EAD4] text-[#76500F]',
  bad: 'bg-[#F4E1E3] text-[#7A1F2E]',
  info: 'bg-[#E4E6F5] text-[#2A3488]',
  gold: 'bg-[#F3EAD3] text-[#6E4F0F]',
};

const STATUS_CONFIG: Record<string, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  published: { label: 'Published', tone: 'good' },
  hidden: { label: 'Hidden', tone: 'warn' },
  discontinued: { label: 'Discontinued', tone: 'bad' },
  out_of_stock: { label: 'Out of stock', tone: 'warn' },
  archived: { label: 'Archived', tone: 'neutral' },
  new: { label: 'New', tone: 'info' },
  in_review: { label: 'In review', tone: 'gold' },
  quoted: { label: 'Quoted', tone: 'good' },
  closed: { label: 'Closed', tone: 'neutral' },
  responded: { label: 'Responded', tone: 'good' },
  sent: { label: 'Sent', tone: 'info' },
  viewed: { label: 'Viewed', tone: 'gold' },
  accepted: { label: 'Accepted', tone: 'good' },
  rejected: { label: 'Rejected', tone: 'bad' },
  issued: { label: 'Issued', tone: 'info' },
  paid: { label: 'Paid', tone: 'good' },
  cancelled: { label: 'Cancelled', tone: 'bad' },
};

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status] ?? { label: status.replace(/_/g, ' '), tone: 'neutral' as Tone };
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-[2px] px-2 py-[3px] text-[12.5px] font-medium',
        TONES[config.tone],
        className,
      )}
    >
      {config.label}
    </span>
  );
}
