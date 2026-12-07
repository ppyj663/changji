import type { Premise } from './types.js';

const places = /便利店|邮局|火车站|地铁站|医院|诊所|学校|养老院|菜市场|餐馆|厨房|电影院|剧院|码头|海边|灯塔|天台|电梯|图书馆|档案馆|博物馆|帐篷|村口|老宅|影棚|花店|面包店|修车铺|候车室|游乐园|办公室|会议室|消防站|废墟|飞船|空间站|太空站|月球基地|火星基地|轨道站|月球农场|实验室/u;
const subjects = /快递员|送餐员|外卖员|店员|宇航员|航天员|维修工|巡检员|程序员|工程师|保安|护士|医生|老师|学生|教师|记者|洗衣工|保洁员|厨师|司机|律师|设计师|摄影师|画家|魔术师|演员|木匠|修鞋匠|修表匠|裁缝|新娘|新郎|机器人|收银员|老板娘|守桥人|管理员|实习生|值守员|档案员/u;

export function readPremise(idea: string): Premise {
  const event = idea.replace(/[。！？!?；;…]+$/u, '');
  const subject = subjects.exec(idea)?.[0];
  const place = places.exec(idea)?.[0]
    ?? /(?:走进|住在|来到|困在|守着|在)(?:一[座间家个处]|那[座间家个处])?([\p{Script=Han}]{2,8}?)(?:里|内|外|门口|，|。)/u.exec(idea)?.[1];
  const namedLead = /(?:名叫|叫作)[「“《]?([\p{Script=Han}]{2,4}?)(?=[」”》、，。；的和与是要在发现遇被])/u.exec(idea)?.[1]
    ?? /[（(](?:主角[：:])?([\p{Script=Han}]{2,3})[）)]/u.exec(idea)?.[1];
  const namedFoil = /(?:搭档|对手|母亲|父亲|妹妹|姐姐|弟弟|哥哥|客人|同事)(?:名叫|叫作|是)[「“]?([\p{Script=Han}]{2,4}?)(?=[」”、，。；的和与在说]|$)/u.exec(idea)?.[1];
  return { idea, event: event || idea, subject, place, namedLead: namedLead === namedFoil ? undefined : namedLead, namedFoil };
}

export function excerpt(text: string, length: number): string {
  const letters = Array.from(text);
  return letters.length > length ? `${letters.slice(0, length).join('')}…` : text;
}
