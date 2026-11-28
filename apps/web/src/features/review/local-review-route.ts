export const localReviewEnabled = import.meta.env.DEV && import.meta.env.MODE === 'local-api';

export const localReviewRoute = {
  path: '/lab/network/local-review-records',
  title: 'Local review records',
  description: 'Compare synthetic review records with the real API response on your local machine.',
};
