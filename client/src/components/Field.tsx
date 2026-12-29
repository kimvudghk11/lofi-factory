import type { ReactNode } from 'react';
import { attempt } from '../state/ui.ts';

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label>
    {label}
    {children}
  </label>
);

interface SaveFieldProps {
  label: string;
  value: string;
  max: number;
  disabled?: boolean;
  rows?: number;
  placeholder?: string;
  onSave: (value: string) => Promise<unknown>;
}
/** 칸을 벗어날 때 바뀐 글만 저장한다. */
export function SaveField({ label, value, max, rows, onSave, ...rest }: SaveFieldProps) {
  const leave = (text: string) => {
    if (text !== value) void attempt(() => onSave(text));
  };
  const shared = { defaultValue: value, maxLength: max, ...rest };
  return (
    <Field label={label}>
      {rows ? (
        <textarea key={value} rows={rows} {...shared} onBlur={(e) => leave(e.target.value)} />
      ) : (
        <input
          key={value}
          {...shared}
          onBlur={(e) => leave(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur();
          }}
        />
      )}
    </Field>
  );
}
