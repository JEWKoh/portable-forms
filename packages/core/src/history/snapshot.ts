import type { Form } from '../format/types.js';

/** The form as saved without what belongs to the store (D-21, F-HIS-01 R3). It is a copy and stays a valid form. */
export function snapshotOf(form: Form): Form {
  const copy = JSON.parse(JSON.stringify(form)) as Form;
  delete copy.publishedVersion;
  delete copy.frozenNames;
  return copy;
}
