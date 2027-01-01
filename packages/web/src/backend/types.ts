import type { Answers, ErrorCode, Form, Problem } from '@portable-forms/core';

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
  form: Form;
  answerSchema: Record<string, unknown>;
}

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
  /** Creates the form. The same form again gives the stored one. */
  createForm(form: Form): Promise<Form>;
  getForm(id: string): Promise<Form>;
  /** Saves the form if the stored revision is `revision`, else E_CONFLICT. */
  saveForm(form: Form, revision: number): Promise<Form>;
  deleteForm(id: string): Promise<void>;
  publishForm(id: string, revision: number): Promise<Form>;
  closeForm(id: string, revision: number): Promise<Form>;
  getPublicForm(id: string): Promise<PublicForm>;
  /** The answer id is made by the caller, so sending twice stores one answer. */
  sendAnswer(formId: string, input: AnswerInput): Promise<AnswerRecord>;
  listAnswers(formId: string, cursor?: string, limit?: number): Promise<Page<AnswerRecord>>;
  deleteAnswer(formId: string, answerId: string): Promise<void>;
}
