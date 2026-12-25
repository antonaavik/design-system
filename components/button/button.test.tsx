import { createRef } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cdp, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { brands, themes } from '../../.storybook/modes';
import { Button, type ButtonProps } from './button';

const variants = ['primary', 'secondary', 'tertiary', 'destructive'] as const;
const sizes = ['medium', 'small'] as const;
const modes = brands.flatMap((brand) => themes.map((theme) => ({ brand: brand.value, theme: theme.value })));
const root = document.documentElement;

const setMode = (mode: { brand: string; theme: string } | undefined) => {
  root.dataset.brand = mode?.brand;
  root.dataset.theme = mode?.theme;
};

afterEach(() => {
  setMode(modes[0]);
  root.style.fontSize = '';
});

// What a variable looks like in the current brand and theme.
const resolve = (property: 'color' | 'height', name: string) => {
  const probe = document.createElement('div');
  probe.style.setProperty(property, `var(${name})`);
  document.body.append(probe);
  const value = getComputedStyle(probe)[property];
  probe.remove();
  return value;
};
const colour = (name: string) => resolve('color', name);
const pixels = (name: string) => parseFloat(resolve('height', name));

const none = 'rgba(0, 0, 0, 0)';
const fill = (element: Element) => getComputedStyle(element).backgroundColor;
const height = (element: Element) => element.getBoundingClientRect().height;

const luminance = (rgb: string) => {
  const [r = 0, g = 0, b = 0] = (rgb.match(/[\d.]+/g) ?? []).map((part) => {
    const value = Number(part) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// The field gives the keyboard a place to start and the mouse a place to rest.
const setup = async (props: Partial<ButtonProps> = {}) => {
  const screen = await render(
    <div style={{ display: 'grid', justifyItems: 'start', gap: '60px', padding: '60px' }}>
      <input aria-label="Before" />
      <Button {...props}>{props.children ?? 'Save changes'}</Button>
    </div>,
  );
  const field = screen.getByRole('textbox');
  await userEvent.click(field);
  return { screen, field, button: screen.getByRole('button').element() };
};

describe('what it does', () => {
  test('a click activates it', async () => {
    const onClick = vi.fn();
    const { button } = await setup({ onClick });
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('Tab reaches it, and Enter and Space activate it', async () => {
    const onClick = vi.fn();
    const { button } = await setup({ onClick });
    await userEvent.tab();
    expect(document.activeElement).toBe(button);
    await userEvent.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('[Space]');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  test('disabled, it cannot be focused or activated', async () => {
    const onClick = vi.fn();
    const { button } = await setup({ onClick, disabled: true });
    await userEvent.tab();
    expect(document.activeElement).not.toBe(button);
    await userEvent.click(button, { force: true });
    expect(onClick).not.toHaveBeenCalled();
  });

  test('it submits a form only when asked to', async () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    const screen = await render(
      <form onSubmit={onSubmit}>
        <Button>Show more</Button>
        <Button type="submit">Save changes</Button>
      </form>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  test('it passes the ref and other attributes to the button', async () => {
    const ref = createRef<HTMLButtonElement>();
    const { button } = await setup({ ref, id: 'save', className: 'extra', 'aria-describedby': 'why' });
    expect(ref.current).toBe(button);
    expect(button.id).toBe('save');
    expect(button.classList.contains('extra')).toBe(true);
    expect(button.getAttribute('aria-describedby')).toBe('why');
  });
});

describe('colours', () => {
  test.each([
    { variant: 'primary', rest: '--accent-default', hover: '--accent-hover', pressed: '--accent-pressed', text: '--text-on-solid', disabled: '--bg-disabled' },
    { variant: 'secondary', rest: null, hover: '--bg-hover', pressed: '--bg-pressed', text: '--text-default', disabled: '--bg-disabled' },
    { variant: 'tertiary', rest: null, hover: '--bg-hover', pressed: '--bg-pressed', text: '--text-default', disabled: null },
    { variant: 'destructive', rest: '--danger-solid', hover: '--danger-solid-hover', pressed: '--danger-solid-pressed', text: '--text-on-solid', disabled: '--bg-disabled' },
  ] as const)('$variant follows the mouse, and ignores it when disabled', async ({ variant, rest, hover, pressed, text, disabled }) => {
    const { button, screen, field } = await setup({ variant });
    expect(fill(button)).toBe(rest ? colour(rest) : none);
    expect(getComputedStyle(button).color).toBe(colour(text));
    await userEvent.hover(button);
    expect(fill(button)).toBe(colour(hover));
    await userEvent.pointer({ target: button, keys: '[MouseLeft>]' });
    expect(fill(button)).toBe(colour(pressed));
    await userEvent.pointer('[/MouseLeft]');
    await userEvent.hover(field);

    await screen.rerender(<Button variant={variant} disabled>Save changes</Button>);
    const off = screen.getByRole('button').element();
    const offFill = disabled ? colour(disabled) : none;
    expect(fill(off)).toBe(offFill);
    expect(getComputedStyle(off).color).toBe(colour('--text-disabled'));
    await userEvent.hover(off);
    expect(fill(off)).toBe(offFill);
  });

  test.each(modes)('text and focus ring are easy to see in $brand $theme', async (mode) => {
    setMode(mode);
    for (const variant of variants) {
      const { button, screen } = await setup({ variant });
      const text = () => getComputedStyle(button).color;
      const page = fill(document.body);
      expect(contrast(text(), fill(button) === none ? page : fill(button)), `${variant} default`).toBeGreaterThanOrEqual(4.5);
      await userEvent.tab();
      expect(contrast(getComputedStyle(button).outlineColor, page), `${variant} focus ring`).toBeGreaterThanOrEqual(3);
      await userEvent.hover(button);
      expect(contrast(text(), fill(button)), `${variant} hover`).toBeGreaterThanOrEqual(4.5);
      await userEvent.pointer({ target: button, keys: '[MouseLeft>]' });
      expect(contrast(text(), fill(button)), `${variant} pressed`).toBeGreaterThanOrEqual(4.5);
      await userEvent.pointer('[/MouseLeft]');
      await screen.unmount();
    }
  });
});

describe('focus ring', () => {
  test.each(variants)('%s shows it for the keyboard, without changing size or colours', async (variant) => {
    const { button } = await setup({ variant });
    const before = { fill: fill(button), box: button.getBoundingClientRect().toJSON() };
    await userEvent.tab();
    expect(document.activeElement).toBe(button);
    const style = getComputedStyle(button);
    expect(style.outlineStyle).toBe('solid');
    expect(style.outlineWidth).toBe('2px');
    expect(style.outlineOffset).toBe('2px');
    expect(style.outlineColor).toBe(colour('--border-focus'));
    expect({ fill: fill(button), box: button.getBoundingClientRect().toJSON() }).toEqual(before);
    await userEvent.hover(button);
    expect(getComputedStyle(button).outlineStyle).toBe('solid');
  });

  test('a mouse click does not show it', async () => {
    const { button } = await setup();
    await userEvent.click(button);
    expect(document.activeElement).toBe(button);
    expect(getComputedStyle(button).outlineStyle).toBe('none');
  });
});

describe('size', () => {
  test.each(modes)('it is high enough in $brand $theme', async (mode) => {
    setMode(mode);
    const medium = await setup();
    expect(height(medium.button)).toBeGreaterThanOrEqual(pixels('--size-touch-min'));
    await medium.screen.unmount();
    const small = await setup({ size: 'small' });
    expect(height(small.button)).toBeGreaterThanOrEqual(pixels('--size-control-sm'));
  });

  test('the outline does not make it wider', async () => {
    const screen = await render(
      <>
        <Button variant="secondary">Save changes</Button>
        <Button variant="tertiary">Save changes</Button>
      </>,
    );
    const [outlined, plain] = screen.getByRole('button').elements();
    expect(outlined?.getBoundingClientRect().width).toBe(plain?.getBoundingClientRect().width);
  });

  test('a stretched one keeps its label in the centre', async () => {
    const screen = await render(
      <div style={{ display: 'grid', inlineSize: '300px' }}>
        <Button>Save changes</Button>
      </div>,
    );
    const box = screen.getByRole('button').element().getBoundingClientRect();
    const label = screen.getByText('Save changes').element().getBoundingClientRect();
    expect(box.width).toBe(300);
    expect(label.left + label.width / 2).toBeCloseTo(box.left + box.width / 2, 0);
  });

  test.each(sizes)('a label that does not fit %s stays on one line and is still read in full', async (size) => {
    const name = 'Save changes and send them to everyone';
    const screen = await render(
      <div style={{ inlineSize: '120px' }}>
        <Button size={size}>Save</Button>
        <Button size={size}>{name}</Button>
      </div>,
    );
    const short = screen.getByRole('button', { name: 'Save', exact: true }).element();
    const long = screen.getByRole('button', { name, exact: true }).element();
    const label = screen.getByText(name).element();
    expect(long.getBoundingClientRect().width).toBeLessThanOrEqual(120);
    expect(height(long)).toBe(height(short));
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    expect(getComputedStyle(label).textOverflow).toBe('ellipsis');
  });

  test.each(sizes)('%s grows with enlarged text and shows the whole label', async (size) => {
    const { button, screen } = await setup({ size });
    const before = height(button);
    root.style.fontSize = '200%';
    const label = screen.getByText('Save changes').element();
    expect(height(button)).toBeGreaterThan(before);
    expect(height(button)).toBeGreaterThanOrEqual(height(label));
    expect(label.scrollHeight).toBeLessThanOrEqual(label.clientHeight);
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
  });
});

describe('on other devices', () => {
  test.each(variants)('in high contrast mode, %s keeps its edge and focus ring', async (variant) => {
    const { button } = await setup({ variant });
    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    try {
      await expect.poll(() => matchMedia('(forced-colors: active)').matches).toBe(true);
      await userEvent.tab();
      const edge = getComputedStyle(button, '::before');
      expect(edge.borderTopStyle).toBe('solid');
      expect([none, fill(document.body)]).not.toContain(edge.borderTopColor);
      const ring = getComputedStyle(button);
      expect(ring.outlineStyle).toBe('solid');
      expect([none, fill(document.body)]).not.toContain(ring.outlineColor);
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: '' }] });
    }
  });

  test.each(sizes)('on a touch screen, the tap area of %s is high enough', async (size) => {
    const { button } = await setup({ size });
    // Keeps the size of the window and only changes the kind of device.
    const { innerWidth: width, innerHeight: windowHeight } = window.top ?? window;
    const emulate = async (touch: boolean) => {
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 1 });
      await cdp().send('Emulation.setDeviceMetricsOverride', { width, height: windowHeight, deviceScaleFactor: 0, mobile: touch });
    };
    await emulate(true);
    try {
      await expect.poll(() => matchMedia('(any-pointer: coarse)').matches).toBe(true);
      const box = button.getBoundingClientRect();
      const reach = pixels('--size-touch-min') / 2 - 0.5;
      const middle = box.top + box.height / 2;
      for (const y of [middle - reach, middle, middle + reach]) {
        expect(button.contains(document.elementFromPoint(box.left + box.width / 2, y)), `tap at ${y - middle}px from the middle`).toBe(true);
      }
    } finally {
      await emulate(false);
    }
  });
});
