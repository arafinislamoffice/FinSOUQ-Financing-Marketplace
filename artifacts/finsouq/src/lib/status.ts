import type { ApplicationStatus } from '@workspace/api-client-react';

export const STATUS: Record<ApplicationStatus, { label: string; cls: string }> = {
  intake_saved: { label: 'Intake saved', cls: 'bg-sun text-ink ring-ink' },
  not_eligible: { label: 'Pre-check flagged', cls: 'bg-paper text-ink ring-ink' },
  withdrawn: { label: 'Withdrawn', cls: 'bg-muted text-stone ring-input' },
  under_review: { label: 'Under review', cls: 'bg-ink text-sun ring-ink' },
  awaiting_information: { label: 'Awaiting information', cls: 'bg-sand text-ink ring-ink' },
  ready_for_matching: { label: 'Ready for matching', cls: 'bg-sun-deep text-ink ring-ink' },
  closed: { label: 'Closed', cls: 'bg-muted text-stone ring-input' },
};

export const STATUS_KEYS = Object.keys(STATUS) as ApplicationStatus[];

export const EMIRATES = ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'] as const;

export function normaliseMobile(v: string) {
  let d = v.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('971')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return '+971' + d;
}
