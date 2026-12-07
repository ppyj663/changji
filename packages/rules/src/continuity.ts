import { fieldSource } from '@changji/types';
import type { CharacterInShot, Rule, Shot } from '@changji/types';

export const propContinuity: Rule = {
  code: 'prop.appear_disappear',
  description: '同一连续场次的相邻镜头中，道具出现或消失时缺少匹配的进出记录。',
  severity: 'warn',
  suggestion: '核对镜头的 props。确有变化时在当前镜头 propChanges 中记录 enter 或 exit，并写明 reason。',
  check(project, report) {
    for (const episode of project.episodes) {
      let previous: Shot | undefined;
      for (const shot of episode.shots) {
        const before = previous?.scene === shot.scene ? new Set(previous.props) : undefined;
        const after = new Set(shot.props);
        const events = new Map(shot.propChanges.map((event) => [event.prop, event]));
        const propName = (id: string) => project.props.get(id)?.name ?? id;

        if (before) {
          shot.props.forEach((id, index) => {
            if (!before.has(id) && !events.has(id)) {
              report(fieldSource(shot, `props[${index}]`), `道具“${propName(id)}”突然出现在镜头 ${shot.id}。`);
            }
          });
          for (const id of before) {
            if (!after.has(id) && !events.has(id)) {
              report(fieldSource(shot, 'props'), `道具“${propName(id)}”在镜头 ${shot.id} 中无故消失。`);
            }
          }
        }
        for (const event of shot.propChanges) {
          const entering = event.action === 'enter';
          if (after.has(event.prop) !== entering || before?.has(event.prop) === entering) {
            report(fieldSource(event, 'action'), `道具“${propName(event.prop)}”的进出记录与镜头中的在场状态不符。`);
          }
        }
        previous = shot;
      }
    }
  },
};

export const clothingContinuity: Rule = {
  code: 'continuity.clothing',
  description: '同一连续场次中角色服装或妆容改变时，当前镜头缺少变化原因。',
  severity: 'warn',
  suggestion: '沿用当前场次的服装和妆容，或在发生变化的镜头填写 changeReason。',
  check(project, report) {
    for (const episode of project.episodes) {
      let scene: string | undefined;
      const lastSeen = new Map<string, Pick<CharacterInShot, 'clothing' | 'makeup'>>();
      for (const shot of episode.shots) {
        if (shot.scene !== scene) lastSeen.clear();
        scene = shot.scene;
        for (const person of shot.characters) {
          const previous = lastSeen.get(person.id);
          for (const [field, label] of [['clothing', '服装'], ['makeup', '妆容']] as const) {
            const current = person[field];
            const prior = previous?.[field];
            if (current && prior && !person.changeReason && current.normalize() !== prior.normalize()) {
              const name = project.characters.get(person.id)?.name ?? person.id;
              report(fieldSource(person, field), `“${name}”的${label}从“${prior}”变成了“${current}”。`);
            }
          }
          lastSeen.set(person.id, {
            clothing: person.clothing ?? previous?.clothing,
            makeup: person.makeup ?? previous?.makeup,
          });
        }
      }
    }
  },
};
