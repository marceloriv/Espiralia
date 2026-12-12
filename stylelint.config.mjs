export default {
  extends: ['stylelint-config-standard', 'stylelint-config-css-modules'],
  referenceFiles: ['src/index.css', 'src/components/agenda/fullcalendar-palette.css'],
  rules: {
    // Validación de tokens CSS, animaciones y selectores duplicados.
    'no-unknown-custom-properties': true,
    'no-unknown-animations': true,
    'no-duplicate-selectors': true,

    // Replica css:S9449: prohíbe `transition: all` y `transition-property: all`.
    'declaration-property-value-disallowed-list': {
      '/^transition(-property)?$/': [String.raw`/^all\b/i`, String.raw`/\ball\b/i`],
    },

    // Evita falsos positivos con `-webkit-line-clamp` + `-webkit-box-orient` y `-webkit-backdrop-filter` (Safari).
    'property-no-vendor-prefix': [
      true,
      { ignoreProperties: ['line-clamp', 'box-orient', 'backdrop-filter', '-webkit-backdrop-filter'] },
    ],

    // Convenciones previas del proyecto (CSS Modules en camelCase y formato CSS existente).
    'selector-class-pattern': null,
    'keyframes-name-pattern': null,
    'custom-property-pattern': null,
    'value-keyword-case': null,
    'alpha-value-notation': null,
    'color-function-alias-notation': null,
    'color-function-notation': null,
    'color-hex-length': null,
    'media-feature-range-notation': null,
    'comment-empty-line-before': null,
    'rule-empty-line-before': null,
    'custom-property-empty-line-before': null,
    'declaration-empty-line-before': null,
    'at-rule-empty-line-before': null,
    'no-descending-specificity': null,
    'shorthand-property-no-redundant-values': null,
    'declaration-block-no-redundant-longhand-properties': null,
    'selector-not-notation': null,
    'property-no-deprecated': null,
    'length-zero-no-unit': null,
    'font-family-name-quotes': null,
    'keyframe-selector-notation': null,
  },
};
