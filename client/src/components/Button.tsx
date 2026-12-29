import { useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { attempt } from '../state/ui.ts';
import { Icon, type IconName } from './Icon.tsx';

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'type'> & {
  /** 누르면 할 일. 끝날 때까지 단추를 잠그고, 실패하면 알린다. */
  run: () => unknown;
};
export function Press({ run, disabled, ...rest }: ButtonProps) {
  const [busy, setBusy] = useState(false);
  const click = () =>
    void attempt(async () => {
      const work = run();
      if (!(work instanceof Promise)) return;
      setBusy(true);
      try {
        await work;
      } finally {
        setBusy(false);
      }
    });
  return <button type="button" disabled={disabled || busy} onClick={click} {...rest} />;
}
export const Btn = ({ className = '', ...rest }: ButtonProps) => <Press className={`btn ${className}`} {...rest} />;
export const RoundBtn = ({ icon, label, className = '', ...rest }: ButtonProps & { icon: IconName; label: string }) => (
  <Press className={`round ${className}`} aria-label={label} title={label} {...rest}>
    <Icon name={icon} />
  </Press>
);

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode };
export const LinkBtn = ({ className = '', ...rest }: LinkProps) => <a className={`btn ${className}`} {...rest} />;
export const External = (props: LinkProps) => <a target="_blank" rel="noreferrer" {...props} />;
