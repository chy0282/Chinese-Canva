
export interface Poem {
  title: string;
  author: string;
  dynasty: string;
  lines: string[];
}

export interface KeywordMeaning {
  keyword: string;
  meaning: string;
}

export interface PoemAnalysis {
  explanation: string;
  keywords: KeywordMeaning[];
}

export interface DrawingEvaluation {
  imageryScore: number;      // 意象完整度
  atmosphereScore: number;   // 氛圍契合度
  compositionScore: number;  // 構圖美感
  totalScore: number;
  positiveFeedback: string;
  suggestions: string[];
}

export interface FinalEvaluation {
  imageryScore: number;      // 意象完整度
  atmosphereScore: number;   // 氛圍契合度
  compositionScore: number;  // 構圖美感
  totalScore: number;
  finalPraise: string;
}
