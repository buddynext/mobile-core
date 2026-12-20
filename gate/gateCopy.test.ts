import { getUiStrings } from '../ui/uiStrings';
import { gateCopyFor } from './gateCopy';

const strings = getUiStrings();

describe('gateCopyFor', () => {
  it('offers Retry only when offline', () => {
    expect(gateCopyFor({ ok: false, reason: 'unreachable' }, 'Learnomy', strings).retry).toBe(true);
    for (const reason of ['wrong-site', 'contract-too-new', 'app-too-old', 'app-disabled'] as const) {
      expect(gateCopyFor({ ok: false, reason }, 'Learnomy', strings).retry).toBe(false);
    }
  });

  it('names the product, never another one', () => {
    const copy = gateCopyFor({ ok: false, reason: 'app-disabled' }, 'Learnomy', strings);
    expect(copy.message).toContain('Learnomy');
    expect(`${copy.title} ${copy.message}`).not.toMatch(/BuddyNext|licen[cs]e|Pro/);
  });

  it('offline copy never says the app is off', () => {
    const copy = gateCopyFor({ ok: false, reason: 'unreachable' }, 'Eventonomy', strings);
    expect(`${copy.title} ${copy.message}`).not.toMatch(/not available|turned|disabled/i);
  });

  it("prefers the plugin's own disabled message", () => {
    const copy = gateCopyFor(
      { ok: false, reason: 'app-disabled', disabled: { code: 'x', message: 'Back on Monday.' } },
      'Jetonomy',
      strings
    );
    expect(copy.message).toBe('Back on Monday.');
  });

  it('uses translated strings when the app supplies them', () => {
    const copy = gateCopyFor({ ok: false, reason: 'wrong-site' }, 'Listora', {
      ...strings,
      gateWrongSiteTitle: 'Este sitio no usa la app {product}',
    });
    expect(copy.title).toBe('Este sitio no usa la app Listora');
  });
});

describe('new components hold no literal copy', () => {
  it.each(['GateScreen.tsx', 'AvailableOnWebsite.tsx', 'WebsiteRow.tsx'])('%s', (file) => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const source: string = require('fs').readFileSync(require('path').join(__dirname, '../ui', file), 'utf8');
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    // JSX text between tags, or a quoted label/title prop.
    expect(code).not.toMatch(/>\s*[A-Za-z][^<>{}]*</);
    expect(code).not.toMatch(/(label|title|message)=["'][^"']+["']/);
  });
});
