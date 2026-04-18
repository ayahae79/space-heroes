import express from "express";
import { createServer as createHttpServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { Student, Rocket, GameState } from "./src/types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  const PORT = 3000;

  let gameState: GameState = {
    students: [],
    gameStarted: false,
    questions: [],
    showWinners: false
  };

  const generateRocketSequence = (): Rocket[] => {
    const questions: Rocket[] = [];
    for (let i = 0; i < 10; i++) {
        let x, y;
        if (i < 3) {
            // Easy: One axis is 0 or numbers 1-3
            const fixed = Math.floor(Math.random() * 4);
            const other = 0;
            if (Math.random() > 0.5) { x = fixed; y = other; } 
            else { x = other; y = fixed; }
        } else if (i < 7) {
            // Medium: Numbers 4-7
            x = 4 + Math.floor(Math.random() * 4);
            y = 4 + Math.floor(Math.random() * 4);
        } else {
            // Hard: Large numbers / far out
            x = 8 + Math.floor(Math.random() * 3);
            y = 8 + Math.floor(Math.random() * 3);
            // Ensure we don't exceed 10
            if (x > 10) x = 10;
            if (y > 10) y = 10;
        }
        questions.push({
            id: `q-${i}-${Math.random().toString(36).substr(2, 5)}`,
            x,
            y
        });
    }
    return questions;
  };

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.emit("game:state", gameState);

    socket.on("student:join", (name: string) => {
      const student: Student = {
        id: socket.id,
        name,
        score: 0,
        questionCount: 0,
        isFinished: false,
        startTime: 0,
        currentRocket: null
      };
      gameState.students.push(student);
      io.emit("game:state", gameState);
    });

    socket.on("teacher:start-game", () => {
      gameState.gameStarted = true;
      gameState.showWinners = false;
      gameState.questions = generateRocketSequence();
      gameState.students.forEach(student => {
        student.startTime = Date.now();
        student.currentRocket = gameState.questions[0];
        student.questionCount = 0;
        student.score = 0;
        student.isFinished = false;
      });
      io.emit("game:state", gameState);
    });

    socket.on("teacher:end-game", () => {
      gameState.gameStarted = false;
      gameState.showWinners = true;
      // Force finish everyone
      gameState.students.forEach(s => {
        s.isFinished = true;
        s.currentRocket = null;
      });
      io.emit("game:state", gameState);
    });

    socket.on("teacher:reset", () => {
      gameState.gameStarted = false;
      gameState.showWinners = false;
      gameState.questions = [];
      gameState.students.forEach(s => {
        s.score = 0;
        s.questionCount = 0;
        s.isFinished = false;
        s.currentRocket = null;
        s.startTime = 0;
      });
      io.emit("game:state", gameState);
    });

    socket.on("student:guess", (data: { x: number; y: number }) => {
      const student = gameState.students.find(s => s.id === socket.id);
      if (!student || student.isFinished || !student.currentRocket || !gameState.gameStarted) return;

      const timeElapsed = Date.now() - student.startTime;
      const tenMinutesMs = 10 * 60 * 1000;

      if (timeElapsed > tenMinutesMs) {
        student.isFinished = true;
        student.currentRocket = null;
        io.emit("game:state", gameState);
        socket.emit("game:over", "timeout");
        return;
      }

      const isCorrect = data.x === student.currentRocket.x && data.y === student.currentRocket.y;
      
      if (isCorrect) {
        student.score += 10;
      }
      
      // Increment count regardless of correctness as per "no second try" rule
      student.questionCount += 1;
      
      const prevRocket = student.currentRocket;

      if (student.questionCount >= 10) {
        student.isFinished = true;
        student.currentRocket = null;
        socket.emit("guess:result", { correct: isCorrect, target: prevRocket, final: true });
        setTimeout(() => {
          socket.emit("game:over", "completed");
        }, 3000); // Wait for animations
      } else {
        student.currentRocket = gameState.questions[student.questionCount];
        socket.emit("guess:result", { correct: isCorrect, target: prevRocket, final: false });
      }
      
      io.emit("game:state", gameState);
    });

    socket.on("disconnect", () => {
      gameState.students = gameState.students.filter(s => s.id !== socket.id);
      io.emit("game:state", gameState);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
