import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { PlanClipboard } from './PlanClipboard';
import '../../styles/forms.css';
import '../../styles/test-plan-print.css';

const workflows = [
  {
    name: 'Account form',
    checks: ['Required field errors', 'Input retained after correction', 'Keyboard submission'],
  },
  {
    name: 'Resource table',
    checks: [
      'Exact filtered rows',
      'Stable ordering for tied values',
      'Pagination without duplicates',
    ],
  },
] as const;

type Workflow = (typeof workflows)[number];
type Step = 'workflow' | 'checks' | 'review' | 'complete';

const headings: Record<Step, string> = {
  workflow: 'Choose a workflow',
  checks: 'Select checks',
  review: 'Review the plan',
  complete: 'Practice plan created',
};

export function TestPlanBuilderPage() {
  const [step, setStep] = useState<Step>('workflow');
  const [workflow, setWorkflow] = useState<Workflow>();
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<{ message: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const firstChoice = useRef<HTMLInputElement>(null);
  const previousStep = useRef(step);
  const planChecks = workflow?.checks.filter((check) => selected.includes(check)) ?? [];

  useLayoutEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
  }, [step]);

  useLayoutEffect(() => {
    if (error) firstChoice.current?.focus();
  }, [error]);

  function goTo(next: Step) {
    setError(null);
    setStep(next);
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 'workflow' && !workflow) {
      setError({ message: 'Choose a workflow to continue.' });
      return;
    }
    if (step === 'checks' && planChecks.length === 0) {
      setError({ message: 'Select at least one check to continue.' });
      return;
    }
    if (step === 'workflow') goTo('checks');
    if (step === 'checks') goTo('review');
    if (step === 'review') goTo('complete');
  }

  return (
    <section
      className={step === 'complete' ? 'form-exercise completed-test-plan' : 'form-exercise'}
      aria-labelledby="page-heading"
    >
      <Link to={catalogAreaReturnPath('forms')} className="text-link">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Test plan builder
        </h1>
        <p>Choose a synthetic workflow, select what to test, and review your practice plan.</p>
        <p className="local-state-note">Your selections reset when you leave or reload.</p>
      </header>

      <div className="form-workspace draft-workspace">
        <form onSubmit={advance} aria-labelledby="plan-step">
          {step !== 'complete' && (
            <p className="local-state-note" id="plan-progress">
              Step {step === 'workflow' ? 1 : step === 'checks' ? 2 : 3} of 3
            </p>
          )}
          <h2
            id="plan-step"
            ref={heading}
            tabIndex={-1}
            aria-describedby={step === 'complete' ? undefined : 'plan-progress'}
          >
            {headings[step]}
          </h2>
          {step === 'workflow' && (
            <fieldset
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'plan-error' : undefined}
            >
              <legend>Workflow</legend>
              {workflows.map((option, index) => (
                <label key={option.name} className="choice">
                  <input
                    ref={index === 0 ? firstChoice : undefined}
                    type="radio"
                    name="workflow"
                    checked={workflow === option}
                    aria-describedby={index === 0 && error ? 'plan-error' : undefined}
                    onChange={() => {
                      setWorkflow(option);
                      setSelected([]);
                      setError(null);
                    }}
                  />
                  {option.name}
                </label>
              ))}
            </fieldset>
          )}
          {step === 'checks' && (
            <fieldset
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'plan-error' : undefined}
            >
              <legend>Checks for {workflow?.name}</legend>
              {workflow?.checks.map((check, index) => (
                <label key={check} className="choice">
                  <input
                    ref={index === 0 ? firstChoice : undefined}
                    type="checkbox"
                    checked={selected.includes(check)}
                    aria-describedby={index === 0 && error ? 'plan-error' : undefined}
                    onChange={({ currentTarget }) => {
                      const checked = currentTarget.checked;
                      setSelected((prior) =>
                        checked ? [...prior, check] : prior.filter((item) => item !== check),
                      );
                      setError(null);
                    }}
                  />
                  {check}
                </label>
              ))}
            </fieldset>
          )}
          {error && (
            <p className="field-error" id="plan-error" role="alert">
              {error.message}
            </p>
          )}
          {(step === 'review' || step === 'complete') && (
            <dl className="signup-summary">
              <div>
                <dt>Synthetic workflow</dt>
                <dd>{workflow?.name}</dd>
              </div>
              <div>
                <dt>Selected checks</dt>
                <dd>
                  <ul className="list-disc pl-5">
                    {planChecks.map((check) => (
                      <li key={check}>{check}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            </dl>
          )}
          {step === 'complete' && workflow && (
            <PlanClipboard workflow={workflow.name} checks={planChecks} />
          )}
          <div className="form-actions">
            {(step === 'checks' || step === 'review') && (
              <button
                className="button button-secondary"
                type="button"
                onClick={() => goTo(step === 'checks' ? 'workflow' : 'checks')}
              >
                Back
              </button>
            )}
            {step !== 'complete' && (
              <button className="button button-primary" type="submit">
                {step === 'workflow'
                  ? 'Continue to checks'
                  : step === 'checks'
                    ? 'Review plan'
                    : 'Create practice plan'}
              </button>
            )}
            {step === 'complete' && (
              <button
                className="button button-secondary"
                type="button"
                onClick={() => window.print()}
              >
                Print practice plan
              </button>
            )}
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                setWorkflow(undefined);
                setSelected([]);
                goTo('workflow');
                if (step === 'workflow') heading.current?.focus();
              }}
            >
              Reset exercise
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
