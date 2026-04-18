import { useEffect, useState, useRef, useMemo, FormEvent } from 'react';
import { io, Socket } from 'socket.io-client';
import { motion, AnimatePresence } from 'motion/react';
import { Rocket as RocketIcon, Shield, Trophy, Users, GraduationCap, Target, Send, Earth, Timer, CheckCircle2, AlertCircle, Delete, ArrowLeft } from 'lucide-react';
import { Student, Rocket, GameState } from './types.ts';

const GRID_SIZE = 10;
const PADDING = 60;

const toArabicNums = (num: string | number) => {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return num.toString().replace(/\d/g, (d) => arabicDigits[parseInt(d)]);
};

interface AnimationState {
  type: 'interceptor' | 'impact-earth' | 'impact-rocket';
  startX?: { x: number, y: number };
  endX?: { x: number, y: number };
  startTime: number;
}

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [gameState, setGameState] = useState<GameState>({ students: [], gameStarted: false });
  const [role, setRole] = useState<'student' | 'teacher' | null>(null);
  const [name, setName] = useState('');
  const [isJoined, setIsJoined] = useState(false);
  const [guessX, setGuessX] = useState('');
  const [guessY, setGuessY] = useState('');
  const [activeInput, setActiveInput] = useState<'x' | 'y'>('x');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(10 * 60);
  const [gameOver, setGameOver] = useState<'completed' | 'timeout' | null>(null);
  const [activeAnimation, setActiveAnimation] = useState<AnimationState | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const currentStudent = useMemo(() => 
    gameState.students.find(s => s.id === socket?.id), 
    [gameState.students, socket?.id]
  );

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on('game:state', (state: GameState) => {
      setGameState(state);
    });

    newSocket.on('guess:result', ({ correct, target }) => {
      if (correct) {
        setFeedback({ type: 'success', message: 'أحسنت! أصبت الهدف بدقة 🎯' });
        setActiveAnimation({
          type: 'interceptor',
          startX: { x: 10, y: 5 }, // Starting from Earth
          endX: { x: target.x, y: target.y },
          startTime: Date.now()
        });
      } else {
        setFeedback({ type: 'error', message: 'أهوه! أصاب الصاروخ الكوكب 💥' });
        setActiveAnimation({
          type: 'impact-earth',
          startX: { x: target.x, y: target.y },
          endX: { x: 10, y: target.y }, // Hit Earth at that horizontal line
          startTime: Date.now()
        });
      }
      setTimeout(() => {
        setFeedback(null);
        setActiveAnimation(null);
      }, 3000);
    });

    newSocket.on('game:over', (reason: 'completed' | 'timeout') => {
      setGameOver(reason);
    });

    return () => {
      newSocket.close();
    };
  }, []);

  useEffect(() => {
    if (isJoined && !gameOver && role === 'student' && currentStudent && gameState.gameStarted) {
      const interval = setInterval(() => {
        const elapsed = (Date.now() - currentStudent.startTime) / 1000;
        const remaining = Math.max(0, 10 * 60 - elapsed);
        setTimeLeft(Math.floor(remaining));
        if (remaining <= 0) {
          setGameOver('timeout');
          clearInterval(interval);
        }
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isJoined, gameOver, role, currentStudent, gameState.gameStarted]);

  useEffect(() => {
    if (!gameState.gameStarted && !gameState.showWinners) {
      setGameOver(null);
    }
  }, [gameState.gameStarted, gameState.showWinners]);

  const handleJoin = () => {
    if (name.trim() && socket) {
      socket.emit('student:join', name.trim());
      setIsJoined(true);
    }
  };

  const handleKeypadPress = (val: string) => {
    if (activeInput === 'x') {
      setGuessX(val);
      setActiveInput('y');
    } else {
      setGuessY(val);
    }
  };

  const handleBackspace = () => {
    if (activeInput === 'y') {
      if (guessY === '') setActiveInput('x');
      else setGuessY('');
    } else {
      setGuessX('');
    }
  };

  const handleLaunch = () => {
    if (socket && guessX !== '' && guessY !== '') {
      socket.emit('student:guess', { x: parseInt(guessX), y: parseInt(guessY) });
      setGuessX('');
      setGuessY('');
      setActiveInput('x');
    }
  };

  const handleStartGame = () => {
    if (socket && role === 'teacher') {
      socket.emit('teacher:start-game');
    }
  };

  const handleEndGame = () => {
    if (socket && role === 'teacher') {
      socket.emit('teacher:end-game');
    }
  };

  const handleReset = () => {
    if (socket && role === 'teacher') {
      socket.emit('teacher:reset');
    }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // Canvas Drawing logic
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawRocket = (x: number, y: number, angle: number, isInterceptor = false) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      
      const scale = 1.8; // Bigger rocket
      
      // Body
      const gradient = ctx.createLinearGradient(-12 * scale, 0, 12 * scale, 0);
      gradient.addColorStop(0, isInterceptor ? '#0ea5e9' : '#94a3b8');
      gradient.addColorStop(1, isInterceptor ? '#22d3ee' : '#cbd5e1');
      ctx.fillStyle = gradient;
      
      ctx.beginPath();
      ctx.ellipse(0, 0, 15 * scale, 8 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      
      // Glass cockpit
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.beginPath();
      ctx.ellipse(4 * scale, -2 * scale, 6 * scale, 3 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Nose
      ctx.fillStyle = isInterceptor ? '#0369a1' : '#be185d';
      ctx.beginPath();
      ctx.moveTo(15 * scale, 0);
      ctx.lineTo(8 * scale, -5 * scale);
      ctx.lineTo(8 * scale, 5 * scale);
      ctx.closePath();
      ctx.fill();

      // Fins
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-10 * scale, -5 * scale);
      ctx.lineTo(-18 * scale, -12 * scale);
      ctx.lineTo(-5 * scale, -5 * scale);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10 * scale, 5 * scale);
      ctx.lineTo(-18 * scale, 12 * scale);
      ctx.lineTo(-5 * scale, 5 * scale);
      ctx.fill();

      // Flame
      const pulse = (Math.sin(Date.now() / 50) + 1) / 2;
      const flameGrad = ctx.createRadialGradient(-15 * scale, 0, 0, -15 * scale, 0, 20 * scale);
      flameGrad.addColorStop(0, isInterceptor ? '#38bdf8' : '#fb923c');
      flameGrad.addColorStop(1, 'transparent');
      
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-15 * scale, 0);
      ctx.lineTo(-30 * scale - 10 * pulse, -8 * scale);
      ctx.lineTo(-30 * scale - 10 * pulse, 8 * scale);
      ctx.closePath();
      ctx.fill();
      
      ctx.restore();
    };

    const drawBigEarth = () => {
      const width = canvas.width;
      const height = canvas.height;
      const x = width - PADDING + 60;
      const y = height / 2;
      const radius = 220;

      ctx.save();
      
      // Atmospheric glow layers
      for(let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x, y, radius + (i+1)*12, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(59, 130, 246, ${0.1 - i*0.03})`;
        ctx.fill();
      }

      // Base Water
      const waterGrad = ctx.createRadialGradient(x - 50, y - 50, 20, x, y, radius);
      waterGrad.addColorStop(0, '#3b82f6');
      waterGrad.addColorStop(1, '#1e3a8a');
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = waterGrad;
      ctx.fill();

      // Land masses (More detailed)
      ctx.fillStyle = '#22c55e';
      const drawLand = (lx: number, ly: number, size: number) => {
        ctx.beginPath();
        ctx.arc(lx, ly, size, 0, Math.PI * 2);
        ctx.fill();
      };
      
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.clip();
      
      drawLand(x - 80, y - 100, 70);
      drawLand(x - 120, y + 40, 90);
      drawLand(x - 30, y + 120, 60);
      drawLand(x + 50, y - 40, 80);
      
      // Clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      const cloudTime = Date.now() / 5000;
      for(let i = 0; i < 5; i++) {
         const cx = x - 100 + Math.sin(cloudTime + i) * 100;
         const cy = y - 150 + i * 60;
         ctx.beginPath();
         ctx.ellipse(cx, cy, 40, 15, 0, 0, Math.PI * 2);
         ctx.fill();
      }
      
      ctx.restore();

      // Shadow/Shading for 3D look
      const shadowGrad = ctx.createRadialGradient(x - 100, y - 100, 50, x, y, radius);
      shadowGrad.addColorStop(0, 'rgba(255,255,255,0.1)');
      shadowGrad.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = shadowGrad;
      ctx.fill();

      ctx.restore();
    };

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      const stepX = (width - 2 * PADDING - 200) / GRID_SIZE; // Even more space for Earth
      const stepY = (height - 2 * PADDING) / GRID_SIZE;

      ctx.clearRect(0, 0, width, height);

      drawBigEarth();

      // Grid Base Background
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(PADDING, PADDING, GRID_SIZE * stepX, GRID_SIZE * stepY);

      // Grid
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= GRID_SIZE; i++) {
        ctx.moveTo(PADDING + i * stepX, PADDING);
        ctx.lineTo(PADDING + i * stepX, height - PADDING);
        ctx.moveTo(PADDING, PADDING + i * stepY);
        ctx.lineTo(PADDING + GRID_SIZE * stepX, PADDING + i * stepY);
      }
      ctx.stroke();

      // Axis
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(PADDING, PADDING);
      ctx.lineTo(PADDING, height - PADDING);
      ctx.moveTo(PADDING, height - PADDING);
      ctx.lineTo(PADDING + GRID_SIZE * stepX, height - PADDING);
      ctx.stroke();

      // Labels
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 16px Inter';
      ctx.textAlign = 'center';
      for (let i = 0; i <= GRID_SIZE; i++) {
        ctx.fillText(toArabicNums(i), PADDING + i * stepX, height - PADDING + 25);
        ctx.textAlign = 'right';
        ctx.fillText(toArabicNums(i), PADDING - 15, height - PADDING - i * stepY + 6);
        ctx.textAlign = 'center';
      }

      // Draw Main Target Rocket
      if (currentStudent?.currentRocket && !activeAnimation && !gameOver) {
        const r = currentStudent.currentRocket;
        drawRocket(PADDING + r.x * stepX, height - PADDING - r.y * stepY, 0);
      }

      // Draw Animations
      if (activeAnimation) {
        const progress = Math.min(1, (Date.now() - activeAnimation.startTime) / 2000);
        
        if (activeAnimation.type === 'interceptor') {
          // Shoot from Earth to Rocket
          const startX = PADDING + 10 * stepX + 50; 
          const startY = height / 2;
          const endX = PADDING + activeAnimation.endX!.x * stepX;
          const endY = height - PADDING - activeAnimation.endX!.y * stepY;
          
          const curX = startX + (endX - startX) * progress;
          const curY = startY + (endY - startY) * progress;
          const angle = Math.atan2(endY - startY, endX - startX);
          
          if (progress < 1) {
            drawRocket(curX, curY, angle, true);
            drawRocket(endX, endY, 0);
          } else {
            // Impact!
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(endX, endY, 30, 0, Math.PI * 2);
            ctx.fill();
          }
        } 
        else if (activeAnimation.type === 'impact-earth') {
          // Rocket moves to Earth
          const startX = PADDING + activeAnimation.startX!.x * stepX;
          const startY = height - PADDING - activeAnimation.startX!.y * stepY;
          const endX = PADDING + 10 * stepX + 40;
          const endY = height / 2;

          const curX = startX + (endX - startX) * progress;
          const curY = startY + (endY - startY) * progress;
          const angle = Math.atan2(endY - startY, endX - startX);

          if (progress < 1) {
            drawRocket(curX, curY, angle);
          } else {
            // Blast Earth
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(endX, endY, 40, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    let animationId: number;
    const render = () => { draw(); animationId = requestAnimationFrame(render); };
    render();
    return () => cancelAnimationFrame(animationId);
  }, [currentStudent, activeAnimation, gameOver]);

  if (!role) {
    return (
      <div className="min-h-screen relative text-text-main flex items-center justify-center p-4 font-inter overflow-hidden bg-space" dir="rtl">
        {/* Animated Background */}
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,#1e1b4b_0%,#0f172a_100%)]" />
          {[...Array(50)].map((_, i) => (
            <motion.div
              key={i}
              initial={{ opacity: Math.random() }}
              animate={{ opacity: [0.2, 1, 0.2] }}
              transition={{ duration: 2 + Math.random() * 3, repeat: Infinity }}
              className="absolute w-1 h-1 bg-white rounded-full shadow-[0_0_8px_white]"
              style={{
                top: `${Math.random() * 100}%`,
                left: `${Math.random() * 100}%`,
              }}
            />
          ))}
          <motion.div 
            animate={{ 
              y: [0, -20, 0],
              rotate: [0, 2, -2, 0]
            }}
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-1/4 right-1/4 opacity-20"
          >
            <Earth className="w-64 h-64 text-cyan-accent blur-sm" />
          </motion.div>
        </div>
        
        <div className="max-w-xl w-full text-center space-y-12 relative z-10">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }} 
            animate={{ scale: 1, opacity: 1 }}
            className="bg-slate-900/80 backdrop-blur-2xl p-12 rounded-[4rem] shadow-[0_30px_100px_rgba(0,0,0,0.8)] border-2 border-white/10"
          >
            <div className="relative inline-block mb-10">
               <motion.div 
                 animate={{ rotate: 360 }}
                 transition={{ duration: 20, repeat: Infinity, ease: 'linear' }}
                 className="absolute -inset-4 border-2 border-dashed border-cyan-accent/30 rounded-full"
               />
               <div className="relative bg-gradient-to-tr from-cyan-600 to-blue-500 p-8 rounded-[2.5rem] shadow-2xl">
                 <RocketIcon className="w-16 h-16 text-white" />
               </div>
            </div>
            
            <div className="space-y-6">
              <h1 className="text-7xl font-black tracking-tight text-white drop-shadow-2xl">
                أبطال <span className="text-cyan-accent">الفضاء</span>
              </h1>
              <p className="text-text-dim max-w-sm mx-auto text-2xl leading-relaxed font-bold">
                مهمة الدفاع الكوني الكبرى! هل أنت مستعد للتدريب؟ 🌌🪐
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-12">
              <button
                onClick={() => setRole('student')}
                className="group relative flex flex-col items-center gap-6 p-10 bg-white/5 border-2 border-white/10 rounded-[3rem] hover:bg-cyan-accent hover:border-cyan-400 transition-all active:scale-95 overflow-hidden"
              >
                <div className="absolute inset-0 bg-gradient-to-tr from-cyan-600/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative w-20 h-20 bg-cyan-accent text-white rounded-3xl flex items-center justify-center shadow-lg group-hover:rotate-12 transition-transform">
                  <Users className="w-10 h-10" />
                </div>
                <span className="relative font-black text-2xl text-white tracking-tight">قائد الدفاع</span>
              </button>
              <button
                onClick={() => setRole('teacher')}
                className="group relative flex flex-col items-center gap-6 p-10 bg-white/5 border-2 border-white/10 rounded-[3rem] hover:bg-pink-accent hover:border-pink-400 transition-all active:scale-95 overflow-hidden"
              >
                <div className="absolute inset-0 bg-gradient-to-tr from-pink-600/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative w-20 h-20 bg-pink-accent text-white rounded-3xl flex items-center justify-center shadow-lg group-hover:-rotate-12 transition-transform">
                  <GraduationCap className="w-10 h-10" />
                </div>
                <span className="relative font-black text-2xl text-white tracking-tight">غرفة التحكم</span>
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  if (role === 'student' && !isJoined) {
    return (
      <div className="min-h-screen relative text-text-main flex items-center justify-center p-4 font-inter overflow-hidden bg-space" dir="rtl">
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,#312e81_0%,#0f172a_100%)]" />
        </div>

        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="relative z-10 max-w-sm w-full bg-slate-900 border border-white/10 p-12 rounded-[3.5rem] shadow-2xl space-y-10">
          <div className="text-center space-y-4">
            <div className="w-24 h-24 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-[2rem] flex items-center justify-center mx-auto shadow-xl shadow-cyan-500/20">
              <Shield className="w-12 h-12 text-white" />
            </div>
            <h2 className="text-4xl font-black text-white">تسجيل القائد</h2>
            <p className="text-text-dim text-xl font-bold">أدخل اسمك الرمزي للبدء</p>
          </div>
          <div className="space-y-6">
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="الاسم هنا..."
              className="w-full bg-slate-800 border-2 border-slate-700 rounded-2xl px-6 py-6 focus:outline-none focus:border-cyan-accent transition-all font-black text-center text-3xl text-white shadow-inner"
              onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
            />
            <button onClick={handleJoin} disabled={!name.trim()} className="w-full bg-cyan-accent text-white font-black py-6 rounded-2xl text-2xl hover:bg-sky-400 disabled:opacity-30 transition-all shadow-xl shadow-cyan-accent/20 active:scale-95">انضمام للمهمة</button>
            <button onClick={() => setRole(null)} className="w-full text-text-dim text-md font-bold hover:text-white transition-colors">رجوع للقائمة</button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (role === 'student' && isJoined && !gameState.gameStarted) {
    return (
      <div className="min-h-screen relative text-text-main flex items-center justify-center p-4 font-inter overflow-hidden bg-space" dir="rtl">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_80%,#312e81_0%,#0f172a_100%)]" />

        <div className="relative z-10 max-w-2xl w-full text-center space-y-12 bg-slate-900/90 backdrop-blur-xl p-16 rounded-[4rem] shadow-2xl border border-white/10">
          <div className="relative space-y-8">
            <motion.div 
              animate={{ 
                y: [0, -30, 0],
                rotate: [0, 10, -10, 0]
              }}
              transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
              className="w-40 h-40 bg-gradient-to-tr from-indigo-600 to-blue-400 rounded-[2.5rem] mx-auto flex items-center justify-center shadow-2xl relative"
            >
              <RocketIcon className="w-20 h-20 text-white" />
              <div className="absolute -bottom-8 w-24 h-6 bg-cyan-400/20 blur-xl rounded-full" />
            </motion.div>
            
            <div className="space-y-6">
              <h2 className="text-6xl font-black text-white">قاعدة الاستعداد</h2>
              <p className="text-cyan-accent text-3xl font-black">أهلاً بك يا بطل <span className="text-white underline decoration-dashed underline-offset-8">{name}</span></p>
              
              <motion.div 
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ repeat: Infinity, duration: 2 }}
                className="inline-flex items-center gap-6 px-12 py-6 bg-white/5 border-2 border-white/10 text-white rounded-[2.5rem] font-black text-2xl mt-10"
              >
                <div className="w-4 h-4 bg-cyan-accent rounded-full animate-pulse" />
                <span>بانتظار إشارة المعلم للبدء...</span>
              </motion.div>
            </div>

            <div className="bg-black/20 p-10 rounded-[3rem] mt-12 border border-white/5">
              <h3 className="text-xl font-black text-text-dim mb-8 flex items-center justify-center gap-4 uppercase tracking-[0.2em]">
                القادة المستعدون ({toArabicNums(gameState.students.length)})
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                {gameState.students.map((s, idx) => (
                  <motion.div 
                    initial={{ y: 20, opacity: 0 }} 
                    animate={{ y: 0, opacity: 1 }} 
                    key={s.id} 
                    className="flex flex-col items-center gap-4 p-6 bg-slate-800/50 rounded-3xl border border-white/5 hover:bg-slate-800 transition-colors"
                  >
                    <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center text-white">
                      <Users className="w-8 h-8" />
                    </div>
                    <span className="text-lg font-black truncate w-full text-white">{s.name}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (role === 'teacher' && !gameState.gameStarted && !gameState.showWinners) {
    return (
      <div className="min-h-screen relative text-text-main flex items-center justify-center p-4 font-inter overflow-hidden bg-space" dir="rtl">
        <div className="absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,#1e1b4b_0%,#0f172a_100%)] opacity-80" />
        </div>

        <div className="relative z-10 max-w-6xl w-full grid grid-cols-1 lg:grid-cols-3 gap-10">
          
          <div className="lg:col-span-1 space-y-8 bg-slate-900/90 backdrop-blur-2xl p-12 rounded-[4rem] shadow-2xl border border-white/10">
             <div className="text-center space-y-6">
                <div className="w-24 h-24 bg-gradient-to-tr from-pink-500 to-indigo-600 rounded-[2.5rem] flex items-center justify-center mx-auto shadow-2xl shadow-pink-500/20">
                  <GraduationCap className="w-12 h-12 text-white" />
                </div>
                <h2 className="text-4xl font-black text-white">غرفة المعلم</h2>
                <p className="text-text-dim text-lg font-bold">مركز التحكم في المهمة</p>
             </div>

             <div className="space-y-6">
               <div className="bg-white/5 p-8 rounded-[3rem] space-y-6 border border-white/10">
                 <h4 className="text-xl font-black text-white border-b border-white/10 pb-4">مواصفات التدريب 🛰️</h4>
                 <ul className="space-y-6 text-text-dim font-bold">
                   <li className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-cyan-500/20 text-cyan-400 rounded-xl flex items-center justify-center font-black">١</div>
                      <span className="text-lg">تدرج صعوبة ذكي</span>
                   </li>
                   <li className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-pink-500/20 text-pink-400 rounded-xl flex items-center justify-center font-black">٢</div>
                      <span className="text-lg">العدد: {toArabicNums(10)} أسئلة</span>
                   </li>
                   <li className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-yellow-500/20 text-yellow-400 rounded-xl flex items-center justify-center font-black">٣</div>
                      <span className="text-lg">الوقت: {toArabicNums(10)} دقائق</span>
                   </li>
                 </ul>
               </div>

               <button 
                 onClick={handleStartGame} 
                 disabled={gameState.students.length === 0}
                 className="group relative w-full bg-emerald-500 hover:bg-emerald-400 disabled:opacity-20 text-white font-black py-8 rounded-[2.5rem] text-3xl transition-all shadow-2xl shadow-emerald-500/20 active:scale-95 overflow-hidden"
               >
                 <div className="relative z-10 flex items-center justify-center gap-4">
                   <span>إطلاق المهمة</span>
                   <RocketIcon className="w-8 h-8 group-hover:translate-x-[-10px] transition-transform" />
                 </div>
               </button>
               <button onClick={() => setRole(null)} className="w-full text-text-dim font-bold text-md hover:text-white transition-colors">رجوع للقائمة الرئيسية</button>
             </div>
          </div>

          <div className="lg:col-span-2 bg-slate-900/40 backdrop-blur-3xl p-12 rounded-[4rem] shadow-2xl border border-white/10 flex flex-col">
            <div className="flex justify-between items-center mb-12 border-b border-white/10 pb-8 text-right">
              <h3 className="text-3xl font-black text-white flex items-center gap-6">
                <Users className="w-10 h-10 text-cyan-accent" />
                قائمة القادة المنتظرين
              </h3>
              <div className="flex gap-6 items-center">
                <button 
                  onClick={handleReset}
                  className="px-8 py-3 bg-white/5 text-text-dim hover:text-red-400 rounded-2xl font-black transition-all border border-white/10"
                >
                  مسح الجميع
                </button>
                <div className="flex flex-col items-center">
                   <div className="px-8 py-3 bg-cyan-500/10 border border-cyan-500/30 text-cyan-accent rounded-2xl font-black text-3xl">
                    {toArabicNums(gameState.students.length)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-8 overflow-y-auto max-h-[600px] p-4 custom-scrollbar">
              {gameState.students.map((s, idx) => (
                <motion.div 
                   initial={{ scale: 0.9, opacity: 0 }} 
                   animate={{ scale: 1, opacity: 1 }}
                   key={s.id} 
                   className="p-8 bg-white/5 rounded-[2.5rem] border border-white/10 hover:border-cyan-accent/30 transition-all flex flex-col items-center gap-6 relative group overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                  <div className="w-20 h-20 bg-slate-800 rounded-3xl flex items-center justify-center shadow-inner relative z-10 transition-transform group-hover:rotate-6">
                    <Users className="w-10 h-10 text-text-dim" />
                  </div>
                  <span className="font-black text-white text-2xl relative z-10">{s.name}</span>
                  <div className="flex gap-2 relative z-10">
                    <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.2 }} className="w-3 h-3 rounded-full bg-cyan-accent shadow-[0_0_10px_#38bdf8]" />
                    <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.2, delay: 0.4 }} className="w-3 h-3 rounded-full bg-cyan-accent shadow-[0_0_10px_#38bdf8]" />
                    <motion.div animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.2, delay: 0.8 }} className="w-3 h-3 rounded-full bg-cyan-accent shadow-[0_0_10px_#38bdf8]" />
                  </div>
                </motion.div>
              ))}
              {gameState.students.length === 0 && (
                <div className="col-span-full py-32 text-center opacity-40">
                  <motion.div animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 3 }}>
                    <Users className="w-24 h-24 text-white mx-auto mb-10" />
                  </motion.div>
                  <p className="text-white font-black text-3xl italic tracking-tighter">بانتظار قادة الدفاع للانضمام للمهمة...</p>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
    );
  }

  if (role === 'teacher' && gameState.gameStarted && !gameState.showWinners) {
    return (
      <div className="min-h-screen relative text-text-main flex flex-col font-inter overflow-hidden bg-space" dir="rtl">
        <div className="absolute inset-0 z-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#1e1b4b_0%,#0f172a_80%)]" />
        </div>

        <header className="h-[100px] bg-slate-900/80 backdrop-blur-xl border-b border-white/10 flex items-center justify-between px-12 relative z-50 shadow-2xl">
          <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-indigo-600 text-white rounded-3xl flex items-center justify-center shadow-2xl border-2 border-white/10">
              <Shield className="w-10 h-10" />
            </div>
            <div>
              <h2 className="text-3xl font-black text-white">غرفة العمليات المركزية</h2>
              <p className="text-cyan-accent font-bold">المهمة جارية الآن...</p>
            </div>
          </div>
          
          <div className="flex items-center gap-8">
             <div className="flex items-center gap-4 bg-white/5 border border-white/10 px-8 py-4 rounded-2xl">
               <Users className="w-6 h-6 text-text-dim" />
               <span className="text-2xl font-black text-white">{toArabicNums(gameState.students.length)} متصل</span>
             </div>
             <button 
                onClick={handleEndGame}
                className="group relative px-12 py-5 bg-red-600 hover:bg-red-500 text-white rounded-[2rem] font-black text-2xl transition-all shadow-[0_0_40px_rgba(220,38,38,0.4)] active:scale-95 flex items-center gap-4 border-2 border-red-400/30 overflow-hidden"
             >
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-50" />
                <AlertCircle className="w-8 h-8 animate-pulse" />
                <span>إيقاف المهمة وإعلان النتائج للجميع</span>
             </button>
             <button onClick={() => setRole(null)} className="w-14 h-14 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center text-text-dim hover:text-white transition-all"><ArrowLeft className="w-8 h-8" /></button>
          </div>
        </header>

        <main className="flex-1 p-12 relative z-10 grid grid-cols-1 lg:grid-cols-4 gap-10">
           {/* Summary Stats */}
           <div className="lg:col-span-1 space-y-8">
             <div className="bg-slate-900 border border-white/10 p-10 rounded-[3.5rem] shadow-2xl space-y-10">
                <div className="space-y-4">
                  <h4 className="text-text-dim font-black uppercase tracking-widest text-sm">حالة المهمة</h4>
                  <div className="flex items-center gap-4 text-emerald-400">
                    <div className="w-4 h-4 bg-emerald-500 rounded-full animate-ping" />
                    <span className="text-3xl font-black">نشطة</span>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-text-dim font-black uppercase tracking-widest text-sm">المتوسط العام</h4>
                  <div className="text-6xl font-black text-white">
                    {toArabicNums(Math.round(gameState.students.reduce((acc, s) => acc + s.score, 0) / (gameState.students.length || 1)))}
                    <span className="text-2xl text-text-dim mr-2 tracking-tighter">نقطة</span>
                  </div>
                </div>

                <div className="pt-8 border-t border-white/10 space-y-6">
                   <button 
                      onClick={handleEndGame}
                      className="w-full relative px-6 py-8 bg-red-600 hover:bg-red-500 text-white rounded-3xl font-black text-xl transition-all shadow-[0_15px_30px_rgba(220,38,38,0.3)] active:scale-95 flex flex-col items-center gap-3 border-2 border-red-400/30 overflow-hidden"
                   >
                      <AlertCircle className="w-10 h-10 animate-bounce" />
                      <span>إيقاف وإظهار النتائج للجميع</span>
                   </button>
                   <p className="text-text-dim font-bold leading-relaxed italic text-center text-sm">يتم تحديث البيانات لحظياً من الميدان.</p>
                </div>
             </div>

             <div className="bg-gradient-to-br from-indigo-900/40 to-slate-900 p-10 rounded-[3.5rem] border border-white/5 shadow-2xl">
                <h4 className="text-cyan-accent font-black uppercase tracking-widest text-xs mb-8">نصيحة التحكم</h4>
                <p className="text-white text-lg font-bold leading-relaxed">يمكنك إنهاء اللعبة في أي وقت لرؤية الترتيب النهائي، حتى لو لم ينتهي جميع الطلاب من الحل.</p>
             </div>
           </div>

           {/* Live Progress Grid */}
           <div className="lg:col-span-3 bg-black/30 backdrop-blur-xl border border-white/5 rounded-[4rem] p-12 shadow-inner h-[calc(100vh-250px)] overflow-y-auto custom-scrollbar">
              <div className="flex justify-between items-center mb-10 border-b border-white/5 pb-6">
                <h3 className="text-3xl font-black text-white">تقدم القادة في الميدان</h3>
                <div className="flex gap-4">
                  <div className="px-4 py-2 bg-emerald-500/10 text-emerald-400 rounded-lg text-xs font-black border border-emerald-500/20 uppercase tracking-widest">تحديث مباشر</div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
                 {gameState.students.map(s => {
                   const progress = (s.questionCount / 10) * 100;
                   return (
                     <div key={s.id} className="bg-slate-900/80 p-8 rounded-[2.5rem] border border-white/10 space-y-6 hover:border-cyan-accent/40 transition-all">
                       <div className="flex justify-between items-center">
                         <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-text-dim">
                              <Users className="w-6 h-6" />
                            </div>
                            <span className="text-2xl font-black text-white truncate max-w-[120px]">{s.name}</span>
                         </div>
                         <div className="text-right">
                           <span className="block text-cyan-accent text-3xl font-black leading-none">{toArabicNums(s.score)}</span>
                           <span className="text-[10px] text-text-dim uppercase font-bold tracking-[0.2em]">نقطة</span>
                         </div>
                       </div>

                       <div className="space-y-3">
                         <div className="flex justify-between text-sm font-black text-text-dim">
                           <span>التقدم: {toArabicNums(s.questionCount)} / ١٠</span>
                           <span>{toArabicNums(Math.round(progress))}%</span>
                         </div>
                         <div className="h-4 bg-white/5 rounded-full overflow-hidden border border-white/10 p-0.5">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${progress}%` }}
                              className={`h-full rounded-full transition-colors ${s.isFinished ? 'bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.4)]' : 'bg-cyan-500'}`}
                            />
                         </div>
                       </div>
                       
                       {s.isFinished && (
                         <div className="flex justify-center pt-2">
                           <span className="px-4 py-1 bg-emerald-500/20 text-emerald-400 rounded-full text-xs font-black border border-emerald-500/20 uppercase">أتم المهمة ✅</span>
                         </div>
                       )}
                     </div>
                   );
                 })}
              </div>
           </div>
        </main>
      </div>
    );
  }

  if ((role === 'student' && (currentStudent?.isFinished || gameState.showWinners)) || (role === 'teacher' && gameState.showWinners)) {
    const winners = [...gameState.students]
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const score = currentStudent?.score || 0;
    
    // Collective leaderboard view
    if (gameState.showWinners) {
      return (
        <div className="min-h-screen relative text-white flex items-center justify-center p-4 font-inter overflow-hidden bg-space text-right" dir="rtl">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,#4338ca_0%,#0f172a_100%)] opacity-50" />
          
          <div className="relative z-10 max-w-5xl w-full space-y-16">
            <div className="text-center space-y-6">
              <motion.div 
                initial={{ rotate: -15, scale: 0 }} 
                animate={{ rotate: 0, scale: 1 }}
                className="inline-block bg-gradient-to-tr from-yellow-400 to-orange-500 p-10 rounded-[3rem] shadow-[0_0_50px_rgba(234,179,8,0.4)] mb-8"
              >
                <Trophy className="w-20 h-20 text-white" />
              </motion.div>
              <h2 className="text-7xl font-black tracking-widest text-white">منصة الأبطال</h2>
              <p className="text-3xl text-cyan-accent font-black">انتصرنا جميعاً في حماية كوكب الأرض!</p>
            </div>

            <div className="flex flex-col md:flex-row items-end justify-center gap-8 md:gap-4 h-[400px]">
              {/* Silver */}
              {winners[1] && (
                <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="flex-1 w-full md:w-auto flex flex-col items-center">
                  <div className="mb-6 text-center">
                    <div className="w-20 h-20 bg-slate-400/20 rounded-2xl flex items-center justify-center mx-auto mb-2 border border-slate-400/40">
                      <span className="text-3xl font-black text-slate-400">٢</span>
                    </div>
                    <p className="font-black text-2xl truncate max-w-[150px]">{winners[1].name}</p>
                  </div>
                  <div className="w-full bg-slate-700/50 backdrop-blur-md h-48 rounded-t-[3rem] border-x border-t border-white/10 flex flex-col items-center justify-center p-6">
                     <span className="text-4xl font-black text-white">{toArabicNums(winners[1].score)}</span>
                     <span className="text-xs font-bold text-slate-400 uppercase tracking-[0.2em] mt-2">نقطة</span>
                  </div>
                </motion.div>
              )}
              
              {/* Gold */}
              {winners[0] && (
                <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="flex-1 w-full md:w-auto flex flex-col items-center">
                  <div className="mb-6 text-center">
                    <motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 2 }} className="w-24 h-24 bg-yellow-400/20 rounded-2xl flex items-center justify-center mx-auto mb-2 border-2 border-yellow-400/50 relative">
                       <Trophy className="w-10 h-10 text-yellow-500" />
                       <span className="absolute -top-3 -right-3 w-10 h-10 bg-yellow-400 text-slate-900 rounded-full flex items-center justify-center font-black text-xl border-4 border-slate-900">١</span>
                    </motion.div>
                    <p className="font-black text-3xl truncate max-w-[200px] text-yellow-400">{winners[0].name}</p>
                  </div>
                  <div className="w-full bg-gradient-to-b from-yellow-400/20 to-yellow-600/10 backdrop-blur-xl h-64 rounded-t-[4rem] border-x border-t border-yellow-400/30 flex flex-col items-center justify-center p-8 relative overflow-hidden shadow-[0_-20px_40px_rgba(234,179,8,0.2)]">
                     <motion.div animate={{ opacity: [0.3, 0.6, 0.3] }} transition={{ duration: 1, repeat: Infinity }} className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(234,179,8,0.2)_0%,transparent_70%)]" />
                     <span className="text-6xl font-black text-yellow-400 relative z-10">{toArabicNums(winners[0].score)}</span>
                     <span className="text-sm font-bold text-yellow-600 uppercase tracking-[0.3em] mt-3 relative z-10">البطل الذهبي</span>
                  </div>
                </motion.div>
              )}

              {/* Bronze */}
              {winners[2] && (
                <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 }} className="flex-1 w-full md:w-auto flex flex-col items-center">
                  <div className="mb-6 text-center">
                    <div className="w-20 h-20 bg-orange-800/20 rounded-2xl flex items-center justify-center mx-auto mb-2 border border-orange-800/40">
                      <span className="text-3xl font-black text-orange-600">٣</span>
                    </div>
                    <p className="font-black text-2xl truncate max-w-[150px]">{winners[2].name}</p>
                  </div>
                  <div className="w-full bg-orange-950/30 backdrop-blur-md h-36 rounded-t-[3rem] border-x border-t border-white/10 flex flex-col items-center justify-center p-6">
                     <span className="text-4xl font-black text-white">{toArabicNums(winners[2].score)}</span>
                     <span className="text-xs font-bold text-orange-800 uppercase tracking-[0.2em] mt-2">نقطة</span>
                  </div>
                </motion.div>
              )}
            </div>

            <div className="bg-white/5 backdrop-blur-xl p-10 rounded-[3.5rem] border border-white/10 shadow-inner">
              <h3 className="text-2xl font-black mb-8 flex items-center gap-4 text-cyan-accent border-b border-white/10 pb-6 uppercase tracking-[0.1em]">سجل الشرف</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-h-60 overflow-y-auto pr-6 custom-scrollbar">
                {gameState.students.sort((a,b) => b.score - a.score).map((s, idx) => (
                  <div key={s.id} className="bg-slate-800/40 p-5 rounded-3xl flex justify-between items-center border border-white/5 hover:border-white/10 transition-colors">
                    <span className="font-black text-slate-300 truncate">{s.name}</span>
                    <span className="font-black text-white text-xl">{toArabicNums(s.score)}</span>
                  </div>
                ))}
              </div>
            </div>

            {role === 'teacher' && (
              <div className="flex gap-8 justify-center pt-8">
                <button onClick={handleReset} className="px-16 py-7 bg-white text-slate-900 font-black rounded-3xl text-3xl hover:bg-cyan-50 transition-all shadow-2xl shadow-white/10 active:scale-95">مهمة جديدة 🛰️</button>
              </div>
            )}
          </div>
        </div>
      );
    }

    // Student finished but teacher hasn't shown winners yet
    return (
      <div className="min-h-screen relative text-white flex items-center justify-center p-4 font-inter overflow-hidden bg-space" dir="rtl">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,#312e81_0%,#0f172a_100%)] opacity-40" />

        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative z-10 max-w-xl w-full bg-slate-900 border border-white/10 p-16 rounded-[4rem] shadow-2xl text-center space-y-12">
          <div className="space-y-6">
            <motion.div 
               animate={{ 
                 scale: [1, 1.1, 1],
                 rotate: [0, 5, -5, 0]
               }}
               transition={{ repeat: Infinity, duration: 4 }}
               className="w-40 h-40 bg-gradient-to-tr from-emerald-500 to-teal-600 rounded-[3rem] flex items-center justify-center mx-auto shadow-2xl shadow-emerald-500/20"
            >
              <CheckCircle2 className="w-20 h-20 text-white" />
            </motion.div>
            <h2 className="text-6xl font-black text-white">انتهت المهمة!</h2>
            <p className="text-2xl text-text-dim font-bold leading-relaxed px-4">لقد قدمت أداءً رائعاً في الدفاع عن الكوكب.</p>
          </div>

          <div className="bg-black/30 p-12 rounded-[3rem] border border-white/5 shadow-inner">
            <span className="block text-sm text-cyan-accent uppercase font-black mb-6 tracking-[0.3em]">نتيجتك النهائية</span>
            <span className="text-[10rem] font-black leading-none text-white drop-shadow-2xl">
              {toArabicNums(score)}
            </span>
          </div>
          
          <div className="flex flex-col items-center gap-6">
            <div className="flex items-center gap-4 px-10 py-5 bg-white/5 border border-white/10 rounded-full text-white font-black text-xl animate-pulse">
               <Users className="w-6 h-6 text-cyan-accent" />
               <span>بانتظار إعلان النتائج من قبل المعلم...</span>
            </div>
            <p className="text-slate-500 text-sm font-bold italic">لا تغلق الصفحة، النتائج ستظهر تلقائياً للجميع</p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-text-main flex flex-col font-inter overflow-hidden relative" dir="rtl">
      {/* Background stars for game screen */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {[...Array(30)].map((_, i) => (
          <div 
            key={i} 
            className="absolute w-0.5 h-0.5 bg-white/40 rounded-full" 
            style={{ top: `${Math.random()*100}%`, left: `${Math.random()*100}%` }} 
          />
        ))}
      </div>

      {/* HUD Header */}
      <header className="h-[90px] bg-slate-900/80 backdrop-blur-md border-b border-white/10 flex items-center justify-between px-10 relative z-50 shadow-2xl">
        <div className="flex items-center gap-5">
          <div className="w-14 h-14 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-600/40 rotate-3 border-2 border-indigo-400/30">
            <Shield className="w-8 h-8" />
          </div>
          <div className="text-4xl font-black tracking-tighter text-white">حماة <span className="text-indigo-400">الأرض</span></div>
        </div>
        
        <div className="flex items-center gap-6">
          {role === 'student' && !currentStudent?.isFinished && (
            <>
              <div className="flex items-center gap-4 bg-red-500/10 border-2 border-red-500/20 px-8 py-3 rounded-2xl text-red-400 font-black shadow-lg">
                <Timer className="w-6 h-6 animate-pulse" />
                <span className="font-mono text-2xl">{toArabicNums(formatTime(timeLeft))}</span>
              </div>
              <div className="flex items-center gap-4 bg-indigo-500/10 border-2 border-indigo-500/20 px-8 py-3 rounded-2xl text-indigo-400 font-black shadow-lg">
                <Target className="w-6 h-6" />
                <span className="text-xl">الصاروخ: {toArabicNums(currentStudent?.questionCount || 0)} / {toArabicNums(10)}</span>
              </div>
            </>
          )}
          {role === 'teacher' && (
            <button 
              onClick={handleEndGame} 
              className="group relative px-8 py-3 bg-red-600 hover:bg-red-500 text-white rounded-2xl font-black shadow-[0_0_30px_rgba(220,38,38,0.3)] transition-all active:scale-95 flex items-center gap-3 border-2 border-red-400/30 overflow-hidden"
            >
              <AlertCircle className="w-6 h-6" />
              <span className="text-lg">إنهاء اللعبة وإعلان النتائج للجميع</span>
            </button>
          )}
          <div className="px-8 py-3 bg-white/5 border-2 border-white/10 rounded-2xl text-lg font-black text-slate-300">
            {role === 'teacher' ? 'غرفة العمليات' : `القائد: ${name}`}
          </div>
          <button onClick={() => setRole(null)} className="w-12 h-12 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-white/10 transition-all shadow-inner"><ArrowLeft className="w-7 h-7" /></button>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center relative gap-8 p-10 z-10">
        {/* Radar View (Canvas) */}
        <section className="flex-1 w-full flex items-center justify-center relative group">
          <div className="relative bg-black/40 backdrop-blur-xl p-3 rounded-[4rem] border-[12px] border-white/5 shadow-[0_0_100px_rgba(0,0,0,0.5)] overflow-hidden">
            {/* Background enhancement inside canvas container */}
            <div className="absolute inset-0 bg-gradient-to-tr from-slate-900 to-indigo-950 opacity-100" />
            <canvas ref={canvasRef} width={1000} height={550} className="block cursor-crosshair relative z-10" />
            
            {/* Scanned Line Effect */}
            <motion.div 
              animate={{ top: ['0%', '100%'] }} 
              transition={{ repeat: Infinity, duration: 6, ease: 'linear' }}
              className="absolute left-0 right-0 h-[2px] bg-cyan-accent/30 z-[15] pointer-events-none blur-[1px]" 
            />

            <AnimatePresence>
              {feedback && (
                <motion.div 
                  initial={{ scale: 0.5, opacity: 0 }} 
                  animate={{ scale: 1, opacity: 1 }} 
                  exit={{ scale: 0.5, opacity: 0 }} 
                  className={`absolute top-10 inset-x-0 mx-auto w-fit px-10 py-4 rounded-3xl border-4 flex items-center gap-4 z-50 shadow-2xl ${feedback.type === 'success' ? 'bg-emerald-500 border-emerald-400 text-white' : 'bg-red-500 border-red-400 text-white'}`}
                >
                  <span className="font-black text-xl tracking-wide">{feedback.message}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Dashboard Controls */}
        <section className="w-full max-w-7xl mx-auto bg-slate-900/60 backdrop-blur-2xl rounded-[4rem] border-2 border-white/5 p-10 shadow-2xl grid grid-cols-1 md:grid-cols-3 gap-12 items-end">
          {/* Progress / Info */}
          <div className="hidden md:flex flex-col gap-6 pr-6">
             <div className="space-y-4">
               <h4 className="text-xs font-black uppercase text-cyan-400 tracking-[0.2em] bg-white/5 w-fit px-4 py-2 rounded-lg border border-white/10">كيفية الدفاع عن الأرض 🛡️</h4>
               <div className="space-y-3 text-lg text-text-dim font-bold leading-relaxed">
                 <p className="flex items-center gap-3">
                   <span className="w-8 h-8 bg-cyan-accent text-slate-900 rounded-full flex items-center justify-center text-sm">١</span>
                   حدد موقع الصاروخ الأحمر في الشبكة.
                 </p>
                 <p className="flex items-center gap-3">
                   <span className="w-8 h-8 bg-pink-accent text-slate-900 rounded-full flex items-center justify-center text-sm">٢</span>
                   اكتب الرقم الأفقي <span className="text-cyan-accent">(س)</span> أولاً.
                 </p>
                 <p className="flex items-center gap-3">
                   <span className="w-8 h-8 bg-pink-accent text-slate-900 rounded-full flex items-center justify-center text-sm">٣</span>
                   ثم اكتب الرقم الرأسي <span className="text-pink-accent">(ص)</span>.
                 </p>
                 <p className="flex items-center gap-3">
                   <span className="w-8 h-8 bg-emerald-500 text-slate-900 rounded-full flex items-center justify-center text-sm">٤</span>
                   اضغط على "إرسال الاعتراض" للتدمير!
                 </p>
               </div>
             </div>
             <div className="bg-slate-900/50 p-6 rounded-[2.5rem] border border-white/5 space-y-4 shadow-inner">
               <div className="flex justify-between text-sm font-black text-slate-700">
                 <span>سلامة كوكب الأرض</span>
                 <span className="text-emerald-500">100%</span>
               </div>
               <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                 <motion.div initial={{ width: 0 }} animate={{ width: '100%' }} className="h-full bg-emerald-500 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.3)]" />
               </div>
             </div>
          </div>

          {/* Coordinate Display */}
          <div className="flex flex-col items-center justify-center gap-8">
            <div className="flex items-center gap-8 bg-slate-50 p-10 rounded-[3rem] border-2 border-slate-100 shadow-inner">
               <span className="text-6xl font-black text-slate-300">(</span>
               <div className="flex flex-col items-center">
                 <span className="text-xs font-black text-cyan-accent mb-3 uppercase tracking-widest">س</span>
                 <div className={`w-24 h-28 flex items-center justify-center text-6xl font-black rounded-2xl border-4 transition-all ${activeInput === 'x' ? 'border-cyan-accent bg-white text-cyan-accent shadow-xl active:scale-95' : 'border-slate-200 bg-white text-slate-400 opacity-60'}`} onClick={() => setActiveInput('x')}>
                   {toArabicNums(guessX)}
                 </div>
               </div>
               <span className="text-6xl font-black text-slate-300">،</span>
               <div className="flex flex-col items-center">
                 <span className="text-xs font-black text-pink-accent mb-3 uppercase tracking-widest">ص</span>
                 <div className={`w-24 h-28 flex items-center justify-center text-6xl font-black rounded-2xl border-4 transition-all ${activeInput === 'y' ? 'border-pink-accent bg-white text-pink-accent shadow-xl active:scale-95' : 'border-slate-200 bg-white text-slate-400 opacity-60'}`} onClick={() => setActiveInput('y')}>
                   {toArabicNums(guessY)}
                 </div>
               </div>
               <span className="text-6xl font-black text-slate-300">)</span>
            </div>
            
            <button 
              onClick={handleLaunch} 
              disabled={guessX === '' || guessY === '' || !!activeAnimation || currentStudent?.isFinished}
              className="group relative px-16 py-6 bg-gradient-to-r from-emerald-500 to-teal-600 rounded-3xl overflow-hidden shadow-2xl disabled:opacity-20 transition-all hover:-translate-y-2 active:translate-y-0"
            >
               <span className="relative z-10 font-black text-2xl text-white flex items-center gap-4">
                 <Send className="w-6 h-6" />
                 إرسال الاعتراض 🚀
               </span>
               <div className="absolute inset-x-0 bottom-0 h-2 bg-black/10" />
            </button>
          </div>

          {/* Numeric Keypad */}
          <div className="flex flex-col items-center gap-4">
            <div className="grid grid-cols-5 gap-4 bg-slate-100 p-8 rounded-[3.5rem] border-4 border-slate-200 shadow-xl">
               {[
                 { en: '1', ar: '١' }, { en: '2', ar: '٢' }, { en: '3', ar: '٣' }, { en: '4', ar: '٤' }, { en: '5', ar: '٥' },
                 { en: '6', ar: '٦' }, { en: '7', ar: '٧' }, { en: '8', ar: '٨' }, { en: '9', ar: '٩' }, { en: '0', ar: '٠' }
               ].map(btn => (
                 <button 
                   key={btn.en} 
                   type="button"
                   onClick={() => handleKeypadPress(btn.en)} 
                   className="w-16 h-16 bg-white text-slate-800 rounded-2xl font-black text-3xl border-b-8 border-slate-300 hover:border-b-4 hover:translate-y-1 active:border-b-0 active:translate-y-2 transition-all shadow-md"
                 >
                   {btn.ar}
                 </button>
               ))}
               <div className="col-span-1" />
               <button 
                 onClick={() => handleKeypadPress('10')} 
                 className="col-span-2 h-16 bg-cyan-accent text-white rounded-2xl font-black text-3xl border-b-8 border-cyan-600 hover:border-b-4 hover:translate-y-1 active:border-b-0 active:translate-y-2 transition-all shadow-lg"
               >
                 ١٠
               </button>
               <button 
                 onClick={handleBackspace} 
                 className="col-span-2 h-16 bg-pink-accent text-white rounded-2xl flex items-center justify-center border-b-8 border-pink-600 hover:border-b-4 hover:translate-y-1 active:border-b-0 active:translate-y-2 transition-all shadow-lg"
               >
                 <Delete className="w-10 h-10" />
               </button>
            </div>
          </div>
        </section>
      </main>

    </div>
  );
}
