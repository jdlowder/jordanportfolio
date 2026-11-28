import { useEffect, useRef } from 'react';

export function CsvDownload({
  text,
  filename,
  label,
}: {
  text: string;
  filename: string;
  label: string;
}) {
  const anchor = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const link = anchor.current;
    if (!link) return;
    const next = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    // The effect owns this external resource and its native download target together.
    link.href = next;
    return () => {
      link.removeAttribute('href');
      URL.revokeObjectURL(next);
    };
  }, [text]);
  return (
    <a className="button button-primary" ref={anchor} download={filename}>
      {label}
    </a>
  );
}
