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
  /** Shows only the calling code, such as +65, while nobody types. */
  brief?: boolean;
  onChoose: (code: string) => void;
}): ReactNode {
  const options = useMemo(() => countryList().map(toOption), []);
  const code = props.brief ? options.find((o) => o.value === props.value)?.label.match(/\+\d+/)?.[0] : undefined;
  return <Dropdown short={code} id={props.id} options={options} value={props.value} describedBy={props.describedBy} invalid={props.invalid} autoComplete={props.autoComplete} search={(query) => findCountries(query).map(toOption)} onChoose={props.onChoose} />;
}
