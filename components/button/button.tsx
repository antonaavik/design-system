import type { ComponentPropsWithRef, ReactNode } from 'react';
import styles from './button.module.css';

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  /** `primary` is the main action, one per view. `destructive` deletes or cannot be undone. */
  variant?: 'primary' | 'secondary' | 'tertiary' | 'destructive';
  /** `small` is for tables, toolbars and other dense areas. */
  size?: 'medium' | 'small';
  /** The label. Say what happens, starting with a verb: Save changes, not OK. */
  children: ReactNode;
}

/** Starts an action, such as saving a form or opening a dialog. For moving to another page, use a link. */
export function Button({ variant = 'primary', size = 'medium', type = 'button', className, children, ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} className={[styles.button, styles[variant], styles[size], className].filter(Boolean).join(' ')}>
      <span className={styles.label}>{children}</span>
      <span className={styles.ring} aria-hidden="true" />
    </button>
  );
}
