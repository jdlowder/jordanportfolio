import { useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import { CsvDownload } from './CsvDownload';
import { csvByteLimit, parseResourceCsv, serializeResourceCsv } from './resource-csv';
import type { Resource } from './resource-model';
import '../../styles/resources.css';

type Preview =
  | { status: 'initial' }
  | { status: 'reading'; name: string }
  | { status: 'rejected'; name?: string; error: string }
  | { status: 'ready'; name: string; rows: Resource[] };

const sample = serializeResourceCsv([
  { id: 'R-101', title: 'Keyboard, focus and forms', category: 'Accessibility', minutes: 25 },
  { id: 'R-102', title: 'API "error" checks', category: 'API', minutes: 40 },
]);

export function ResourceCsvPage() {
  const [preview, setPreview] = useState<Preview>({ status: 'initial' });
  const [notice, setNotice] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const reader = useRef<FileReader | null>(null);
  const totalMinutes =
    preview.status === 'ready' ? preview.rows.reduce((total, row) => total + row.minutes, 0) : 0;

  useEffect(
    () => () => {
      const active = reader.current;
      reader.current = null;
      active?.abort();
    },
    [],
  );

  function cancelRead() {
    const active = reader.current;
    reader.current = null;
    active?.abort();
  }

  function choose(file: File | undefined) {
    cancelRead();
    setNotice('');
    if (!file) {
      setPreview({ status: 'initial' });
      return;
    }
    const reject = (error: string) => setPreview({ status: 'rejected', name: file.name, error });
    if (!/\.csv$/i.test(file.name)) return reject('Choose a file with a .csv extension.');
    if (file.size > csvByteLimit)
      return reject('File is too large. Maximum size is 50 KiB (51,200 bytes).');
    setPreview({ status: 'reading', name: file.name });
    const active = new FileReader();
    reader.current = active;
    active.onload = () => {
      if (reader.current !== active) return;
      reader.current = null;
      if (!(active.result instanceof ArrayBuffer))
        return reject('File could not be read. Choose it again.');
      let text: string;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(active.result);
      } catch {
        return reject('File must contain valid UTF-8 text.');
      }
      try {
        setPreview({ status: 'ready', name: file.name, rows: parseResourceCsv(text) });
      } catch (error: unknown) {
        reject(error instanceof Error ? error.message : 'CSV could not be validated.');
      }
    };
    active.onerror = () => {
      if (reader.current !== active) return;
      reader.current = null;
      reject('File could not be read. Choose it again.');
    };
    active.readAsArrayBuffer(file);
  }

  function dropFile(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!event.dataTransfer.types.includes('Files')) return;

    const files = event.dataTransfer.files;
    if (files.length !== 1) {
      cancelRead();
      if (fileInput.current) fileInput.current.value = '';
      setNotice('');
      setPreview({ status: 'rejected', error: 'Drop exactly one CSV file.' });
      return;
    }

    if (fileInput.current) fileInput.current.files = files;
    choose(files[0]);
  }

  return (
    <section className="resource-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('files')}>
        ← All playground exercises
      </Link>
      <header className="resource-header">
        <p className="eyebrow">Files / 01 · Working exercise</p>
        <h1 id="page-heading" tabIndex={-1}>
          Resource CSV
        </h1>
        <p>Choose a practice file, inspect its records, and download a validated copy.</p>
        <p className="resource-note">
          Use synthetic data only. Files stay in this tab: nothing is uploaded or saved to the
          resource library.
        </p>
      </header>
      <div className="csv-start">
        <div>
          <h2>Start with a sample</h2>
          <p>
            Download two synthetic records, or{' '}
            <Link className="text-link" to="/lab/tables/resource-library">
              export filtered library resources
            </Link>
            . Edit the CSV to explore valid and invalid input.
          </p>
        </div>
        <CsvDownload text={sample} filename="resource-sample.csv" label="Download sample CSV" />
      </div>
      <div
        className="csv-picker"
        role="group"
        aria-labelledby="csv-drop-hint"
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = event.dataTransfer.types.includes('Files')
            ? 'copy'
            : 'none';
        }}
        onDrop={dropFile}
      >
        <p id="csv-drop-hint">Drop one CSV here</p>
        <label htmlFor="resource-file">Choose resource CSV</label>
        <p id="csv-rules" className="resource-note">
          UTF-8 .csv · up to 50 KiB · up to 100 records. Required columns:
          id,title,category,minutes. The whole file must be valid before a preview appears.
        </p>
        <input
          ref={fileInput}
          id="resource-file"
          type="file"
          accept=".csv,text/csv"
          aria-describedby={preview.status === 'rejected' ? 'csv-rules csv-error' : 'csv-rules'}
          aria-invalid={preview.status === 'rejected'}
          onChange={(event) => choose(event.currentTarget.files?.[0])}
        />
        <button
          className="button"
          type="button"
          onClick={() => {
            cancelRead();
            if (fileInput.current) fileInput.current.value = '';
            setPreview({ status: 'initial' });
            setNotice('File selection and preview cleared.');
            fileInput.current?.focus();
          }}
        >
          Reset file
        </button>
      </div>
      <section aria-labelledby={preview.status === 'ready' ? 'preview-heading' : undefined}>
        {preview.status === 'ready' && (
          <>
            <h2 id="preview-heading">Validated preview</h2>
            <p className="csv-filename">{preview.name}</p>
          </>
        )}
        <p
          role="status"
          className={
            preview.status === 'ready'
              ? 'resource-summary'
              : preview.status === 'reading'
                ? 'csv-filename'
                : 'resource-note'
          }
        >
          {preview.status === 'ready' ? (
            <>
              {preview.rows.length} {preview.rows.length === 1 ? 'record' : 'records'} ·{' '}
              {totalMinutes} {totalMinutes === 1 ? 'minute' : 'minutes'} total · Preview only
            </>
          ) : preview.status === 'reading' ? (
            `Reading ${preview.name}…`
          ) : (
            notice
          )}
        </p>
        {preview.status === 'ready' && (
          <>
            {preview.rows.length === 0 ? (
              <p className="resource-empty">The file contains a header and no resource records.</p>
            ) : (
              <div
                className="resource-table-scroll csv-preview"
                role="region"
                aria-label="CSV preview results"
                tabIndex={0}
              >
                <table>
                  <caption>Synthetic imported resources · file order</caption>
                  <thead>
                    <tr>
                      <th scope="col">ID</th>
                      <th scope="col">Title</th>
                      <th scope="col">Category</th>
                      <th scope="col">Duration (minutes)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.id}</th>
                        <td className="csv-title">{row.title}</td>
                        <td>{row.category}</td>
                        <td>{row.minutes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="csv-export">
              <CsvDownload
                text={serializeResourceCsv(preview.rows)}
                filename="preview-resources.csv"
                label="Download preview CSV"
              />
              <p className="resource-note">
                Exports quote every cell and prefix formula-like titles with an apostrophe. That
                prefix remains part of the exported text.
              </p>
            </div>
          </>
        )}
      </section>
      {preview.status === 'initial' && (
        <p className="resource-empty">No file preview yet. Choose or drop a CSV to begin.</p>
      )}
      {preview.status === 'rejected' && (
        <div className="resource-error">
          <p id="csv-error" role="alert" className="csv-filename">
            {preview.name && `${preview.name}: `}
            {preview.error} No records were imported. Choose a corrected file.
          </p>
        </div>
      )}
      <details className="resource-testing-notes">
        <summary>Testing notes & file contract</summary>
        <p>
          IDs use R- followed by three digits and must be unique. Titles contain 1–100 characters,
          plus an optional export protection apostrophe. Categories are API, Accessibility or
          Browser. Minutes are whole numbers from 1–240 with no leading zero or spaces.
        </p>
        <p>
          CSV accepts quoted commas, doubled quotes, embedded newlines, LF/CRLF record separators
          and an optional UTF-8 BOM. Blank records, malformed quotes and invalid fields reject the
          entire file. Header-only files are valid empty previews.
        </p>
        <p>
          Choosing or dropping a new file replaces the prior preview, even when validation fails.
          Reset clears this tab’s selection, results and pending read, preserving appearance and
          other tabs. Reload or leaving the route discards the preview. Downloads already saved are
          unaffected.
        </p>
        <p>
          Download assertions should inspect real file contents. Formula precautions apply to this
          export only; spreadsheet software can change data when editing or re-saving it. No
          spreadsheet execution or server upload is demonstrated.
        </p>
      </details>
    </section>
  );
}
