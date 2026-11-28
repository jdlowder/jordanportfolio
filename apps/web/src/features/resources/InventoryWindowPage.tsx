import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import '../../styles/forms.css';
import '../../styles/resources.css';

const recordCount = 240;
const pageSize = 6;
const rowSize = 'var(--inventory-row-height)';
const kitTypes = ['Audio kit', 'Display kit', 'Network kit'];
const items = Array.from({ length: recordCount }, (_, index) => ({
  id: `KIT-${String(index + 1).padStart(3, '0')}`,
  name: kitTypes[index % kitTypes.length],
}));
const lastPage = Math.ceil(recordCount / pageSize) - 1;

export function InventoryWindowPage() {
  const [paged, setPaged] = useState(false);
  const [page, setPage] = useState(0);
  const [offset, setOffset] = useState(0);
  const [rowHeight, setRowHeight] = useState(56);
  const [target, setTarget] = useState('');
  const [error, setError] = useState<{ message: string } | null>(null);
  const [status, setStatus] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const measurement = useRef<HTMLUListElement>(null);
  const targetInput = useRef<HTMLInputElement>(null);
  const boundedOffset = Math.max(0, Math.min(offset, (recordCount - pageSize) * rowHeight));
  const fractionalRow = boundedOffset / rowHeight;
  const nearestRow = Math.round(fractionalRow);
  // Scroll offsets can be quantized to device pixels. Treat subpixel slivers
  // as an aligned row boundary. Overscan still keeps those slivers rendered.
  const rowOffset =
    Math.abs(nearestRow - fractionalRow) * rowHeight < 1 ? nearestRow : fractionalRow;
  const visibleStart = paged
    ? page * pageSize
    : Math.min(recordCount - pageSize, Math.floor(rowOffset));
  const visibleEnd = paged
    ? visibleStart + pageSize
    : Math.min(recordCount, Math.ceil(rowOffset + pageSize));
  const mountedStart = paged ? visibleStart : Math.max(0, visibleStart - 1);
  const mountedEnd = paged ? visibleEnd : Math.min(recordCount, visibleEnd + 1);

  const updateWindow = useCallback((requestedRow?: number) => {
    const element = viewport.current;
    const samples = measurement.current;
    if (!element || !samples) return;

    const previousHeight = element.getBoundingClientRect().height / pageSize;
    const nextHeight = Math.ceil(
      Math.max(...Array.from(samples.children, (row) => row.getBoundingClientRect().height)),
    );
    if (previousHeight <= 0 || nextHeight <= 0) return;

    const currentRow = element.scrollTop / previousHeight;
    // Keep the previous layout in pixels until we can adjust its native scroll offset.
    element.style.setProperty('--inventory-row-height', `${nextHeight}px`);
    if (requestedRow !== undefined || nextHeight !== previousHeight) {
      element.scrollTop = Math.ceil((requestedRow ?? currentRow) * nextHeight);
    }
    setRowHeight(nextHeight);
    setOffset(element.scrollTop);
  }, []);

  useLayoutEffect(() => {
    const samples = measurement.current;
    if (!samples) return;
    updateWindow();
    const observer = new ResizeObserver(() => updateWindow());
    for (const row of samples.children) observer.observe(row, { box: 'border-box' });
    return () => observer.disconnect();
  }, [paged, updateWindow]);

  useLayoutEffect(() => {
    if (error) targetInput.current?.focus();
  }, [error]);

  function jump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const number = Number(target.trim());
    if (!/^\d{1,3}$/.test(target.trim()) || number < 1 || number > recordCount) {
      setError({ message: 'Enter an item number from 1 to 240.' });
      setStatus('');
      return;
    }
    setError(null);
    if (paged) setPage(Math.floor((number - 1) / pageSize));
    else updateWindow(number - 1);
    setStatus(`Moved to item ${number}.`);
  }

  function changeView(nextPaged: boolean) {
    setPaged(nextPaged);
    setPage(0);
    setOffset(0);
    setError(null);
    setStatus(
      nextPaged ? 'Paged view, starting at item 1.' : 'Scrolling view, starting at item 1.',
    );
  }

  function goToPage(next: number) {
    if (next < 0 || next > lastPage) return;
    setPage(next);
    setStatus(`Showing items ${next * pageSize + 1}–${(next + 1) * pageSize} of ${recordCount}.`);
  }

  return (
    <section className="resource-exercise" aria-labelledby="page-heading">
      <Link to={catalogAreaReturnPath('tables')} className="text-link">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="resource-header">
        <h1 id="page-heading" tabIndex={-1}>
          Inventory window
        </h1>
        <p>
          Browse 240 synthetic equipment kits. Scroll or jump to an item, or switch to the paged
          view.
        </p>
      </header>
      <form className="resource-filters" aria-label="Jump to an inventory item" onSubmit={jump}>
        <div>
          <label htmlFor="inventory-target">Item number</label>
          <input
            ref={targetInput}
            id="inventory-target"
            inputMode="numeric"
            type="text"
            value={target}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'inventory-error' : undefined}
            onChange={({ currentTarget }) => {
              setTarget(currentTarget.value);
              setError(null);
            }}
          />
          {error && (
            <p id="inventory-error" role="alert" className="field-error">
              {error.message}
            </p>
          )}
        </div>
        <button type="submit" className="button button-primary">
          Jump to item
        </button>
        <button
          type="button"
          className="button button-secondary"
          aria-pressed={paged}
          onClick={() => changeView(!paged)}
        >
          Paged view
        </button>
      </form>
      <p className="resource-summary">
        Showing items {visibleStart + 1}–{visibleEnd} of {recordCount}.
      </p>
      <p role="status" className="sr-only">
        {status}
      </p>
      <div
        key={paged ? 'paged' : 'scrolling'}
        ref={paged ? undefined : viewport}
        role="region"
        aria-label="Inventory records"
        tabIndex={paged ? undefined : 0}
        className={paged ? 'inventory-records' : 'inventory-records inventory-scroll'}
        style={paged ? undefined : { blockSize: `calc(${pageSize} * ${rowSize})` }}
        onScroll={(event) => {
          if (!paged) setOffset(event.currentTarget.scrollTop);
        }}
      >
        {!paged && (
          <ul className="inventory-measurement" ref={measurement} aria-hidden="true">
            {/* All record IDs use three tabular digits. Each label needs one sample. */}
            {kitTypes.map((name) => (
              <li key={name}>
                <strong>KIT-000</strong> <span>{name}</span>
              </li>
            ))}
          </ul>
        )}
        <ol
          role="list"
          aria-label="Equipment kits"
          start={mountedStart + 1}
          style={
            paged
              ? undefined
              : {
                  paddingBlockStart: `calc(${mountedStart} * ${rowSize})`,
                  paddingBlockEnd: `calc(${recordCount - mountedEnd} * ${rowSize})`,
                }
          }
        >
          {items.slice(mountedStart, mountedEnd).map(({ id, name }, index) => (
            <li key={id} aria-posinset={mountedStart + index + 1} aria-setsize={recordCount}>
              <strong>{id}</strong> <span>{name}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="resource-pagination inventory-pagination">
        {paged && (
          <>
            <button
              type="button"
              className="button button-secondary"
              aria-disabled={page === 0}
              onClick={() => goToPage(page - 1)}
            >
              Previous page
            </button>
            <button
              type="button"
              className="button button-secondary"
              aria-disabled={page === lastPage}
              onClick={() => goToPage(page + 1)}
            >
              Next page
            </button>
          </>
        )}
        <button
          type="button"
          className="button button-secondary"
          onClick={() => {
            updateWindow(0);
            changeView(false);
            setTarget('');
            setStatus('Exercise reset to item 1.');
          }}
        >
          Reset exercise
        </button>
      </div>
    </section>
  );
}
