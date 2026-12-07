import { fieldSource } from '@changji/types';
import type { Rule } from '@changji/types';

export const timelineConflict: Rule = {
  code: 'timeline.conflict',
  description: '同一时间轨的剧集或集内镜头倒序、重叠，或镜头超出剧集时间范围。',
  severity: 'error',
  suggestion: '修正故事时间的起止分钟和顺序。独立的剧集时间轨可设置不同的 timeline.track。',
  check(project, report) {
    const latestByTrack = new Map<string, { end: number; id: string }>();

    for (const episode of project.episodes) {
      const timeline = episode.timeline;
      const validEpisodeRange = timeline !== undefined && timeline.end > timeline.start;
      if (timeline && !validEpisodeRange) {
        report(fieldSource(episode, 'timeline.end'), '剧集结束时间必须晚于开始时间。');
      } else if (timeline) {
        const latest = latestByTrack.get(timeline.track);
        if (latest && timeline.start < latest.end) {
          report(fieldSource(episode, 'timeline.start'),
            `剧集开始于第 ${timeline.start} 分钟，早于同轨剧集 ${latest.id} 的结束时间 ${latest.end}。`);
        }
        if (!latest || timeline.end > latest.end) latestByTrack.set(timeline.track, { end: timeline.end, id: episode.id });
      }

      let lastShot: { end: number; id: string } | undefined;
      for (const shot of episode.shots) {
        const time = shot.storyTime;
        if (!time) continue;
        if (time.end <= time.start) {
          report(fieldSource(shot, 'storyTime.end'), '镜头结束时间必须晚于开始时间。');
          continue;
        }
        if (lastShot && time.start < lastShot.end) {
          report(fieldSource(shot, 'storyTime.start'), `镜头时间早于前序镜头 ${lastShot.id} 的结束时间 ${lastShot.end}。`);
        }
        if (validEpisodeRange && (time.start < timeline.start || time.end > timeline.end)) {
          report(fieldSource(shot, 'storyTime'), `镜头时间超出剧集的 ${timeline.start} 至 ${timeline.end} 分钟范围。`);
        }
        if (!lastShot || time.end > lastShot.end) lastShot = { end: time.end, id: shot.id };
      }
    }
  },
};
