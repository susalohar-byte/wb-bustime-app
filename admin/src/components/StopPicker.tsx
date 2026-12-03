import { useEffect, useRef, useState } from 'react';
import { api, qs } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { useDebounced } from '../lib/util';
import type { Stop } from '../lib/types';
import { StopFormModal } from './StopForm';
import { Spinner } from './States';

interface Props {
  onPick: (stop: Stop) => void;
  excludeIds?: string[];
  placeholder?: string;
}

/** Search-as-you-type stop picker with inline "create new stop". */
export function StopPicker({ onPick, excludeIds = [], placeholder = 'Search stops to add…' }: Props) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Stop[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [active, setActive] = useState(0);
  const debounced = useDebounced(q, 250);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const term = debounced.trim();
    setLoading(true);
    setError(null);
    // Server searches name / Bengali name / district and sorts by name; show popular stops first.
    api
      .get<{ rows: Stop[]; total: number }>(`/api/admin/stops${qs({ q: term, page: 1, limit: term ? 200 : 500 })}`)
      .then((res) => {
        if (cancelled) return;
        setLoading(false);
        const sorted = [...res.rows].sort((a, b) => Number(b.is_popular) - Number(a.is_popular) || a.name.localeCompare(b.name));
        setResults(sorted.slice(0, 25));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoading(false);
        setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const visible = results.filter((s) => !excludeIds.includes(s.id));

  const pick = (s: Stop) => {
    onPick(s);
    setQ('');
    setOpen(false);
    setActive(0);
  };

  return (
    <div className="picker" ref={wrapRef}>
      <input
        value={q}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, visible.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const s = visible[active];
            if (s) pick(s);
          } else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {open && (
        <div className="picker-menu">
          {loading && (
            <div className="picker-item muted">
              <Spinner small /> Searching…
            </div>
          )}
          {error && <div className="picker-item text-error">{error}</div>}
          {!loading && !error && visible.length === 0 && <div className="picker-item muted">No matching stops.</div>}
          {visible.map((s, i) => (
            <button
              type="button"
              key={s.id}
              className={`picker-item ${i === active ? 'active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(s)}
            >
              <span>
                <strong>{s.name}</strong>
                {s.name_bn && <span className="muted"> · {s.name_bn}</span>}
              </span>
              <span className="muted small">{[s.district, s.pincode].filter(Boolean).join(' • ')}</span>
            </button>
          ))}
          <button
            type="button"
            className="picker-item picker-create"
            onClick={() => {
              setCreating(true);
              setOpen(false);
            }}
          >
            + Create new stop{q.trim() ? ` “${q.trim()}”` : ''}
          </button>
        </div>
      )}
      {creating && (
        <StopFormModal
          initialName={q.trim()}
          onClose={() => setCreating(false)}
          onSaved={(s) => {
            setCreating(false);
            pick(s);
          }}
        />
      )}
    </div>
  );
}
