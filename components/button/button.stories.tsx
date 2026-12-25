import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { Button } from './button';

const meta = {
  title: 'Button',
  component: Button,
  args: { children: 'Save changes', variant: 'primary', size: 'medium', type: 'button', disabled: false },
  argTypes: {
    variant: { control: 'select', options: ['primary', 'secondary', 'tertiary', 'destructive'] },
    size: { control: 'inline-radio', options: ['medium', 'small'] },
    type: { control: 'inline-radio', options: ['button', 'submit', 'reset'] },
    children: { control: 'text' },
  },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

// One row per size: enabled, then disabled. Hover and press the enabled ones to see those states.
const sizesAndDisabled: Story['render'] = (args) => (
  <div style={{ display: 'grid', gap: 'var(--gap-sections)' }}>
    {(['medium', 'small'] as const).map((size) => (
      <div key={size} style={{ display: 'flex', alignItems: 'center', gap: 'var(--gap-items)' }}>
        <Button {...args} size={size} />
        <Button {...args} size={size} disabled />
      </div>
    ))}
  </div>
);

export const Playground: Story = {};

export const Primary: Story = { render: sizesAndDisabled };

export const Secondary: Story = { args: { variant: 'secondary', children: 'Edit details' }, render: sizesAndDisabled };

export const Tertiary: Story = { args: { variant: 'tertiary', children: 'Show more' }, render: sizesAndDisabled };

export const Destructive: Story = { args: { variant: 'destructive', children: 'Delete account' }, render: sizesAndDisabled };

const focusWithKeyboard: Story['play'] = async ({ canvas, userEvent }) => {
  await userEvent.tab();
  await expect(canvas.getByRole('button')).toHaveFocus();
};

export const FocusMedium: Story = { play: focusWithKeyboard };

export const FocusSmall: Story = { args: { size: 'small' }, play: focusWithKeyboard };

export const LabelTooLong: Story = {
  args: { children: 'Save changes and send them to everyone' },
  render: (args) => (
    <div style={{ inlineSize: '12rem' }}>
      <Button {...args} />
    </div>
  ),
};

export const StretchedByLayout: Story = {
  render: (args) => (
    <div style={{ display: 'grid', inlineSize: '20rem' }}>
      <Button {...args} />
    </div>
  ),
};
