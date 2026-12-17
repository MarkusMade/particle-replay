import tseslint from 'typescript-eslint';

export default [
  ...tseslint.configs.recommended,
  { ignores: ['dist/**', 'public/data/**', 'ParticleReplay-Starter/**'] },
];
