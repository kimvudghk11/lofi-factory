import { useEffect, useRef, type ReactNode } from 'react';
import type { Direction } from '../../../src/domain/types.ts';
import { toast } from '../state/ui.ts';
import { Icon } from './Icon.tsx';
import { Face } from './Playlist.tsx';

export const Said = ({ children }: { children: ReactNode }) => <p className="bub me">{children}</p>;
export const Reply = ({ children }: { children: ReactNode }) => (
  <div className="turn">
    <Face />
    <div className="bub">{children}</div>
  </div>
);
export const EnglishPrompt = ({ direction: d }: { direction?: Direction }) =>
  d ? (
    <details>
      <summary>
        <Icon name="caret" />
        음악 엔진에 보내는 영어 보기
      </summary>
      <p className="en">{`${d.base}. ${d.leads.join(', ')}. ${d.feels.join(', ')}. ${d.bpm[0]}~${d.bpm[1]} BPM`}</p>
    </details>
  ) : null;

/** 새 말이 붙으면 맨 아래를 보여 준다. */
export function ChatLog({ turns, children }: { turns: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo(0, ref.current.scrollHeight);
  }, [turns]);
  return (
    <div className="log" ref={ref}>
      {children}
    </div>
  );
}

interface PromptBoxProps {
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  onSend: (text: string) => void;
  large?: boolean;
  /** 한 줄로 납작하게. 화면 아래에 붙여 둘 때 쓴다. */
  slim?: boolean;
  tools?: ReactNode;
}
/** Enter로 보내고 Shift+Enter로 줄을 바꾼다. 한글을 조합하는 중의 Enter는 무시한다. */
export function PromptBox({
  placeholder,
  value,
  onChange,
  onSend,
  large = false,
  slim = false,
  tools,
}: PromptBoxProps) {
  const send = () => {
    const text = value.trim();
    if (text.length < 2) toast('느낌을 한 줄만 적어 주세요');
    else onSend(text);
  };
  return (
    <form
      className={`prompt ${large ? 'large' : ''} ${slim ? 'slim' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        rows={slim ? 1 : large ? 3 : 2}
        maxLength={300}
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
      />
      <div className="tools">
        {tools}
        <button className="send" aria-label="보내기">
          <Icon name="up" />
        </button>
      </div>
    </form>
  );
}
