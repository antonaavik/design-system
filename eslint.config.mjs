import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import storybook from 'eslint-plugin-storybook';
import globals from 'globals';
import ts from 'typescript-eslint';
import rules from './variables/rules.json' with { type: 'json' };

const code = ['components/**/*.{ts,tsx}', '.storybook/*.{ts,tsx}', 'vitest.config.ts'];
const brands = rules.collections.Brand.modes.join('|');
const useCss = 'Put styles in the CSS Module, using variables from css/tokens.css.';

export default ts.config(
  { ignores: ['**/*', '!components/**', '!.storybook/**', '!vitest.config.ts'] },
  { files: code, extends: [js.configs.recommended, ts.configs.recommended, jsxA11y.flatConfigs.strict, reactHooks.configs.flat.recommended], languageOptions: { globals: globals.browser }, linterOptions: { reportUnusedDisableDirectives: 'error' } },
  ...storybook.configs['flat/recommended'],
  {
    files: ['components/**/*.{ts,tsx}'],
    ignores: ['**/*.test.tsx', '**/*.stories.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'JSXAttribute[name.name="style"]', message: useCss },
        { selector: 'Literal[value=/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|^(rgb|hsl|oklch)a?\\(/i]', message: useCss },
        { selector: 'Literal[value=/--(brand|primitives)-/]', message: 'Use Semantic or Layout variables only.' },
        { selector: `Literal[value=/^(${brands})$/i]`, message: 'Components must not know which brand is used.' },
      ],
    },
  },
);
