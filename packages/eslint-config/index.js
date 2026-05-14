/** @type {import('eslint').Linter.Config} */
module.exports = {
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint', 'import'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended-type-checked',
  ],
  rules: {
    // No 'any' — use 'unknown' and narrow
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unsafe-assignment': 'error',
    '@typescript-eslint/no-unsafe-call': 'error',
    '@typescript-eslint/no-unsafe-member-access': 'error',
    '@typescript-eslint/no-unsafe-return': 'error',

    // Enforce provider abstraction — direct SDK imports only allowed in lib/ai/providers/
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['@anthropic-ai/sdk', '@ai-sdk/anthropic'],
            message:
              'Import from lib/ai/index instead of calling providers directly.',
          },
          {
            group: ['openai', '@ai-sdk/openai'],
            message:
              'Import from lib/ai/index instead of calling providers directly.',
          },
          {
            group: ['@google/generative-ai', '@ai-sdk/google'],
            message:
              'Import from lib/ai/index instead of calling providers directly.',
          },
          {
            group: ['groq-sdk', '@ai-sdk/groq'],
            message:
              'Import from lib/ai/index instead of calling providers directly.',
          },
        ],
      },
    ],

    // Import order
    'import/order': [
      'warn',
      {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling'],
        'newlines-between': 'always',
        alphabetize: { order: 'asc' },
      },
    ],

    // Misc
    'no-console': ['warn', { allow: ['warn', 'error'] }],
    '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
  },
  overrides: [
    {
      // Provider files are allowed to import SDKs directly
      files: ['**/lib/ai/providers/**', '**/src/providers/**'],
      rules: { 'no-restricted-imports': 'off' },
    },
    {
      // Test files can be more relaxed
      files: ['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts'],
      rules: {
        '@typescript-eslint/no-unsafe-assignment': 'off',
        'no-console': 'off',
      },
    },
  ],
}
