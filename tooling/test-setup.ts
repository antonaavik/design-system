// Gives component tests the same variables and font as Storybook.
import '@fontsource-variable/inter';
import '../css/tokens.css';
import '../.storybook/preview.css';
import { brands, themes } from '../.storybook/modes.ts';

document.documentElement.dataset.brand = brands[0]?.value;
document.documentElement.dataset.theme = themes[0]?.value;
