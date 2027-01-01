import { radio } from './radio.js';
import type { InputHandler } from './types.js';

/** One option of a list with a search box. The rules are those of single choice. */
export const dropdown: InputHandler = { ...radio, type: 'dropdown' };
