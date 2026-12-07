import { fieldSource } from '@changji/types';
import type { Rule } from '@changji/types';

export const orphanSpeaker: Rule = {
  code: 'dialogue.orphan_speaker',
  description: '镜头对白标注了该镜头和剧集角色清单都未登记的说话人。',
  severity: 'warn',
  suggestion: '核对说话人的姓名、别名或角色 ID，并补充镜头角色或剧集角色。旁白可标为“旁白”。',
  check(project, report) {
    for (const episode of project.episodes) {
      for (const shot of episode.shots) {
        if (!shot.dialogue) continue;
        const allowed = new Set(['旁白', ...episode.characters, ...shot.characters.map((person) => person.id)]);
        for (const id of [...allowed]) {
          const card = project.characters.get(id);
          if (card) for (const name of [card.name, ...card.aliases]) allowed.add(name.normalize('NFKC'));
        }
        const reported = new Set<string>();
        for (const line of shot.dialogue.split(/\r?\n/u)) {
          const label = /^\s*([\p{L}\p{N}_-][\p{L}\p{N}_ -]{0,39})\s*[:：]/u.exec(line)?.[1]?.trim().normalize('NFKC');
          if (!label || allowed.has(label) || reported.has(label)) continue;
          reported.add(label);
          report(fieldSource(shot, 'dialogue'), `镜头 ${shot.id} 的说话人“${label}”不在本镜头或本集角色清单中。`);
        }
      }
    }
  },
};

const framingRanks: Record<string, number> = { 大远景: 0, 远景: 1, 全景: 2, 中景: 3, 近景: 4, 特写: 5, 大特写: 6 };

function framingRank(framing: string): number | undefined {
  const label = /大远景|大特写|远景|全景|中景|近景|特写/u.exec(framing)?.[0];
  return label === undefined ? undefined : framingRanks[label];
}

export const framingJump: Rule = {
  code: 'shot.framing_jump',
  description: '同一场次、同一地点的相邻镜头大幅跳景别，或从轴线一侧直接切到另一侧。',
  severity: 'warn',
  suggestion: '考虑插入过渡镜头，或在有意跳切时用 cutReason 说明。可在场记配置中调整步数和越轴检查。',
  check(project, report) {
    const { maxStep = 3, checkReverseAngle = true } = project.config.rules['shot.framing_jump'] ?? {};
    for (const { shots } of project.episodes) {
      for (const [index, shot] of shots.entries()) {
        const previous = shots[index - 1];
        if (!previous || previous.scene !== shot.scene || previous.location !== shot.location || shot.cutReason) continue;
        const before = framingRank(previous.framing);
        const after = framingRank(shot.framing);
        if (before !== undefined && after !== undefined && Math.abs(before - after) > maxStep) {
          report(fieldSource(shot, 'framing'), `镜头 ${previous.id}（${previous.framing}）到 ${shot.id}（${shot.framing}）跨了 ${Math.abs(before - after)} 档。`);
        }
        const angles = [previous.cameraAngle, shot.cameraAngle];
        if (checkReverseAngle && angles.includes('轴线左侧') && angles.includes('轴线右侧')) {
          report(fieldSource(shot, 'cameraAngle'), `镜头 ${previous.id} 到 ${shot.id} 由${previous.cameraAngle}直接切到${shot.cameraAngle}。`);
        }
      }
    }
  },
};

export const unusedCharacter: Rule = {
  code: 'character.unused',
  description: '角色卡未被剧集、镜头、其他角色的关系字段或文字正文引用。',
  severity: 'info',
  suggestion: '需要出场时将角色加入剧集或镜头。预留角色卡可保留，并按项目需要关闭此规则。',
  check(project, report) {
    const used = new Set(project.episodes.flatMap((episode) => [
      ...episode.characters, ...episode.shots.flatMap((shot) => shot.characters.map((person) => person.id)),
    ]));
    for (const card of project.characters.values()) {
      for (const relation of card.relationships) if (relation.character !== card.id) used.add(relation.character);
    }
    const text = [
      ...project.bible.map((doc) => doc.text),
      ...project.episodes.flatMap((episode) => [episode.script?.text, ...episode.shots.flatMap((shot) => [shot.action, shot.dialogue])]),
    ].join('\n').normalize('NFKC');
    for (const [id, card] of project.characters) {
      if (!used.has(id) && ![card.name, ...card.aliases].some((name) => text.includes(name.normalize('NFKC')))) {
        report(fieldSource(card, 'id'), `角色“${card.name}”（${id}）尚未在项目中使用。`);
      }
    }
  },
};

export const undefinedShotLocation: Rule = {
  code: 'location.undefined_in_shot',
  description: '镜头填写了空白或未建卡的地点，或连续场次完全没有填写地点。',
  severity: 'error',
  suggestion: '为镜头填写 location，使用项目地点卡的 id 并在 episode.yaml 的 locations 中登记。',
  check(project, report) {
    for (const { shots } of project.episodes) {
      for (let start = 0; start < shots.length;) {
        const scene = shots[start]?.scene;
        let end = start + 1;
        while (end < shots.length && shots[end]?.scene === scene) end++;
        const group = shots.slice(start, end);
        const allOmitted = group.every((shot) => shot.location === undefined);
        for (const shot of group) {
          if (allOmitted || shot.location === '') {
            report(fieldSource(shot, 'location'), `镜头 ${shot.id} 没有填写地点。`);
          } else if (shot.location !== undefined && !project.locations.has(shot.location)) {
            report(fieldSource(shot, 'location'), `镜头 ${shot.id} 的地点“${shot.location}”没有对应资料卡。`);
          }
        }
        start = end;
      }
    }
  },
};

export const unregisteredPropMention: Rule = {
  code: 'prop.unregistered_mention',
  description: '剧本显式标记的道具未建卡，或正文出现已建卡但未列入本集的道具名。',
  severity: 'warn',
  suggestion: '在 props/ 创建道具卡，并把卡片 ID 加入本集的 props 清单。正文可用【道具：道具名称】明确标注。',
  check(project, report) {
    const cards = [...project.props.values()].sort((a, b) => b.name.length - a.name.length);
    for (const episode of project.episodes) {
      if (!episode.script) continue;
      const { source, text } = episode.script;
      const declared = new Set(episode.props);
      const seen = new Set<string>();
      for (const [index, line] of text.split(/\r?\n/u).entries()) {
        const flag = (name: string, column: number, reason: string) => {
          if (seen.has(name)) return;
          seen.add(name);
          report({ ...source, line: source.line + index, column }, `道具“${name}”${reason}。`);
        };
        const prose = line.replaceAll(/【道具\s*[:：]\s*([^】]+)】/gu, (match: string, label: string, offset: number) => {
          const name = label.trim();
          if (!name) return match;
          const matches = cards.filter((card) => card.name === name || card.id === name);
          if (matches.length === 0) flag(name, offset + 1, '尚未建卡');
          else if (!matches.some((card) => declared.has(card.id))) flag(matches[0]!.name, offset + 1, '尚未列入本集');
          return ' '.repeat(match.length);
        });
        let remainder = prose;
        for (const card of cards) {
          const column = remainder.indexOf(card.name);
          if (column < 0) continue;
          if (!cards.some((other) => other.name === card.name && declared.has(other.id))) flag(card.name, column + 1, '尚未列入本集');
          remainder = remainder.replaceAll(card.name, ' '.repeat(card.name.length));
        }
      }
    }
  },
};
