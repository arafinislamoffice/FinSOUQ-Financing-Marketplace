import type { ReferralStatus, AdvantageRequestStatus } from '@workspace/api-client-react';

export const REFERRAL_STATUS: Record<ReferralStatus, { label: string; cls: string; hint: string }> = {
  queued: { label: 'Queued for staff', cls: 'bg-sun text-ink ring-ink', hint: 'FinSOUQ staff have not sent this yet.' },
  sent: { label: 'Sent by staff', cls: 'bg-ink text-sun ring-ink', hint: 'Staff report they forwarded it to the financier.' },
  acknowledged: { label: 'Acknowledged', cls: 'bg-ink text-paper ring-ink', hint: 'Staff report the financier confirmed receipt.' },
  in_review: { label: 'In review', cls: 'bg-sun-deep text-ink ring-ink', hint: 'Staff report the financier is reviewing.' },
  more_information_requested: { label: 'More info requested', cls: 'bg-sand text-ink ring-ink', hint: 'Staff report the financier asked for more information.' },
  offer_received: { label: 'Offer received', cls: 'bg-sun text-ink ring-ink', hint: 'Staff report an indicative offer was received.' },
  declined: { label: 'Declined', cls: 'bg-paper text-ink ring-ink', hint: 'Staff report the financier declined.' },
  closed: { label: 'Closed', cls: 'bg-muted text-stone ring-input', hint: 'This referral is closed.' },
  cancelled: { label: 'Cancelled', cls: 'bg-muted text-stone ring-input', hint: 'This referral was cancelled before progressing.' },
};
export const REFERRAL_KEYS = Object.keys(REFERRAL_STATUS) as ReferralStatus[];

export const ADVANTAGE_STATUS: Record<AdvantageRequestStatus, { label: string; cls: string }> = {
  requested: { label: 'Requested', cls: 'bg-sun text-ink ring-ink' },
  in_review: { label: 'In review', cls: 'bg-ink text-sun ring-ink' },
  completed: { label: 'Completed', cls: 'bg-sand text-ink ring-ink' },
  cancelled: { label: 'Cancelled', cls: 'bg-muted text-stone ring-input' },
};
export const ADVANTAGE_KEYS = Object.keys(ADVANTAGE_STATUS) as AdvantageRequestStatus[];

export const isConflict = (e: unknown) => (e as { status?: number } | null)?.status === 409;

export const PRODUCT_LIST = ['SME Financing', 'Guarantees', 'Leasing'] as const;
