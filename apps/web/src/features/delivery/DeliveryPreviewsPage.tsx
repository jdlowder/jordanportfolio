import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import previewStyles from './delivery-preview.css?inline';
import '../../styles/forms.css';

const channels = {
  'in-app': { label: 'In-app', templates: ['Compact summary', 'Highlights'] },
  email: { label: 'Email', templates: ['Inbox summary', 'Full recap'] },
} as const;

type Channel = keyof typeof channels;
type Preview = { channel: Channel; template: string };
const initialPreview: Preview = { channel: 'in-app', template: channels['in-app'].templates[0] };

function DeliveryPreview({ title }: { title: string }) {
  const [shadowRoot, setShadowRoot] = useState<ShadowRoot | null>(null);
  const [preview, setPreview] = useState(initialPreview);
  const channelInput = useRef<HTMLSelectElement>(null);
  const { label, templates } = channels[preview.channel];
  const attachRoot = useCallback((host: HTMLDivElement | null) => {
    if (host) setShadowRoot(host.shadowRoot ?? host.attachShadow({ mode: 'open' }));
  }, []);

  return (
    <div ref={attachRoot}>
      {shadowRoot &&
        createPortal(
          <>
            <style>{previewStyles}</style>
            <section aria-labelledby="digest-title">
              <h2 id="digest-title">{title}</h2>
              <label htmlFor="delivery-channel">Delivery channel</label>
              <select
                id="delivery-channel"
                ref={channelInput}
                value={preview.channel}
                onChange={(event) => {
                  const channel = event.currentTarget.value;
                  if (channel === 'in-app' || channel === 'email') {
                    setPreview({ channel, template: channels[channel].templates[0] });
                  }
                }}
              >
                <option value="in-app">In-app</option>
                <option value="email">Email</option>
              </select>
              <label htmlFor="preview-template">Preview template</label>
              <select
                key={preview.channel}
                id="preview-template"
                value={preview.template}
                onChange={(event) => {
                  const template = event.currentTarget.value;
                  if (templates.some((option) => option === template)) {
                    setPreview({ ...preview, template });
                  }
                }}
              >
                {templates.map((template) => (
                  <option key={template}>{template}</option>
                ))}
              </select>
              <p role="status">
                {label} · {preview.template}
              </p>
              <button
                type="button"
                onClick={() => {
                  setPreview(initialPreview);
                  channelInput.current?.focus();
                }}
              >
                Reset preview
              </button>
            </section>
          </>,
          shadowRoot,
        )}
    </div>
  );
}

export function DeliveryPreviewsPage() {
  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('interactive')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Delivery previews
        </h1>
        <p>
          Choose a channel and template for each synthetic digest. Each card updates its own
          preview.
        </p>
      </header>
      <div className="form-workspace">
        <DeliveryPreview title="Daily digest" />
        <DeliveryPreview title="Weekly digest" />
      </div>
    </section>
  );
}
