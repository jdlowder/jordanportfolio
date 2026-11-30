import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { resourceDetailPath } from '../../content/page-routes';
import { categories, pageSize, readQuery, selectResources, writeQuery } from './resource-model';
import type { Resource, ResourceQuery } from './resource-model';
import { CsvDownload } from './CsvDownload';
import { serializeResourceCsv } from './resource-csv';
import { useResources } from './useResources';
import { ResourcePreview } from './ResourcePreview';
import '../../styles/resources.css';

export function ResourceLibraryPage() {
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const { load, retry } = useResources();
  const [preview, setPreview] = useState<Resource | null>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const categoryInput = useRef<HTMLSelectElement>(null);
  const [notice, setNotice] = useState('');
  const result = load.status === 'ready' ? selectResources(load.resources, query) : null;
  const canonicalQuery = writeQuery({ ...query, page: result?.page ?? query.page }).toString();

  // Normalize invalid/deep-linked page options without adding a misleading history entry.
  useEffect(() => {
    if (params.toString() !== canonicalQuery) setParams(canonicalQuery, { replace: true });
  }, [canonicalQuery, params, setParams]);

  // Synchronize drafts when the applied filters change without replacing the focused control.
  useLayoutEffect(() => {
    if (searchInput.current && searchInput.current.value !== query.q)
      searchInput.current.value = query.q;
    if (categoryInput.current && categoryInput.current.value !== query.category)
      categoryInput.current.value = query.category;
  }, [query.q, query.category]);

  function update(next: ResourceQuery) {
    setNotice('');
    setParams(writeQuery(next));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = readQuery(
      new URLSearchParams({
        q: String(data.get('q') ?? ''),
        category: String(data.get('category') ?? ''),
      }),
    );
    update({ ...parsed, sort: query.sort, page: 1 });
  }

  function sortBy(column: 'title' | 'minutes') {
    update({
      ...query,
      sort: query.sort === `${column}-asc` ? `${column}-desc` : `${column}-asc`,
      page: 1,
    });
  }

  return (
    <section className="resource-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('tables')}>
        ← All playground exercises
      </Link>
      <header className="resource-header">
        <p className="eyebrow">Tables / 01 · Working exercise</p>
        <h1 id="page-heading" ref={heading} tabIndex={-1}>
          Resource library
        </h1>
        <p>Find practice resources by title or ID, narrow the category, and compare durations.</p>
        <p className="resource-note">
          All records and durations are synthetic. This exercise loads a fixed file; filtering,
          sorting, and pagination happen in your browser.
        </p>
      </header>
      <form className="resource-filters" aria-label="Resource filters" onSubmit={applyFilters}>
        <div>
          <label htmlFor="resource-search">Search title or ID</label>
          <input
            ref={searchInput}
            id="resource-search"
            name="q"
            type="search"
            maxLength={80}
            defaultValue={query.q}
          />
        </div>
        <div>
          <label htmlFor="resource-category">Category</label>
          <select
            ref={categoryInput}
            id="resource-category"
            name="category"
            defaultValue={query.category}
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </div>
        <button className="button button-primary" type="submit">
          Apply filters
        </button>
        <button
          className="button"
          type="button"
          onClick={() => {
            setPreview(null);
            setParams(new URLSearchParams());
            // Reset unapplied edits too, including when the URL already has default values.
            if (searchInput.current) searchInput.current.value = '';
            if (categoryInput.current) categoryInput.current.value = '';
            setNotice('Library reset to all resources in ID order.');
            searchInput.current?.focus();
          }}
        >
          Reset library
        </button>
      </form>
      <p className="resource-note" role="status">
        {notice}
      </p>
      <p
        role="status"
        className={result ? 'resource-summary' : load.status === 'failed' ? 'sr-only' : undefined}
      >
        {result
          ? `${result.count} resources · ${result.minutes} minutes total across all matches`
          : load.status === 'loading'
            ? 'Loading resources…'
            : ''}
      </p>
      {load.status === 'failed' && (
        <div className="resource-error">
          <p role="alert">Resources could not be loaded. Your filters are kept. Try again.</p>
          <button
            className="button button-primary"
            type="button"
            onClick={() => {
              heading.current?.focus();
              retry();
            }}
          >
            Retry loading
          </button>
        </div>
      )}
      {result && (
        <>
          <div className="csv-export">
            <CsvDownload
              text={serializeResourceCsv(result.matching)}
              filename="practice-resources.csv"
              label="Export matching resources"
            />
            <p className="resource-note">
              CSV includes all applied matches in this sort order, across every page. Formula-like
              titles receive an apostrophe prefix.
            </p>
            <Link className="text-link" to="/lab/files/resource-csv">
              Preview a CSV file →
            </Link>
          </div>
          <div
            className="resource-table-scroll"
            role="region"
            aria-label="Resource results"
            tabIndex={0}
          >
            <table>
              <caption>Synthetic practice resources · {pageSize} per page</caption>
              <thead>
                <tr>
                  <th scope="col" aria-sort={query.sort === 'id-asc' ? 'ascending' : 'none'}>
                    ID
                  </th>
                  <th
                    scope="col"
                    aria-sort={
                      query.sort === 'title-asc'
                        ? 'ascending'
                        : query.sort === 'title-desc'
                          ? 'descending'
                          : 'none'
                    }
                  >
                    <button type="button" onClick={() => sortBy('title')}>
                      Title{' '}
                      {query.sort === 'title-asc' ? '↑' : query.sort === 'title-desc' ? '↓' : '↕'}
                    </button>
                  </th>
                  <th scope="col">Category</th>
                  <th
                    scope="col"
                    aria-sort={
                      query.sort === 'minutes-asc'
                        ? 'ascending'
                        : query.sort === 'minutes-desc'
                          ? 'descending'
                          : 'none'
                    }
                  >
                    <button type="button" onClick={() => sortBy('minutes')}>
                      Duration (minutes){' '}
                      {query.sort === 'minutes-asc'
                        ? '↑'
                        : query.sort === 'minutes-desc'
                          ? '↓'
                          : '↕'}
                    </button>
                  </th>
                  <th scope="col">Preview</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.id}</th>
                    <td>
                      <Link
                        className="text-link"
                        to={resourceDetailPath(row.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${row.title} (opens in new tab)`}
                      >
                        {row.title}
                      </Link>
                    </td>
                    <td>{row.category}</td>
                    <td>{row.minutes}</td>
                    <td>
                      <button
                        className="button"
                        type="button"
                        aria-label={`Preview ${row.title}`}
                        onClick={(event) => {
                          previewTrigger.current = event.currentTarget;
                          setPreview(row);
                        }}
                      >
                        Preview
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.count === 0 ? (
            <p className="resource-empty">
              No resources match these filters. Change the search or reset the library.
            </p>
          ) : (
            <nav className="resource-pagination" aria-label="Resource pagination">
              <button
                className="button"
                type="button"
                disabled={result.page === 1}
                onClick={() => update({ ...query, page: result.page - 1 })}
              >
                Previous page
              </button>
              <span>
                Page {result.page} of {result.pages}
              </span>
              <button
                className="button"
                type="button"
                disabled={result.page === result.pages}
                onClick={() => update({ ...query, page: result.page + 1 })}
              >
                Next page
              </button>
            </nav>
          )}
        </>
      )}
      {preview && (
        <ResourcePreview
          resource={preview}
          onClose={() => {
            setPreview(null);
            if (previewTrigger.current?.isConnected) previewTrigger.current.focus();
            else searchInput.current?.focus();
          }}
        />
      )}
      <details className="resource-testing-notes">
        <summary>Testing notes & data contract</summary>
        <p>
          Resource titles open independent detail tabs. Preview opens one owned frame below the
          table. Each view has its own temporary reviewed flag. Close returns focus to the row or
          search; Reset library closes the frame without changing any opened tab.
        </p>
        <p>
          The version 1 fixture has 12 synthetic resources, IDs R-001 through R-012, totaling 450
          minutes. Search matches title or ID, ignores case, and trims surrounding spaces. Apply
          combines search and category and returns to page one. Sorting also returns to page one;
          tied values always use ascending IDs.
        </p>
        <p>
          The URL stores applied filters, sort, and page. Reload and browser history restore those
          choices; unapplied edits are not saved. Invalid options use defaults; an out-of-range page
          becomes the last page. Reset clears filters and restores ID order, without changing
          appearance or other tabs.
        </p>
        <p>
          Data is fetched from a static JSON file, not a database API. The normal journey uses that
          real request. Test-only interception can hold or fail it to exercise loading and retry.
          Retry preserves applied filters. Leaving this route cancels its pending request. No
          failure controls are shared with other visitors.
        </p>
      </details>
    </section>
  );
}
