import { fieldSource } from '@changji/types';
import type { Located, Rule, Source } from '@changji/types';

const formatSeconds = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });

export const durationAnomaly: Rule = {
  code: 'shot.duration_anomaly',
  description: '单镜头短于 0.5 秒或长于 15 秒，或镜头总时长显著偏离剧集目标。',
  severity: 'warn',
  suggestion: '检查 duration 的单位是否为秒，按节奏调整镜头，或改正剧集 targetDuration。',
  check(project, report) {
    for (const episode of project.episodes) {
      let total = 0;
      for (const shot of episode.shots) {
        total += shot.duration;
        if (shot.duration < 0.5 || shot.duration > 15) {
          report(fieldSource(shot, 'duration'), `镜头 ${shot.id} 时长 ${formatSeconds.format(shot.duration)} 秒，超出 0.5 至 15 秒区间。`);
        }
      }
      if (episode.targetDuration !== undefined && Math.abs(total - episode.targetDuration) > Math.max(2, episode.targetDuration * 0.2)) {
        report(fieldSource(episode, 'targetDuration'),
          `镜头总时长 ${formatSeconds.format(total)} 秒，与剧集目标 ${formatSeconds.format(episode.targetDuration)} 秒差距过大。`);
      }
    }
  },
};

const referenceGroups = [
  { field: 'characters', label: '角色' },
  { field: 'locations', label: '地点' },
  { field: 'props', label: '道具' },
] as const;

export const missingLocation: Rule = {
  code: 'location.missing',
  description: '同一连续场次已标注地点，部分镜头却遗漏了 location。',
  severity: 'warn',
  suggestion: '核对镜头实际发生的地点，在 location 填入地点卡的 id，并在本集 locations 中登记。',
  check(project, report) {
    for (const { shots } of project.episodes) {
      let start = 0;
      while (start < shots.length) {
        const scene = shots[start]?.scene;
        let end = start + 1;
        while (end < shots.length && shots[end]?.scene === scene) end++;
        const sceneShots = shots.slice(start, end);
        start = end;
        if (sceneShots.every((shot) => shot.location === undefined)) continue;
        for (const shot of sceneShots) {
          if (shot.location === undefined) {
            report(fieldSource(shot, 'location'), `场次“${shot.scene}”已有地点标注，镜头 ${shot.id} 缺少 location。`);
          }
        }
      }
    }
  },
};

export const missingReferences: Rule = {
  code: 'episode.missing_refs',
  description: '剧集或镜头引用未建卡的角色、地点、道具，或镜头使用的实体未列入本集清单。',
  severity: 'error',
  suggestion: '修正字段里的 id 或补齐实体卡，并在 episode.yaml 的对应清单中登记镜头引用。',
  check(project, report) {
    for (const episode of project.episodes) {
      for (const { field, label } of referenceGroups) {
        const known = project[field];
        const declared = new Set(episode[field]);
        const ref = (id: string, source: Source, inShot: boolean) => {
          if (!known.has(id)) report(source, `找不到${label}“${id}”的资料卡。`);
          else if (inShot && !declared.has(id)) report(source, `${label}“${id}”尚未列入本集的 ${field} 清单。`);
        };
        const indexed = (owner: Located, name: string) => (id: string, index: number) =>
          ref(id, fieldSource(owner, `${name}[${index}]`), owner !== episode);
        episode[field].forEach(indexed(episode, field));
        for (const shot of episode.shots) {
          if (field === 'characters') {
            for (const person of shot.characters) ref(person.id, fieldSource(person, 'id'), true);
          } else if (field === 'locations') {
            if (shot.location && known.has(shot.location)) ref(shot.location, fieldSource(shot, 'location'), true);
          } else {
            shot.props.forEach(indexed(shot, 'props'));
            for (const entry of shot.propChanges) ref(entry.prop, fieldSource(entry, 'prop'), true);
          }
        }
      }
    }
  },
};
