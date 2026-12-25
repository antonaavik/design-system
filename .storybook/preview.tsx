import type { Preview } from '@storybook/react-vite';
import '@fontsource-variable/inter';
import '../css/tokens.css';
import './preview.css';
import { brands, themes } from './modes';

const preview: Preview = {
  globalTypes: {
    brand: { description: 'Brand', toolbar: { title: 'Brand', icon: 'paintbrush', items: brands, dynamicTitle: true } },
    theme: { description: 'Theme', toolbar: { title: 'Theme', icon: 'contrast', items: themes, dynamicTitle: true } },
  },
  // The tests open every story once per brand and theme, and pass them in here.
  initialGlobals: {
    brand: import.meta.env.STORYBOOK_BRAND ?? brands[0]?.value,
    theme: import.meta.env.STORYBOOK_THEME ?? themes[0]?.value,
  },
  decorators: [
    (Story, { globals }) => {
      document.documentElement.dataset.brand = globals.brand;
      document.documentElement.dataset.theme = globals.theme;
      return <Story />;
    },
  ],
  parameters: {
    // An accessibility problem fails the test instead of only showing a warning.
    a11y: { test: 'error' },
    backgrounds: { disable: true },
  },
};
export default preview;
