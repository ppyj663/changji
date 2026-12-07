import { fieldSource } from '@changji/types';
import type { Rule } from '@changji/types';

const placeholder = /^(?:待补充(?:镜头动作|画面描述)?|待填写|待定|占位|todo|tbd)[\p{P}\s]*$/iu;

export const missingAction: Rule = {
  code: 'shot.missing_action',
  description: '镜头缺少动作或画面描述，或仍使用待填占位。',
  severity: 'warn',
  suggestion: '在 action 写明这一镜中能看到的动作、画面或有意保留的静止状态。',
  check(project, report) {
    for (const { shots } of project.episodes) {
      for (const shot of shots) {
        if (!shot.action || placeholder.test(shot.action)) {
          report(fieldSource(shot, 'action'), `镜头 ${shot.id} 尚未填写动作或画面描述。`);
        }
      }
    }
  },
};

export const bibleStub: Rule = {
  code: 'bible.stub',
  description: '已有设定页正文少于 20 个字母或数字，或只包含待填占位。',
  severity: 'info',
  suggestion: '为设定页补上可用于后续写作的梗概、世界约束或视听基调。',
  check(project, report) {
    for (const document of project.bible) {
      const body = document.text.replace(/<!--[\s\S]*?(?:-->|$)/gu, '').split(/\r?\n/u)
        .map((line) => line.trim()).filter((line) => !/^#{1,6}(?:\s|$)/u.test(line) && !placeholder.test(line)).join('\n');
      if ((body.match(/[\p{L}\p{N}]/gu)?.length ?? 0) < 20) {
        report(document.source, '设定页正文过短或仍是待填占位。');
      }
    }
  },
};
