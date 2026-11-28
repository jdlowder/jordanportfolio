import { useEffect, useRef } from 'react';
import { useHref } from 'react-router';
import { resourceDetailPath } from '../../content/page-routes';
import type { Resource } from './resource-model';

export function ResourcePreview({
  resource,
  onClose,
}: {
  resource: Resource;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const href = useHref(resourceDetailPath(resource.id));
  useEffect(() => {
    heading.current?.focus();
  }, [resource.id]);
  return (
    <section className="resource-preview" aria-labelledby="preview-heading">
      <div className="resource-preview-header">
        <h2 id="preview-heading" ref={heading} tabIndex={-1}>
          Resource preview
        </h2>
        <button className="button" type="button" onClick={onClose}>
          Close preview
        </button>
      </div>
      <p className="resource-note">
        Previewing {resource.id}. Its review status is separate from opened tabs. Filtering and
        paging leave this preview open; Reset library closes it.
      </p>
      <iframe
        key={resource.id}
        src={href}
        title="Resource detail preview"
        name="resource-detail-preview"
      />
    </section>
  );
}
