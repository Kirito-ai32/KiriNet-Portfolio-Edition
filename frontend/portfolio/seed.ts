export const ids = { mira: '10000000-0000-4000-8000-000000000001', ren: '10000000-0000-4000-8000-000000000002',
  aya: '10000000-0000-4000-8000-000000000003', sora: '10000000-0000-4000-8000-000000000004',
  lumen: '10000000-0000-4000-8000-000000000005' };
export const dmId = '20000000-0000-4000-8000-000000000001';
export const defaultSettings = () => ({ version: 0,
  notifications: { enabled: false, sound: false, vibration: false, preview: true, global_messages: false, mentions: false, reactions: false },
  privacy: { online: true, profile_status: true, read_receipts: true, discoverable: true, typing: true } });
export type World = { version: number; users: any[]; conversations: any[]; messages: any[]; controls: Record<string, any>;
  settings: Record<string, any>; folders: Record<string, any>; reactions: Record<string, Record<string, any>>;
  hidden: Record<string, string[]>; receipts: Record<string, any>; audits: any[]; cases: any[]; grants: Record<string, any> };
export function seedWorld(): World {
  const time = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
  const users = [
    { id: ids.mira, nickname: 'Mira', role: 'owner', status: 'Designing the quiet details', about: 'Interface designer. This is a fictional portfolio identity.', avatar: '/demo/avatars/mira.svg' },
    { id: ids.ren, nickname: 'Ren', role: 'user', status: 'A new loop is on the way', about: 'Music, motion and late-night prototypes. Fictional demo account.', avatar: '/demo/avatars/ren.svg' },
    { id: ids.aya, nickname: 'Aya', role: 'moderator', status: 'Less noise, more signal', about: 'Community curator. Fictional demo identity.', avatar: '/demo/avatars/aya.svg' },
    { id: ids.sora, nickname: 'Sora', role: 'user', status: 'Collecting little moments', about: 'Photography and typography. Fictional demo identity.', avatar: '/demo/avatars/sora.svg' },
    { id: ids.lumen, nickname: 'Lumen', role: 'admin', status: 'Building small, thoughtful things', about: 'Frontend experiments. Fictional demo identity.', avatar: '/demo/avatars/lumen.svg' },
  ].map((row, i) => ({ ...row, is_online: i < 3, is_premium: false, language: 'ru', theme: 'dark', created_at: time(40000), last_seen: time(25 + i * 7) }));
  const conversations = [
    { id: dmId, type: 'direct', participants: [ids.mira, ids.ren] },
    { id: '20000000-0000-4000-8000-000000000002', type: 'direct', participants: [ids.mira, ids.sora] },
    { id: '20000000-0000-4000-8000-000000000003', type: 'direct', participants: [ids.ren, ids.aya] },
    { id: 'global', type: 'global', name: 'World Chat', participants: Object.values(ids) },
    { id: 'kirinet-updates', type: 'channel', name: 'KiriNet Updates', official_channel: true, participants: Object.values(ids) },
  ];
  const messages: any[] = [];
  let serial = 1;
  const add = (conversation: string, sender: string, content: string, minutes: number, extra: any = {}) => {
    const user = users.find(row => row.id === sender)!;
    const id = `30000000-0000-4000-8000-${String(serial++).padStart(12, '0')}`;
    messages.push({ id, client_id: id, conversation_id: conversation, sender_id: sender, sender_nickname: user.nickname, sender_avatar: user.avatar,
      content, timestamp: time(minutes), message_type: 'text', status: 'sent', read_by: [sender], content_version: 0, interaction_version: 0, ...extra });
    return id;
  };
  const lines = ['Привет! Посмотрим на новый прототип?', 'Да! Нравится, как стекло подчёркивает глубину.', 'Стараюсь оставить больше воздуха и меньше шума.',
    'The little details make it feel alive.', 'Свайпы теперь ощущаются очень естественно.', 'Оставим эту версию для вечернего просмотра.',
    'Собрал небольшую палитру для следующего кадра.', 'Love this direction. Keep the contrast soft.', 'Нашёл ритм, который подходит этому интерфейсу.',
    'Кстати, плеер остаётся с тобой даже вне чата.', 'Попробуй закрепить сообщение или отправить стикер.', 'Everything here stays on this device.'];
  for (let i = 0; i < 20; i++) add(dmId, i % 2 ? ids.mira : ids.ren, lines[i % lines.length], 100 - i * 4);
  const picture = add(dmId, ids.ren, 'Ночной этюд. Как тебе это настроение?', 17, { message_type: 'image', media_url: '/demo/night-study.svg', image_width: 960, image_height: 640 });
  add(dmId, ids.mira, 'Именно та глубина, которую искали.', 15, { reply_to_id: picture });
  add(dmId, ids.ren, 'Glass Signals', 12, { message_type: 'music', media_url: '/demo/glass-signals.wav', duration_ms: 12000,
    attachment: { title: 'Glass Signals', artist: 'Kiri Demo Studio', file_name: 'glass-signals.wav', mime_type: 'audio/wav', size_bytes: 1058444 } });
  add(dmId, ids.ren, 'Afterlight', 10, { message_type: 'music', media_url: '/demo/afterlight.wav', duration_ms: 12000,
    attachment: { title: 'Afterlight', artist: 'Kiri Demo Studio', file_name: 'afterlight.wav', mime_type: 'audio/wav', size_bytes: 1058444 } });
  add(dmId, ids.mira, '', 8, { message_type: 'voice', media_url: '/demo/audio-note.wav', duration_ms: 4000 });
  add(dmId, ids.ren, 'Небольшой motion sketch', 6, { message_type: 'video', media_url: '/demo/motion-sketch.mp4', duration_ms: 3000, image_width: 320, image_height: 240 });
  add(dmId, ids.ren, 'Можно открыть очередь, а затем вернуться в список чатов.', 4);
  for (let i = 0; i < 9; i++) add(conversations[1].id, i % 2 ? ids.mira : ids.sora, ['Собрала референсы к новой сцене.', 'Очень красивые свет и фактура.', 'Встретимся у прототипа завтра?'][i % 3], 80 - i * 5);
  for (let i = 0; i < 8; i++) add(conversations[2].id, i % 2 ? ids.ren : ids.aya, ['Проверим новый демо-набор?', 'Да, всё остаётся локально.', 'Спасибо, уже смотрю.'][i % 3], 90 - i * 6);
  for (let i = 0; i < 24; i++) add('global', Object.values(ids)[i % 5], ['Добро пожаловать в демо KiriNet!', 'What are you working on today?', 'Делаю интерактивный прототип на React Native Web.', 'Try replying, forwarding or opening the media player.', 'Классная атмосфера. Всё работает без сервера.'][i % 5], 160 - i * 6);
  add('kirinet-updates', ids.mira, 'KiriNet · Portfolio Edition\n\nОригинальный интерфейс, локальная жизнь. Переписки, медиа, Kiri Island и Control Center теперь можно исследовать без сервера.', 220);
  add('kirinet-updates', ids.mira, 'Всё здесь вымышлено\n\nАккаунты и переписки созданы только для демонстрации. Изменения сохраняются в IndexedDB вашего браузера. Сбросить демо можно в настройках.', 110);
  add('kirinet-updates', ids.mira, 'Offline by design\n\nAfter the first complete load, the app and its bundled media are available offline. You can also serve the included build locally.', 40);
  const folders: Record<string, any> = {}, settings: Record<string, any> = {};
  for (const user of users) {
    folders[user.id] = { version: 0, folders: [{ id: 'work', name: 'Studio', conversation_ids: [dmId] }, { id: 'community', name: 'Community', conversation_ids: ['global', 'kirinet-updates'] }] };
    settings[user.id] = defaultSettings();
  }
  return { version: 1, users, conversations, messages, controls: {}, settings, folders, reactions: {}, hidden: {}, receipts: {}, audits: [], grants: {},
    cases: [{ id: '40000000-0000-4000-8000-000000000001', object_type: 'user', object_id: ids.sora, created_at: time(120), status: 'open', version: 0,
      available_actions: ['review'], reporter_id: ids.aya, reason: 'Synthetic report used to demonstrate the review workflow.', category: 'other', reviewer_id: null, evidence_policy: 'metadata_only', history: [{ status: 'open', actor_id: ids.aya, at: time(120), reason: null }] }] };
}
