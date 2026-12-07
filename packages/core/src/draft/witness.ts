import { excerpt } from './premise.js';
import { shot } from './types.js';
import type { Premise, StoryPattern } from './types.js';

function conflict({ idea, subject, place }: Premise) {
  const focus = /[「“]([^」”]{2,14})[」”]/u.exec(idea)?.[1]
    ?? /(?:一直|突然|意外|偷偷|偷种|决定|发现|必须|不得不|想要)([^，,。！!？?；;]{2,16})/u.exec(idea)?.[1]
    ?? place ?? subject ?? excerpt(idea.split(/[，,。！？!?；;]/u)[0] ?? idea, 13);
  if (/父亲|母亲|父母|爸|妈|妹妹|姐姐|哥哥|弟弟|女儿|儿子|奶奶|爷爷|失联|重逢/u.test(idea)) {
    return {
      focus, other: '坚持把家里的往事藏起来的亲人', witness: '曾替两边传话的老邻居',
      key: '退回的信', trace: '折页地址簿', term: '见面约定',
      stake: '如果继续隐瞒，当事人会带着错误的解释离开，再也等不到一次当面说清的机会。',
      secret: '对方当年替别人作了决定，事后把沉默当成了原谅。',
      line: '我替你退过一次信，那之后我再也没敢问你。',
      answer: '你可以劝我，决定由我自己来做。', finish: '那就坐。今天这扇门开着。',
      resolve: '亲人本已准备离开，最终把第二把椅子拉回亮处，约好当事人可以自己决定下一次见面的时间。',
      finalAction: '把另一把椅子拉到光里，侧身给对方留出能坐下的位置。',
    };
  }
  if (/机器人|会说话|发光|幽灵|消失|梦里|魔法|外星|隐身|变成|循环/u.test(idea)) {
    return {
      focus, other: '亲眼见到异常后坚持封住事发位置的人', witness: '能观察环境细节的同伴',
      key: '带时刻的观测条', trace: '方格定位图', term: '同位复验',
      stake: `如果门被封上，和「${focus}」有关的现象可能只被记成一次失误。三人只能趁现场还在做最后一次复验。`,
      secret: '知情人发现异常发生前有一小段遮挡，却怕受牵连，交出记录时抹去了那一段。',
      line: '它出现那一刻，我遮住了这边的光。我以为只要不写，那一段就没人追问。',
      answer: '把你站过的位置标出来。下一次遮光时，我站到另一边看。', finish: '别动。我看见了，这次你们也看得到。',
      resolve: `三人复现了开头和「${focus}」有关的异常，约定留下现场，保留可以核对的原始记录。`,
      finalAction: '从标记处侧跨一步，用掌心把原先被遮住的光引到视线能及的地方。',
    };
  }
  if (/关闭|拆迁|失业|打烊|钱|赔|债|最后一家|抢|比赛|公司|店|租|救|断供/u.test(idea)) {
    return {
      focus, other: '手握最后决定权的负责人', witness: '当天负责交接的同伴',
      key: '双联交接单', trace: '旧班表', term: '见证交接',
      stake: '如果按原安排交接，真正受影响的人连提出异议的机会都没有，旧的责任就会落到下一班人头上。',
      secret: '负责人害怕拖住整个交接，已经替当事人写下了同意。',
      line: '当初以为你会同意，就先填上了。有人问我，我也没再去找你。',
      answer: '当着我的面把那一栏划掉。由我决定签什么。', finish: '这班我来交。下一班进来之前，我们还有时间。',
      resolve: '原先替人填的同意被撤回，交接现场重新开放，真正承担后果的人先签了第一联。',
      finalAction: '在门槛边把已签的那一联放到最上方，转向等交班的人，亲手交到对方手里。',
    };
  }
  return {
    focus, other: '阻止事情传出去的知情人', witness: '愿意陪当事人重走现场的同伴',
    key: '带折痕的便笺', trace: '手画现场图', term: '三方核对',
    stake: '只凭一人的说法，后来的每个人都只能照着被转述过的版本行动。',
    secret: '知情人把自己看不懂的一段划掉，转述的人从此把推测当成了事实。',
    line: '这句我亲眼见到了。后来大家都追问原因，我就补了个自己猜的。',
    answer: '你看见的留着，猜的单独写。接下来我来试。', finish: '走一遍吧。这次我带你们走。',
    resolve: '当事人用从现场核对过的路线重走关键一步，另两人如实补记看到的结果。',
    finalAction: '让开遮挡两人视线的位置，踏出关键一步，在身后的两人都能看见的地方停住。',
  };
}

export const witnessStory: StoryPattern = {
  setting(premise) {
    const { focus, other, witness, key, trace, term, stake, secret } = conflict(premise);
    const main = premise.place ?? '临街的会客室';
    return {
      titles: [`${excerpt(focus, 12)}之后`, `关于${excerpt(focus, 10)}的那天`, `${excerpt(focus, 12)}那一刻`],
      logline: `${premise.event}。事发后，当事人循着一份留下的记录去找现场另两个人，约他们在当天离开前重走一遍现场。${stake}`,
      theme: '当事人拿回自己的决定，需要另外两个人也肯说出自己做过什么。',
      world: `正线从创意事件发生后开始，人物当天会在${main}、能单独说话的侧间及出口之间往返。${secret}要纠正这个结果，三人必须同场核对。`,
      parts: {
        lead: { occupation: premise.subject ?? '创意事件的当事人', arc: '从请求别人给一个说法，到承受公开说出自己的版本会带来的后果。', clothing: '浅灰外套、袖口挽两折' },
        foil: { occupation: other, arc: '从用一句「都过去了」结束谈话，到主动说明当时作了哪一个决定。', clothing: '栗色针织上衣、黑色长裤' },
        ally: { occupation: witness, arc: '从只肯私下说两句，到当面为自己看见的部分负责。', clothing: '深青夹克、浅黄肩带' },
      },
      places: {
        main: [main, `创意事件的关键地点。灯光落在人物发生第一轮交锋的位置，入口动静能被场内听见。`],
        side: [`${main}侧间`, '门掩上后听不清外面的话，可把纸张在矮桌上摊平。'],
        outside: [`${main}出口`, '人物能从这里折返，或者沿出口外的通道离开。'],
      },
      objects: {
        key: [key, '反面留有另一人的笔迹，折起来时只看得见最早的一半。'],
        trace: [trace, '可以记录每个人到达的位置和先后，角落留着可添加的空白。'],
      },
      term: [term, '让当事人与两位在场者各自确认自己所见的部分，并把分歧留在同一份记录里。', ['旁证会签']],
    };
  },
  beats(context) {
    const { lead, foil, ally, key, trace, event } = context;
    const { line, answer, finish, secret, stake, resolve, finalAction } = conflict(context);
    const visibleIncident = excerpt(event.split(/[。！？!?]/u)[0] || event, 90);
    return [
      { title: '把刚才那件事说完', summary: `${event}。${lead}去现场问个明白，${foil}却只给出一份折起来的记录。`, hook: `${lead}发现${key}背面的字是另一个人写的。`, location: 'main', props: ['key'], shots: [
        shot('lead', `${visibleIncident}。${lead}在原地停了一步，抬头和${foil}对视。`, '你也看见了吧？这件事我们得说清楚。', 'foil'),
        shot('foil', `${foil}把${key}折得只能看见最早一行，隔着一臂距离递出。`, '看见的我写在上面了。我还要赶着走。', 'lead'),
        shot('lead', `${lead}接住纸边却没有收手，两秒之后${foil}才松开。`, '你想让我拿着这半句话，自己回去猜？', 'foil'),
        shot('lead', `${lead}把${key}迎着光掀开，纸背的另一道笔迹从折痕后面露出来。`, '等等，背面是谁写的？', 'foil'),
      ] },
      { title: '站到我这一边看', summary: `${ally}和${lead}在现场换站位，印证当时只看得见部分动作。`, hook: `原来一直被当作完整解释的说法来自一个看不全的位置。`, location: 'main', props: ['trace'], shots: [
        shot('ally', `${ally}攥着${trace}站回原地，伸手示意${lead}贴近自己左肩。`, '你站我这儿。头别探出去。', 'lead'),
        shot('lead', `${lead}压下肩从原位看过去，光线在挡板上只露出很窄的一道。`, '我最多看见有人过去。手在哪里，我看不见。', 'ally'),
        shot('ally', `${ally}把手从遮挡线后伸出来，再往后收，动作消失在边缘。`, '他们问我看清没有，我以为问的是人。'),
        shot('lead', `${lead}用指甲在${trace}上压出一个小点，外侧的空白占了半页。`, '那先留下「看不见」。后半句等另一个人来。', 'ally'),
      ] },
      { title: '出口有人等', summary: `${lead}追到出口，${foil}坚持照原计划离开，两人约定给谈话留下最后一段时间。`, hook: `约定只有这一次，出口一过就找不齐三个人。`, location: 'outside', props: [], shots: [
        shot('foil', `${foil}侧身让过一阵来去的脚步声，半只鞋已经踩上门槛。`, '你就当我记错了。现在可以走了吗？', 'lead'),
        shot('lead', `${lead}把伸出去的胳膊收回来，给对方留足转身的地方。`, '我不拦你。请你给我到那边亮灯的时间。', 'foil'),
        shot('foil', `${foil}循着${lead}视线看向通道那头，迈出去的脚又收回来。`, '灯亮的时候，我就走。', 'lead'),
        shot('lead', `${lead}从门槛边退下，抬手把出口空出来。`, '好。在那以前，你听我把话说完。', 'foil'),
      ] },
      { title: '只肯说一半', summary: `${ally}承认替人转过一句话，愿意在见到第三人之后补上前半截。`, hook: `${ally}呼吸放轻，表示愿意当面作证。`, location: 'side', props: ['key'], shots: [
        shot('ally', `${ally}在${key}背面比了半拃，手指一直没碰到墨迹。`, '你听见的那句话，我传过。传出去之前还有半句。', 'lead'),
        shot('lead', `${lead}把${key}转过去，让纸上的这一半正对${ally}。`, '那半句呢？你记得什么就讲什么。', 'ally'),
        shot('ally', `${ally}目光落到侧间半掩的门上，把向前伸出的手又收回。`, '我只跟你说，出去就又是两种说法。'),
        shot('lead', `${lead}拨开半掩的门给外面的人留了一条缝。`, '那就当着三个人说。你站我旁边。', 'ally'),
      ] },
      { title: '是谁补的下半句', summary: `${ally}指出笔迹与现场位置不合。${foil}承认补写的来由。${secret}`, hook: stake, location: 'side', props: ['key', 'trace'], shots: [
        shot('ally', `${ally}把${trace}铺开，在自己实际站过的那一点按住。`, '这个角度只能听见前面那句话。后面的从哪儿来？', 'lead', 'foil'),
        shot('foil', `${foil}把${key}的折痕一点点挤平，纸背朝上留在桌心。`, line, 'lead', 'ally'),
        shot('lead', `${lead}看完背面，抬起眼睛等${foil}也直视自己。`, answer, 'foil'),
        shot('ally', `${ally}把${trace}推到三人都够得到的中间，捏住一角没有放。`, '要在原来的地方说。到了外面，这次我也开口。', 'lead', 'foil'),
      ] },
      { title: '空白留给谁', summary: `${lead}拒绝替${ally}涂改记述，让当时未能看清的段落保留空白。`, hook: `空白会被别人看见，也能证明有人愿意如实承认不知道。`, location: 'side', props: ['trace'], shots: [
        shot('lead', `${lead}推近${trace}，想把其中一条线接上，动作做到一半停住。`, '这段我可以照你说的填，正好接得上。', 'ally'),
        shot('ally', `${ally}把手覆在断开的地方，捏了一下纸角。`, '我只看到这里。再往前是我猜的。', 'lead'),
        shot('lead', `${lead}握着手退回桌沿，把空出来的地方旋到读者眼前。`, '好。空白也算一句，谁来问，我说是我留的。', 'ally'),
        shot('ally', `${ally}移开手，空白和两道旧划痕一起露出来。`, '把我名字留在这里。我也在。', 'lead'),
      ] },
      { title: '今天还走得了吗', summary: `${foil}发现${lead}愿意自己承担选择，不再试图以离开迫使会面结束。`, hook: `${foil}回头问了第一次真正想知道的问题。`, location: 'outside', props: [], shots: [
        shot('foil', `${foil}沿出口的斜光向前一步，发现${lead}站在门边却没跟上。`, '到时候别人问你，你就照今天这套说？', 'lead'),
        shot('lead', `${lead}扶着门边退开一步，留出足够一人通过的位置。`, '问我的我会答。你的那一段，要不要讲由你。', 'foil'),
        shot('foil', `${foil}先把朝外的肩膀转回来，然后脚跟也离开门槛。`, '如果我回去，你让我把话讲到最后吗？', 'lead'),
        shot('lead', `${lead}站到通道的一侧，掌心贴住门板不让它回弹。`, '你讲完我再讲。我们换着来。', 'foil'),
      ] },
      { title: '从哪一步开始', summary: `三人排演一次说清经过的次序，每个人只说亲历的一段。`, hook: `${lead}决定由自己说出最容易被误会的那个动作。`, location: 'side', props: ['trace'], shots: [
        shot('ally', `${ally}把${trace}转过半圈，沿三个位置用指节轻轻各敲一下。`, '别抢着解释，谁站在这里，谁先说。', 'lead', 'foil'),
        shot('foil', `${foil}盯着第二个点，没等手抬起来就吸了一口气。`, '我可以替下一段做个交代。', 'lead', 'ally'),
        shot('lead', `${lead}把自己的手放到那个点上，掌悬着，没遮住余下的线。`, '那一步是我走的。留着我来交代。', 'foil'),
        shot('ally', `${ally}把${trace}沿三个点之间重新折了一道，拿起来时还能露出整个空白区。`, '就从第一步开始。谁听不全，我们停下来。', 'lead', 'foil'),
      ] },
      { title: '让我把这个位置站完', summary: `${lead}回到现场公开说出自己的版本，并决定按新的约定行动。${foil}愿意重做先前的选择。`, hook: `攥了一路的${key}被展平，三人第一次同时看见两种笔迹。`, location: 'main', props: ['key', 'trace'], shots: [
        shot('lead', `${lead}站回事发的位置，把${trace}展开到三个人都能顺着方向看的宽度。`, '我从这里过去，后面发生什么我没看见。', 'foil', 'ally'),
        shot('ally', `${ally}按住${trace}的右下角，站进自己刚才标出的范围。`, '我看到你之前只听见半句。这是我那一半。', 'lead', 'foil'),
        shot('foil', `${foil}掀开${key}遮住背面的那一折，松手让纸自己摊平。`, '那多出来的半句是我添的。我现在收回。', 'lead', 'ally'),
        shot('lead', `${lead}从自己站过的地方迈出去，停在另外两人刚好能并肩跟上的位置。`, '好，这一次的决定请当着我做。', 'foil', 'ally'),
      ] },
      { title: '先让一个人过去', summary: `${ally}准备离开去兑现约定，${lead}请求对方等到${foil}说完最后一句。`, hook: `留到最后的这几步，已经可以由他们自己选。`, location: 'outside', props: [], shots: [
        shot('ally', `${ally}走到通道第一盏灯下面，摸了摸右肩的肩带。`, '我现在过去还来得及。你们俩慢慢讲？', 'lead'),
        shot('lead', `${lead}转身朝侧后方看一眼，再回到通道的光里。`, '等他说完再走吧。刚才你帮我听了很多。', 'ally'),
        shot('ally', `${ally}朝出口探了半步，又站回原来的光圈。`, '行。等完这句，我就去把我那部分办完。', 'lead'),
        shot('lead', `${lead}离开挡住出口的位置，侧肩站到${ally}旁边。`, '好。出口给谁都留着。', 'ally'),
      ] },
      { title: '这一格写现在', summary: `${foil}保留曾经写错的那部分，并在旁边留下当前的决定和自己的姓名。`, hook: `最后一行的时间第一次由三个人一起确认。`, location: 'side', props: ['key', 'trace'], shots: [
        shot('foil', `${foil}把${key}推到${trace}左边，留出半臂长的空白。`, '我差一点想把以前那一句擦掉。', 'lead'),
        shot('lead', `${lead}伸开手挡在旧字上方，没压住纸。`, '留着。把今天这句写在下一格。', 'foil'),
        shot('foil', `${foil}逐笔补写时停了两次，最后把自己的两个字端端正正写在末尾。`, '谁来问，就按我今天签的这行说。', 'lead'),
        shot('ally', `${ally}从桌对面俯身，给最后一格留出可以看清时间的光。`, '时间也写上。等有人来问，我在。', 'lead', 'foil'),
      ] },
      { title: '这回从正面走', summary: `${foil}把更正交还给${lead}。${resolve}`, hook: `从侧间带出来的话，终于变成三个人亲眼看到的结果。`, location: 'outside', props: ['key', 'trace'], shots: [
        shot('foil', `${foil}在出口灯下重新摊开${key}给${lead}看，手指移开最后一行。`, '我把今天说过的话写回去了。你拿着。', 'lead'),
        shot('ally', `${ally}卷起${trace}，露出所有人确认过的最后一个位置。`, '这段我看全了，往后的事你决定。', 'lead', 'foil'),
        shot('lead', `${lead}收好${key}，${finalAction}${foil}在能够看清全过程的地方等着。`, finish, 'foil'),
        shot('ally', `${ally}在${trace}的末尾补记刚才看过的那一步，合起来交给${lead}。`, '这一次我看全了。你说的这个决定，我听见了。', 'lead', 'foil'),
      ] },
    ];
  },
};
