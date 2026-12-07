import type { Episode } from '@changji/types';

function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  // 表格软件可能会把文本开头的符号识别成公式。
  const text = /^[\t\r\n]|^\s*[=+@＝＋－＠-]/u.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""').replace(/\r\n|\r|\n/gu, '\r\n')}"`;
}

export function serializeShotList(episodes: readonly Episode[]): string {
  const rows: Array<Array<string | number>> = [[
    '剧集 ID', '集数', '剧集名称', '镜头 ID', '场次', '景别', '时长（秒）',
    '地点 ID', '角色 ID', '道具 ID', '动作', '对白', '机位', '接续说明',
    '故事开始（分钟）', '故事结束（分钟）', '服装与妆容', '道具进出', '源文件', '画面提示',
  ]];
  for (const episode of episodes) {
    for (const shot of episode.shots) {
      rows.push([
        episode.id, episode.number, episode.name, shot.id, shot.scene, shot.framing, shot.duration,
        shot.location ?? '', shot.characters.map((person) => person.id).join('、'), shot.props.join('、'),
        shot.action, shot.dialogue ?? '', shot.cameraAngle ?? '', shot.cutReason ?? '',
        shot.storyTime?.start ?? '', shot.storyTime?.end ?? '',
        shot.characters.filter(({ clothing, makeup }) => clothing || makeup).map(({ id, clothing, makeup }) =>
          `${id}：${[clothing && `服装 ${clothing}`, makeup && `妆容 ${makeup}`].filter(Boolean).join('、')}`).join('；'),
        shot.propChanges.map(({ prop, action, reason }) => `${prop} ${action === 'enter' ? '出现' : '离开'}：${reason}`).join('；'),
        shot.source.file, shot.prompt ?? '',
      ]);
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
