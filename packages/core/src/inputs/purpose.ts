/**
 * What a short text asks about the person who fills in, as the words of HTML autocomplete (WCAG 2.2, 1.3.5).
 * The browser can then fill it in. Email, phone and address questions have these words already (D-62).
 */
export const PURPOSES = ['name', 'given-name', 'family-name', 'organization', 'organization-title', 'postal-code', 'address-line1', 'email', 'tel', 'bday'] as const;
export type Purpose = (typeof PURPOSES)[number];

export const isPurpose = (value: unknown): value is Purpose => typeof value === 'string' && (PURPOSES as readonly string[]).includes(value);

const RULES: readonly [RegExp, Purpose][] = [
  [/^((your|full|legal) )*name$/i, 'name'],
  [/^(your )?(given|first) names?$/i, 'given-name'],
  [/^(your )?((family|last) names?|surname)$/i, 'family-name'],
  [/^(your )?(company|organi[sz]ation|employer)( name)?$/i, 'organization'],
  [/^(your )?(job title|position)$/i, 'organization-title'],
  [/^(your )?(postal code|post ?code|zip( code)?)$/i, 'postal-code'],
  [/^(your )?((home|postal|mailing) )?(address|street)$/i, 'address-line1'],
  [/^(your )?e-?mail( address)?$/i, 'email'],
  [/^(your )?(phone|mobile|telephone)( number)?$/i, 'tel'],
  [/^(your )?(birthday|date of birth|birth date)$/i, 'bday'],
];

/** The purpose that a label names, or nothing. Only whole labels count: "Name of approver" is about somebody else. */
export function purposeOf(label: string): Purpose | undefined {
  const words = label.replace(/\([^)]*\)/g, ' ').replace(/[\s:*?.]+$/, '').replace(/\s+/g, ' ').trim();
  return RULES.find(([rule]) => rule.test(words))?.[1];
}
