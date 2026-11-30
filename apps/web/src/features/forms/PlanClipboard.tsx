import { useRef, useState } from 'react';

const copyMessages = {
  idle: '',
  copying: 'Copying practice plan…',
  copied: 'Practice plan copied.',
  failed: 'Clipboard access is unavailable. Copy the plan text manually.',
};

export function PlanClipboard({ workflow, checks }: { workflow: string; checks: string[] }) {
  const [copyState, setCopyState] = useState<keyof typeof copyMessages>('idle');
  const writePending = useRef(false);
  const manual = useRef<HTMLDetailsElement>(null);
  const textField = useRef<HTMLTextAreaElement>(null);
  const plan = [
    'Practice test plan',
    `Synthetic workflow: ${workflow}`,
    '',
    ...checks.map((check) => `- ${check}`),
  ].join('\n');

  async function copy(button: HTMLButtonElement) {
    if (writePending.current) return;
    writePending.current = true;
    setCopyState('copying');
    try {
      await navigator.clipboard.writeText(plan);
      if (button.isConnected) setCopyState('copied');
    } catch {
      if (!button.isConnected) return;
      setCopyState('failed');
      if (manual.current) manual.current.open = true;
      if (document.activeElement === button) {
        textField.current?.focus();
        textField.current?.select();
      }
    } finally {
      writePending.current = false;
    }
  }

  return (
    <div className="plan-copy">
      <button
        type="button"
        className="button button-primary"
        aria-disabled={copyState === 'copying'}
        onClick={(event) => void copy(event.currentTarget)}
      >
        Copy practice plan
      </button>
      <p role="status">{copyMessages[copyState]}</p>
      <details ref={manual}>
        <summary>Copy manually</summary>
        <div className="form-field">
          <label htmlFor="practice-plan-text">Practice plan text</label>
          <p className="field-hint" id="practice-plan-copy-hint">
            Select the text and use your device’s copy command.
          </p>
          <textarea
            id="practice-plan-text"
            ref={textField}
            aria-describedby="practice-plan-copy-hint"
            readOnly
            rows={6}
            value={plan}
          />
        </div>
      </details>
    </div>
  );
}
