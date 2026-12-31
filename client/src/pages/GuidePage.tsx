import { useState, type ReactNode } from 'react';
import { External } from '../components/Button.tsx';
import { Field } from '../components/Field.tsx';
import { Trends } from '../components/Trends.tsx';

function Goal() {
  const [won, setWon] = useState('3000000'),
    [rpm, setRpm] = useState('1.5'),
    [rate, setRate] = useState('1400');
  const views = (+won / +rate / +rpm) * 1000;
  return (
    <section>
      <h2>목표 수입 계산기</h2>
      <div className="line">
        <Field label="월 목표(원)">
          <input type="number" min={0} value={won} onChange={(e) => setWon(e.target.value)} />
        </Field>
        <Field label="1,000회당(달러)">
          <input type="number" min={0.1} step={0.1} value={rpm} onChange={(e) => setRpm(e.target.value)} />
        </Field>
        <Field label="환율">
          <input type="number" min={1} value={rate} onChange={(e) => setRate(e.target.value)} />
        </Field>
      </div>
      <p className="huge">
        {Number.isFinite(views) ? `월 약 ${Math.round(views / 10_000).toLocaleString()}만 조회` : '숫자를 적어 주세요'}
      </p>
      <small>1,000회당 수익은 vidIQ 추정(미국 0.9~2.4달러)을 넣은 값이에요. 수입을 보장하지 않아요.</small>
    </section>
  );
}
const Tips = ({ title, items }: { title: string; items: ReactNode[] }) => (
  <section>
    <h2>{title}</h2>
    <ul>
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  </section>
);

export const GuidePage = () => (
  <div className="guide">
    <h1>채널 키우기</h1>
    <h2>요즘 뜨는 플리</h2>
    <Trends />
    <h2>수익화와 운영</h2>
    <p className="lead">2026년 12월 29일에 확인한 내용이에요. 정책은 바뀌니 신청 전에 원문을 다시 봐 주세요.</p>
    <div className="goals">
      <section>
        <h2>수익화 조건</h2>
        <p>구독자 1,000명과 최근 1년 시청 8,000시간</p>
        <p className="lead">
          2027년 2월 1일부터 새로 신청하는 채널 기준이에요. 한 명이 20분씩 들으면 약 24,000번 재생이에요. 쇼츠 피드
          시청은 이 시간에 안 들어가요.
        </p>
        <External href="https://support.google.com/youtube/answer/12843009">유튜브 안내 보기</External>
      </section>
      <Goal />
    </div>
    <div className="goals tips">
      <Tips
        title="수익화가 막히는 채널"
        items={[
          '틀에 찍은 듯 비슷한 영상을 많이 올리는 채널은 AI를 썼든 아니든 수익화에서 빠져요. 편마다 장면과 소리를 다르게 만들어 주세요.',
          'AI 음악이 중심이면 올릴 때 AI 사용을 표시해요. 유튜브는 표시만으로 노출이나 수익 자격이 줄지 않는다고 설명해요.',
          '남의 곡을 모으거나 속도만 바꾼 곡은 허락을 받았어도 수익화가 안 될 수 있어요.',
          <External href="https://support.google.com/youtube/answer/1311392">채널 수익 창출 정책 보기</External>,
        ]}
      />
      <Tips
        title="내 저작권으로 등록하려면"
        items={[
          '프롬프트만 넣어 나온 곡은 내 저작권으로 등록하기 어려워요. 멜로디를 직접 만들거나 한 파트를 직접 연주해 주세요.',
          '고른 곡의 출처, 날짜, 내가 한 작업은 올리기 화면의 출처 기록에 남아요.',
          'AI로만 만든 곡은 Content ID에 등록하지 마세요. 비슷한 곡과 분쟁이 생길 수 있어요.',
        ]}
      />
      <Tips
        title="성장 운영 제안"
        items={[
          '같은 강아지, 같은 그림체를 유지해서 한눈에 알아보게 해요.',
          '비 오는 밤, 일요일 산책처럼 듣는 순간이 분명한 제목을 써요.',
          '첫 곡을 가장 좋은 곡으로 두고, 처음 30초에 얼마나 나가는지 봐요.',
          '플리 하나에서 쇼츠를 만들어 긴 영상으로 이어요.',
          '8편을 올린 뒤 클릭률과 시청 시간이 높은 장면 두 개를 시리즈로 늘려요.',
        ]}
      />
    </div>
  </div>
);
