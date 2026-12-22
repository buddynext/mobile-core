/**
 * ESLint flat-config preset for every Wbcom app. Rules only: the app brings its own parser
 * (typescript-eslint) and spreads this after it.
 *
 *   // eslint.config.js
 *   const kit = require('@buddynext/mobile-core/tooling/eslint.preset');
 *   module.exports = [...tseslint.configs.recommended, ...kit];
 */

'use strict';

/** Subpaths an app may import; everything else goes through the package root. */
const KIT_SUBPATHS = ['ui', 'login', 'offline', 'push', 'brand', 'theme/ThemeProvider', 'auth/appSession', 'ui/uiStrings'];

const rules = {
  // One door into the kit (index.ts), plus the RN subpaths listed above.
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          regex: `^@buddynext/mobile-core/(?!(?:${KIT_SUBPATHS.join('|')})$).+`,
          message: 'Import from @buddynext/mobile-core (or an allowed subpath), never from kit internals.',
        },
      ],
    },
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: 'Literal[value=/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/]',
      message: 'No raw colours: read a theme token (useColors()).',
    },
    {
      // Bare `left`/`right` are left out on purpose: the selector cannot tell a style key
      // from a prop or field of that name (the BuddyNext app's lint learned this first).
      selector:
        'Property[key.name=/^(marginLeft|marginRight|paddingLeft|paddingRight|borderLeftWidth|borderRightWidth|borderTopLeftRadius|borderTopRightRadius|borderBottomLeftRadius|borderBottomRightRadius)$/]',
      message: 'Use the logical property (marginStart, paddingEnd, ...) so the layout mirrors in RTL.',
    },
    {
      selector: "Property[key.name='textAlign'][value.value=/^(left|right)$/]",
      message: "Use textAlign 'start'/'end' so text aligns correctly in RTL.",
    },
    {
      selector: "JSXElement[openingElement.name.name='ScrollView'] CallExpression[callee.property.name='map']",
      message: 'A list inside ScrollView renders every row: use FlatList or FlashList.',
    },
  ],
};

module.exports = [{ files: ['**/*.{js,jsx,ts,tsx}'], rules }];
module.exports.rules = rules;
module.exports.KIT_SUBPATHS = KIT_SUBPATHS;
