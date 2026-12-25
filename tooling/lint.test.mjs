// Gives the linters bad component code and checks that they catch it, and good code to check that they allow it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';
import stylelint from 'stylelint';

const eslint = new ESLint();
const lintJs = async (code, filePath = 'components/sample/sample.tsx') => (await eslint.lintText(code, { filePath }))[0].messages.map((m) => m.ruleId ?? m.message);
const lintCss = async (declaration) => {
  const { results } = await stylelint.lint({ code: `.sample {\n  ${declaration}\n}\n`, codeFilename: 'components/sample/sample.module.css' });
  return results[0].warnings.map((w) => w.rule);
};

test('the linters read component files', async () => {
  for (const file of ['components/button/button.tsx', 'components/button/button.test.tsx', 'components/button/button.stories.tsx', '.storybook/preview.tsx']) {
    assert.equal(await eslint.isPathIgnored(file), false, file);
  }
});

const badJs = {
  'image without a text alternative': ['export const A = () => <img src="a.png" />;', 'jsx-a11y/alt-text'],
  'click on an element that is not interactive': ['export const A = () => <div onClick={() => {}}>Save</div>;', 'jsx-a11y/click-events-have-key-events'],
  'field without a label': ['export const A = () => <label>Name</label>;', 'jsx-a11y/label-has-associated-control'],
  'hook called in a condition': ["import { useState } from 'react';\nexport const A = ({ on }: { on: boolean }) => { if (on) useState(1); return null; };", 'react-hooks/rules-of-hooks'],
  'inline style': ['export const A = () => <p style={{ margin: 0 }}>Hi</p>;', 'no-restricted-syntax'],
  'raw colour': ["export const colour = '#2563eb';", 'no-restricted-syntax'],
  'Brand variable': ["export const colour = 'var(--brand-primary-600)';", 'no-restricted-syntax'],
  'brand name': ["export const isGreen = (brand: string) => brand === 'insurance';", 'no-restricted-syntax'],
};
for (const [name, [code, rule]] of Object.entries(badJs)) {
  test(`catches: ${name}`, async () => assert.ok((await lintJs(code)).includes(rule)));
}

const badCss = {
  'raw colour': 'color: #2563eb;',
  'named colour': 'color: red;',
  'colour function': 'background: rgb(0 0 0 / 50%);',
  'colour inside a border': 'border: 1px solid #ccc;',
  'raw size': 'padding: 12px;',
  'raw size next to a variable': 'padding: var(--padding-control-y) 12px;',
  'raw size inside calc': 'padding: calc(var(--padding-control) + 4px);',
  'raw text size': 'font-size: 1rem;',
  'unitless line height': 'line-height: 1.5;',
  'raw corner radius': 'border-radius: 8px;',
  'Brand variable': 'color: var(--brand-primary-600);',
  'Primitives variable': 'gap: var(--primitives-size-8);',
  'variable that does not exist': 'color: var(--accent-defualt);',
  '!important': 'color: var(--text-default) !important;',
};
for (const [name, css] of Object.entries(badCss)) {
  test(`catches in CSS: ${name}`, async () => assert.notDeepEqual(await lintCss(css), []));
}

test('allows good code', async () => {
  assert.deepEqual(await lintJs('export const A = () => <button type="button">Save</button>;'), []);
  for (const css of [
    'color: var(--text-default);',
    'background: var(--accent-default);',
    'background: none;',
    'padding: var(--padding-control-y) var(--padding-control);',
    'padding: 0;',
    'min-block-size: var(--size-touch-min);',
    'inline-size: 100%;',
    'border: 1px solid var(--border-default);',
    'outline: 2px solid var(--border-focus);',
    'outline-offset: 2px;',
    'border-radius: var(--radius-control);',
    'font-size: var(--font-size-control);',
  ]) assert.deepEqual(await lintCss(css), [], css);
});
