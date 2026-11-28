import { useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';

const tracks = [
  {
    id: 'browser',
    label: 'Browser testing',
    topics: [
      { id: 'browser-basics', label: 'Browser basics' },
      { id: 'browser-permissions', label: 'Browser permissions' },
      { id: 'visual-checks', label: 'Visual checks' },
    ],
  },
  {
    id: 'data',
    label: 'Data validation',
    topics: [
      { id: 'csv-imports', label: 'CSV imports' },
      { id: 'data-reconciliation', label: 'Data reconciliation' },
      { id: 'sql-checks', label: 'SQL checks' },
    ],
  },
];

type Topic = { id: string; label: string };
type Signup = { track: string; topic: string; notes: string };
type Field = 'track' | 'topic';

export function WorkshopSignupPage() {
  const [trackId, setTrackId] = useState('');
  const [query, setQuery] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [notes, setNotes] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [invalid, setInvalid] = useState<{ field: Field } | null>(null);
  const [signup, setSignup] = useState<Signup | null>(null);
  const trackInput = useRef<HTMLSelectElement>(null);
  const topicInput = useRef<HTMLInputElement>(null);

  const track = tracks.find(({ id }) => id === trackId);
  const selectedTopic = track?.topics.find(({ id }) => id === selectedTopicId);
  const search = query.trim().toLowerCase();
  const matches = track?.topics.filter(({ label }) => label.toLowerCase().includes(search)) ?? [];
  const expanded = showSuggestions && matches.length > 0;
  const activeTopic = expanded ? matches[activeIndex] : undefined;
  const activeTopicId = activeTopic ? `topic-${activeTopic.id}` : undefined;
  const trackError = invalid?.field === 'track';
  const topicError = invalid?.field === 'topic';

  useEffect(() => {
    if (invalid?.field === 'track') trackInput.current?.focus();
    if (invalid?.field === 'topic') topicInput.current?.focus();
  }, [invalid]);

  useEffect(() => {
    if (activeTopicId) {
      document
        .getElementById(activeTopicId)
        ?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [activeTopicId]);

  function closeSuggestions() {
    setShowSuggestions(false);
    setActiveIndex(-1);
  }

  function changeTrack(id: string) {
    setTrackId(id);
    setQuery('');
    setSelectedTopicId('');
    setInvalid(null);
    setSignup(null);
    closeSuggestions();
  }

  function chooseTopic(topic: Topic) {
    setQuery(topic.label);
    setSelectedTopicId(topic.id);
    setInvalid(null);
    setSignup(null);
    closeSuggestions();
    topicInput.current?.focus();
  }

  function onTopicKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (
      event.nativeEvent.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      setActiveIndex(-1);
      return;
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length) {
      event.preventDefault();
      setShowSuggestions(true);
      setActiveIndex(
        event.key === 'ArrowDown'
          ? Math.min(activeIndex + 1, matches.length - 1)
          : activeIndex < 0
            ? matches.length - 1
            : Math.max(activeIndex - 1, 0),
      );
    }
    if (event.key === 'Escape' && showSuggestions) {
      event.preventDefault();
      closeSuggestions();
    }
    if (event.key === 'Enter' && expanded) {
      event.preventDefault();
      if (activeTopic) chooseTopic(activeTopic);
    }
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) setActiveIndex(-1);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    closeSuggestions();
    if (!track || !selectedTopic) {
      setInvalid({ field: track ? 'topic' : 'track' });
      return;
    }
    setInvalid(null);
    setSignup({ track: track.label, topic: selectedTopic.label, notes });
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('forms')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Workshop signup
        </h1>
        <p>Choose a track and find a topic to submit a practice signup.</p>
        <p className="local-state-note">Use synthetic notes. Reloading clears this exercise.</p>
      </header>
      <div className="form-workspace">
        <form className="workshop-form" aria-label="Workshop signup" noValidate onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="workshop-track">Track</label>
            <select
              id="workshop-track"
              ref={trackInput}
              aria-required="true"
              value={trackId}
              aria-invalid={trackError || undefined}
              aria-describedby={trackError ? 'workshop-track-error' : undefined}
              onChange={(event) => changeTrack(event.currentTarget.value)}
            >
              <option value="">Choose a track</option>
              {tracks.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            {trackError && (
              <p id="workshop-track-error" className="field-error">
                Choose a workshop track.
              </p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="workshop-topic">Topic</label>
            <p id="workshop-topic-hint" className="field-hint">
              {track
                ? 'Type to filter, then choose a suggestion. Use the arrow keys and Enter to select.'
                : 'Choose a track to enable topics.'}
            </p>
            <div className="workshop-topic-control">
              <input
                id="workshop-topic"
                ref={topicInput}
                role="combobox"
                autoComplete="off"
                maxLength={80}
                disabled={!track}
                value={query}
                aria-autocomplete="list"
                aria-controls="workshop-topics"
                aria-expanded={expanded}
                aria-activedescendant={activeTopicId}
                aria-required={Boolean(track)}
                aria-invalid={topicError || undefined}
                aria-describedby={
                  topicError ? 'workshop-topic-error workshop-topic-hint' : 'workshop-topic-hint'
                }
                onChange={(event) => {
                  setQuery(event.currentTarget.value);
                  setSelectedTopicId('');
                  setSignup(null);
                  setShowSuggestions(true);
                  setActiveIndex(-1);
                }}
                onClick={() => setShowSuggestions(true)}
                onKeyDown={onTopicKeyDown}
                onBlur={closeSuggestions}
              />
              <ul
                id="workshop-topics"
                role="listbox"
                aria-label="Topic suggestions"
                hidden={!expanded}
                className="workshop-topics"
              >
                {expanded &&
                  matches.map((topic) => (
                    <li
                      key={topic.id}
                      id={`topic-${topic.id}`}
                      role="option"
                      aria-selected={topic === activeTopic}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => chooseTopic(topic)}
                    >
                      {topic.label}
                    </li>
                  ))}
              </ul>
            </div>
            <p role="status" className="field-hint">
              {track && !matches.length ? 'No matching topics. Try a different search.' : ''}
            </p>
            {topicError && (
              <p id="workshop-topic-error" className="field-error">
                Choose a topic from the suggestions.
              </p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="workshop-notes">Practice notes (optional)</label>
            <p id="workshop-notes-hint" className="field-hint">
              Up to 200 characters
            </p>
            <textarea
              id="workshop-notes"
              rows={3}
              maxLength={200}
              aria-describedby="workshop-notes-hint"
              value={notes}
              onChange={(event) => {
                setNotes(event.currentTarget.value);
                setSignup(null);
              }}
            />
          </div>
          <div className="form-actions">
            <button className="button button-primary" type="submit">
              Submit signup
            </button>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => {
                changeTrack('');
                setNotes('');
                trackInput.current?.focus();
              }}
            >
              Reset exercise
            </button>
          </div>
        </form>
        <section className="signup-result" aria-labelledby="workshop-result">
          <h2 id="workshop-result">Signup result</h2>
          <p role="status">{signup ? 'Practice signup submitted.' : 'No signup submitted.'}</p>
          {signup && (
            <dl className="signup-summary">
              <div>
                <dt>Track</dt>
                <dd>{signup.track}</dd>
              </div>
              <div>
                <dt>Topic</dt>
                <dd>{signup.topic}</dd>
              </div>
              <div>
                <dt>Practice notes</dt>
                <dd className="workshop-result-notes">{signup.notes || 'None'}</dd>
              </div>
            </dl>
          )}
        </section>
      </div>
    </section>
  );
}
