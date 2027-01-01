import { useMemo, type ReactNode } from 'react';
import { countryList, findCountries, type Option } from '@portable-forms/core';
import { Dropdown } from './Dropdown';

const toOption = (c: { code: string; label: string }): Option => ({ id: c.code, label: c.label, value: c.code });

/**
 * The searchable country field of the phone, of the address and of the start country in the designer. It is the dropdown with search,
 * with the countries of core: a row reads "Singapore (+65)" and typing finds a country by name, short name or calling code. No flags.
 */
export function CountryField(props: {
  id: string;
  /** The two letters of the chosen country, or nothing. */
  value: string | undefined;
  describedBy: string | undefined;
  invalid: boolean;
  autoComplete: string;
  onChoose: (code: string) => void;
}): ReactNode {
  const options = useMemo(() => countryList().map(toOption), []);
  return <Dropdown id={props.id} options={options} value={props.value} describedBy={props.describedBy} invalid={props.invalid} autoComplete={props.autoComplete} search={(query) => findCountries(query).map(toOption)} onChoose={props.onChoose} />;
}
