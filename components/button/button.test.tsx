import { createRef } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { brands, themes } from '../../.storybook/modes.ts';
import { Button } from './button';

const variants = ['primary', 'secondary', 'tertiary', 'destructive'] as const;
const sizes = ['medium', 'small'] as const;
const modes = brands.flatMap((brand) => themes.map((theme) => ({ brand: brand.value, theme: theme.value })));

const root = document.documentElement;
const { brand: firstBrand, theme: firstTheme } = root.dataset;

afterEach(() => {
  root.dataset.brand = firstBrand;
  root.dataset.theme = firstTheme;
  root.style.fontSize = '';
});

const button = (name: string) => page.getByRole('button', { name, exact: true }).element() as HTMLButtonElement;
const height = (element: Element) => element.getBoundingClientRect().height;
const width = (element: Element) => element.getBoundingClientRect().width;
const fill = (element: Element) => getComputedStyle(element).backgroundColor;

// The colour or size a variable has now, as the browser reports it.
const resolve = (property: 'background-color' | 'height', name: string) => {
  const probe = document.createElement('div');
  probe.style.setProperty(property, `var(${name})`);
  document.body.append(probe);
  const value = getComputedStyle(probe).getPropertyValue(property);
  probe.remove();
  return value;
};
const colour = (name: string) => resolve('background-color', name);
const length = (name: string) => resolve('height', name);
const touchMin = () => parseFloat(length('--size-touch-min'));

const none = 'rgba(0, 0, 0, 0)';

// The ring is drawn by its own element, placed around the Button.
const ring = (element: Element) => {
  const found = element.querySelector('[aria-hidden="true"]');
  if (!found) throw new Error('The Button has no focus ring element.');
  return found;
};
const ringIsVisible = (element: Element) => ring(element).checkVisibility() && getComputedStyle(ring(element)).outlineStyle === 'solid';

// The outline of `secondary`, drawn over the edge of the Button.
const outline = (element: Element) => {
  const { borderWidth, borderStyle, borderColor, inset } = getComputedStyle(element, '::after');
  return { borderWidth, borderStyle, borderColor, inset };
};
const outlineIn = (borderColor: string) => ({ borderWidth: '1px', borderStyle: 'solid', borderColor, inset: '0px' });

const luminance = (value: string) => {
  const [r = 0, g = 0, b = 0] = (value.match(/[\d.]+/g) ?? []).map((part) => {
    const channel = Number(part) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};
const labelContrast = (element: Element) => {
  const behind = fill(element) === none ? fill(document.body) : fill(element);
  return contrast(getComputedStyle(element).color, behind);
};

describe('element', () => {
  test('is a button that does not submit a form unless asked to', async () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    await render(
      <form onSubmit={onSubmit}>
        <Button>Show more</Button>
        <Button type="submit">Save changes</Button>
      </form>,
    );
    await userEvent.click(button('Show more'));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.click(button('Save changes'));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  test('passes on the ref and other attributes', async () => {
    const ref = createRef<HTMLButtonElement>();
    await render(
      <Button ref={ref} name="action" value="save" className="mine" aria-label="Save changes to profile">
        Save changes
      </Button>,
    );
    const element = button('Save changes to profile');
    expect(ref.current).toBe(element);
    expect(element.name).toBe('action');
    expect(element.value).toBe('save');
    expect(element.classList.contains('mine')).toBe(true);
    expect(element.classList.length).toBeGreaterThan(1);
  });
});

describe('keyboard and focus', () => {
  test('Tab reaches it and shows the ring, Enter and Space activate it', async () => {
    const onClick = vi.fn();
    await render(<Button onClick={onClick}>Save changes</Button>);
    await userEvent.tab();
    const element = button('Save changes');
    expect(document.activeElement).toBe(element);
    expect(ringIsVisible(element)).toBe(true);
    await userEvent.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('[Space]');
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  test('a mouse click activates it without showing the ring', async () => {
    const onClick = vi.fn();
    await render(<Button onClick={onClick}>Save changes</Button>);
    await userEvent.click(button('Save changes'));
    expect(onClick).toHaveBeenCalledOnce();
    expect(ringIsVisible(button('Save changes'))).toBe(false);
    expect(getComputedStyle(button('Save changes')).outlineStyle).toBe('none');
  });

  test.each(brands.flatMap((brand) => sizes.map((size) => ({ brand: brand.value, size }))))(
    'the ring is 2 px, with a 2 px gap and the corners of the Button, for $size in $brand',
    async ({ brand, size }) => {
      root.dataset.brand = brand;
      await render(<Button size={size}>Save changes</Button>);
      await userEvent.tab();
      const element = button('Save changes');
      const { outlineStyle, outlineWidth, outlineOffset, outlineColor, borderRadius } = getComputedStyle(ring(element));
      expect({ outlineStyle, outlineWidth, outlineOffset, outlineColor, borderRadius }).toEqual({
        outlineStyle: 'solid',
        outlineWidth: '2px',
        outlineOffset: '-2px',
        outlineColor: colour('--border-focus'),
        borderRadius: length(size === 'medium' ? '--radius-control' : '--radius-control-sm'),
      });
      // The ring ends 4 px outside the Button on every side and is drawn inwards, which leaves the gap.
      const inner = element.getBoundingClientRect();
      const outer = ring(element).getBoundingClientRect();
      expect(inner.top - outer.top).toBeCloseTo(4);
      expect(inner.left - outer.left).toBeCloseTo(4);
      expect(outer.right - inner.right).toBeCloseTo(4);
      expect(outer.bottom - inner.bottom).toBeCloseTo(4);
      // Only one ring: the browser does not add its own.
      expect(getComputedStyle(element).outlineStyle).toBe('none');
    },
  );
});

describe('disabled', () => {
  test('cannot be focused or activated', async () => {
    const onClick = vi.fn();
    await render(
      <>
        <Button>First</Button>
        <Button disabled onClick={onClick}>
          Save changes
        </Button>
        <Button>Last</Button>
      </>,
    );
    await userEvent.tab();
    expect(document.activeElement).toBe(button('First'));
    await userEvent.tab();
    expect(document.activeElement).toBe(button('Last'));
    await userEvent.click(button('Save changes'), { force: true });
    expect(onClick).not.toHaveBeenCalled();
  });

  test.each(variants)('%s has the disabled colours, also when hovered', async (variant) => {
    await render(
      <Button variant={variant} disabled>
        Save changes
      </Button>,
    );
    const element = button('Save changes');
    await userEvent.hover(element);
    expect(element.matches(':hover')).toBe(true);
    expect(fill(element)).toBe(variant === 'tertiary' ? none : colour('--bg-disabled'));
    expect(getComputedStyle(element).color).toBe(colour('--text-disabled'));
    expect(outline(element)).toEqual(outlineIn(none));
  });
});

describe('colours', () => {
  const colours = {
    primary: { normal: '--accent-default', hover: '--accent-hover', pressed: '--accent-pressed', text: '--text-on-solid', outline: null },
    secondary: { normal: null, hover: '--bg-hover', pressed: '--bg-pressed', text: '--text-default', outline: '--border-strong' },
    tertiary: { normal: null, hover: '--bg-hover', pressed: '--bg-pressed', text: '--text-default', outline: null },
    destructive: { normal: '--danger-solid', hover: '--danger-solid-hover', pressed: '--danger-solid-pressed', text: '--text-on-solid', outline: null },
  };

  test.each(modes)('are right and readable in every state in $brand $theme', async ({ brand, theme }) => {
    root.dataset.brand = brand;
    root.dataset.theme = theme;
    await render(
      <>
        {variants.map((variant) => (
          <Button key={variant} variant={variant}>
            {variant}
          </Button>
        ))}
        <p>Elsewhere</p>
      </>,
    );
    for (const variant of variants) {
      const element = button(variant);
      const expected = colours[variant];
      const expectColours = (fillName: string | null) => {
        expect(fill(element)).toBe(fillName ? colour(fillName) : none);
        expect(getComputedStyle(element).color).toBe(colour(expected.text));
        expect(outline(element)).toEqual(outlineIn(expected.outline ? colour(expected.outline) : none));
        expect(labelContrast(element)).toBeGreaterThanOrEqual(4.5);
      };

      await userEvent.hover(page.getByText('Elsewhere'));
      expect(element.matches(':hover')).toBe(false);
      expectColours(expected.normal);

      // Focus changes no colours.
      await userEvent.tab();
      expect(document.activeElement).toBe(element);
      expectColours(expected.normal);
      expect(ringIsVisible(element)).toBe(true);
      expect(contrast(getComputedStyle(ring(element)).outlineColor, fill(document.body))).toBeGreaterThanOrEqual(3);

      await userEvent.hover(element);
      expectColours(expected.hover);
      expect(ringIsVisible(element)).toBe(true);

      // Hovered, focused and pressed at once: it looks pressed and keeps the ring.
      await userEvent.keyboard('[Space>]');
      expect(element.matches(':active')).toBe(true);
      expectColours(expected.pressed);
      expect(ringIsVisible(element)).toBe(true);
      await userEvent.keyboard('[/Space]');
    }
  });

  test('the edge and the focus ring stay visible in high contrast mode', async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    try {
      await expect.poll(() => matchMedia('(forced-colors: active)').matches).toBe(true);
      await render(
        <>
          {variants.map((variant) => (
            <Button key={variant} variant={variant}>
              {variant}
            </Button>
          ))}
        </>,
      );
      for (const variant of variants) {
        await userEvent.tab();
        const element = button(variant);
        expect(document.activeElement).toBe(element);
        expect(ringIsVisible(element)).toBe(true);
        expect(getComputedStyle(ring(element)).outlineColor).not.toBe(fill(document.body));
        const edge = getComputedStyle(element, '::after');
        expect(edge.borderTopWidth).toBe('1px');
        expect(edge.borderTopColor).not.toBe(none);
        expect(edge.borderTopColor).not.toBe(fill(document.body));
      }
    } finally {
      await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: '' }] });
    }
  });
});

describe('size', () => {
  const table = {
    medium: {
      minHeight: '--size-touch-min',
      side: '--padding-control',
      topAndBottom: '--padding-control-y',
      corners: '--radius-control',
      textSize: '--font-size-control',
      lineHeight: '--line-height-control',
    },
    small: {
      minHeight: '--size-control-sm',
      side: '--padding-control-sm',
      topAndBottom: '--padding-control-sm-y',
      corners: '--radius-control-sm',
      textSize: '--font-size-control-sm',
      lineHeight: '--line-height-control-sm',
    },
  };

  test.each(brands.flatMap((brand) => sizes.map((size) => ({ brand: brand.value, size }))))(
    '$size has the sizes and spacing of the spec for every type in $brand',
    async ({ brand, size }) => {
      root.dataset.brand = brand;
      await render(
        <>
          {variants.map((variant) => (
            <Button key={variant} variant={variant} size={size}>
              {variant}
            </Button>
          ))}
        </>,
      );
      const expected = table[size];
      for (const variant of variants) {
        const box = getComputedStyle(button(variant));
        const text = getComputedStyle(page.getByText(variant, { exact: true }).element());
        expect({
          minHeight: box.minHeight,
          left: box.paddingLeft,
          right: box.paddingRight,
          top: box.paddingTop,
          bottom: box.paddingBottom,
          corners: box.borderRadius,
          textSize: text.fontSize,
          lineHeight: text.lineHeight,
          weight: text.fontWeight,
        }).toEqual({
          minHeight: length(expected.minHeight),
          left: length(expected.side),
          right: length(expected.side),
          top: length(expected.topAndBottom),
          bottom: length(expected.topAndBottom),
          corners: length(expected.corners),
          textSize: length(expected.textSize),
          lineHeight: length(expected.lineHeight),
          weight: '600',
        });
        expect(text.fontFamily).toMatch(/^"?Inter/);
      }
    },
  );

  test.each(brands)('medium is high enough to tap in $title', async ({ value }) => {
    root.dataset.brand = value;
    await render(<Button>Save changes</Button>);
    expect(height(button('Save changes'))).toBeGreaterThanOrEqual(touchMin());
  });

  test.each(brands)('small has a higher tap area only on touch screens in $title', async ({ value }) => {
    root.dataset.brand = value;
    const onClick = vi.fn();
    await render(
      <div style={{ padding: 40 }}>
        <Button size="small" onClick={onClick}>
          Edit
        </Button>
      </div>,
    );
    const element = button('Edit');
    expect(height(element)).toBeLessThan(touchMin());
    // Just inside the top and bottom of an area that is as high as the minimum.
    const edges = () => {
      const box = element.getBoundingClientRect();
      const reach = touchMin() / 2 - 1;
      return [-reach, reach].map((y) => document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2 + y) === element);
    };
    expect(edges()).toEqual([false, false]);

    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp().send('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: 0, mobile: true });
    try {
      await expect.poll(() => matchMedia('(any-pointer: coarse)').matches).toBe(true);
      expect(edges()).toEqual([true, true]);
      expect(height(element)).toBeLessThan(touchMin());
    } finally {
      await cdp().send('Emulation.clearDeviceMetricsOverride');
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  });

  test.each(sizes)('%s is the same size for every type, enabled or disabled', async (size) => {
    await render(
      <>
        {variants.flatMap((variant) =>
          [false, true].map((disabled) => (
            <Button key={`${variant} ${disabled}`} variant={variant} size={size} disabled={disabled}>
              Save changes
            </Button>
          )),
        )}
      </>,
    );
    const boxes = page.getByRole('button').elements();
    expect(boxes).toHaveLength(8);
    expect(new Set(boxes.map((box) => `${width(box).toFixed(1)} ${height(box).toFixed(1)}`)).size).toBe(1);
  });

  test('is as wide as its label unless the layout stretches it', async () => {
    await render(
      <>
        <div style={{ width: 400 }}>
          <Button>Save</Button>
        </div>
        <div style={{ width: 400, display: 'grid' }}>
          <Button>Stretched</Button>
        </div>
      </>,
    );
    expect(width(button('Save'))).toBeLessThan(200);
    expect(width(button('Stretched'))).toBe(400);
    const label = page.getByText('Stretched').element();
    const text = document.createRange();
    text.selectNodeContents(label);
    const box = text.getBoundingClientRect();
    const outer = button('Stretched').getBoundingClientRect();
    expect(box.x + box.width / 2).toBeCloseTo(outer.x + outer.width / 2, 0);
  });
});

describe('label', () => {
  test('stays on one line and is shortened when it does not fit, but is still read in full', async () => {
    const long = 'Save changes and send them to everyone';
    await render(
      <div style={{ width: 160 }}>
        <Button>Save</Button>
        <Button>{long}</Button>
      </div>,
    );
    const element = button(long);
    expect(width(element)).toBeLessThanOrEqual(160);
    expect(height(element)).toBe(height(button('Save')));
    const label = page.getByText(long).element();
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    expect(getComputedStyle(label).textOverflow).toBe('ellipsis');
  });

  test.each([
    { layout: 'grid', space: 160 },
    { layout: 'flex', space: 240 },
  ])('is shortened inside a narrow $layout container, also beside another item', async ({ layout, space }) => {
    const long = 'Save changes and send them to everyone';
    await render(
      <div data-testid="container" style={{ display: layout, width: space }}>
        <span style={{ flex: 'none' }}>Draft</span>
        <Button>{long}</Button>
      </div>,
    );
    const container = page.getByTestId('container').element();
    const element = button(long);
    expect(element.getBoundingClientRect().right).toBeLessThanOrEqual(container.getBoundingClientRect().right + 0.1);
    expect(container.scrollWidth).toBeLessThanOrEqual(space);
    const label = page.getByText(long).element();
    expect(label.clientWidth).toBeGreaterThan(0);
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    expect(getComputedStyle(label).textOverflow).toBe('ellipsis');
  });

  test.each(sizes)('%s grows with 200%% text and shows the whole label', async (size) => {
    await render(<Button size={size}>Change my settings</Button>);
    const element = button('Change my settings');
    const before = height(element);
    root.style.fontSize = '200%';
    expect(height(element)).toBeGreaterThan(before);
    const label = page.getByText('Change my settings').element();
    expect(label.scrollHeight).toBeLessThanOrEqual(label.clientHeight);
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
  });
});
