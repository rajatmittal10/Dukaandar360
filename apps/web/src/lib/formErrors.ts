import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api';

/**
 * Shows server errors in the form. Field errors (from Zod on the server)
 * go under their input; anything else goes in the "root" error banner.
 */
export function applyServerErrors<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>) {
  if (err instanceof ApiError && err.fields) {
    for (const [field, messages] of Object.entries(err.fields)) {
      if (messages?.[0]) setError(field as Path<T>, { message: messages[0] });
    }
    return;
  }
  const message = err instanceof Error ? err.message : 'Something went wrong';
  setError('root' as Path<T>, { message });
}
