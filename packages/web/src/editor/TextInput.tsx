import { useRef, useState, type ReactNode } from 'react';

/**
 * A text field that keeps exactly what was typed, even when the saved value is the trimmed form of it.
 * Without this, typing a space at the end would be removed at once. When the value changes from outside
 * (Undo, Reload) the field shows the new value.
 */
export function TextInput(props: {
  id: string;
  value: string;
  onText: (text: string) => void;
  describedBy?: string | undefined;
  invalid?: boolean;
  maxLength?: number;
  placeholder?: string | undefined;
  type?: string;
  onBlur?: () => void;
}): ReactNode {
  const [draft, setDraft] = useState(props.value);
  const last = useRef(props.value);
  if (props.value !== last.current) {
    last.current = props.value;
    if (props.value !== draft.trim()) setDraft(props.value);
  }
  return (
    <input
      id={props.id}
      type={props.type}
      value={draft}
      maxLength={props.maxLength}
      placeholder={props.placeholder}
      aria-invalid={props.invalid ? true : undefined}
      aria-describedby={props.describedBy}
      onBlur={(e) => {
        // The window lost the focus: the field still has it, and nobody has left it.
        if (document.activeElement !== e.currentTarget) props.onBlur?.();
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        props.onText(e.target.value);
      }}
    />
  );
}
