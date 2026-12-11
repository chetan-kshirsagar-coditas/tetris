import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'
import sunset from "@coditas-ai/sunset-ui/eslint"

export default tseslint.config(
  { ignores: ['dist'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['**/*.{jsx,tsx}'],
    languageOptions: { parser: tseslint.parser },
    ...sunset.configs.recommended,
  },
  {
    files: ['api/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
)
