import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, type ButtonProps } from './button';

const meta = {
  title: 'Button',
  component: Button,
  args: { children: 'Save changes' },
  argTypes: {
    variant: { control: 'select', options: ['primary', 'secondary', 'tertiary', 'destructive'] },
    size: { control: 'select', options: ['medium', 'small'] },
    disabled: { control: 'boolean' },
  },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

// Both sizes, enabled and disabled. Hover and press them to see the other states.
const everySize = (args: ButtonProps) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--gap-sections)' }}>
    <Button {...args} size="medium" />
    <Button {...args} size="medium" disabled />
    <Button {...args} size="small" />
    <Button {...args} size="small" disabled />
  </div>
);

const showFocus: Story['play'] = ({ canvas }) => {
  canvas.getByRole('button').focus({ focusVisible: true });
};

export const Primary: Story = { args: { variant: 'primary' }, render: everySize };
export const Secondary: Story = { args: { variant: 'secondary', children: 'Preview changes' }, render: everySize };
export const Tertiary: Story = { args: { variant: 'tertiary', children: 'Show more' }, render: everySize };
export const Destructive: Story = { args: { variant: 'destructive', children: 'Delete account' }, render: everySize };

export const PrimaryFocus: Story = { args: { variant: 'primary' }, play: showFocus };
export const SecondaryFocus: Story = { args: { variant: 'secondary', children: 'Preview changes' }, play: showFocus };
export const TertiaryFocus: Story = { args: { variant: 'tertiary', children: 'Show more' }, play: showFocus };
export const DestructiveFocus: Story = { args: { variant: 'destructive', children: 'Delete account' }, play: showFocus };
export const SmallFocus: Story = { args: { size: 'small' }, play: showFocus };

export const LabelTooLong: Story = {
  args: { children: 'Save changes and send them to everyone' },
  render: (args) => (
    <div style={{ inlineSize: '200px' }}>
      <Button {...args} />
    </div>
  ),
};

export const Stretched: Story = {
  render: (args) => (
    <div style={{ display: 'grid' }}>
      <Button {...args} />
    </div>
  ),
};
