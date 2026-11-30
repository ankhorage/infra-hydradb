import { createKnipConfig } from '@ankhorage/devtools/knip';

const config = createKnipConfig({
  ignoreFiles: [
    '.prettierrc.js',
    'eslint.config.mjs',
    'eslint.local.config.mjs',
    'paradox.config.ts',
    'prettier.local.config.js',
  ],
});

export default {
  ...config,
  ignoreFiles: config.ignoreFiles?.filter((file) => file !== '.agents/skills/*/scripts/*.ts'),
};
