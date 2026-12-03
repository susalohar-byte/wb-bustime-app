import { useEffect, useState, type FormEvent } from 'react';
import { api, qs } from '../lib/api';
import { WB_DISTRICTS } from '../lib/districts';
import { errorMessage, isConflict } from '../lib/errors';
import { nn, numOrNull, useDebounced } from '../lib/util';
import type { Stop } from '../lib/types';
import { Modal } from './Modal';
import { Spinner } from './States';
import { useToast } from './Toast';

interface Props {
  stop?: Stop | null;
  initialName?: string;
  onClose: () => void;
  onSaved: (stop: Stop) => void;
}

/** Create / edit a stop in a modal. */
export function StopFormModal({ stop, initialName, onClose, onSaved }: Props) {
  const toast = useToast();
  const [name, setName] = useState(stop?.name ?? initialName ?? '');
  const [nameBn, setNameBn] = useState(stop?.name_bn ?? '');
  const [district, setDistrict] = useState(stop?.district ?? '');
  const [pincode, setPincode] = useState(stop?.pincode ?? '');
  // other stops that already use this name (so the admin tells them apart with district / PIN code)
  const [twins, setTwins] = useState<Stop[]>([]);
  const debouncedName = useDebounced(name, 350);
  useEffect(() => {
    const term = debouncedName.trim().toLowerCase();
    if (term.length < 2) return setTwins([]);
    let cancelled = false;
    api
      .get<{ rows: Stop[] }>(`/api/admin/stops${qs({ q: term, page: 1, limit: 200 })}`)
      .then((res) => {
        if (!cancelled) setTwins(res.rows.filter((s) => s.name.trim().toLowerCase() === term && s.id !== stop?.id));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [debouncedName, stop?.id]);
  const [lat, setLat] = useState(stop?.lat?.toString() ?? '');
  const [lng, setLng] = useState(stop?.lng?.toString() ?? '');
  const [popular, setPopular] = useState(stop?.is_popular ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Name is required.');
    const pin = pincode.trim();
    if (pin && !/^\d{6}$/.test(pin)) return setError('PIN code must be 6 digits, e.g. 722101.');
    if (twins.length > 0 && !district.trim() && !pin)
      return setError(`Another stop is already called "${name.trim()}". Add the district or the PIN code so people can tell them apart.`);
    const latN = numOrNull(lat);
    const lngN = numOrNull(lng);
    if (lat.trim() && (latN === null || latN < -90 || latN > 90)) return setError('Latitude must be between -90 and 90.');
    if (lng.trim() && (lngN === null || lngN < -180 || lngN > 180)) return setError('Longitude must be between -180 and 180.');
    const payload = {
      name: name.trim(),
      name_bn: nn(nameBn),
      district: nn(district),
      pincode: pin || null,
      lat: latN,
      lng: lngN,
      is_popular: popular,
    };
    setSaving(true);
    let saved: Stop;
    try {
      saved = stop
        ? await api.patch<Stop>(`/api/admin/stops/${stop.id}`, payload)
        : await api.post<Stop>('/api/admin/stops', payload);
    } catch (err) {
      setSaving(false);
      setError(
        isConflict(err)
          ? `A stop named "${payload.name}" already exists in ${payload.district ?? 'this (blank) district'}${payload.pincode ? ` with PIN ${payload.pincode}` : ''}. If this is a different place, give it a different district or PIN code.`
          : errorMessage(err),
      );
      return;
    }
    setSaving(false);
    toast.success(stop ? 'Stop updated' : 'Stop created');
    onSaved(saved);
  };

  return (
    <Modal
      title={stop ? 'Edit stop' : 'New stop'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="stop-form" className="btn btn-primary" disabled={saving}>
            {saving && <Spinner small />} {stop ? 'Save changes' : 'Create stop'}
          </button>
        </>
      }
    >
      <form id="stop-form" onSubmit={submit} className="form-grid">
        {error && <div className="alert alert-error span-2">{error}</div>}
        <label className="field">
          <span>Name (English) *</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </label>
        <label className="field">
          <span>Name (Bengali)</span>
          <input value={nameBn} onChange={(e) => setNameBn(e.target.value)} lang="bn" placeholder="বাংলা নাম" />
        </label>
        {twins.length > 0 && (
          <div className="alert alert-warn span-2" style={{ display: 'block' }}>
            <strong>এই নামে আগে থেকেই স্টপ আছে:</strong>{' '}
            {twins.map((s) => `${s.name} (${[s.district, s.pincode].filter(Boolean).join(', ') || 'no district'})`).join(' • ')}
            <div className="small">আলাদা জায়গা হলে নিচে জেলা আর পিন কোড দিন, তাহলে অ্যাপে আলাদা করে দেখাবে। একই জায়গা হলে নতুন করে যোগ করার দরকার নেই।</div>
          </div>
        )}
        <label className="field">
          <span>District (জেলা)</span>
          <input list="wb-districts" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Choose or type…" />
          <datalist id="wb-districts">
            {WB_DISTRICTS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <small className="hint">Pick a West Bengal district, or type another place.</small>
        </label>
        <label className="field">
          <span>PIN code (পিন কোড)</span>
          <input value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="722101" />
          <small className="hint">Needed when two places have the same name.</small>
        </label>
        <label className="field">
          <span>Latitude</span>
          <input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" placeholder="23.2324" />
        </label>
        <label className="field">
          <span>Longitude</span>
          <input value={lng} onChange={(e) => setLng(e.target.value)} inputMode="decimal" placeholder="87.0697" />
        </label>
        <label className="check span-2">
          <input type="checkbox" checked={popular} onChange={(e) => setPopular(e.target.checked)} />
          <span>Popular stop (shown as a quick pick in the app)</span>
        </label>
      </form>
    </Modal>
  );
}
