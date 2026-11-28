import type { PageMetadata } from './page-routes';

export function applyDocumentMetadata({ title, description }: PageMetadata) {
  document.title = title;
  document.querySelector('meta[name="description" i]')?.setAttribute('content', description);
}
