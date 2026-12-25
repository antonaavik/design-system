import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import react from '@vitejs/plugin-react';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import { brands, themes } from './.storybook/modes.ts';

// A new object each time, because Vitest changes the one it gets.
const browser = () => ({ enabled: true, headless: true, provider: playwright(), instances: [{ browser: 'chromium' as const }] });

export default defineConfig({
  test: {
    projects: [
      { plugins: [react()], test: { name: 'components', include: ['components/**/*.test.tsx'], setupFiles: ['tooling/test-setup.ts'], browser: browser() } },
      // Every story is opened and checked for accessibility in each brand and theme.
      ...brands.flatMap((brand) =>
        themes.map((theme) => ({
          plugins: [storybookTest({ configDir: '.storybook' })],
          test: {
            name: `stories ${brand.value} ${theme.value}`,
            browser: browser(),
            env: { STORYBOOK_BRAND: brand.value, STORYBOOK_THEME: theme.value },
          },
        })),
      ),
    ],
  },
});
