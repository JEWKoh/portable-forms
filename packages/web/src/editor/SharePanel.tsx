import { useRef, useState, type ReactNode } from 'react';
import type { Form } from '@portable-forms/core';
import { fillLink } from '../route';
import { QrCode } from './QrCode';

/** The link to fill a published form, with Copy link. */
export function SharePanel(props: { form: Form; device: boolean }): ReactNode {
  const { form } = props;
  const [copied, setCopied] = useState<'yes' | 'failed'>();
  const linkField = useRef<HTMLInputElement>(null);

  const copyLink = (): void => {
    const link = fillLink(form.id);
    navigator.clipboard.writeText(link).then(
      () => setCopied('yes'),
      () => {
        linkField.current?.select();
        setCopied('failed');
      },
    );
  };

  return (
    <section className="share" aria-label="Share">
      {form.status === 'closed' ? <p>This form takes no more responses.</p> : <p>This form is published. Changes reach the link after you press Publish changes.</p>}
      <label htmlFor="share-link">Link to fill this form</label>
      <div className="share-row">
        <input id="share-link" ref={linkField} readOnly value={fillLink(form.id)} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" onClick={copyLink}>
          Copy link
        </button>
      </div>
      {form.status === 'published' ? <QrCode text={fillLink(form.id)} /> : null}
      {copied === 'yes' ? <p role="status">Link copied</p> : null}
      {copied === 'failed' ? <p role="status">The link is selected. Copy it with your keyboard.</p> : null}
      {props.device ? <p className="muted">The link works in this browser only, because the responses stay on this device.</p> : null}
    </section>
  );
}
