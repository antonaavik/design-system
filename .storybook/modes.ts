// The brands and themes, read from the variable rules so they are listed in one place only.
import rules from '../variables/rules.json' with { type: 'json' };

const slug = (name: string) => name.toLowerCase().replace(/\s+/g, '-');
const options = (modes: string[]) => modes.map((title) => ({ value: slug(title), title }));

export const brands = options(rules.collections.Brand.modes);
export const themes = options(rules.collections.Semantic.modes);
