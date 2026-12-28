import { toEditable, toStored } from './storedHtml';

describe('stored HTML in an edit box', () => {
  it('sends a typed "<" encoded unless it opens a tag the site keeps', () => {
    expect(toStored('a<b & c')).toBe('a&lt;b & c');
    expect(toStored('5<6 and 7>6')).toBe('5&lt;6 and 7>6');
    expect(toStored('a <b and c> d, Array<string>')).toBe('a &lt;b and c> d, Array&lt;string>');
    const markup = 'x <em>y</em> <a href="https://ex.test/?a=1&amp;b=2">z</a><br><img src="i.jpg" alt=""> <!-- n -->';
    expect(toStored(markup)).toBe(markup);
  });

  it('shows stored text as typed and keeps its tags and attributes', () => {
    expect(toEditable('Bread &amp; cheese 5 &lt; 6 <em>hi</em>')).toBe('Bread & cheese 5 < 6 <em>hi</em>');
    expect(toEditable('<a href="/?a=1&amp;b=2">q &lt;3</a>')).toBe('<a href="/?a=1&amp;b=2">q <3</a>');
    expect(toEditable(null)).toBe('');
  });

  it('shows an "&" before a letter or digit as typed, and keeps a typed entity as text', () => {
    expect(toEditable('R&amp;D at AT&amp;T, B&amp;9')).toBe('R&D at AT&T, B&9');
    expect(toEditable('&amp;lt; and &amp;#39; and &amp;amp;')).toBe('&amp;lt; and &amp;#39; and &amp;amp;');
  });

  it.each(['write &lt;b&gt; for bold', '&amp;lt;b&amp;gt;', 'a &lt;!-- b', '&lt;img src="x" alt="y"&gt;'])(
    'never turns encoded text into markup: %s',
    (stored) => expect(toStored(toEditable(stored))).toBe(stored)
  );
});
