import type { ErrorCode, Problem } from '@portable-forms/core';
import { CoreError } from '@portable-forms/core';

export type ProblemCode = ErrorCode | 'E_PRECONDITION_REQUIRED' | 'E_FORM_CLOSED' | 'E_HOST_FORBIDDEN' | 'E_BODY_TOO_LARGE' | 'E_UNSUPPORTED_MEDIA' | 'E_RATE_LIMITED' | 'E_INTERNAL';

/** Status and title of each code (SPEC.md). The title never changes, so it says nothing about the cause. */
export const PROBLEMS: Record<ProblemCode, { status: number; title: string }> = {
  E_VALIDATION: { status: 422, title: 'The data breaks a rule' },
  E_BAD_REQUEST: { status: 400, title: 'The request cannot be read' },
  E_NOT_FOUND: { status: 404, title: 'Not found' },
  E_CONFLICT: { status: 409, title: 'Conflict' },
  E_PRECONDITION_REQUIRED: { status: 428, title: 'The revision is needed' },
  E_HIDDEN_ANSWER: { status: 422, title: 'A hidden question was answered' },
  E_FORM_NOT_PUBLISHED: { status: 409, title: 'The form is not published' },
  E_FORM_CLOSED: { status: 409, title: 'The form is closed' },
  E_LIMIT: { status: 422, title: 'A limit is reached' },
  E_FORMAT_TOO_NEW: { status: 422, title: 'The format is too new' },
  E_HOST_FORBIDDEN: { status: 403, title: 'This address is not allowed' },
  E_BODY_TOO_LARGE: { status: 413, title: 'The request is too large' },
  E_UNSUPPORTED_MEDIA: { status: 415, title: 'Only JSON is accepted' },
  E_RATE_LIMITED: { status: 429, title: 'Too many requests' },
  E_INTERNAL: { status: 500, title: 'Something went wrong' },
};

/** Thrown by handlers. The error handler turns it into the one problem shape (D-11). */
export class HttpProblem extends Error {
  readonly code: ProblemCode;
  readonly problems: Problem[] | undefined;

  constructor(code: ProblemCode, detail: string, problems?: Problem[]) {
    super(detail);
    this.name = 'HttpProblem';
    this.code = code;
    this.problems = problems;
  }
}

export interface ProblemBody {
  type: 'about:blank';
  title: string;
  status: number;
  code: ProblemCode;
  detail?: string;
  problems?: Problem[];
}

export function problemBody(code: ProblemCode, detail?: string, problems?: Problem[]): ProblemBody {
  const { status, title } = PROBLEMS[code];
  const body: ProblemBody = { type: 'about:blank', title, status, code };
  if (detail !== undefined) body.detail = detail;
  if (problems !== undefined && problems.length > 0) body.problems = problems;
  return body;
}

/** A failed core result becomes a problem. The first message is the detail. */
export function fromCore(code: ErrorCode, problems: Problem[]): HttpProblem {
  return new HttpProblem(code, problems[0]?.message ?? PROBLEMS[code].title, problems);
}

export function toProblem(error: unknown): HttpProblem {
  if (error instanceof HttpProblem) return error;
  if (error instanceof CoreError) return fromCore(error.code, error.problems);
  return new HttpProblem('E_INTERNAL', 'The server could not finish this request.');
}
