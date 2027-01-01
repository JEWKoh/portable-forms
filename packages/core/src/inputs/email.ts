import { textHandler } from './text.js';

/** Not a full address check (that is impossible). It catches missing parts. The receiver checks the rest. */
export const email = textHandler('email', 254, { pattern: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$' });
