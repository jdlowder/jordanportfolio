import { Braces, GitBranch, Workflow } from 'lucide-react';
import { useState } from 'react';
import { professionalFocus } from '../content/professional-focus';
import type { FocusId } from '../content/professional-focus';

const icons = { quality: GitBranch, ai: Workflow, product: Braces };

export function FocusExplorer({
  focus,
  onSelect,
}: {
  focus: (typeof professionalFocus)[number];
  onSelect: (id: FocusId) => void;
}) {
  const [announcement, setAnnouncement] = useState({ id: focus.id, title: '' });
  if (announcement.id !== focus.id) setAnnouncement({ id: focus.id, title: focus.title });

  return (
    <section className="focus-explorer" aria-labelledby="explorer-heading">
      <h2 id="explorer-heading">Explore my work</h2>
      <div className="focus-options" role="group" aria-label="Capability choices">
        {professionalFocus.map(({ id, label }) => {
          const Icon = icons[id];
          return (
            <button
              key={id}
              type="button"
              aria-pressed={id === focus.id}
              aria-controls="focus-detail"
              onClick={() => onSelect(id)}
            >
              <Icon size={19} aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>
      <div id="focus-detail" className="focus-detail">
        <div>
          <h3>{focus.title}</h3>
          <p className="focus-description">{focus.description}</p>
          <p>{focus.detail}</p>
          <ol className="focus-steps" aria-label="How I approach this work" role="list">
            {focus.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <a
          className="focus-link"
          href={focus.link.target}
          onFocus={({ currentTarget }) => {
            // Keep focus visible when the previous control has already started scrolling.
            if (currentTarget.matches(':focus-visible'))
              currentTarget.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
                behavior: 'instant',
              });
          }}
        >
          {focus.link.label}
        </a>
      </div>
      <p className="sr-only" role="status">
        {announcement.title}
      </p>
    </section>
  );
}
