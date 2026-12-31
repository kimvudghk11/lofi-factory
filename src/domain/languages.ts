/** 영어와 함께 유튜브에 넣는 언어. 이름은 유튜브가 쓰는 코드 그대로다. pt는 브라질 포르투갈어다. */
export const LANGS = ['ja', 'zh-TW', 'es', 'pt', 'id', 'th', 'vi', 'fr', 'de', 'hi'] as const;
export type Lang = (typeof LANGS)[number];
export interface Words {
  title: string;
  line: string;
}
export type Translations = Partial<Record<Lang, Words>>;

/** 영상마다 똑같이 들어가는 문장. ask, ai는 긴 영상, full, drop, made는 쇼츠에 쓴다. */
export const PHRASES: Record<Lang | 'en', { ask: string; ai: string; full: string; drop: string; made: string }> = {
  en: {
    ask: 'Got a genre or mood in mind? Leave it in the comments and it could be the next playlist.',
    ai: 'This playlist includes music made with generative AI, selected and arranged by the channel.',
    full: 'Full playlist',
    drop: 'Drop a genre in the comments and it could be the next playlist.',
    made: 'Music made with generative AI.',
  },
  ja: {
    ask: '聴きたいジャンルや気分はありますか？コメントで教えてください。次のプレイリストになるかもしれません。',
    ai: 'このプレイリストには生成AIで作った音楽が含まれ、チャンネルが選曲・構成しています。',
    full: 'フルプレイリスト',
    drop: '聴きたいジャンルをコメントで教えてください。次のプレイリストになるかもしれません。',
    made: '生成AIで作った音楽です。',
  },
  'zh-TW': {
    ask: '有想聽的曲風或心情嗎？留言告訴我們，也許就是下一張歌單。',
    ai: '此歌單包含以生成式 AI 製作的音樂，由頻道挑選與編排。',
    full: '完整歌單',
    drop: '留言告訴我們想聽的曲風，也許就是下一張歌單。',
    made: '音樂以生成式 AI 製作。',
  },
  es: {
    ask: '¿Tienes un género o un ambiente en mente? Déjalo en los comentarios y podría ser la próxima playlist.',
    ai: 'Esta playlist incluye música creada con IA generativa, seleccionada y ordenada por el canal.',
    full: 'Playlist completa',
    drop: 'Deja un género en los comentarios y podría ser la próxima playlist.',
    made: 'Música creada con IA generativa.',
  },
  pt: {
    ask: 'Tem um gênero ou clima em mente? Deixe nos comentários e pode virar a próxima playlist.',
    ai: 'Esta playlist inclui músicas feitas com IA generativa, selecionadas e organizadas pelo canal.',
    full: 'Playlist completa',
    drop: 'Deixe um gênero nos comentários e ele pode virar a próxima playlist.',
    made: 'Música feita com IA generativa.',
  },
  id: {
    ask: 'Punya genre atau suasana yang ingin didengar? Tulis di komentar, bisa jadi playlist berikutnya.',
    ai: 'Playlist ini berisi musik yang dibuat dengan AI generatif, dipilih dan disusun oleh channel ini.',
    full: 'Playlist lengkap',
    drop: 'Tulis genre di komentar, bisa jadi playlist berikutnya.',
    made: 'Musik dibuat dengan AI generatif.',
  },
  th: {
    ask: 'มีแนวเพลงหรืออารมณ์ที่อยากฟังไหม คอมเมนต์ไว้ได้เลย อาจกลายเป็นเพลย์ลิสต์ถัดไป',
    ai: 'เพลย์ลิสต์นี้มีเพลงที่สร้างด้วย Generative AI คัดเลือกและเรียบเรียงโดยช่องนี้',
    full: 'เพลย์ลิสต์เต็ม',
    drop: 'คอมเมนต์แนวเพลงที่อยากฟังไว้ได้เลย อาจกลายเป็นเพลย์ลิสต์ถัดไป',
    made: 'เพลงสร้างด้วย Generative AI',
  },
  vi: {
    ask: 'Bạn muốn nghe thể loại hay tâm trạng nào? Hãy để lại bình luận, đó có thể là playlist tiếp theo.',
    ai: 'Playlist này có nhạc được tạo bằng AI tạo sinh, do kênh chọn lọc và sắp xếp.',
    full: 'Playlist đầy đủ',
    drop: 'Hãy bình luận một thể loại, đó có thể là playlist tiếp theo.',
    made: 'Nhạc được tạo bằng AI tạo sinh.',
  },
  fr: {
    ask: 'Un genre ou une ambiance en tête ? Laissez-le en commentaire, ce sera peut-être la prochaine playlist.',
    ai: 'Cette playlist contient de la musique créée avec une IA générative, sélectionnée et agencée par la chaîne.',
    full: 'Playlist complète',
    drop: 'Laissez un genre en commentaire, ce sera peut-être la prochaine playlist.',
    made: 'Musique créée avec une IA générative.',
  },
  de: {
    ask: 'Hast du ein Genre oder eine Stimmung im Kopf? Schreib es in die Kommentare, vielleicht wird es die nächste Playlist.',
    ai: 'Diese Playlist enthält Musik, die mit generativer KI erstellt und vom Kanal ausgewählt und zusammengestellt wurde.',
    full: 'Ganze Playlist',
    drop: 'Schreib ein Genre in die Kommentare, vielleicht wird es die nächste Playlist.',
    made: 'Musik mit generativer KI erstellt.',
  },
  hi: {
    ask: 'कोई जॉनर या मूड मन में है? कमेंट में लिखिए, अगली प्लेलिस्ट वही हो सकती है।',
    ai: 'इस प्लेलिस्ट में जेनरेटिव AI से बना संगीत है, जिसे चैनल ने चुना और क्रम में सजाया है।',
    full: 'पूरी प्लेलिस्ट',
    drop: 'कमेंट में कोई जॉनर लिखिए, अगली प्लेलिस्ट वही हो सकती है।',
    made: 'संगीत जेनरेटिव AI से बनाया गया है।',
  },
};
