import { useState, type FormEvent } from 'react';
import { duplicateTrip } from '../lib/trips';
import { errorMessage } from '../lib/errors';
import { minToHHMM, parseHHMM } from '../lib/time';
import { Modal } from './Modal';
import { Spinner } from './States';
import { useToast } from './Toast';

interface Props {
  tripId: string;
  label: string;
  currentStart: number | null;
  onClose: () => void;
  onDone: (newId: string) => void;
}

export function DuplicateTripModal({ tripId, label, currentStart, onClose, onDone }: Props) {
  const toast = useToast();
  const [time, setTime] = useState(currentStart !== null ? minToHHMM(currentStart + 60) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const m = parseHHMM(time);
    if (m === null) return setError('Enter a valid time as HH:MM (24-hour).');
    setBusy(true);
    setError(null);
    try {
      // The server shifts every time by the same delta; keep the result within the same 0–1439 start window.
      const shift = currentStart !== null ? m - (currentStart % 1440) : 0;
      const id = await duplicateTrip(tripId, shift);
      toast.success(`Trip duplicated at ${minToHHMM(m)}`);
      onDone(id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Duplicate trip with new start time"
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="dup-form" disabled={busy}>
            {busy && <Spinner small />} Duplicate
          </button>
        </>
      }
    >
      <form id="dup-form" onSubmit={submit}>
        {error && <div className="alert alert-error">{error}</div>}
        <p>
          Creates a copy of <strong>{label}</strong>
          {currentStart !== null && <> (currently departs {minToHHMM(currentStart)})</>} with every stop time shifted by the same amount.
        </p>
        <label className="field">
          <span>New first departure (HH:MM, 24h)</span>
          <input value={time} onChange={(e) => setTime(e.target.value)} placeholder="14:30" autoFocus />
        </label>
      </form>
    </Modal>
  );
}
