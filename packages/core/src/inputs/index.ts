import type { InputType } from '../format/types.js';
import { address } from './address.js';
import { agree } from './agree.js';
import { checkboxes } from './checkboxes.js';
import { dropdown } from './dropdown.js';
import { email } from './email.js';
import { longText } from './longText.js';
import { number } from './number.js';
import { phone } from './phone.js';
import { radio } from './radio.js';
import { rating } from './rating.js';
import { shortText } from './shortText.js';
import { url } from './url.js';
import { date, dateRange, datetime, time } from './dayInputs.js';
import { ranking } from './ranking.js';
import { rangeSlider, slider } from './slider.js';
import { yesNo } from './yesNo.js';
import type { InputHandler } from './types.js';

export type { AddressValue, AnswerValue, CheckProblem, InputHandler, JsonSchema } from './types.js';

/** The registry: one handler per input type. */
export const INPUT_HANDLERS: Record<InputType, InputHandler> = { shortText, longText, email, radio, checkboxes, phone, url, number, yesNo, dropdown, rating, agree, slider, rangeSlider, date, dateRange, time, datetime, ranking, address };

export function handlerFor(type: InputType): InputHandler {
  return INPUT_HANDLERS[type];
}
export * from './length.js';
export * from './purpose.js';
export * from './address.js';
export * from './countries.js';
export * from './phoneCountry.js';
export * from './decimal.js';
export * from './numberText.js';
export * from './simpleHints.js';
export * from './days.js';
