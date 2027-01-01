import { URL_MAX } from '../format/inputLimits.js';
import { textHandler } from './text.js';

const LABEL = '[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?';
const ENDING = '(?:[a-zA-Z]{2,63}|xn--[a-zA-Z0-9-]{1,59})';

/**
 * Only http and https, a domain with a dot, no name and password before it. javascript:, data:, file: and the rest never match.
 * The address is text on every screen and is never made a link (D-45, NF-SEC-11).
 */
export const url = {
  ...textHandler('url', URL_MAX, { pattern: `^[hH][tT][tT][pP][sS]?://(?:${LABEL}\\.)+${ENDING}(?::[0-9]{1,5})?(?:[/?#][^\\s\\x00-\\x1f\\x7f]*)?$` }),
  message: (rule: string): string | undefined =>
    rule === 'pattern' || rule === 'maxLength' || rule === 'minLength' ? 'Enter a web address that starts with http:// or https://, like https://example.org.' : undefined,
};
