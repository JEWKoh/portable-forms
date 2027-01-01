// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, mount } from '../testing/dom';
import { Row } from './Row';

afterEach(cleanup);

describe('question row', () => {
  it('F-FRM-01: the number and the label share one element, and the tag stands outside it so it never wraps with the label', async () => {
    const question = { id: 'q1', type: 'shortText', label: 'A very long question that needs more than one line on a phone', dataName: 'long', required: false } as never;
    const view = await mount(
      <ul>
        <Row question={question} number={3} level={0} tie={undefined} open={false} first={false} last={false} onOpen={() => undefined} onMove={() => undefined} />
      </ul>,
    );
    const head = view.querySelector('.row-head');
    expect(head?.querySelector('.row-num')?.textContent).toBe('3.');
    expect(head?.querySelector('.row-label')?.textContent).toContain('A very long question');
    expect(head?.querySelector('.row-tag')).toBeNull();
    expect(view.querySelector('.row-open > .row-tag')?.textContent).toBe('Short text');
  });
});
