// This file is part of Trackbed, licensed under AGPLv3 or later. See LICENSE.
//
// ESLint finds mistakes and lines that do too much. Prettier decides the layout.

import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: [
      'upstream/',
      'content/',
      'dist/',
      'artifacts/',
      'evidence/',
      'test-results/',
      '.dotnet/',
      '.wrangler/',
      'web/vendor/',
      'web/assets/',
      'web/assets-high/',
      '**/bin/',
      '**/obj/',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { globals: { ...globals.browser, ...globals.node, ...globals.worker } },
    rules: {
      'one-var': ['error', 'never'],
      curly: ['error', 'all'],
      'no-sequences': 'error',
      'no-var': 'error',
      'prefer-const': ['error', { destructuring: 'all' }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      // A function does one thing. One that must be longer says why beside it, in a TODO with the way out.
      'max-lines-per-function': ['error', { max: 100, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // These run code inside the page. The page offers `trackbed`; the others are left there by the test itself.
    files: ['tests/**/*.mjs'],
    languageOptions: {
      globals: { trackbed: 'readonly', speed: 'readonly', hitches: 'readonly', undo: 'readonly' },
    },
  },
];
