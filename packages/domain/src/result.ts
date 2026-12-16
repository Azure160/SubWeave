import type { Diagnostic } from './diagnostics.js';

export type Result<T> =
  | {
      readonly ok: true;
      readonly value: T;
      readonly diagnostics: readonly Diagnostic[];
    }
  | {
      readonly ok: false;
      readonly diagnostics: readonly Diagnostic[];
    };

export function success<T>(
  value: T,
  diagnostics: readonly Diagnostic[] = [],
): Result<T> {
  return { ok: true, value, diagnostics };
}

export function failure<T = never>(
  diagnostics: readonly Diagnostic[],
): Result<T> {
  return { ok: false, diagnostics };
}
