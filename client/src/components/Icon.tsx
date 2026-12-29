const PATHS = {
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  save: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z',
  heart: 'M12 20.5S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4C20.5 15.6 12 20.5 12 20.5z',
  x: 'M5 5l14 14M19 5L5 19',
  play: 'M7 4l13 8-13 8z',
  pause: 'M8 4v16M16 4v16',
  next: 'M5 4l10 8-10 8zM18 4v16',
  prev: 'M19 4L9 12l10 8zM6 4v16',
  plus: 'M12 4v16M4 12h16',
  star: 'M12 3l2.7 6 6.3.6-4.8 4.3 1.5 6.3-5.7-3.4-5.7 3.4 1.5-6.3L3 9.6 9.3 9z',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  up: 'M12 20V5M5 12l7-7 7 7',
  down: 'M12 4v15M5 12l7 7 7-7',
  chat: 'M4 5h16v11H11l-5 4v-4H4z',
};
export type IconName = keyof typeof PATHS;

export const Icon = ({ name }: { name: IconName }) => (
  <svg viewBox="0 0 24 24" className={`i-${name}`} aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
