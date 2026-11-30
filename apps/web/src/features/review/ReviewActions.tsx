import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { ChevronDown } from 'lucide-react';

const actions = [
  { label: 'Mark reviewed', status: 'Reviewed' },
  { label: 'Flag for follow-up', status: 'Follow-up needed' },
  { label: 'Return to queue', status: 'Queued' },
] as const;

export type ReviewStatus = (typeof actions)[number]['status'];

export function ReviewActions({
  title,
  openAt,
  onOpen,
  onClose,
  onChoose,
}: {
  title: string;
  openAt: number | null;
  onOpen: (index: number) => void;
  onClose: () => void;
  onChoose: (status: ReviewStatus) => void;
}) {
  const buttonId = useId();
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<Array<HTMLButtonElement | null>>([]);
  const restoreTrigger = useRef(false);
  const expanded = openAt !== null;

  useLayoutEffect(() => {
    if (openAt !== null) {
      items.current[openAt]?.focus();
      return;
    }
    if (!restoreTrigger.current || !trigger.current) return;
    const button = trigger.current;
    restoreTrigger.current = false;

    // Let the collapsed accessibility state reach the browser before returning focus.
    const interaction = new AbortController();
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        if (document.activeElement === document.body) button.focus();
        cancel();
      });
    });
    function cancel() {
      window.cancelAnimationFrame(frame);
      interaction.abort();
    }
    function continueTab(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Tab') return;
      // Native Tab needs the original trigger as its starting point if focus has fallen to body.
      if (document.activeElement === document.body) button.focus();
      cancel();
    }
    const listener = { capture: true, signal: interaction.signal };
    document.addEventListener('pointerdown', cancel, listener);
    document.addEventListener('keydown', continueTab, listener);
    return cancel;
  }, [openAt]);

  useEffect(() => {
    if (!expanded) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) onClose();
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    return () => document.removeEventListener('pointerdown', dismissOutside, true);
  }, [expanded, onClose]);

  function closeToTrigger() {
    restoreTrigger.current = true;
    onClose();
  }

  function handleMenuKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeToTrigger();
      return;
    }
    if (event.key === 'Tab') {
      // Continue ordinary Tab navigation relative to the trigger.
      trigger.current?.focus();
      onClose();
      return;
    }

    const count = actions.length;
    const current = items.current.findIndex((item) => item === event.target);
    let next = -1;
    switch (event.key) {
      case 'ArrowDown':
        next = (current + 1) % count;
        break;
      case 'ArrowUp':
        next = (current - 1 + count) % count;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        if (/^[a-z]$/i.test(event.key) && !event.ctrlKey && !event.altKey && !event.metaKey) {
          const initial = event.key.toLowerCase();
          next = actions.findIndex(({ label }) => label.toLowerCase().startsWith(initial));
        }
    }
    if (next >= 0) {
      event.preventDefault();
      items.current[next]?.focus();
    }
  }

  return (
    <div
      ref={root}
      className="review-queue-actions"
      onBlur={(event) => {
        if (expanded && !event.currentTarget.contains(event.relatedTarget)) onClose();
      }}
    >
      <button
        className="button button-secondary"
        type="button"
        ref={trigger}
        id={buttonId}
        aria-label={`Actions for ${title}`}
        aria-haspopup="menu"
        aria-expanded={expanded}
        aria-controls={expanded ? menuId : undefined}
        onClick={() => {
          if (expanded) closeToTrigger();
          else onOpen(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const index = event.key === 'ArrowDown' ? 0 : actions.length - 1;
            if (expanded) items.current[index]?.focus();
            else onOpen(index);
          }
          if (event.key === 'Escape' && expanded) {
            event.preventDefault();
            closeToTrigger();
          }
        }}
      >
        Actions <ChevronDown aria-hidden="true" size={16} />
      </button>
      {expanded && (
        <div
          className="review-queue-menu"
          role="menu"
          id={menuId}
          aria-labelledby={buttonId}
          onKeyDown={handleMenuKeys}
        >
          {actions.map(({ label, status }, index) => (
            <button
              key={status}
              ref={(item) => {
                items.current[index] = item;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                onChoose(status);
                closeToTrigger();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
