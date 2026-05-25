import cityImage from "../../../static/image/city.png";
import jianzhuImage from "../../../static/image/jianzhu.png";
import posterImage from "../../../static/image/poster.png";

import type { ChatImageSkillModel } from "./generationOptions";

export type NewConversationWelcomeCard = {
  id: string;
  imageSrc: string;
  prompt: string;
  model: ChatImageSkillModel;
  resolution: string;
  size: string;
};

const WELCOME_CARD_GENERATION: {
  model: ChatImageSkillModel;
  resolution: string;
  size: string;
} = {
  model: "img2",
  resolution: "2K",
  size: "9:16",
};

export const NEW_CONVERSATION_WELCOME_CARDS: readonly NewConversationWelcomeCard[] =
  [
    {
      id: "city",
      imageSrc: cityImage,
      prompt: `一张充满新春喜庆氛围但不失高雅格调的 2026 城市宣传海报。 双重曝光，构图延续了S型的流动感； 在纯白的纹理背景右下角，一个身穿中国传统服饰的微缩人物正在挥舞着一条长长的红色丝绸舞带，这条红绸在空中舞动，不仅展现出丝绸的柔顺质感，更在向左上方飘动的过程中，奇幻地变形成了一条壮丽的山脉河流。 在这条“河流”中，叠加了一个有山有河的北京城市手绘图，国潮，景色尽在眼底，壮阔雄伟，令人震撼。 北京的地标建筑(故宫，天坛，长城，颐和园，大运河，北海）。 云雾环绕，仙气缥缈，色彩丰富，结构复杂，细节丰富，但因为大面积的留白，画面依然显得清新脱俗，左下角排版着“SPRING 2026”和竖排的宣传语，整体寓意“六朝古都，文化京城”。 文字排版优美，大方，字迹清晰完整。`,
      ...WELCOME_CARD_GENERATION,
    },
    {
      id: "jianzhu",
      imageSrc: jianzhuImage,
      prompt:
        "生成一个南京阅江楼的建筑拆解图，有详细的说明，中式美学风格，深蓝色背景",
      ...WELCOME_CARD_GENERATION,
    },
    {
      id: "poster",
      imageSrc: posterImage,
      prompt: "给蜜雪冰城生成一个宣传海报",
      ...WELCOME_CARD_GENERATION,
    },
  ] as const;
