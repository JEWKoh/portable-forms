import { BackendError, type BackendCode } from './types';

const SENTENCES: Record<BackendCode, string> = {
  E_VALIDATION: 'Something in this is not valid.',
  E_BAD_REQUEST: 'This could not be read.',
  E_NOT_FOUND: 'This could not be found. It may have been deleted.',
  E_CONFLICT: 'This was changed elsewhere.',
  E_HIDDEN_ANSWER: 'An answer was sent for a question that is not shown.',
  E_FORM_NOT_PUBLISHED: 'This form is not published yet.',
  E_LIMIT: 'A limit was reached. A form has at most 100 questions.',
  E_FORMAT_TOO_NEW: 'This form was made with a newer version of Portable Forms. Open it there.',
  E_PRECONDITION_REQUIRED: 'This could not be saved safely. Reload and try again.',
  E_FORM_CLOSED: 'This form takes no more answers.',
  E_HOST_FORBIDDEN: 'The server does not accept requests from this address.',
  E_BODY_TOO_LARGE: 'This is too large to send.',
  E_UNSUPPORTED_MEDIA: 'This could not be sent in this way.',
  E_RATE_LIMITED: 'Too many answers were sent in a short time. Wait a minute and try again.',
  E_INTERNAL: 'Something went wrong on our side. Try again in a moment.',
  E_NETWORK: 'There is no connection to the server. Check the connection and try again.',
};

/** One plain sentence for a person. No code, no stack, no technical text. */
export function sentenceFor(error: unknown): string {
  if (error instanceof BackendError) return SENTENCES[error.code];
  return SENTENCES.E_INTERNAL;
}
