/** RichText model: the HTML subset, whitespace, entities, linkify and the link/image URL decisions. */
import { decodeEntities, firstUrl, htmlToText, imageUrl, linkifyText, linkTarget, parsePlainText, parseRichHtml, soleUrl, withPlainNames, type RichInline } from './richTextModel';

describe('parseRichHtml', () => {
  it('builds paragraphs with bold, italic, links and line breaks, collapsing whitespace', () => {
    expect(parseRichHtml('<p>  Hello <strong>big</strong>\n <em>world</em><br/>  next <a href="https://x.test">link</a> </p>')).toEqual([
      {
        kind: 'paragraph',
        children: [
          { kind: 'text', text: 'Hello ' },
          { kind: 'strong', children: [{ kind: 'text', text: 'big' }] },
          { kind: 'text', text: ' ' },
          { kind: 'em', children: [{ kind: 'text', text: 'world' }] },
          { kind: 'br' },
          { kind: 'text', text: 'next ' },
          { kind: 'link', href: 'https://x.test', children: [{ kind: 'text', text: 'link' }] },
        ],
      },
    ]);
  });

  it('reads b/i as strong/em, unwraps spans and keeps text outside any tag', () => {
    expect(parseRichHtml('Lead <b>b</b> <i><span>i</span></i>')).toEqual([
      { kind: 'paragraph', children: [{ kind: 'text', text: 'Lead ' }, { kind: 'strong', children: [{ kind: 'text', text: 'b' }] }, { kind: 'text', text: ' ' }, { kind: 'em', children: [{ kind: 'text', text: 'i' }] }] },
    ]);
  });

  it('builds headings h1-h6, lists, nested lists and quotes', () => {
    const tree = parseRichHtml('<h1>T</h1><h3>S</h3><h6>x</h6><ul><li>One</li><li>Two<ol><li>a</li></ol></li></ul><blockquote><p>Q</p></blockquote>');
    expect(tree.map((b) => (b.kind === 'heading' ? b.level : b.kind))).toEqual([1, 3, 6, 'list', 'quote']);
    const list = tree[3] as Extract<(typeof tree)[number], { kind: 'list' }>;
    expect(list.ordered).toBe(false);
    expect(list.items).toHaveLength(2);
    expect(list.items[1].map((b) => b.kind)).toEqual(['paragraph', 'list']);
  });

  it('closes an open li or p when the next one starts', () => {
    const tree = parseRichHtml('<ul><li>a<li>b</ul><p>one<p>two');
    expect((tree[0] as { items: unknown[] }).items).toHaveLength(2);
    expect(tree.slice(1).map((b) => b.kind)).toEqual(['paragraph', 'paragraph']);
  });

  it('lifts images out of paragraphs, figures and links, with the aspect ratio when both sides are given', () => {
    expect(parseRichHtml('<p>Before<img src="https://x.test/a.jpg" alt="A cat" width="800" height="400">after</p><figure><a href="/x"><img src="/b.png"></a></figure>')).toEqual([
      { kind: 'paragraph', children: [{ kind: 'text', text: 'Before' }] },
      { kind: 'image', src: 'https://x.test/a.jpg', alt: 'A cat', width: 800, height: 400, aspectRatio: 2 },
      { kind: 'paragraph', children: [{ kind: 'text', text: 'after' }] },
      { kind: 'image', src: '/b.png', alt: '' },
    ]);
  });

  it('drops scripts, styles, iframes and comments with their content, and empty paragraphs', () => {
    expect(parseRichHtml('<p> </p><script>alert(1)</script><style>p{}</style><!-- c --><iframe src="x"><p>no</p></iframe><p>ok</p>')).toEqual([
      { kind: 'paragraph', children: [{ kind: 'text', text: 'ok' }] },
    ]);
  });

  it('decodes entities in text and attributes', () => {
    expect(decodeEntities('a &amp; b &lt;3 &#8217; &#x1F600; &nbsp;&unknown;')).toBe('a & b <3 ’ 😀 \u00a0&unknown;');
    expect(parseRichHtml('<a href="https://x.test/?a=1&amp;b=2">x</a>')[0]).toMatchObject({ children: [{ href: 'https://x.test/?a=1&b=2' }] });
  });

  it('never throws on broken markup', () => {
    expect(() => parseRichHtml('<p><strong>open <a href="x">a < b </em></div>')).not.toThrow();
    expect(parseRichHtml('')).toEqual([]);
  });
});

describe('plain text', () => {
  it('splits paragraphs on blank lines and keeps single newlines', () => {
    expect(parsePlainText('one\ntwo\n\nthree')).toEqual([
      { kind: 'paragraph', children: [{ kind: 'text', text: 'one' }, { kind: 'br' }, { kind: 'text', text: 'two' }] },
      { kind: 'paragraph', children: [{ kind: 'text', text: 'three' }] },
    ]);
  });

  it('htmlToText keeps paragraphs and list markers', () => {
    expect(htmlToText('<p>Hi &amp; welcome</p><ul><li>a</li><li>b</li></ul>')).toBe('Hi & welcome\n\n• a\n• b');
  });

  it('firstUrl leaves trailing punctuation out', () => {
    expect(firstUrl('see https://example.com/x. ok')).toBe('https://example.com/x');
    expect(firstUrl('none')).toBeNull();
  });
});

describe('linkifyText', () => {
  it('finds urls and emails; hashtags and mentions only when asked', () => {
    expect(linkifyText('Mail a@b.co or https://x.test/p#s #Tag @sam')).toEqual([
      { kind: 'text', text: 'Mail ' },
      { kind: 'email', text: 'a@b.co' },
      { kind: 'text', text: ' or ' },
      { kind: 'url', text: 'https://x.test/p#s' },
      { kind: 'text', text: ' #Tag @sam' },
    ]);
    expect(linkifyText('#Tag @sam.k!', { hashtags: true, mentions: true })).toEqual([
      { kind: 'hashtag', text: '#Tag', value: 'tag' },
      { kind: 'text', text: ' ' },
      { kind: 'mention', text: '@sam.k', value: 'sam.k' },
      { kind: 'text', text: '!' },
    ]);
  });
});

describe('linkTarget and imageUrl', () => {
  it('sends system links to the OS, http(s) to the browser, and resolves relative links on the site', () => {
    expect(linkTarget('mailto:a@b.co', 'ios')).toEqual({ kind: 'system', url: 'mailto:a@b.co' });
    expect(linkTarget('https://maps.apple.com/?q=x', 'ios')).toEqual({ kind: 'web', url: 'https://maps.apple.com/?q=x' });
    expect(linkTarget('https://maps.apple.com/?q=x', 'ios', undefined, ['maps'])).toEqual({ kind: 'system', url: 'https://maps.apple.com/?q=x' });
    expect(linkTarget('https://x.test/a', 'ios')).toEqual({ kind: 'web', url: 'https://x.test/a' });
    expect(linkTarget('/members/sam', 'ios', 'https://site.test')).toEqual({ kind: 'web', url: 'https://site.test/members/sam' });
  });

  it('content never opens otpauth:, and opens tel:/sms:/geo: only when opted in', () => {
    const all = ['mailto', 'tel', 'sms', 'maps'] as const;
    expect(linkTarget('otpauth://totp/x?secret=ABC', 'ios')).toBeNull();
    expect(linkTarget('otpauth://totp/x?secret=ABC', 'ios', 'https://site.test', all)).toBeNull();
    expect(linkTarget('tel:+19005550100', 'ios')).toBeNull();
    expect(linkTarget('sms:+19005550100', 'ios')).toBeNull();
    expect(linkTarget('geo:1,2', 'android')).toBeNull();
    expect(linkTarget('tel:+15551234', 'ios', undefined, ['tel'])).toEqual({ kind: 'system', url: 'tel:+15551234' });
    expect(linkTarget('mailto:a@b.co', 'ios', undefined, [])).toBeNull();
  });

  it('refuses anchors, scripts and relative links without a site', () => {
    expect(linkTarget('#top', 'ios', 'https://site.test')).toBeNull();
    expect(linkTarget('javascript:alert(1)', 'ios', 'https://site.test')).toBeNull();
    expect(linkTarget('/members/sam', 'ios')).toBeNull();
  });

  it('accepts http(s) or site-relative image sources only', () => {
    expect(imageUrl('https://cdn.test/a.jpg')).toBe('https://cdn.test/a.jpg');
    expect(imageUrl('/wp-content/a.jpg', 'https://site.test')).toBe('https://site.test/wp-content/a.jpg');
    expect(imageUrl('data:image/png;base64,xx', 'https://site.test')).toBeNull();
  });
});

describe('code', () => {
  it('keeps inline code as a code run, and a pre verbatim with its whitespace and newlines', () => {
    expect(parseRichHtml('<p>Run <code>npm  i</code></p>')).toEqual([
      { kind: 'paragraph', children: [{ kind: 'text', text: 'Run ' }, { kind: 'code', children: [{ kind: 'text', text: 'npm i' }] }] },
    ]);
    expect(parseRichHtml('<pre><code>\nif (a &lt; b) {\n    go();\n}\n</code></pre><p>after</p>')).toEqual([
      { kind: 'code', text: 'if (a < b) {\n    go();\n}' },
      { kind: 'paragraph', children: [{ kind: 'text', text: 'after' }] },
    ]);
    expect(parseRichHtml('<pre>a<br>  b</pre>')).toEqual([{ kind: 'code', text: 'a\n  b' }]);
    expect(parseRichHtml('<pre>  \n </pre>')).toEqual([]);
    expect(htmlToText('<p>x</p><pre>y\n  z</pre>')).toBe('x\n\ny\n  z');
  });
});

describe('soleUrl', () => {
  const para = (html: string) => (parseRichHtml(html)[0] as { children: RichInline[] }).children;
  it('finds a paragraph that is one bare URL or one link whose text is its URL', () => {
    expect(soleUrl(para('<p> https://x.test/a </p>'))).toBe('https://x.test/a');
    expect(soleUrl(para('<p><a href="https://x.test/a">https://x.test/a</a></p>'))).toBe('https://x.test/a');
  });
  it('is null for anything else', () => {
    expect(soleUrl(para('<p>see https://x.test/a</p>'))).toBeNull();
    expect(soleUrl(para('<p><a href="https://x.test/a">Read this</a></p>'))).toBeNull();
    expect(soleUrl(para('<p><strong>https://x.test/a</strong></p>'))).toBeNull();
    expect(soleUrl(para('<p>https://x.test/a https://x.test/b</p>'))).toBeNull();
  });
});

describe('withPlainNames', () => {
  it('reads names as typed at any depth, touches nothing else and leaves the given answer alone', () => {
    const answer = {
      items: [{ author: { display_name: 'Bea &amp; Co', user_name: 'bea' }, content: 'a &amp; b' }],
      nickname: 'I &lt;3 U', name: null, username_note: '&amp;',
    };
    expect(withPlainNames(answer)).toEqual({
      items: [{ author: { display_name: 'Bea & Co', user_name: 'bea' }, content: 'a &amp; b' }],
      nickname: 'I <3 U', name: null, username_note: '&amp;',
    });
    expect(answer.items[0]!.author.display_name).toBe('Bea &amp; Co');
    expect(withPlainNames('')).toBe('');
  });
});
