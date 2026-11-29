interface PgLikeError {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}

/** Convert a Supabase/PostgREST/JS error into a human-friendly message. */
export function errorMessage(err: unknown, context?: string): string {
  if (!err) return 'Unknown error';
  const e = err as PgLikeError;
  const code = e.code;
  let msg: string;
  switch (code) {
    case '23503':
      msg = context
        ? `${context} is still in use by other records (routes, trips or timings). Remove those references first.`
        : 'This record is still referenced by other data and cannot be deleted or changed.';
      break;
    case '23505':
      msg = `A record with the same unique value already exists.${e.details ? ` (${e.details})` : ''}`;
      break;
    case '23514':
      msg = `A value failed validation (check constraint).${e.message ? ` ${e.message}` : ''}`;
      break;
    case '42501':
      msg = 'Permission denied. Make sure your account is in public.admins.';
      break;
    case 'PGRST116':
      msg = 'Record not found.';
      break;
    default:
      msg = e.message || (err instanceof Error ? err.message : String(err));
  }
  if (msg === 'Failed to fetch') msg = 'Network error — could not reach Supabase. Check your connection and VITE_SUPABASE_URL.';
  return msg;
}

export function isFkViolation(err: unknown): boolean {
  return (err as PgLikeError | null)?.code === '23503';
}

/** Strip characters that would break a PostgREST `or=(...)` / ilike filter. */
export function sanitizeSearch(q: string): string {
  return q.replace(/[,()*%\\:"]/g, ' ').trim();
}
