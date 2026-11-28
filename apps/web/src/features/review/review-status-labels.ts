import type { ReviewStatus } from '@portfolio/shared/review-records';

export const statusLabels: Record<ReviewStatus, string> = {
  ready: 'Ready',
  'needs-review': 'Needs review',
};
