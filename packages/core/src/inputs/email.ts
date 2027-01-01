import { textHandler } from './text.js';

/** One part of a domain: letters, digits and hyphens, and no hyphen at an end. */
const PART = '[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?';
const SIGNS = "[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+";

/**
 * The rule of the HTML standard for an email field, and stricter in two points that catch typing mistakes: no dot at an end
 * or twice in a row before the @, and a domain with an ending of two letters or more. Whether the mailbox exists only a mail can show.
 */
export const email = {
  ...textHandler('email', 254, { pattern: `^${SIGNS}(?:\\.${SIGNS})*@(?:${PART}\\.)+(?:[a-zA-Z]{2,63}|xn--[a-zA-Z0-9-]{1,59})$` }),
  message: (rule: string): string | undefined => (rule === 'pattern' ? 'This answer does not have the right form. For an email, use name@example.com.' : undefined),
};
