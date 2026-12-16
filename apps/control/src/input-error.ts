import type { Diagnostic } from '@subweave/domain';

/** Deliberate workspace guard messages, never arbitrary transport/filesystem errors. */
export class UserActionError extends Error {}

/** Only deliberate, value-free input diagnostics may cross the HTTP boundary. */
export class InputValidationError extends Error {
  constructor(readonly diagnostics: readonly Diagnostic[]) {
    super(
      diagnostics
        .map((item) => item.message)
        .slice(0, 5)
        .join('；'),
    );
    this.name = 'InputValidationError';
  }
}
