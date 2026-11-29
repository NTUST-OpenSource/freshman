export default {
  extends: ['stylelint-config-standard', 'stylelint-config-html/astro'],
  rules: {
    'selector-class-pattern': [
      '^[a-z][a-z0-9]*(-[a-z0-9]+)*(__[a-z0-9]+(-[a-z0-9]+)*)?(--[a-z0-9]+(-[a-z0-9]+)*)?$',
      { message: 'Use block__element--modifier in kebab-case' },
    ],
    'alpha-value-notation': 'number',
    'hue-degree-notation': 'number',
    'value-keyword-case': [
      'lower',
      { camelCaseSvgKeywords: true, ignoreProperties: ['/^--font/'] },
    ],
    // the prefixed forms still serve Safari and older Chromium next to the standard ones
    'property-no-vendor-prefix': [
      true,
      {
        ignoreProperties: [
          '-webkit-mask',
          '-webkit-backdrop-filter',
          '-webkit-user-select',
          '-webkit-text-size-adjust',
        ],
      },
    ],
    // styles are grouped by component, so a later, less specific selector is expected
    'no-descending-specificity': null,
    // blank lines inside a block are left to the author
    'comment-empty-line-before': null,
    'custom-property-empty-line-before': null,
    'declaration-empty-line-before': null,
  },
  overrides: [
    {
      // Base.astro fills its department <style> through set:html, so the source is empty
      files: ['src/layouts/Base.astro'],
      rules: { 'no-empty-source': null },
    },
  ],
};
