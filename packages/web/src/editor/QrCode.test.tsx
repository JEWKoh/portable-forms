// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { encode } from 'uqr';
import { cleanup, mount, text } from '../testing/dom';
import { modulesOf } from '../testing/qr';
import { QrCode } from './QrCode';

afterEach(cleanup);

const LINK = 'https://example.org/forms/#/f/form-aaaa-0001';

describe('QR code of the link (F-QRC-01)', () => {
  it('T-QRC-001: the modules drawn are the modules of the code made from exactly this link', async () => {
    const view = await mount(<QrCode text={LINK} />);
    const svg = view.querySelector('svg') as SVGElement;
    expect(modulesOf(svg)).toEqual(encode(LINK).data);
  });

  it('T-QRC-001: another link gives another code, and a longer link gives a larger one', async () => {
    const a = await mount(<QrCode text={LINK} />);
    const b = await mount(<QrCode text={`${LINK}2`} />);
    const long = await mount(<QrCode text={`${LINK}/${'x'.repeat(200)}`} />);
    expect(modulesOf(a.querySelector('svg') as Element)).not.toEqual(modulesOf(b.querySelector('svg') as Element));
    expect(modulesOf(long.querySelector('svg') as Element).length).toBeGreaterThan(modulesOf(a.querySelector('svg') as Element).length);
  });

  it('T-QRC-001: the SVG has a role, a title that is the text alternative, a quiet zone of 4 modules, and nothing the page policy forbids', async () => {
    const view = await mount(<QrCode text={LINK} />);
    const svg = view.querySelector('svg') as SVGElement;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.querySelector('title')?.textContent).toBe('QR code of the link to this form');
    expect(svg.getAttribute('aria-labelledby')).toBe(svg.querySelector('title')?.id);
    const size = encode(LINK).size;
    expect(svg.getAttribute('viewBox')).toBe(`0 0 ${size + 8} ${size + 8}`);
    expect(svg.querySelector('script, style, image, foreignObject')).toBeNull();
    for (const el of [svg, ...svg.querySelectorAll('*')]) {
      expect(el.hasAttribute('style'), el.tagName).toBe(false);
      expect([...el.attributes].filter((a) => a.name.startsWith('on')), el.tagName).toEqual([]);
      expect(el.getAttribute('href')).toBeNull();
    }
    expect(text(view)).toContain('QR code of the link to this form');
  });

  it('T-QRC-001: a link that is too long for a code gives a sentence and no code', async () => {
    const view = await mount(<QrCode text={`${LINK}/${'x'.repeat(6000)}`} />);
    expect(view.querySelector('svg')).toBeNull();
    expect(text(view)).toContain('The link is too long for a QR code.');
  });
});
