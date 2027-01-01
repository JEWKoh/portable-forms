import type { ReactNode } from 'react';
import type { Form, Place } from '@portable-forms/core';
import { nameOf, placeKey, placeWords } from './useMove';

/** A lit place: one button of at least 44 px, between two rows. The core offers exactly these places. */
export function PlaceRow(props: { form: Form; movingId: string; place: Place; onPlace: (place: Place) => void }): ReactNode {
  const { form, place } = props;
  return (
    <li className="place">
      <button type="button" className="place-button" data-place={placeKey(place)} aria-label={`Place here: "${nameOf(form, props.movingId)}", ${placeWords(form, place)}`} onClick={() => props.onPlace(place)}>
        Place here
      </button>
    </li>
  );
}
