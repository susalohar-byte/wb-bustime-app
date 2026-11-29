import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { WB_DISTRICTS } from '../lib/districts';
import { errorMessage } from '../lib/errors';
import { nn, numOrNull } from '../lib/util';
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
  const [lat, setLat] = useState(stop?.lat?.toString() ?? '');
  const [lng, setLng] = useState(stop?.lng?.toString() ?? '');
  const [popular, setPopular] = useState(stop?.is_popular ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError('Name is required.');
    const latN = numOrNull(lat);
    const lngN = numOrNull(lng);
    if (lat.trim() && (latN === null || latN < -90 || latN > 90)) return setError('Latitude must be between -90 and 90.');
    if (lng.trim() && (lngN === null || lngN < -180 || lngN > 180)) return setError('Longitude must be between -180 and 180.');
    const payload = {
      name: name.trim(),
      name_bn: nn(nameBn),
      district: nn(district),
      lat: latN,
      lng: lngN,
      is_popular: popular,
    };
    setSaving(true);
    const res = stop
      ? await supabase.from('stops').update(payload).eq('id', stop.id).select().single()
      : await supabase.from('stops').insert(payload).select().single();
    setSaving(false);
    if (res.error) {
      const msg =
        res.error.code === '23505'
          ? `A stop named "${payload.name}" already exists in ${payload.district ?? 'this (blank) district'}.`
          : errorMessage(res.error);
      setError(msg);
      return;
    }
    toast.success(stop ? 'Stop updated' : 'Stop created');
    onSaved(res.data as Stop);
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
        <label className="field span-2">
          <span>District</span>
          <input list="wb-districts" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Choose or type…" />
          <datalist id="wb-districts">
            {WB_DISTRICTS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <small className="hint">Pick one of the 23 West Bengal districts, or type any other place (e.g. a neighbouring state).</small>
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
