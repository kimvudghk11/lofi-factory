/** 연주곡 플리 제목에 되풀이되는 주제. 요즘 뜨는 주제를 셀 때와 태그를 붙일 때 같은 표를 쓴다. */
export type TopicGroup = '장르' | '때' | '계절' | '장소' | '쓰임';
export interface Topic {
  key: string;
  label: string;
  group: TopicGroup;
  find: RegExp;
  tag: string;
}
const topic = (group: TopicGroup, key: string, label: string, find: RegExp, tag: string): Topic => ({
  group,
  key,
  label,
  find,
  tag,
});
export const TOPICS: Topic[] = [
  topic('계절', 'winter', '겨울', /winter|snow|겨울|눈 오는/i, 'winter jazz'),
  topic('계절', 'rain', '비 오는 날', /\brain(?:y|ing|s|drops?)?\b|비 오는|빗소리/i, 'rainy day music'),
  topic('계절', 'autumn', '가을', /autumn|\bfall (?:jazz|lofi|coffee|vibes)|가을/i, 'autumn jazz'),
  topic('계절', 'spring', '봄', /\bspring\b|봄/i, 'spring music'),
  topic('계절', 'summer', '여름', /summer|beach|여름|바다/i, 'summer music'),
  topic('계절', 'newyear', '새해', /new year|새해/i, 'new year music'),
  topic('때', 'morning', '아침', /morning|sunrise|아침/i, 'morning music'),
  topic('때', 'night', '밤', /night|midnight|새벽|밤/i, 'late night music'),
  topic('때', 'weekend', '주말', /friday|saturday|sunday|weekend|주말|금요일|일요일/i, 'weekend music'),
  topic('장소', 'cafe', '카페', /caf[eé]|coffee|카페/i, 'cafe music'),
  topic(
    '장소',
    'travel',
    '여행·이동',
    /travel|\btrip\b|\btrains?\b|\bdriv(?:e|ing)\b|\bbus\b|여행|드라이브/i,
    'travel music',
  ),
  topic('장소', 'bar', '재즈바', /\bbar\b|jazz club|lounge|재즈바/i, 'jazz bar music'),
  topic('쓰임', 'study', '공부', /study|studying|공부|수험/i, 'study music'),
  topic('쓰임', 'work', '일·집중', /\bwork(?:ing)?\b|focus|productiv|작업|집중/i, 'work music'),
  topic('쓰임', 'relax', '휴식', /relax|unwind|calm|sleep|휴식|힐링/i, 'relaxing music'),
  topic('쓰임', 'running', '달리기·운동', /running|runner|workout|\bgym\b|러닝/i, 'running music'),
  topic('장르', 'jazzhop', '재즈힙합', /jazz ?hop|재즈힙합/i, 'jazzhop'),
  topic('장르', 'cafejazz', '카페 재즈', /(?:caf[eé]|coffee(?: shop)?) jazz|카페 ?재즈/i, 'cafe jazz'),
  topic('장르', 'piano', '피아노', /piano|피아노/i, 'piano music'),
  topic('장르', 'bossa', '보사노바', /bossa|보사노바/i, 'bossa nova'),
  topic('장르', 'citypop', '시티팝', /city ?pop|시티팝/i, 'city pop'),
  topic('장르', 'soul', '소울·R&B', /\bsoul|r&b|rnb|소울/i, 'soul music'),
  topic('장르', 'house', '하우스', /\bhouse (?:music|mix)|deep house|jazz house/i, 'jazz house'),
  topic('장르', 'groove', '그루브·펑크', /groov|funk|그루브/i, 'groovy music'),
];
export const topicsOf = (text: string) => TOPICS.filter((t) => t.find.test(text));
