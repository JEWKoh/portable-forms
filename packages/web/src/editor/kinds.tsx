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
];

export function kindName(type: InputType): string {
  return KINDS.find((k) => k.type === type)?.name ?? type;
}
