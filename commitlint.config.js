/** @type {import('@commitlint/types').UserConfig} */
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',     // new feature
        'fix',      // bug fix
        'docs',     // docs only
        'style',    // formatting, no logic change
        'refactor', // code change that neither fixes a bug nor adds a feature
        'perf',     // performance improvement
        'test',     // adding tests
        'build',    // build system or dependency changes
        'ci',       // CI/CD changes
        'chore',    // other changes
        'revert',   // reverts a previous commit
      ],
    ],
    'subject-max-length': [2, 'always', 100],
  },
}
