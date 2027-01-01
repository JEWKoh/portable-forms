import { useId, type ReactNode } from 'react';
import { ADDRESS_MOST, ADDRESS_MOST_LINES, addressKindOf, DEFAULT_COUNTRY, DEFAULT_SLIDER, fixedMostOf, MAX_DECIMALS, MAX_STARS, MAX_UNIT, MIN_STARS, TEXT_CAPS, type Question, type QuestionLimits } from '@portable-forms/core';
import { ChoiceLimits } from './ChoiceLimits';
import { CountryField } from '../formpage/CountryField';
import { LimitField, limitsKey, SettingField } from './LimitField';

type OnLimits = (limits: QuestionLimits, key: string) => string | undefined;

export function hasLimits(question: Question): boolean {
  return ['shortText', 'longText', 'checkboxes', 'number', 'rating', 'phone', 'url', 'slider', 'rangeSlider', 'date', 'dateRange', 'time', 'datetime', 'address'].includes(question.type);
}

/** Inputs that make no sense without their settings. The section starts open, so nobody has to look for them (F-LIM-01). */
export function startsOpen(question: Question): boolean {
  return ['slider', 'rangeSlider', 'number', 'rating', 'phone', 'address'].includes(question.type);
}

function isSet(q: Question): boolean {
  return [q.minLength, q.maxLength, q.minChoices, q.maxChoices, q.unit, q.min, q.max, q.decimals, q.stars, q.step, q.earliest, q.latest, q.country, q.addressKind].some((v) => v !== undefined);
}

function TextLimits(props: { question: Question; type: 'shortText' | 'longText'; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  const cap = TEXT_CAPS[props.type];
  const help = `${useId()}-cap`;
  return (
    <fieldset className="limits">
      <legend>Number of characters</legend>
      <LimitField limitsKey={limitsKey(question)} id="chars-min" label="Fewest characters" value={question.minLength} onLimit={(v) => props.onLimits({ minLength: v }, `minLength:${question.id}`)} />
      <LimitField limitsKey={limitsKey(question)} id="chars-max" label="Most characters" value={question.maxLength} placeholder={String(cap)} helpId={help} onLimit={(v) => props.onLimits({ maxLength: v }, `maxLength:${question.id}`)} />
      <p id={help} className="muted">{`Without a number, answers may have up to ${cap} characters.`}</p>
    </fieldset>
  );
}

/** A plain decimal from a field, an empty field as null, or undefined for text that is not a plain number. */
function decimalOf(text: string): string | null | undefined {
  const clean = text.trim();
  if (clean === '') return null;
  return /^-?\d{1,15}(\.\d{1,10})?$/.test(clean) ? clean : undefined;
}

function decimalsOf(text: string): number | null | undefined {
  const clean = text.trim();
  if (clean === '') return null;
  return /^\d{1,2}$/.test(clean) ? Number(clean) : undefined;
}

function unitOf(text: string): string | null {
  return text.trim() === '' ? null : text.trim();
}

const PLAIN = 'Use a plain number like 12.5, or leave the field empty.';

/** The unit, the smallest and the largest number, and the places after the point (F-INP-03, F-LIM-08). */
function NumberLimits(props: { question: Question; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  const key = limitsKey(question);
  const help = `${useId()}-places`;
  return (
    <fieldset className="limits">
      <legend>Number settings</legend>
      <SettingField<string> id="number-unit" label="Unit" text={question.unit ?? ''} maxLength={MAX_UNIT} placeholder="for example SGD" limitsKey={key} parse={unitOf} notValid="" onSet={(v) => props.onLimits({ unit: v }, `unit:${question.id}`)} />
      <SettingField<string> id="number-min" label="Smallest number" text={question.min ?? ''} maxLength={27} limitsKey={key} parse={decimalOf} notValid={PLAIN} onSet={(v) => props.onLimits({ min: v }, `min:${question.id}`)} />
      <SettingField<string> id="number-max" label="Largest number" text={question.max ?? ''} maxLength={27} limitsKey={key} parse={decimalOf} notValid={PLAIN} onSet={(v) => props.onLimits({ max: v }, `max:${question.id}`)} />
      <SettingField<number> id="number-decimals" label="Decimals" text={question.decimals === undefined ? '' : String(question.decimals)} maxLength={2} placeholder={String(MAX_DECIMALS)} helpId={help} limitsKey={key} parse={decimalsOf} notValid="Use a whole number, or leave the field empty." onSet={(v) => props.onLimits({ decimals: v }, `decimals:${question.id}`)} />
      <p id={help} className="muted">{`Decimals are the places after the point, from 0 to ${MAX_DECIMALS}. Without a number, up to ${MAX_DECIMALS}.`}</p>
    </fieldset>
  );
}

/** The smallest, the largest and the step of a slider or a range slider. The defaults are shown as placeholders (F-INP-08, F-LIM-08). */
function SliderLimits(props: { question: Question; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  const key = limitsKey(question);
  const help = `${useId()}-steps`;
  return (
    <fieldset className="limits">
      <legend>Scale</legend>
      <SettingField<string> id="slider-min" label="Smallest number" text={question.min ?? ''} maxLength={27} placeholder={DEFAULT_SLIDER.min} limitsKey={key} parse={decimalOf} notValid={PLAIN} onSet={(v) => props.onLimits({ min: v }, `min:${question.id}`)} />
      <SettingField<string> id="slider-max" label="Largest number" text={question.max ?? ''} maxLength={27} placeholder={DEFAULT_SLIDER.max} limitsKey={key} parse={decimalOf} notValid={PLAIN} onSet={(v) => props.onLimits({ max: v }, `max:${question.id}`)} />
      <SettingField<string> id="slider-step" label="Step" text={question.step ?? ''} maxLength={27} placeholder={DEFAULT_SLIDER.step} helpId={help} limitsKey={key} parse={decimalOf} notValid={PLAIN} onSet={(v) => props.onLimits({ step: v }, `step:${question.id}`)} />
      <p id={help} className="muted">The largest must be a whole number of steps above the smallest. Without numbers the scale is 0 to 100 in steps of 1.</p>
    </fieldset>
  );
}

const WORDS: Record<string, { legend: string; first: string; last: string; example: string }> = {
  date: { legend: 'Days', first: 'Earliest day', last: 'Latest day', example: '2024-01-01' },
  dateRange: { legend: 'Days', first: 'Earliest day', last: 'Latest day', example: '2024-01-01' },
  time: { legend: 'Times', first: 'Earliest time', last: 'Latest time', example: '09:00' },
  datetime: { legend: 'Moments', first: 'Earliest moment', last: 'Latest moment', example: '2024-01-01T09:00+08:00' },
};

function textOrNull(text: string): string | null {
  return text.trim() === '' ? null : text.trim();
}

/** The earliest and the latest day, time or moment. Core says what is wrong with a text that is not one (F-INP-10 to 13, F-LIM-08). */
function WhenLimits(props: { question: Question; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  const words = WORDS[question.type] as { legend: string; first: string; last: string; example: string };
  const key = limitsKey(question);
  return (
    <fieldset className="limits">
      <legend>{words.legend}</legend>
      <SettingField<string> id="when-earliest" label={words.first} text={question.earliest ?? ''} maxLength={25} placeholder={words.example} limitsKey={key} parse={textOrNull} notValid="" onSet={(v) => props.onLimits({ earliest: v }, `earliest:${question.id}`)} />
      <SettingField<string> id="when-latest" label={words.last} text={question.latest ?? ''} maxLength={25} placeholder={words.example} limitsKey={key} parse={textOrNull} notValid="" onSet={(v) => props.onLimits({ latest: v }, `latest:${question.id}`)} />
    </fieldset>
  );
}

function StarLimits(props: { question: Question; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  const help = `${useId()}-stars`;
  return (
    <fieldset className="limits">
      <legend>Stars</legend>
      <LimitField limitsKey={limitsKey(question)} id="rating-stars" label="Number of stars" value={question.stars} placeholder="5" helpId={help} onLimit={(v) => props.onLimits({ stars: v }, `stars:${question.id}`)} />
      <p id={help} className="muted">{`From ${MIN_STARS} to ${MAX_STARS} stars. Without a number there are 5.`}</p>
    </fieldset>
  );
}

/** The most of a phone number or a web address is fixed. It is said here and cannot be changed. */
function FixedMost(props: { question: Question }): ReactNode {
  return (
    <fieldset className="limits">
      <legend>Length</legend>
      <p>{fixedMostOf(props.question.type)}.</p>
      <p className="muted">This limit is fixed. It is the same in the browser and on the server.</p>
    </fieldset>
  );
}

/** The start country of a phone: the searchable country field. Singapore when nothing is set (D-51). */
function StartCountry(props: { question: Question; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  const id = `${useId()}-start-country`;
  const help = `${id}-help`;
  return (
    <fieldset className="limits">
      <legend>Country</legend>
      <div className="limit">
        <label htmlFor={id}>Start country</label>
        <CountryField id={id} value={question.country ?? DEFAULT_COUNTRY} describedBy={help} invalid={false} autoComplete="off" onChoose={(code) => props.onLimits({ country: code === DEFAULT_COUNTRY ? null : code }, `country:${question.id}`)} />
        <p id={help} className="muted">
          Shown first. People can choose another country.
        </p>
      </div>
    </fieldset>
  );
}

const KIND_WORDS = [
  { kind: 'sg', label: 'Singapore' },
  { kind: 'any', label: 'Any country' },
] as const;

/** The kind of an address, two radio buttons, and the fixed most of each part. Nothing else can be set (D-52). */
function AddressLimits(props: { question: Question; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  const kind = addressKindOf(question);
  const name = useId();
  return (
    <>
      <fieldset className="limits">
        <legend>Kind of address</legend>
        {KIND_WORDS.map((k) => (
          <label key={k.kind} className="choice">
            <input type="radio" name={name} checked={kind === k.kind} onChange={() => props.onLimits({ addressKind: k.kind === 'sg' ? null : k.kind }, `addressKind:${question.id}`)} />
            <span>{k.label}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="limits">
        <legend>Length</legend>
        {kind === 'sg' ? (
          <ul>
            <li>{`Block or house number and street: at most ${ADDRESS_MOST.sgLines} characters.`}</li>
            <li>{`Unit number: at most ${ADDRESS_MOST.unit} characters.`}</li>
            <li>{`Building name: at most ${ADDRESS_MOST.building} characters.`}</li>
            <li>Postal code: 6 digits.</li>
          </ul>
        ) : (
          <ul>
            <li>{`Address: at most ${ADDRESS_MOST.anyLines} characters and ${ADDRESS_MOST_LINES} lines.`}</li>
            <li>{`Postal code: at most ${ADDRESS_MOST.postalCode} characters.`}</li>
          </ul>
        )}
        <p className="muted">These limits are fixed. They are the same in the browser and on the server.</p>
      </fieldset>
    </>
  );
}

function Fields(props: { question: Question; onLimits: OnLimits }): ReactNode {
  const { question } = props;
  switch (question.type) {
    case 'checkboxes':
      return <ChoiceLimits question={question} onLimits={props.onLimits} />;
    case 'number':
      return <NumberLimits question={question} onLimits={props.onLimits} />;
    case 'slider':
    case 'rangeSlider':
      return <SliderLimits question={question} onLimits={props.onLimits} />;
    case 'date':
    case 'dateRange':
    case 'time':
    case 'datetime':
      return <WhenLimits question={question} onLimits={props.onLimits} />;
    case 'rating':
      return <StarLimits question={question} onLimits={props.onLimits} />;
    case 'phone':
      return (
        <>
          <StartCountry question={question} onLimits={props.onLimits} />
          <FixedMost question={question} />
        </>
      );
    case 'address':
      return <AddressLimits question={question} onLimits={props.onLimits} />;
    case 'url':
      return <FixedMost question={question} />;
    default:
      return <TextLimits question={question} type={question.type as 'shortText' | 'longText'} onLimits={props.onLimits} />;
  }
}

/** The closed section "Limits" of a question: characters, choices, the settings of a number or a rating. Open or closed is not saved with the form (F-LIM-01). */
export function Limits(props: { question: Question; onLimits: OnLimits; open: boolean; onOpenChange: (open: boolean) => void }): ReactNode {
  const { question, open } = props;
  const region = useId();
  if (!hasLimits(question)) return null;
  return (
    <div className="limits-section">
      <button type="button" className="limits-toggle" aria-expanded={open} aria-controls={region} onClick={() => props.onOpenChange(!open)}>
        {isSet(question) ? 'Limits (set)' : 'Limits'}
      </button>
      <div id={region} hidden={!open}>
        <Fields question={question} onLimits={props.onLimits} />
      </div>
    </div>
  );
}
