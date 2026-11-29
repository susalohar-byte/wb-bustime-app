import { ApiError } from './api';

/** Human-friendly message for any thrown value (API errors already carry the server's message). */
export function errorMessage(err: unknown): string {
  if (!err) return 'Unknown error';
  if (err instanceof Error) return err.message || 'Unknown error';
  return String(err);
}

/** True for 409 Conflict (record still in use / duplicate). */
export function isConflict(err: unknown): boolean {
  return err instanceof ApiError && err.status === 409;
}
