import type { ReactNode } from 'react';
import type { InputType } from '@portable-forms/core';

/** A small picture of the control, drawn here with the text colour. Decoration only: the name and the help line say what it is (D-39). */
function Picture(props: { children: ReactNode }): ReactNode {
  return (
    <svg className="kind-icon" width="40" height="28" viewBox="0 0 40 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
      {props.children}
    </svg>
  );
}

function ShortTextIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="7" width="36" height="14" rx="3" />
      <path d="M8 14h12" />
    </Picture>
  );
}

function AddressIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="1" width="20" height="7" rx="2" />
      <path d="M15 3.5l2 2 2-2" />
      <rect x="2" y="11" width="36" height="16" rx="3" />
      <path d="M7 16h26M7 20h26M7 24h14" />
    </Picture>
  );
}

function LongTextIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="2" width="36" height="24" rx="3" />
      <path d="M8 9h24M8 14h24M8 19h14" />
    </Picture>
  );
}

function EmailIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="5" width="36" height="18" rx="3" />
      <path d="M4 8l16 10L36 8" />
    </Picture>
  );
}

function SingleChoiceIcon(): ReactNode {
  return (
    <Picture>
      <circle cx="8" cy="8" r="4.5" />
      <circle cx="8" cy="8" r="2" fill="currentColor" />
      <circle cx="8" cy="20" r="4.5" />
      <path d="M18 8h18M18 20h18" />
    </Picture>
  );
}

function MultipleChoiceIcon(): ReactNode {
  return (
    <Picture>
      <rect x="3.5" y="3.5" width="9" height="9" rx="1.5" />
      <path d="M5.5 8l2 2 3-4" />
      <rect x="3.5" y="15.5" width="9" height="9" rx="1.5" />
      <path d="M18 8h18M18 20h18" />
    </Picture>
  );
}

function PhoneIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="7" width="8" height="14" rx="2" />
      <rect x="14" y="2" width="14" height="24" rx="3" />
      <path d="M19 22h4" />
    </Picture>
  );
}

function WebAddressIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="5" width="36" height="18" rx="9" />
      <path d="M9 14h22M20 5c-5 5-5 13 0 18M20 5c5 5 5 13 0 18" />
    </Picture>
  );
}

function NumberIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="5" width="36" height="18" rx="3" />
      <path d="M12 9l-2 10M18 9l-2 10M8.5 12h10M7.5 16h10M26 19l7-10" />
    </Picture>
  );
}

function YesNoIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="6" width="16" height="16" rx="3" />
      <path d="M6 14l3 3 5-6" />
      <rect x="22" y="6" width="16" height="16" rx="3" />
      <path d="M27 11l6 6M33 11l-6 6" />
    </Picture>
  );
}

function DropdownIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="3" width="36" height="10" rx="3" />
      <path d="M28 7l3 3 3-3" />
      <path d="M6 20h22M6 25h16" />
    </Picture>
  );
}

const STAR = 'M0-6l1.8 3.7 4.1.6-3 2.9.7 4.1L0 3.2l-3.6 1.9.7-4.1-3-2.9 4.1-.6z';

function RatingIcon(): ReactNode {
  return (
    <Picture>
      <path d={STAR} transform="translate(8 12)" />
      <path d={STAR} transform="translate(20 12)" />
      <path d={STAR} transform="translate(32 12)" />
      <path d="M4 24h32" />
    </Picture>
  );
}

function AgreeIcon(): ReactNode {
  return (
    <Picture>
      <rect x="3" y="6" width="16" height="16" rx="3" />
      <path d="M7 14l3.500 3.500L16 10" />
      <path d="M24 11h14M24 17h9" />
    </Picture>
  );
}

function SliderIcon(): ReactNode {
  return (
    <Picture>
      <path d="M3 14h34" />
      <circle cx="22" cy="14" r="5" fill="currentColor" />
    </Picture>
  );
}

function RangeSliderIcon(): ReactNode {
  return (
    <Picture>
      <path d="M3 14h34" />
      <path d="M12 14h17" strokeWidth="4" />
      <circle cx="12" cy="14" r="4.500" fill="currentColor" />
      <circle cx="29" cy="14" r="4.500" fill="currentColor" />
    </Picture>
  );
}

function DateIcon(): ReactNode {
  return (
    <Picture>
      <rect x="6" y="4" width="28" height="21" rx="3" />
      <path d="M6 10h28M13 2v4M27 2v4" />
      <path d="M12 15h2M19 15h2M26 15h2M12 20h2M19 20h2" />
    </Picture>
  );
}

function DateRangeIcon(): ReactNode {
  return (
    <Picture>
      <rect x="6" y="4" width="28" height="21" rx="3" />
      <path d="M6 10h28M13 2v4M27 2v4" />
      <path d="M10 18h20" strokeWidth="5" />
      <path d="M12 15h2M26 15h2" />
    </Picture>
  );
}

function TimeIcon(): ReactNode {
  return (
    <Picture>
      <circle cx="20" cy="14" r="11" />
      <path d="M20 8v6l4 3" />
    </Picture>
  );
}

function DateTimeIcon(): ReactNode {
  return (
    <Picture>
      <rect x="2" y="4" width="22" height="18" rx="3" />
      <path d="M2 9h22M8 2v4M18 2v4" />
      <circle cx="29" cy="19" r="8" fill="none" />
      <path d="M29 14v5l3 2" />
    </Picture>
  );
}

function RankingIcon(): ReactNode {
  return (
    <Picture>
      <path d="M5 6h4v4M5 13h4M5 20h4M5 20l4 3M14 6h22M14 14h22M14 22h14" />
    </Picture>
  );
}

export interface Kind {
  type: InputType;
  name: string;
  /** One line under the name in the Add question list. */
  help: string;
  /** Every input of a later Part adds its row here, with a picture and a help line (T-ADD-002). */
  Icon: () => ReactNode;
}

/** The inputs and the words and picture a designer sees for them (F-QST-01, F-ADD-02). */
export const KINDS: Kind[] = [
  { type: 'shortText', name: 'Short text', help: 'One line, such as a name', Icon: ShortTextIcon },
  { type: 'longText', name: 'Message box', help: 'Several lines of text', Icon: LongTextIcon },
  { type: 'email', name: 'Email', help: 'Checks that it looks like an email address', Icon: EmailIcon },
  { type: 'radio', name: 'Single choice', help: 'People pick one answer', Icon: SingleChoiceIcon },
  { type: 'checkboxes', name: 'Multiple choice', help: 'People pick one or more answers', Icon: MultipleChoiceIcon },
  { type: 'phone', name: 'Phone', help: 'With country code', Icon: PhoneIcon },
  { type: 'url', name: 'Web address', help: 'Only links that start with http or https', Icon: WebAddressIcon },
  { type: 'number', name: 'Number', help: 'A number, with an optional unit and limits', Icon: NumberIcon },
  { type: 'yesNo', name: 'Yes or no', help: 'Two buttons, Yes and No', Icon: YesNoIcon },
  { type: 'dropdown', name: 'Dropdown', help: 'A list with a search box, for many options', Icon: DropdownIcon },
  { type: 'rating', name: 'Star rating', help: 'People give a number of stars', Icon: RatingIcon },
  { type: 'agree', name: 'I agree', help: 'A box to tick, such as for the terms', Icon: AgreeIcon },
  { type: 'slider', name: 'Slider', help: 'Drag along a scale, with a number box', Icon: SliderIcon },
  { type: 'rangeSlider', name: 'Range slider', help: 'Two values on one scale, a low and a high', Icon: RangeSliderIcon },
  { type: 'date', name: 'Date', help: 'A day from a calendar, or typed', Icon: DateIcon },
  { type: 'dateRange', name: 'Date range', help: 'A first day and a last day', Icon: DateRangeIcon },
  { type: 'time', name: 'Time', help: 'A time of day, such as 09:30', Icon: TimeIcon },
  { type: 'datetime', name: 'Date and time', help: 'A day and a time with its time zone', Icon: DateTimeIcon },
  { type: 'ranking', name: 'Ranking', help: 'People put the options in order', Icon: RankingIcon },
  { type: 'address', name: 'Address', help: 'With country', Icon: AddressIcon },
];

export function kindName(type: InputType): string {
  return KINDS.find((k) => k.type === type)?.name ?? type;
}
