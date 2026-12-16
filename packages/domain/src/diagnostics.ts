export type DiagnosticSeverity = 'info' | 'warning' | 'error';

export interface DiagnosticLocation {
  readonly sourceId?: string;
  readonly itemIndex?: number;
  readonly path?: string;
  readonly line?: number;
  readonly column?: number;
}

export interface Diagnostic {
  readonly code: string;
  readonly severity: DiagnosticSeverity;
  readonly message: string;
  readonly location?: DiagnosticLocation;
  readonly hint?: string;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
}

export function diagnostic(
  code: string,
  severity: DiagnosticSeverity,
  message: string,
  options: Omit<Diagnostic, 'code' | 'severity' | 'message'> = {},
): Diagnostic {
  return { code, severity, message, ...options };
}
