import type { ReactNode } from 'react';
import type { FormDiff, ItemRef } from '@portable-forms/core';

function List(props: { title: string; items: string[] }): ReactNode {
  if (props.items.length === 0) return null;
  return (
    <>
      <h3>{props.title}</h3>
      <ul>
        {props.items.map((line, i) => (
          <li key={`${line}-${i}`}>{line}</li>
        ))}
      </ul>
    </>
  );
}

const labels = (items: readonly ItemRef[]): string[] => items.map((i) => i.label);

/** What was added, removed, changed and moved since an entry, each with the label of the question or section (F-HIS-06). */
export function Compare(props: { diff: FormDiff }): ReactNode {
  const { diff } = props;
  const empty = diff.added.length + diff.removed.length + diff.changed.length + diff.moved.length + diff.settings.length === 0;
  return (
    <section className="compare" aria-label="Differences">
      <h2>Since then</h2>
      {empty ? <p>No differences.</p> : null}
      <List title="Added" items={labels(diff.added)} />
      <List title="Removed" items={labels(diff.removed)} />
      <List title="Changed" items={diff.changed.map((c) => `${c.label}: ${c.fields.join(', ')}`)} />
      <List title="Moved" items={labels(diff.moved)} />
      <List title="Form settings" items={diff.settings} />
    </section>
  );
}
