/** The codes of SPEC.md that the core can produce. The server maps them to HTTP. */
export type ErrorCode =
  | 'E_VALIDATION'
  | 'E_BAD_REQUEST'
  | 'E_NOT_FOUND'
  | 'E_CONFLICT'
  | 'E_HIDDEN_ANSWER'
  | 'E_FORM_NOT_PUBLISHED'
  | 'E_LIMIT'
  | 'E_FORM_CLOSED'
  | 'E_FORMAT_TOO_NEW';

/** One broken rule. `path` is a question id or a path inside the form. */
export interface Problem {
  path: string;
  rule: string;
  message: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; code: ErrorCode; problems: Problem[] };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function fail<T = never>(code: ErrorCode, path: string, rule: string, message: string): Result<T> {
  return { ok: false, code, problems: [{ path, rule, message }] };
}

export function failWith<T = never>(code: ErrorCode, problems: Problem[]): Result<T> {
  return { ok: false, code, problems };
}

/** For code that must stop with a code instead of returning a result. */
export class CoreError extends Error {
  readonly code: ErrorCode;
  readonly problems: Problem[];

  constructor(code: ErrorCode, problems: Problem[]) {
    super(problems[0]?.message ?? code);
    this.name = 'CoreError';
    this.code = code;
    this.problems = problems;
  }
}
