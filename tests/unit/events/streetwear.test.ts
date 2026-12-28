import { describe, expect, it } from 'vitest';
import street from '@region/content/carnival/street.json';
import { OUTFITS, sharesOn } from '../../../src/game/events/carnival/streetwear';
import { wear } from '../../../src/game/events/shared/crowd/wear';

describe('costumes on ordinary people', () => {
  it('are worn on 11 November of every year and from the Thursday before the parade up to it', () => {
    for (const day of ['2005-11-11', '2006-11-11', '2006-02-23', '2006-02-25', '2006-02-27']) expect(sharesOn(street, day, 12), day).not.toBeNull();
    for (const day of ['2005-11-10', '2005-11-12', '2006-02-22', '2006-02-28', '2006-07-15']) expect(sharesOn(street, day, 12), day).toBeNull();
    expect(sharesOn(street, '2005-11-11', 5)).toBeNull();
  });
  it('are more frequent in the old town', () => {
    for (const d of street.days) expect(d.heart).toBeGreaterThan(d.share);
  });
  it('hang on head and chest only, and weigh little', () => {
    for (const o of OUTFITS) {
      const triangles = [...o.head, ...(o.chest ?? [])].reduce((n, name) => n + wear(name).getAttribute('position').count / 3, 0);
      expect(triangles, o.head.join()).toBeLessThan(5000);
    }
  });
});
