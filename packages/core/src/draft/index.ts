import { createHash } from 'node:crypto';
import { mixupStory } from './mixup.js';
import { nightStory } from './night.js';
import { readPremise } from './premise.js';
import { signalStory } from './signal.js';
import { witnessStory } from './witness.js';
import type { Beat, DraftEpisode, DraftProject, DraftShot, Role, StoryContext } from './types.js';

export const draftEpisodeRange = { min: 4, max: 12, default: 8 } as const;

interface DraftOptions { episodes?: number; genre?: string; title?: string }

export class DraftError extends Error {
  constructor(readonly field: 'idea' | keyof DraftOptions, message: string) {
    super(message);
  }
}

const roles = ['lead', 'foil', 'ally'] as const;
const actors = {
  lead: [
    ['林照', '小照'], ['温予', '小温'], ['叶遥', '小叶'], ['方栩', '小栩'],
    ['陶冉', '小陶'], ['周笙', '小周'], ['陆简', '小简'], ['夏禾', '小禾'],
  ],
  foil: [
    ['唐牧', '老唐'], ['沈砚', '阿砚'], ['许峤', '老许'], ['韩屿', '阿屿'],
    ['闻越', '老闻'], ['程溪', '阿溪'], ['江淮', '老江'], ['陈晖', '老陈'],
  ],
  ally: [
    ['苏寻', '小苏'], ['顾苇', '阿苇'], ['贺宁', '小贺'], ['梁澄', '阿澄'],
    ['章桥', '小章'], ['姜也', '小姜'], ['何青', '小何'], ['罗葵', '小罗'],
  ],
} as const;

const appearance = {
  lead: { 发型: '齐耳黑色直发', 标记: '右眉尾有一粒浅痣' },
  foil: { 发型: '灰黑色短发，右侧偏分', 标记: '左眼下有浅细纹' },
  ally: { 发型: '自然卷短发，露出额头', 标记: '右耳轮廓有一个小缺口' },
};

const tones = {
  悬疑: {
    light: '压低环境亮度，把光留在人物正在看的地方；压住配乐，让一声真实的动静露出来。',
    levels: ['证物留在焦点，人物的反应在画外。', '收窄景深，只让新出现的信息清楚可辨。',
      '先听动作的声响，再切到接住这个声音的人。', '保留最后一眼的停顿，环境声恢复后切出。'],
  },
  都市: {
    light: '保留现场实景光和工作时的环境声；用近景拍人物如何把话咽下去，再等他们说完。',
    levels: ['让身边人来得及看清第一次拒绝。', '转向话还没有说完的人，停半拍。',
      '收进同一画面，让两个人都对这次决定有反应。', '跟住最后一个离开的人，落在两侧来往的生活声上。'],
  },
  科幻: {
    light: '用显示光照人物面侧，保留继电声与空间噪声；先拍人为操作，再拍世界给出的响应。',
    levels: ['异常和人物留在同一画面，静听一次不合拍的声音。', '固定机位等光源变化，给观众时间读懂原因。',
      '先让旧反馈退出，再拍接手的人回应。', '远处的灯逐处亮起来，保留少量设备底噪。'],
  },
  喜剧: {
    light: '用清楚的正反打保留反应，台词之间不垫笑声；重要包袱后给第二个人一拍才接话。',
    levels: ['停在发现不对劲的脸上，慢一拍才切。', '把当事人和见证人的反应留在同一框。',
      '给等别人反应的人一个完整的停顿。', '留住最后一句话后的表情，听完现场笑声或脚步再切。'],
  },
};

// 四处主线节点始终存在。较短版省略独立支线，保留故事时间顺序。
const episodePriority = [0, 4, 8, 11, 2, 6, 9, 1, 5, 10, 3, 7];
const acts = [0, 4, 8, 11] as const;
const actNames = ['起 · 事件打破常态', '承 · 找到真正矛盾', '转 · 当事人作出选择', '合 · 选择的后果落地'];
const framings = ['全景', '中景', '近景', '近景'];

function inputText(text: string, field: DraftError['field'], label: string): string {
  const clean = text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (!clean || /\p{Cc}/u.test(clean)) throw new DraftError(field, `${label}须为非空文本，且不能包含控制字符。`);
  return clean;
}

function storyFor(idea: string) {
  if (/(?:明天|未来|时间循环|一天后)/u.test(idea) && /(?:信号|回波|录音|电台|通话|求救|语音)/u.test(idea)) {
    return { pattern: signalStory, genre: '科幻' };
  }
  if (/便利店/u.test(idea) && /客人|顾客/u.test(idea) && /不走|不肯离开|不离开|迟迟没走/u.test(idea)
    && !/因为|原来|为了|外星|穿越|鬼|凶手/u.test(idea)) {
    return { pattern: nightStory, genre: '悬疑' };
  }
  if (/婚礼|婚宴|喜宴/u.test(idea) && /名单|座位|桌牌|座次|送错/u.test(idea)) {
    return { pattern: mixupStory, genre: '喜剧' };
  }
  return { pattern: witnessStory, genre: /科幻|机器人|时间循环|外星|太空|飞船/u.test(idea) ? '科幻'
    : /悬疑|谜|失踪|匿名|秘密/u.test(idea) ? '悬疑' : /喜剧|闹笑话|乌龙/u.test(idea) ? '喜剧' : '都市' };
}

function renderEpisode(beat: Beat, index: number, act: number, context: StoryContext, cast: DraftProject['characters'],
  clothes: Record<Role, string>, light: string, hookDirection: string): DraftEpisode {
  const number = index + 1;
  const id = `ep${String(number).padStart(2, '0')}`;
  const resolveMember = (role: Role) => cast[roles.indexOf(role)]!;
  const shots = beat.shots.map((record, shotIndex): DraftShot => ({
    id: `s0${shotIndex + 1}`,
    duration: Math.min(15, Math.max(7, Math.ceil(record.line.length / 3) + 3)),
    framing: framings[shotIndex]!,
    cameraAngle: '轴线左侧',
    scene: 'main',
    location: beat.location,
    characters: [...new Set([record.speaker, ...record.others])].map((role) => {
      const person = resolveMember(role);
      return { id: person.id, name: person.name, appearance: { ...person.appearanceLock }, clothing: clothes[role] };
    }),
    props: [...beat.props],
    dialogue: `${context[record.speaker]}：${record.line}`,
    action: record.action,
    prompt: shotIndex === beat.shots.length - 1 ? hookDirection : light,
  }));
  const markers = beat.props.map((prop) => `【道具：${context[prop]}】`).join(' ');
  const script = [
    `# 第 ${number} 集 · ${beat.title}`, '', `## 本集纪要 · ${actNames[act]}`, '', beat.summary, '',
    `## 场次 1 · ${context[beat.location]}`, '', ...(markers ? [markers, ''] : []),
    ...shots.flatMap((shot) => [`### 镜头 ${shot.id} · ${shot.framing} · ${shot.duration} 秒`, '', shot.action, '', shot.dialogue, '']),
    '## 收尾', '', beat.hook, '', `收尾镜头：${hookDirection}`, '',
  ].join('\n');
  return {
    id, number, name: beat.title, description: `${beat.summary}\n\n收尾：${beat.hook}${hookDirection}`,
    characters: [...new Set(shots.flatMap(({ characters }) => characters.map((person) => person.id)))],
    props: [...new Set(shots.flatMap((shot) => shot.props))], locations: [...new Set(shots.map((shot) => shot.location))],
    targetDuration: shots.reduce((total, shot) => total + shot.duration, 0),
    shots, script,
  };
}

export function generateDraft(text: string, options: DraftOptions = {}): DraftProject {
  const idea = inputText(text, 'idea', '创意');
  const episodes = options.episodes ?? draftEpisodeRange.default;
  if (!Number.isInteger(episodes) || episodes < draftEpisodeRange.min || episodes > draftEpisodeRange.max) {
    throw new DraftError('episodes', `集数须为 ${draftEpisodeRange.min} 至 ${draftEpisodeRange.max} 的整数。`);
  }
  const seed = createHash('sha256').update(idea).digest();
  const premise = readPremise(idea);
  const { pattern, genre: suggestedGenre } = storyFor(idea);
  const genre = options.genre === undefined ? suggestedGenre : inputText(options.genre, 'genre', '类型');
  const tone = genre.includes('科幻') ? tones.科幻 : /喜剧|轻喜|荒诞/u.test(genre) ? tones.喜剧
    : /悬疑|推理|惊悚/u.test(genre) ? tones.悬疑 : tones.都市;
  const setting = pattern.setting(premise);
  const title = options.title === undefined ? setting.titles[seed.readUInt8(0) % setting.titles.length]! : inputText(options.title, 'title', '剧名');
  const reserved = new Set([premise.namedLead, premise.namedFoil].filter((name) => name !== undefined));
  const claimed = new Set<string>();
  const characters = roles.map((role, index) => {
    const options = actors[role].filter(([name]) => !reserved.has(name));
    const [sample, alias] = options[seed.readUInt8(index + 1) % options.length]!;
    const named = role === 'lead' ? premise.namedLead : role === 'foil' ? premise.namedFoil : undefined;
    const name = named && !claimed.has(named) ? named : sample;
    claimed.add(name);
    const part = setting.parts[role];
    return {
      id: role, name, aliases: [name === sample ? alias : `小${Array.from(name)[0]}`],
      description: `${part.occupation}。${part.arc}`, appearanceLock: appearance[role],
      personality: role === 'lead' ? '先做能做的事，受阻时习惯停一下再追问。' : role === 'foil'
        ? '先守住现有的安排，发现伤到别人时愿意承担责任。' : '重视亲眼确认，能用具体行动化解僵局。',
      relationships: role === 'lead' ? [{ character: 'foil', description: '对方握有主角此刻缺少的信息或决定权。' }]
        : [{ character: 'lead', description: role === 'foil' ? '在同一事件上与主角立场相左。' : '陪主角验证现场，并承担验证结果。' }],
    };
  });
  const labels = new Set(characters.map(({ name }) => name));
  for (const person of characters) {
    const alias = person.aliases[0]!;
    if (labels.has(alias)) person.aliases = [];
    else labels.add(alias);
  }
  const [lead, foil, ally] = characters;
  const { places, objects } = setting;
  const context: StoryContext = {
    ...premise, lead: lead!.name, foil: foil!.name, ally: ally!.name,
    main: places.main[0], side: places.side[0], outside: places.outside[0], key: objects.key[0], trace: objects.trace[0],
  };
  const storyBeats = pattern.beats(context);
  const clothes = { lead: setting.parts.lead.clothing, foil: setting.parts.foil.clothing, ally: setting.parts.ally.clothing };
  const chosen = episodePriority.slice(0, episodes).sort((a, b) => a - b);
  const season = chosen.map((beatIndex, index) => {
    const act = acts.filter((start) => start <= beatIndex).length - 1;
    return renderEpisode(storyBeats[beatIndex]!, index, act, context, characters, clothes, tone.light, tone.levels[act]!);
  });
  return {
    title,
    characters,
    locations: Object.entries(places).map(([id, [name, description]]) => ({ id, name, description })),
    props: Object.entries(objects).map(([id, [name, description]]) => ({ id, name, description })),
    terms: [{ preferred: setting.term[0], variants: setting.term[2] },
      ...Object.values(objects).map(([preferred]) => ({ preferred, variants: [] }))],
    episodes: season,
    bible: {
      synopsis: [`# ${title} · 故事梗概`, '', '## 一句话故事', '', setting.logline, '', '## 原始创意', '', `> ${idea}`, '',
        '## 主题', '', setting.theme, '', '## 分集梗概', '',
        ...season.flatMap((episode) => [`### 第 ${episode.number} 集 · ${episode.name}`, '', episode.description ?? '', '']),
      ].join('\n'),
      world: ['# 世界与人物', '', setting.world, '', `**${setting.term[0]}** · ${setting.term[1]}`, '', '## 主要人物', '',
        ...characters.map(({ name, description }) => `- ${name} · ${description}`), '', '## 场景范围', '',
        ...Object.values(places).map(([name, description]) => `- ${name} · ${description}`), '',
      ].join('\n'),
      style: [`# 美术与镜头 · ${genre}`, '', tone.light, '', '镜头沿同一轴线由全景收至近景。保留动作之间的间歇，服装以镜头卡为准。',
        '', '## 分阶段收尾', '', ...actNames.map((act, index) => `- ${act} · ${tone.levels[index]}`), '',
      ].join('\n'),
    },
  };
}
