import type { Answers, ErrorCode, Form, HistoryEntry, Problem, Version } from '@portable-forms/core';

/** The codes of openapi.yaml, and E_NETWORK for a call that got no answer at all. */
export type BackendCode =
  | ErrorCode
  | 'E_PRECONDITION_REQUIRED'
  | 'E_FORM_CLOSED'
  | 'E_HOST_FORBIDDEN'
  | 'E_BODY_TOO_LARGE'
  | 'E_UNSUPPORTED_MEDIA'
  | 'E_RATE_LIMITED'
  | 'E_INTERNAL'
  | 'E_NETWORK';

/** What a backend throws. The screens turn it into a sentence. They never show the code or a stack. */
export class BackendError extends Error {
  readonly code: BackendCode;
  readonly problems: Problem[];

  constructor(code: BackendCode, message: string, problems: Problem[] = []) {
    super(message);
    this.name = 'BackendError';
    this.code = code;
    this.problems = problems;
  }
}

export interface FormSummary {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'closed';
  revision: number;
  updatedAt: string;
  answerCount: number;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PublicForm {
  formId: string;
  version: number;
  status: 'published' | 'closed';
  /** Why the form is closed. Only when `status` is `closed`. */
  closedReason?: 'closed' | 'date' | 'limit';
  /** The closing date, while the form is open and has one, and after the date has closed it (`closedReason` is `date`). */
  closesAt?: string;
  form: Form;
  answerSchema: Record<string, unknown>;
}

/** Where a new form comes from. It decides the first entry of its history (F-CPY-01 R3, F-IMP-02 R2). */
export type FormOrigin = { kind: 'copy'; from: string } | { kind: 'import' };

/** One kept state of a form without its snapshot, as the list gives it. */
export type HistorySummary = Omit<HistoryEntry, 'form'>;

export interface AnswerInput {
  id: string;
  version: number;
  values: Answers;
}

export interface AnswerRecord {
  id: string;
  formId: string;
  version: number;
  submittedAt: string;
  values: Answers;
  /** The label of each question and the text of each answer, by data name. Only in the list. */
  labels?: Record<string, { question: string; answer: string }>;
}

/**
 * Where forms and answers live. The screens know only this. `httpBackend` talks to the server,
 * `deviceBackend` keeps everything in the browser and calls the same core rules (F-STO-01, F-STO-02).
 */
export interface FormsBackend {
  readonly mode: 'server' | 'device';
  listForms(cursor?: string, limit?: number): Promise<Page<FormSummary>>;
  /** Creates the form. The same form again gives the stored one. `origin` says it is a copy or was opened from a file. */
  createForm(form: Form, origin?: FormOrigin): Promise<Form>;
  getForm(id: string): Promise<Form>;
  /** Saves the form if the stored revision is `revision`, else E_CONFLICT. */
  saveForm(form: Form, revision: number): Promise<Form>;
  deleteForm(id: string): Promise<void>;
  publishForm(id: string, revision: number): Promise<Form>;
  closeForm(id: string, revision: number): Promise<Form>;
  /** One frozen version, with the form copy that its answers were made for. E_NOT_FOUND when there is none. */
  getVersion(formId: string, version: number): Promise<Version>;
  /** The kept changes of a form, newest first, without snapshots. A form made before Part 2 has none until its next save. */
  listHistory(formId: string, cursor?: string, limit?: number): Promise<Page<HistorySummary>>;
  /** One entry with the snapshot of the form. An old snapshot is converted, a newer one is E_FORMAT_TOO_NEW. */
  getHistoryEntry(formId: string, entryId: string): Promise<HistoryEntry>;
  /** Makes the snapshot the draft if the stored revision is `revision`, else E_CONFLICT. Returns the form after the restore. */
  restoreHistoryEntry(formId: string, entryId: string, revision: number): Promise<Form>;
  getPublicForm(id: string): Promise<PublicForm>;
  /** The answer id is made by the caller, so sending twice stores one answer. */
  sendAnswer(formId: string, input: AnswerInput): Promise<AnswerRecord>;
  listAnswers(formId: string, cursor?: string, limit?: number): Promise<Page<AnswerRecord>>;
  deleteAnswer(formId: string, answerId: string): Promise<void>;
}
