import { useEffect, useRef, type ReactNode } from 'react';
import type { Form } from '@portable-forms/core';
import { FormPage } from '../formpage';

/** The draft as a respondent sees it, with Send off. It shows the form as it is now (F-PRV-02). */
export function Preview(props: { form: Form; onBack: () => void }): ReactNode {
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  return (
    <section className="preview" aria-label="Preview">
      <button type="button" ref={back} onClick={props.onBack}>
        Back to editing
      </button>
      <FormPage form={props.form} readOnly titleAs="h2" />
    </section>
  );
}
