// Sizes and colours come from variables. 0, percentages and keywords such as auto are fine.
const sized = ['/^(padding|margin|gap|row-gap|column-gap|inset)/', '/^(min-|max-)?(width|height|inline-size|block-size)$/', '/radius$/', 'font-size', 'line-height'];
const coloured = ['/color$/', 'fill', 'stroke', 'background', 'box-shadow', 'outline', '/^border(-(top|right|bottom|left|block|inline)(-(start|end))?)?$/'];

export default {
  extends: 'stylelint-config-standard',
  plugins: ['stylelint-declaration-strict-value'],
  referenceFiles: ['css/tokens.css'],
  rules: {
    'selector-class-pattern': null,
    'no-unknown-custom-properties': true,
    'color-no-hex': true,
    'color-named': 'never',
    'function-disallowed-list': ['/^(rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?$/'],
    'declaration-no-important': true,
    'declaration-property-value-disallowed-list': { '/.*/': ['/--(brand|primitives)-/'] },
    'declaration-property-unit-disallowed-list': Object.fromEntries(sized.map((p) => [p, ['px', 'rem', 'em']])),
    'scale-unlimited/declaration-strict-value': [
      [...sized, ...coloured.filter((p) => /color|fill|stroke/.test(p))],
      { ignoreValues: ['0', 'auto', 'none', 'inherit', 'transparent', 'currentcolor', 'fit-content', 'min-content', 'max-content', '/%$/'], disableFix: true, expandShorthand: false },
    ],
  },
};
