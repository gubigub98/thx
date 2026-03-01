/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Trash2, 
  Play, 
  RotateCcw, 
  Trophy, 
  User, 
  Users, 
  Timer, 
  Eye, 
  EyeOff, 
  RefreshCw,
  Zap,
  Star,
  Undo2
} from 'lucide-react';
import confetti from 'canvas-confetti';

// --- Types ---

type GameState = 'setup' | 'playing' | 'lucky-loser' | 'final' | 'winner';
type Team = 'Blau' | 'Rot';

interface Participant {
  id: string;
  name: string;
  team: Team;
  isActive: boolean;
  wins: number; // Used for Best of 3 in Final
  rank?: number;
}

interface HistoryState {
  participants: Participant[];
  gameState: GameState;
  currentDuel: [Participant, Participant] | null;
  luckyLoserTriggered: boolean;
  teamScores: { Blau: number; Rot: number };
  lastDuelParticipantIds: string[];
}

interface MathProblem {
  question: string;
  answer: number;
}

// --- Utils ---

const generateProblem = (includeBasic: boolean, includeSquares: boolean, includeLaws: boolean): MathProblem => {
  const ops = [];
  if (includeBasic) ops.push('+', '-', '*', '/');
  if (includeSquares) ops.push('^2');
  if (includeLaws) ops.push('laws');
  
  if (ops.length === 0) ops.push('+');
  
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a, b, c, question, answer;

  switch (op) {
    case 'laws':
      const type = Math.floor(Math.random() * 4);
      switch(type) {
        case 0: // a + b * c
          b = Math.floor(Math.random() * 8) + 2;
          c = Math.floor(Math.random() * 8) + 2;
          a = Math.floor(Math.random() * 20) + 1;
          return { question: `${a} + ${b} · ${c}`, answer: a + (b * c) };
        case 1: // (a + b) * c
          a = Math.floor(Math.random() * 9) + 1;
          b = Math.floor(Math.random() * 9) + 1;
          c = Math.floor(Math.random() * 5) + 2;
          return { question: `(${a} + ${b}) · ${c}`, answer: (a + b) * c };
        case 2: // a * b + c
          a = Math.floor(Math.random() * 8) + 2;
          b = Math.floor(Math.random() * 8) + 2;
          c = Math.floor(Math.random() * 20) + 1;
          return { question: `${a} · ${b} + ${c}`, answer: (a * b) + c };
        case 3: // a * (b + c)
          a = Math.floor(Math.random() * 5) + 2;
          b = Math.floor(Math.random() * 9) + 1;
          c = Math.floor(Math.random() * 9) + 1;
          return { question: `${a} · (${b} + ${c})`, answer: a * (b + c) };
        default:
          return { question: "1 + 1", answer: 2 };
      }
    case '^2':
      a = Math.floor(Math.random() * 20) + 1;
      return { question: `${a}^2`, answer: a * a };
    case '+':
      a = Math.floor(Math.random() * 99) + 1;
      b = Math.floor(Math.random() * (100 - a)) + 1;
      question = `${a} + ${b}`;
      answer = a + b;
      break;
    case '-':
      a = Math.floor(Math.random() * 99) + 1;
      b = Math.floor(Math.random() * a) + 1;
      question = `${a} - ${b}`;
      answer = a - b;
      break;
    case '*':
      a = Math.floor(Math.random() * 12) + 2;
      b = Math.floor(Math.random() * Math.floor(100 / a)) + 1;
      question = `${a} · ${b}`;
      answer = a * b;
      break;
    case '/':
    default:
      answer = Math.floor(Math.random() * 10) + 1;
      b = Math.floor(Math.random() * 10) + 1;
      a = answer * b;
      question = `${a} ÷ ${b}`;
      break;
  }

  return { question, answer };
};

// --- Components ---

export default function App() {
  const [gameState, setGameState] = useState<GameState>('setup');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [newName, setNewName] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<Team>('Blau');
  const [includeBasic, setIncludeBasic] = useState(true);
  const [includeSquares, setIncludeSquares] = useState(false);
  const [includeLaws, setIncludeLaws] = useState(false);
  const [teamScores, setTeamScores] = useState({ Blau: 0, Rot: 0 });
  const [history, setHistory] = useState<HistoryState[]>([]);
  const lastDuelParticipantIds = useRef<string[]>([]);
  
  const [currentDuel, setCurrentDuel] = useState<[Participant, Participant] | null>(null);
  const [problem, setProblem] = useState<MathProblem | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [luckyLoserTriggered, setLuckyLoserTriggered] = useState(false);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  const countdownInterval = useRef<NodeJS.Timeout | null>(null);

  // --- Handlers ---

  const addParticipant = () => {
    if (newName.trim()) {
      setParticipants([...participants, {
        id: Math.random().toString(36).substr(2, 9),
        name: newName.trim(),
        team: selectedTeam,
        isActive: true,
        wins: 0
      }]);
      setNewName('');
    }
  };

  const removeParticipant = (id: string) => {
    setParticipants(participants.filter(p => p.id !== id));
  };

  const startNextDuel = useCallback((overrideParticipants?: Participant[]) => {
    const currentParticipants = overrideParticipants || participants;
    const active = currentParticipants.filter(p => p.isActive);
    const eliminated = currentParticipants.filter(p => !p.isActive);
    
    // Trigger Lucky Loser when 2 are left (to make it 3 for the semi-final)
    if (active.length === 2 && !luckyLoserTriggered && eliminated.length >= 2) {
      setGameState('lucky-loser');
      setAnnouncement('LUCKY LOSER RUNDE');
      
      const activeTeams = active.map(p => p.team);
      const allBlau = activeTeams.every(t => t === 'Blau');
      const allRot = activeTeams.every(t => t === 'Rot');
      
      const elimBlau = eliminated.filter(p => p.team === 'Blau').sort(() => 0.5 - Math.random());
      const elimRot = eliminated.filter(p => p.team === 'Rot').sort(() => 0.5 - Math.random());
      
      let p1: Participant, p2: Participant;

      if (allBlau && elimRot.length >= 2) {
        // Case 1: Both active are Blau -> Two Rot eliminated
        p1 = elimRot[0];
        p2 = elimRot[1];
      } else if (allRot && elimBlau.length >= 2) {
        // Case 2: Both active are Rot -> Two Blau eliminated
        p1 = elimBlau[0];
        p2 = elimBlau[1];
      } else if (!allBlau && !allRot && elimBlau.length >= 1 && elimRot.length >= 1) {
        // Case 3: One Blau, one Rot -> One Blau eliminated vs one Rot eliminated
        p1 = elimBlau[0];
        p2 = elimRot[0];
      } else {
        // Fallback: Pick any two eliminated players randomly
        const shuffled = [...eliminated].sort(() => 0.5 - Math.random());
        p1 = shuffled[0];
        p2 = shuffled[1];
      }

      setCurrentDuel([p1, p2]);
      setLuckyLoserTriggered(true);
    } else if (active.length === 2) {
      // If we already had Lucky Loser or it wasn't possible, go to final
      setGameState('final');
      setAnnouncement('FINALE');
      setCurrentDuel([active[0], active[1]]);
    } else if (active.length > 2) {
      setGameState('playing');
      const available = [...active];
      
      // 1. Filter out participants from the very last duel to ensure variety
      const freshPlayers = available.filter(p => !lastDuelParticipantIds.current.includes(p.id));
      
      let candidates = freshPlayers.length >= 2 ? freshPlayers : available;
      
      // 2. In early rounds (more than 4 players), try to avoid same-team duels
      if (active.length > 4) {
        const blau = candidates.filter(p => p.team === 'Blau');
        const rot = candidates.filter(p => p.team === 'Rot');
        
        if (blau.length > 0 && rot.length > 0) {
          const p1 = blau[Math.floor(Math.random() * blau.length)];
          const p2 = rot[Math.floor(Math.random() * rot.length)];
          setCurrentDuel([p1, p2]);
          return;
        }
      }

      // 3. Default: Pick two random candidates (avoiding last winner if possible)
      const shuffled = [...candidates].sort(() => 0.5 - Math.random());
      
      // If we had to fall back to 'available' because not enough fresh players, 
      // at least try to make sure the very last winner isn't p1
      if (candidates === available && lastDuelParticipantIds.current.length > 0) {
        const lastWinnerId = lastDuelParticipantIds.current[0]; // winner is usually first in our logic
        const nonWinner = shuffled.find(p => p.id !== lastWinnerId);
        const others = shuffled.filter(p => p.id !== (nonWinner?.id || ''));
        if (nonWinner && others.length > 0) {
          setCurrentDuel([nonWinner, others[0]]);
          return;
        }
      }

      setCurrentDuel([shuffled[0], shuffled[1]]);
    } else if (active.length === 1) {
      setGameState('winner');
    }
    
    setProblem(null);
    setShowAnswer(false);
    setCountdown(null);
  }, [participants, luckyLoserTriggered]);

  const startGame = () => {
    if (participants.length < 2) return;
    startNextDuel();
  };

  const handleWinner = (winnerId: string) => {
    // Save current state to history before making changes
    const currentState: HistoryState = {
      participants: JSON.parse(JSON.stringify(participants)),
      gameState,
      currentDuel: currentDuel ? [JSON.parse(JSON.stringify(currentDuel[0])), JSON.parse(JSON.stringify(currentDuel[1]))] : null,
      luckyLoserTriggered,
      teamScores: { ...teamScores },
      lastDuelParticipantIds: [...lastDuelParticipantIds.current]
    };
    setHistory(prev => [...prev, currentState]);

    // Clear current problem immediately
    setProblem(null);
    setShowAnswer(false);
    setCountdown(null);

    const winner = participants.find(p => p.id === winnerId);
    const loserId = currentDuel?.find(p => p.id !== winnerId)?.id;
    
    // Track participants of this duel to avoid them in the next one
    // We put the winner first so we can still identify them if needed
    lastDuelParticipantIds.current = [winnerId, loserId || ''].filter(id => id !== '');
    
    if (gameState === 'lucky-loser') {
      const nextParticipants = participants.map(p => 
        p.id === winnerId ? { ...p, isActive: true } : p
      );
      setParticipants(nextParticipants);
      setGameState('playing');
      startNextDuel(nextParticipants);
    } else if (gameState === 'final') {
      const updatedParticipants = participants.map(p => {
        if (p.id === winnerId) {
          const newWins = p.wins + 1;
          return { ...p, wins: newWins };
        }
        return p;
      });

      const finalWinner = updatedParticipants.find(p => p.wins >= 3);
      if (finalWinner) {
        if (winner) {
          setTeamScores(prev => ({ ...prev, [winner.team]: prev[winner.team] + 1 }));
        }
        
        // Assign Rank 1 and 2
        const finalLoserId = currentDuel?.find(p => p.id !== finalWinner.id)?.id;
        const rankedParticipants = updatedParticipants.map(p => {
          if (p.id === finalWinner.id) return { ...p, rank: 1 };
          if (p.id === finalLoserId) return { ...p, rank: 2 };
          return p;
        });
        
        setParticipants(rankedParticipants);
        setGameState('winner');
        confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 },
          colors: winner?.team === 'Blau' ? ['#3b82f6', '#ffffff'] : ['#ef4444', '#ffffff']
        });
      } else {
        setParticipants(updatedParticipants);
        setProblem(null);
        setShowAnswer(false);
        setCountdown(null);
      }
    } else {
      if (winner) {
        setTeamScores(prev => ({ ...prev, [winner.team]: prev[winner.team] + 1 }));
      }
      
      const activeAfter = participants.filter(p => p.isActive && p.id !== loserId);
      const nextParticipants = participants.map(p => {
        if (p.id === loserId) {
          // If this elimination leads to exactly 2 players, this person is 3rd place
          return { ...p, isActive: false, rank: activeAfter.length === 2 ? 3 : undefined };
        }
        return p;
      });
      
      setParticipants(nextParticipants);
      startNextDuel(nextParticipants);
    }
  };

  const showNewProblem = () => {
    setProblem(generateProblem(includeBasic, includeSquares, includeLaws));
    setShowAnswer(false);
    setCountdown(null);
  };

  const startCountdown = () => {
    setCountdown(10);
    if (countdownInterval.current) clearInterval(countdownInterval.current);
    countdownInterval.current = setInterval(() => {
      setCountdown(prev => {
        if (prev !== null && prev > 0) return prev - 0.1;
        if (countdownInterval.current) clearInterval(countdownInterval.current);
        return 0;
      });
    }, 100);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const lastState = history[history.length - 1];
    
    setParticipants(lastState.participants);
    setGameState(lastState.gameState);
    setCurrentDuel(lastState.currentDuel);
    setLuckyLoserTriggered(lastState.luckyLoserTriggered);
    setTeamScores(lastState.teamScores);
    lastDuelParticipantIds.current = lastState.lastDuelParticipantIds;
    
    setHistory(prev => prev.slice(0, -1));
    setProblem(null);
    setShowAnswer(false);
    setCountdown(null);
  };

  const resetGame = () => {
    setParticipants([]);
    setGameState('setup');
    setLuckyLoserTriggered(false);
    setCurrentDuel(null);
    setProblem(null);
    setTeamScores({ Blau: 0, Rot: 0 });
    setHistory([]);
    lastDuelParticipantIds.current = [];
  };

  const balanceTeams = () => {
    const blau = participants.filter(p => p.team === 'Blau');
    const rot = participants.filter(p => p.team === 'Rot');
    
    if (Math.abs(blau.length - rot.length) < 2) return;
    
    let newParticipants = [...participants];
    
    if (blau.length > rot.length) {
      // Move from Blau to Rot
      const diff = blau.length - rot.length;
      const toMoveCount = Math.floor(diff / 2);
      const toMove = [...blau].sort(() => 0.5 - Math.random()).slice(0, toMoveCount);
      const toMoveIds = toMove.map(p => p.id);
      newParticipants = newParticipants.map(p => 
        toMoveIds.includes(p.id) ? { ...p, team: 'Rot' } : p
      );
    } else {
      // Move from Rot to Blau
      const diff = rot.length - blau.length;
      const toMoveCount = Math.floor(diff / 2);
      const toMove = [...rot].sort(() => 0.5 - Math.random()).slice(0, toMoveCount);
      const toMoveIds = toMove.map(p => p.id);
      newParticipants = newParticipants.map(p => 
        toMoveIds.includes(p.id) ? { ...p, team: 'Blau' } : p
      );
    }
    
    setParticipants(newParticipants);
  };

  // --- Render Helpers ---

  const renderQuestion = (q: string) => {
    if (q.includes('^2')) {
      const base = q.replace('^2', '');
      return (
        <span className="inline-flex items-start">
          <span>{base}</span>
          <span className="text-[0.45em] font-black leading-none mt-[-0.2em] ml-1">2</span>
        </span>
      );
    }
    return q;
  };

  const activeParticipants = participants.filter(p => p.isActive);
  const eliminatedParticipants = participants.filter(p => !p.isActive);

  if (gameState === 'setup') {
    return (
      <div className="min-h-screen bg-[#f5f5f0] p-8 flex flex-col items-center justify-center font-sans">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-3xl bg-white rounded-[32px] shadow-xl p-8 border border-black/5"
        >
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <div className="bg-[#5A5A40] p-3 rounded-2xl text-white">
                <Zap size={32} />
              </div>
              <h1 className="text-4xl font-bold text-[#1a1a1a] tracking-tight">Kopfrechenmeister</h1>
            </div>
            
            <button
              onClick={balanceTeams}
              disabled={Math.abs(participants.filter(p => p.team === 'Blau').length - participants.filter(p => p.team === 'Rot').length) < 2}
              className="px-4 py-2 bg-white text-[#5A5A40] border border-[#5A5A40]/20 rounded-xl hover:bg-[#f5f5f0] disabled:opacity-30 disabled:hover:bg-white transition-all flex items-center gap-2 font-bold text-sm shadow-sm"
            >
              <RefreshCw size={16} />
              <span>Ausgleich</span>
            </button>
          </div>

          <div className="flex flex-col md:flex-row gap-8 items-start">
            <div className="flex-1 space-y-6 w-full">
              <div className="flex gap-2 p-1 bg-[#f5f5f0] rounded-2xl">
                {(['Blau', 'Rot'] as Team[]).map(team => (
                  <button
                    key={team}
                    onClick={() => setSelectedTeam(team)}
                    className={`flex-1 py-2.5 rounded-xl font-bold transition-all text-sm ${
                      selectedTeam === team 
                        ? (team === 'Blau' ? 'bg-blue-500 text-white shadow-lg' : 'bg-red-500 text-white shadow-lg scale-[1.02]')
                        : 'bg-white/50 text-gray-400 hover:text-gray-600'
                    }`}
                  >
                    Team {team}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addParticipant()}
                  placeholder="Name..."
                  className="flex-1 px-4 py-3 bg-[#f5f5f0] border-none rounded-xl text-base focus:ring-2 focus:ring-[#5A5A40] outline-none transition-all"
                />
                <button 
                  onClick={addParticipant}
                  className="px-4 py-3 bg-[#5A5A40] text-white rounded-xl hover:bg-[#4a4a30] transition-colors flex items-center gap-2 font-bold shadow-md text-sm"
                >
                  <Plus size={16} />
                  <span>Hinzufügen</span>
                </button>
              </div>

              <div className="border-2 border-blue-400 rounded-2xl p-3 bg-white shadow-inner h-64">
                <div className="grid grid-cols-2 gap-4 h-full overflow-hidden">
                  <div className="flex flex-col gap-2 h-full overflow-hidden">
                    <div className="flex items-center gap-1.5 px-1 flex-shrink-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                      <h3 className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Team Blau</h3>
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar min-h-0">
                      <AnimatePresence initial={false}>
                        {participants.filter(p => p.team === 'Blau').map((p) => (
                          <motion.div
                            key={p.id}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="flex items-center justify-between p-2 bg-white rounded-lg group border border-gray-100 shadow-sm"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <User size={12} className="text-gray-400 flex-shrink-0" />
                              <span className="text-xs font-bold text-gray-800 truncate">{p.name}</span>
                            </div>
                            <button 
                              onClick={() => removeParticipant(p.id)}
                              className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                            >
                              <Trash2 size={12} />
                            </button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {participants.filter(p => p.team === 'Blau').length === 0 && (
                        <p className="text-center text-gray-300 text-[9px] py-4 italic">Keine Spieler</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 h-full overflow-hidden border-l border-gray-100 pl-3">
                    <div className="flex items-center gap-1.5 px-1 flex-shrink-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                      <h3 className="text-[10px] font-black text-red-600 uppercase tracking-widest">Team Rot</h3>
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar min-h-0">
                      <AnimatePresence initial={false}>
                        {participants.filter(p => p.team === 'Rot').map((p) => (
                          <motion.div
                            key={p.id}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="flex items-center justify-between p-2 bg-white rounded-lg group border border-gray-100 shadow-sm"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <User size={12} className="text-gray-400 flex-shrink-0" />
                              <span className="text-xs font-bold text-gray-800 truncate">{p.name}</span>
                            </div>
                            <button 
                              onClick={() => removeParticipant(p.id)}
                              className="text-red-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                            >
                              <Trash2 size={12} />
                            </button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {participants.filter(p => p.team === 'Rot').length === 0 && (
                        <p className="text-center text-gray-300 text-[9px] py-4 italic">Keine Spieler</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="w-full md:w-64 space-y-4 md:pt-[104px]">
              <div className="space-y-3">
                <div 
                  className="flex items-center gap-3 p-4 bg-[#f5f5f0] rounded-2xl cursor-pointer hover:bg-gray-200/70 transition-all group border border-transparent hover:border-gray-300" 
                  onClick={() => setIncludeBasic(!includeBasic)}
                >
                  <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
                    includeBasic ? 'bg-[#5A5A40] border-[#5A5A40]' : 'bg-white border-gray-300'
                  }`}>
                    {includeBasic && <div className="w-1.5 h-3 border-r-2 border-b-2 border-white rotate-45 mb-1" />}
                  </div>
                  <span className="text-base font-bold text-gray-700">Kleines 1x1</span>
                </div>

                <div 
                  className="flex items-center gap-3 p-4 bg-[#f5f5f0] rounded-2xl cursor-pointer hover:bg-gray-200/70 transition-all group border border-transparent hover:border-gray-300" 
                  onClick={() => setIncludeSquares(!includeSquares)}
                >
                  <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
                    includeSquares ? 'bg-[#5A5A40] border-[#5A5A40]' : 'bg-white border-gray-300'
                  }`}>
                    {includeSquares && <div className="w-1.5 h-3 border-r-2 border-b-2 border-white rotate-45 mb-1" />}
                  </div>
                  <span className="text-base font-bold text-gray-700">Quadratzahlen (1-20)</span>
                </div>

                <div 
                  className="flex items-center gap-3 p-4 bg-[#f5f5f0] rounded-2xl cursor-pointer hover:bg-gray-200/70 transition-all group border border-transparent hover:border-gray-300" 
                  onClick={() => setIncludeLaws(!includeLaws)}
                >
                  <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all ${
                    includeLaws ? 'bg-[#5A5A40] border-[#5A5A40]' : 'bg-white border-gray-300'
                  }`}>
                    {includeLaws && <div className="w-1.5 h-3 border-r-2 border-b-2 border-white rotate-45 mb-1" />}
                  </div>
                  <span className="text-base font-bold text-gray-700">Rechengesetze</span>
                </div>
              </div>

              <button
                disabled={participants.length < 2}
                onClick={startGame}
                className="w-full py-5 bg-[#5A5A40] text-white rounded-2xl text-xl font-bold shadow-lg shadow-[#5A5A40]/20 hover:bg-[#4a4a30] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-3"
              >
                <Play size={24} />
                Spiel starten
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  if (gameState === 'winner') {
    const p1 = participants.find(p => p.rank === 1);
    const p2 = participants.find(p => p.rank === 2);
    const p3 = participants.find(p => p.rank === 3);

    return (
      <div className="min-h-screen bg-[#f5f5f0] p-8 flex flex-col items-center justify-center overflow-hidden font-sans">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-12 w-full max-w-4xl"
        >
          <div className="space-y-4">
            <motion.div
              animate={{ rotate: [0, -10, 10, -10, 10, 0] }}
              transition={{ repeat: Infinity, duration: 2 }}
              className="inline-block bg-yellow-400 p-6 rounded-full shadow-2xl"
            >
              <Trophy size={60} className="text-white" />
            </motion.div>
            <h1 className="text-6xl font-black text-[#5A5A40] tracking-tighter uppercase">Das Podium</h1>
          </div>

          <div className="flex items-end justify-center gap-4 h-[400px] mt-12">
            {/* 2nd Place */}
            <div className="flex flex-col items-center gap-4 w-64">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="text-center"
              >
                <div className="text-lg font-bold text-gray-400 uppercase mb-1">2. Platz</div>
                <div className="text-2xl font-black text-[#5A5A40] truncate w-full px-4">{p2?.name || '---'}</div>
              </motion.div>
              <motion.div 
                initial={{ height: 0 }}
                animate={{ height: 180 }}
                transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
                className="w-full bg-gray-300 rounded-t-3xl shadow-inner flex items-center justify-center border-x border-t border-black/5"
              >
                <span className="text-6xl font-black text-white/50">2</span>
              </motion.div>
            </div>

            {/* 1st Place */}
            <div className="flex flex-col items-center gap-4 w-72">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="text-center"
              >
                <div className="text-xl font-bold text-yellow-500 uppercase mb-1 flex items-center justify-center gap-2">
                  <Star size={20} fill="currentColor" />
                  Champion
                  <Star size={20} fill="currentColor" />
                </div>
                <div className="text-4xl font-black text-[#5A5A40] truncate w-full px-4">{p1?.name || '---'}</div>
              </motion.div>
              <motion.div 
                initial={{ height: 0 }}
                animate={{ height: 280 }}
                transition={{ duration: 1, ease: "easeOut" }}
                className="w-full bg-yellow-400 rounded-t-3xl shadow-2xl flex items-center justify-center border-x border-t border-yellow-500/20 relative overflow-hidden"
              >
                <div className="absolute inset-0 bg-gradient-to-t from-yellow-500/20 to-transparent" />
                <span className="text-8xl font-black text-white relative z-10">1</span>
              </motion.div>
            </div>

            {/* 3rd Place */}
            <div className="flex flex-col items-center gap-4 w-64">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 }}
                className="text-center"
              >
                <div className="text-lg font-bold text-orange-400 uppercase mb-1">3. Platz</div>
                <div className="text-2xl font-black text-[#5A5A40] truncate w-full px-4">{p3?.name || '---'}</div>
              </motion.div>
              <motion.div 
                initial={{ height: 0 }}
                animate={{ height: 120 }}
                transition={{ duration: 1, ease: "easeOut", delay: 0.4 }}
                className="w-full bg-orange-200 rounded-t-3xl shadow-inner flex items-center justify-center border-x border-t border-black/5"
              >
                <span className="text-5xl font-black text-white/50">3</span>
              </motion.div>
            </div>
          </div>

          <div className="pt-8">
            <button
              onClick={resetGame}
              className="px-12 py-5 bg-[#5A5A40] text-white rounded-2xl text-2xl font-bold hover:bg-[#4a4a30] transition-all flex items-center gap-3 mx-auto shadow-xl hover:scale-105 active:scale-95"
            >
              <RotateCcw size={28} />
              Neues Turnier starten
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-[#f5f5f0] flex flex-col font-sans overflow-hidden">
      {/* Announcement Overlay */}
      <AnimatePresence>
        {announcement && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#5A5A40] flex flex-col items-center justify-center text-white p-10 text-center"
          >
            <motion.div
              initial={{ scale: 0.8, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="space-y-8"
            >
              <div className="bg-white/10 p-6 rounded-full inline-block">
                {announcement.includes('LUCKY') ? <Star size={80} /> : <Trophy size={80} />}
              </div>
              <h2 className="text-8xl font-black tracking-tighter uppercase">{announcement}</h2>
              <p className="text-2xl font-medium opacity-80">Bereitet euch vor!</p>
              <button
                onClick={() => setAnnouncement(null)}
                className="px-12 py-5 bg-white text-[#5A5A40] rounded-2xl text-2xl font-bold hover:bg-gray-100 transition-all shadow-2xl"
              >
                Weiter zum Duell
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="bg-white border-b border-black/5 px-8 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <div className="bg-[#5A5A40] p-2 rounded-lg text-white">
            <Zap size={20} />
          </div>
          <span className="text-xl font-bold text-[#1a1a1a]">Kopfrechenmeister</span>
        </div>

        <div className="flex items-center gap-8">
          <div className="flex items-center gap-4 px-4 py-1 bg-blue-50 rounded-full border border-blue-100">
            <div className="w-3 h-3 rounded-full bg-blue-500 animate-pulse" />
            <span className="font-bold text-blue-700">Team Blau: {teamScores.Blau}</span>
          </div>
          <div className="flex items-center gap-4 px-4 py-1 bg-red-50 rounded-full border border-red-100">
            <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
            <span className="font-bold text-red-700">Team Rot: {teamScores.Rot}</span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 text-sm">
            <Users size={16} className="text-green-500" />
            <span className="font-semibold text-gray-600">{activeParticipants.length} Aktiv</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Users size={16} className="text-red-400" />
            <span className="font-semibold text-gray-600">{eliminatedParticipants.length} Aus</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {gameState === 'lucky-loser' && (
            <div className="bg-purple-100 text-purple-700 px-4 py-1.5 rounded-full font-bold text-sm flex items-center gap-2 border border-purple-200">
              <Star size={14} />
              LUCKY LOSER RUNDE
            </div>
          )}
          {gameState === 'final' && (
            <div className="bg-yellow-100 text-yellow-700 px-4 py-1.5 rounded-full font-bold text-sm flex items-center gap-2 border border-yellow-200">
              <Trophy size={14} />
              FINALE (BEST OF 3)
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 flex p-6 gap-6 overflow-hidden">
        {/* Left Sidebar: Participants List */}
        <div className="w-72 flex flex-col gap-4 overflow-hidden">
          <div className="flex-1 bg-white rounded-3xl p-5 shadow-sm border border-black/5 flex flex-col overflow-hidden">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Users size={14} />
              Teilnehmer
            </h3>
            <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
              {[...participants].sort((a, b) => (a.isActive === b.isActive ? 0 : a.isActive ? -1 : 1)).map(p => (
                <div 
                  key={p.id}
                  className={`flex items-center justify-between p-3 rounded-xl transition-all border-2 ${
                    p.isActive 
                      ? 'bg-[#f5f5f0] text-[#1a1a1a]' 
                      : 'bg-red-50 text-red-300 opacity-60'
                  } ${currentDuel?.some(d => d.id === p.id) ? 'border-[#5A5A40] bg-white shadow-lg scale-[1.02] z-10 relative' : 'border-transparent'}`}
                >
                  <div className="flex items-center gap-2 overflow-hidden">
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${p.team === 'Blau' ? 'bg-blue-500' : 'bg-red-500'} ${!p.isActive ? 'opacity-40' : ''}`} />
                    <span className="truncate font-medium py-0.5">{p.name}</span>
                  </div>
                  {gameState === 'final' && p.isActive && (
                    <div className="flex gap-1">
                      {[...Array(3)].map((_, i) => (
                        <div key={i} className={`w-2 h-2 rounded-full ${i < p.wins ? 'bg-yellow-400' : 'bg-gray-200'}`} />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
          
          <div className="flex flex-col gap-2">
            <button 
              onClick={handleUndo}
              disabled={history.length === 0}
              className="p-4 bg-white text-gray-400 hover:text-[#5A5A40] disabled:opacity-30 disabled:hover:text-gray-400 rounded-2xl border border-black/5 transition-colors flex items-center justify-center gap-2 text-sm font-medium"
            >
              <Undo2 size={16} />
              Rückgängig
            </button>
            <button 
              onClick={resetGame}
              className="p-4 bg-white text-gray-400 hover:text-red-500 rounded-2xl border border-black/5 transition-colors flex items-center justify-center gap-2 text-sm font-medium"
            >
              <RotateCcw size={16} />
              Abbrechen
            </button>
          </div>
        </div>

        {/* Main Duel Area */}
        <div className="flex-1 flex flex-col gap-6">
          {/* Duel Header */}
          <div className="bg-white rounded-[32px] p-8 shadow-sm border border-black/5 flex flex-col items-center justify-center relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gray-100">
              {countdown !== null && (
                <motion.div 
                  className="h-full bg-[#5A5A40]"
                  initial={{ width: "100%" }}
                  animate={{ width: `${(countdown / 10) * 100}%` }}
                  transition={{ duration: 0.1, ease: "linear" }}
                />
              )}
            </div>

            <div className="flex items-center justify-center gap-12 w-full mb-8">
              <div className="text-center flex-1">
                <div className={`text-xs font-bold uppercase tracking-widest mb-1 ${currentDuel?.[0].team === 'Blau' ? 'text-blue-500' : 'text-red-500'}`}>
                  Team {currentDuel?.[0].team}
                </div>
                <div className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-2">Herausforderer 1</div>
                <div className="text-4xl font-black text-[#5A5A40] truncate py-1">{currentDuel?.[0].name}</div>
                {gameState === 'final' && (
                  <div className="mt-2 text-lg font-bold text-yellow-500">{currentDuel?.[0].wins} / 3 Siege</div>
                )}
              </div>

              <div className="bg-[#f5f5f0] w-16 h-16 rounded-full flex items-center justify-center text-2xl font-black text-gray-300">VS</div>

              <div className="text-center flex-1">
                <div className={`text-xs font-bold uppercase tracking-widest mb-1 ${currentDuel?.[1].team === 'Blau' ? 'text-blue-500' : 'text-red-500'}`}>
                  Team {currentDuel?.[1].team}
                </div>
                <div className="text-sm font-bold text-gray-400 uppercase tracking-widest mb-2">Herausforderer 2</div>
                <div className="text-4xl font-black text-[#5A5A40] truncate py-1">{currentDuel?.[1].name}</div>
                {gameState === 'final' && (
                  <div className="mt-2 text-lg font-bold text-yellow-500">{currentDuel?.[1].wins} / 3 Siege</div>
                )}
              </div>
            </div>

            {/* Problem Display */}
            <div className="flex-1 flex flex-col items-center justify-center min-h-[200px] w-full">
              <AnimatePresence mode="wait">
                {problem ? (
                  <motion.div 
                    key={problem.question}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.1 }}
                    className="text-center"
                  >
                    <div className="text-8xl font-black text-[#1a1a1a] mb-4">
                      {renderQuestion(problem.question)}
                    </div>
                    <AnimatePresence>
                      {showAnswer && (
                        <motion.div 
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="text-5xl font-bold text-[#5A5A40] bg-[#f5f5f0] px-8 py-3 rounded-2xl inline-block"
                        >
                          = {problem.answer}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ) : (
                  <div className="text-gray-300 text-2xl font-medium italic">Bereit für die nächste Aufgabe?</div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Controls */}
          <div className="grid grid-cols-5 gap-4">
            <button
              onClick={() => currentDuel && handleWinner(currentDuel[0].id)}
              className="col-span-1 py-6 bg-[#5A5A40] text-white rounded-2xl font-bold text-lg shadow-lg hover:bg-[#4a4a30] transition-all flex flex-col items-center justify-center gap-1"
            >
              <Trophy size={20} className="mb-1" />
              <span className="truncate w-full px-2 text-center">{currentDuel?.[0].name} gewinnt</span>
            </button>

            <button
              onClick={showNewProblem}
              className="col-span-1 py-6 bg-white text-[#5A5A40] border border-[#5A5A40]/20 rounded-2xl font-bold text-lg hover:bg-[#f5f5f0] transition-all flex flex-col items-center justify-center gap-1"
            >
              <RefreshCw size={20} className="mb-1" />
              Aufgabe anzeigen
            </button>

            <button
              onClick={() => setShowAnswer(!showAnswer)}
              className="col-span-1 py-6 bg-white text-[#5A5A40] border border-[#5A5A40]/20 rounded-2xl font-bold text-lg hover:bg-[#f5f5f0] transition-all flex flex-col items-center justify-center gap-1"
            >
              {showAnswer ? <EyeOff size={20} className="mb-1" /> : <Eye size={20} className="mb-1" />}
              Lösung {showAnswer ? 'ausblenden' : 'einblenden'}
            </button>

            <button
              onClick={startCountdown}
              className="col-span-1 py-6 bg-white text-[#5A5A40] border border-[#5A5A40]/20 rounded-2xl font-bold text-lg hover:bg-[#f5f5f0] transition-all flex flex-col items-center justify-center gap-1"
            >
              <Timer size={20} className="mb-1" />
              10s Countdown
            </button>

            <button
              onClick={() => currentDuel && handleWinner(currentDuel[1].id)}
              className="col-span-1 py-6 bg-[#5A5A40] text-white rounded-2xl font-bold text-lg shadow-lg hover:bg-[#4a4a30] transition-all flex flex-col items-center justify-center gap-1"
            >
              <Trophy size={20} className="mb-1" />
              <span className="truncate w-full px-2 text-center">{currentDuel?.[1].name} gewinnt</span>
            </button>
          </div>
        </div>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e5e5e0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #d1d1ca;
        }
      `}</style>
    </div>
  );
}
