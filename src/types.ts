
export interface Student {
  id: string;
  name: string;
  score: number;
  questionCount: number;
  isFinished: boolean;
  startTime: number;
  currentRocket: Rocket | null;
}

export interface Rocket {
  id: string;
  x: number;
  y: number;
}

export interface GameState {
  students: Student[];
  gameStarted: boolean;
  questions: Rocket[];
  showWinners: boolean;
}
