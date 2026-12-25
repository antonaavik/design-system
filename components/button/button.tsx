import type { ComponentProps, ReactNode } from 'react';
import styles from './button.module.css';

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'destructive';
  size?: 'medium' | 'small';
  /** The label. Say what happens, starting with a verb. */
  children: ReactNode;
}

/** Starts an action. For moving to another page, use a link. */
export function Button({ variant = 'primary', size = 'medium', type = 'button', className, children, ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} className={[styles.button, styles[variant], styles[size], className].filter(Boolean).join(' ')}>
      <span className={styles.label}>{children}</span>
    </button>
  );
}
