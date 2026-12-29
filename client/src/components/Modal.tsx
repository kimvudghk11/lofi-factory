import { useEffect, useRef } from 'react';
import { closeModal, ui } from '../state/ui.ts';
import { Btn, RoundBtn } from './Button.tsx';

export function ModalLayer() {
  const modal = ui.use((s) => s.modal),
    box = useRef<HTMLDivElement>(null),
    opener = useRef<Element | null>(null),
    open = modal !== null;
  // 닫으면 창을 열었던 단추로 돌아간다.
  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    box.current?.focus();
    return () => {
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, [open]);
  return (
    <div
      id="layer"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      {modal && (
        <div className="modal" role="dialog" aria-modal="true" aria-label={modal.title} tabIndex={-1} ref={box}>
          <div className="mh">
            <h2>{modal.title}</h2>
            <RoundBtn icon="x" label="닫기" run={closeModal} />
          </div>
          <div className="mb">{modal.body}</div>
        </div>
      )}
    </div>
  );
}
export const ModalActions = ({ label, run }: { label: string; run: () => unknown }) => (
  <div className="line end">
    <Btn run={closeModal}>취소</Btn>
    <Btn className="go" run={run}>
      {label}
    </Btn>
  </div>
);
export function Toast() {
  const toast = ui.use((s) => s.toast);
  return (
    <div id="toast" role="status" aria-live="polite" className={toast?.error ? 'err' : ''}>
      {toast?.text}
    </div>
  );
}
