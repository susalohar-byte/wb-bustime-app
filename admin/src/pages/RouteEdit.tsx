import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import { formatDuration } from '../lib/time';
import { nn, numOrNull } from '../lib/util';
import type { Route, Stop } from '../lib/types';
import { ErrorBox, Empty, Loading, PageHeader, Spinner } from '../components/States';
import { StopPicker } from '../components/StopPicker';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

interface EditorRow {
  key: string;
  stop: Stop;
  offset: string;
  km: string;
}

let keySeq = 0;
const newKey = () => `r${++keySeq}`;

export function RouteEdit() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const [route, setRoute] = useState<Route | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);

  // details form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [description, setDescription] = useState('');
  const [featured, setFeatured] = useState(false);
  const [active, setActive] = useState(true);
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // stops editor
  const [rows, setRows] = useState<EditorRow[]>([]);
  const [dirty, setDirty] = useState(false);
  const [savingStops, setSavingStops] = useState(false);
  const [stopsError, setStopsError] = useState<string | null>(null);
  const [tripCount, setTripCount] = useState(0);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    const [r, rs, tc] = await Promise.all([
      supabase.from('routes').select('*').eq('id', id).single(),
      supabase.from('route_stops').select('seq, offset_min, distance_km, stop:stops(*)').eq('route_id', id).order('seq'),
      supabase.from('trips').select('*', { count: 'exact', head: true }).eq('route_id', id),
    ]);
    setLoading(false);
    if (r.error) return setLoadError(errorMessage(r.error));
    if (rs.error) return setLoadError(errorMessage(rs.error));
    const rt = r.data as Route;
    setRoute(rt);
    setCode(rt.code ?? '');
    setName(rt.name);
    setNameBn(rt.name_bn ?? '');
    setDescription(rt.description ?? '');
    setFeatured(rt.is_featured);
    setActive(rt.is_active);
    const list = (rs.data ?? []) as unknown as { offset_min: number; distance_km: number | null; stop: Stop }[];
    setRows(
      list.map((x) => ({
        key: newKey(),
        stop: x.stop,
        offset: String(x.offset_min),
        km: x.distance_km === null ? '' : String(x.distance_km),
      })),
    );
    setTripCount(tc.count ?? 0);
    setDirty(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setDetailsError(null);
    if (!name.trim()) return setDetailsError('Route name is required.');
    const payload = {
      code: nn(code),
      name: name.trim(),
      name_bn: nn(nameBn),
      description: nn(description),
      is_featured: featured,
      is_active: active,
    };
    setSavingDetails(true);
    const res = isNew
      ? await supabase.from('routes').insert(payload).select().single()
      : await supabase.from('routes').update(payload).eq('id', id).select().single();
    setSavingDetails(false);
    if (res.error) return setDetailsError(errorMessage(res.error));
    toast.success(isNew ? 'Route created — now add its stops' : 'Route saved');
    if (isNew) navigate(`/routes/${(res.data as Route).id}`, { replace: true });
    else setRoute(res.data as Route);
  };

  const deleteRoute = async () => {
    if (!route) return;
    const ok = await confirm({
      title: 'Delete route?',
      message: (
        <>
          Delete <strong>{route.name}</strong>? This also permanently deletes its <strong>{tripCount}</strong> trip(s) and all their
          timings. Consider marking it inactive instead.
        </>
      ),
    });
    if (!ok) return;
    const { error } = await supabase.from('routes').delete().eq('id', route.id);
    if (error) return toast.error(errorMessage(error));
    toast.success('Route deleted');
    navigate('/routes');
  };

  // ---------- stop editor ops ----------
  const update = (next: EditorRow[]) => {
    setRows(next);
    setDirty(true);
  };
  const addStop = (s: Stop) => {
    if (rows.some((r) => r.stop.id === s.id)) {
      toast.error(`${s.name} is already on this route.`);
      return;
    }
    const last = rows[rows.length - 1];
    const lastOffset = last ? numOrNull(last.offset) ?? 0 : 0;
    update([...rows, { key: newKey(), stop: s, offset: rows.length === 0 ? '0' : String(lastOffset), km: rows.length === 0 ? '0' : '' }]);
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    const a = next[i]!;
    next[i] = next[j]!;
    next[j] = a;
    update(next);
  };
  const removeAt = (i: number) => update(rows.filter((_, k) => k !== i));
  const setField = (i: number, field: 'offset' | 'km', v: string) => update(rows.map((r, k) => (k === i ? { ...r, [field]: v } : r)));
  const reverseAll = () => {
    if (rows.length < 2) return;
    const offs = rows.map((r) => numOrNull(r.offset) ?? 0);
    const kms = rows.map((r) => numOrNull(r.km));
    const total = Math.max(...offs);
    const totalKm = kms.every((k) => k !== null) ? Math.max(...(kms as number[])) : null;
    update(
      rows
        .map((r, i) => ({
          ...r,
          offset: String(total - offs[i]!),
          km: totalKm !== null ? String(+(totalKm - (kms[i] as number)).toFixed(2)) : '',
        }))
        .reverse(),
    );
  };

  const validateStops = (): string | null => {
    if (rows.length === 1) return 'A route needs at least 2 stops (or none).';
    let prev = -1;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]!;
      const off = Number(r.offset);
      if (r.offset.trim() === '' || !Number.isInteger(off) || off < 0) return `Row ${i + 1} (${r.stop.name}): offset must be a whole number of minutes ≥ 0.`;
      if (off < prev) return `Row ${i + 1} (${r.stop.name}): offset (${off}) is smaller than the previous stop (${prev}). Offsets must not decrease.`;
      prev = off;
      if (r.km.trim() !== '') {
        const km = Number(r.km);
        if (!Number.isFinite(km) || km < 0 || km >= 100000) return `Row ${i + 1} (${r.stop.name}): distance must be a number ≥ 0.`;
      }
    }
    if (rows.length > 0 && Number(rows[0]!.offset) !== 0) return 'The first stop should have offset 0.';
    return null;
  };

  const saveStops = async () => {
    if (!id) return;
    setStopsError(null);
    const v = validateStops();
    if (v) return setStopsError(v);
    setSavingStops(true);
    // Single atomic RPC: delete + insert happen in one transaction, so a failure never loses the old list.
    const { error } = await supabase.rpc('replace_route_stops', {
      p_route: id,
      p_rows: rows.map((r) => ({ stop_id: r.stop.id, offset_min: Number(r.offset), distance_km: numOrNull(r.km) })),
    });
    if (error) {
      setSavingStops(false);
      return setStopsError(errorMessage(error));
    }
    setSavingStops(false);
    setDirty(false);
    toast.success(`Saved ${rows.length} stop(s)`);
  };

  if (loading) return <Loading />;
  if (loadError) return <ErrorBox message={loadError} onRetry={() => void load()} />;

  const total = rows.length ? Math.max(...rows.map((r) => numOrNull(r.offset) ?? 0)) : 0;

  return (
    <>
      <PageHeader
        title={isNew ? 'New route' : route?.name ?? 'Route'}
        subtitle={
          <Link to="/routes" className="muted">
            ← All routes
          </Link>
        }
        actions={
          !isNew && (
            <>
              <Link to={`/trips?route=${id}`} className="btn">
                Trips ({tripCount})
              </Link>
              <button className="btn btn-danger-ghost" onClick={() => void deleteRoute()}>
                Delete route
              </button>
            </>
          )
        }
      />

      <div className="card">
        <h2 className="card-title">Route details</h2>
        <form onSubmit={saveDetails} className="form-grid">
          {detailsError && <div className="alert alert-error span-2">{detailsError}</div>}
          <label className="field">
            <span>Name *</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Bankura – Medinipur" required />
          </label>
          <label className="field">
            <span>Code</span>
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="BNK-MDN" />
          </label>
          <label className="field">
            <span>Name (Bengali)</span>
            <input value={nameBn} onChange={(e) => setNameBn(e.target.value)} lang="bn" placeholder="বাঁকুড়া – মেদিনীপুর" />
          </label>
          <label className="field">
            <span>Description</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Via Taldangra, Sarenga…" />
          </label>
          <div className="row gap span-2">
            <label className="check">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span>Active (visible in the app)</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
              <span>Featured on home screen</span>
            </label>
            <span className="spacer" />
            <button className="btn btn-primary" disabled={savingDetails}>
              {savingDetails && <Spinner small />} {isNew ? 'Create route' : 'Save details'}
            </button>
          </div>
        </form>
      </div>

      {!isNew && (
        <div className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Stops on this route (Up direction)</h2>
              <p className="muted small">
                Offset = typical minutes from the first stop. Used by “Auto-generate times” for trips. The Down direction is the
                reverse order. Changing this list does not alter existing trips' timings.
              </p>
            </div>
            <div className="row gap">
              <button className="btn btn-sm" onClick={reverseAll} disabled={rows.length < 2} title="Reverse the order and recompute offsets">
                ⇅ Reverse
              </button>
            </div>
          </div>
          {stopsError && <div className="alert alert-error">{stopsError}</div>}
          {rows.length === 0 ? (
            <Empty title="No stops yet">Search below to add the first stop (the origin).</Empty>
          ) : (
            <div className="table-wrap">
              <table className="table compact">
                <thead>
                  <tr>
                    <th style={{ width: 48 }}>#</th>
                    <th>Stop</th>
                    <th style={{ width: 150 }}>Offset (min)</th>
                    <th style={{ width: 130 }}>Distance (km)</th>
                    <th className="right" style={{ width: 150 }}>
                      Order
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const off = numOrNull(r.offset);
                    return (
                      <tr key={r.key}>
                        <td className="muted">{i + 1}</td>
                        <td>
                          <strong>{r.stop.name}</strong>
                          <span className="muted small"> {r.stop.district ? `· ${r.stop.district}` : ''}</span>
                        </td>
                        <td>
                          <div className="input-suffix">
                            <input
                              className="num"
                              value={r.offset}
                              inputMode="numeric"
                              onChange={(e) => setField(i, 'offset', e.target.value)}
                            />
                            <span className="muted small">{off !== null && off > 0 ? formatDuration(off) : ''}</span>
                          </div>
                        </td>
                        <td>
                          <input className="num" value={r.km} inputMode="decimal" onChange={(e) => setField(i, 'km', e.target.value)} />
                        </td>
                        <td className="right nowrap">
                          <button className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} title="Move up">
                            ↑
                          </button>
                          <button className="icon-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} title="Move down">
                            ↓
                          </button>
                          <button className="icon-btn danger" onClick={() => removeAt(i)} title="Remove">
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="editor-footer">
            <div className="picker-wrap">
              <StopPicker onPick={addStop} excludeIds={rows.map((r) => r.stop.id)} />
            </div>
            <span className="muted small">
              {rows.length} stops · total {formatDuration(total)}
            </span>
            <button className="btn btn-primary" onClick={() => void saveStops()} disabled={savingStops || !dirty}>
              {savingStops && <Spinner small />} {dirty ? 'Save stops' : 'Saved'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
