// Shows every variable a component may use, read from css/tokens.css, so new ones appear by themselves.
import type { Meta, StoryObj } from '@storybook/react-vite';
import styles from './tokens.module.css';

const names = () => {
  const found = new Set<string>();
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (!(rule instanceof CSSStyleRule) || !/:root|data-(brand|theme)/.test(rule.selectorText)) continue;
      for (const name of rule.style) if (/^--(?!brand-|primitives-)/.test(name)) found.add(name);
    }
  }
  return [...found];
};

function Tokens() {
  const computed = getComputedStyle(document.documentElement);
  const tokens = names().map((name) => ({ name, value: computed.getPropertyValue(name).trim() }));
  const isColour = (value: string) => /^#|^rgb/.test(value);
  const groups = [
    { title: 'Colours', tokens: tokens.filter((t) => isColour(t.value)) },
    { title: 'Sizes', tokens: tokens.filter((t) => !isColour(t.value)) },
  ];
  return (
    <main className={styles.page}>
      <h1>Variables for components</h1>
      {groups.map((group) => (
        <section key={group.title}>
          <h2>{group.title}</h2>
          <ul className={styles.list}>
            {group.tokens.map(({ name, value }) => (
              <li key={name} className={styles.item}>
                {isColour(value) ? (
                  <span className={styles.swatch} style={{ background: `var(${name})` }} />
                ) : (
                  <span className={styles.bar} style={{ inlineSize: `min(var(${name}), 100%)` }} />
                )}
                <code>{name}</code>
                <span className={styles.value}>{value}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

const meta: Meta<typeof Tokens> = { title: 'Variables', component: Tokens, parameters: { layout: 'fullscreen', controls: { disable: true } } };
export default meta;

export const Overview: StoryObj<typeof Tokens> = {
  // The values depend on the brand and theme, so it is drawn again when they change.
  render: (_, { globals }) => <Tokens key={`${globals.brand} ${globals.theme}`} />,
};
