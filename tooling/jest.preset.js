/**
 * Jest preset for pure-logic tests in every Wbcom app (node, ts-jest). Screens are covered
 * by the pure decision they render, as in the kit.
 *
 *   // jest.config.js
 *   module.exports = { ...require('@buddynext/mobile-core/tooling/jest.preset') };
 */

'use strict';

module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/.expo/', '/dist/'],
};
