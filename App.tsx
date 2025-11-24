
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { POEMS, ART_STYLES } from './constants';
import { Poem, PoemAnalysis, DrawingEvaluation, FinalEvaluation } from './types';
import * as geminiService from './services/geminiService';
import DrawingCanvas, { DrawingCanvasRef } from './components/DrawingCanvas';
import { BrushIcon, EraserIcon, ClearIcon, SparklesIcon, MagicWandIcon, PlusIcon, UndoIcon, RedoIcon, SaveIcon, LoadIcon, PaintBucketIcon, DownloadIcon } from './components/icons';
import AddPoemModal from './components/AddPoemModal';
import FeedbackPanel from './components/FeedbackPanel';
import ConceptingPanel from './components/ConceptingPanel';

type WorkflowStage = 'welcome' | 'concepting' | 'drawing' | 'evaluating' | 'feedback' | 'revising' | 'generating' | 'final';
type ToolMode = 'brush' | 'eraser' | 'fill';

const COLOR_PALETTE = ['#1e293b', '#dc2626', '#f97316', '#facc15', '#4d7c0f', '#16a34a', '#0d9488', '#0891b2', '#2563eb', '#7c3aed', '#c026d3', '#ffffff'];
const SAVE_KEY = 'creativeCanvasSave';

const App: React.FC = () => {
  const [poems, setPoems] = useState<Poem[]>(POEMS);
  const [activePoem, setActivePoem] = useState<Poem>(poems[0]);
  const [analysis, setAnalysis] = useState<PoemAnalysis | null>(null);
  const [inspiration, setInspiration] = useState<string>('');
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [evaluation, setEvaluation] = useState<DrawingEvaluation | null>(null);
  const [finalEvaluation, setFinalEvaluation] = useState<FinalEvaluation | null>(null);

  const [stage, setStage] = useState<WorkflowStage>('welcome');
  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState<boolean>(true);
  const [isLoadingInspiration, setIsLoadingInspiration] = useState<boolean>(false);
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>([]);
  
  const [error, setError] = useState<string | null>(null);

  const [brushColor, setBrushColor] = useState<string>('#1e293b'); // slate-800
  const [brushSize, setBrushSize] = useState<number>(5);
  const [toolMode, setToolMode] = useState<ToolMode>('brush');
  const [artStyle, setArtStyle] = useState<string>(ART_STYLES[0]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [saveExists, setSaveExists] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  
  const [isAddPoemModalOpen, setIsAddPoemModalOpen] = useState(false);

  const drawingCanvasRef = useRef<DrawingCanvasRef>(null);
  const welcomeRef = useRef<HTMLDivElement>(null);
  const poemText = activePoem.lines.join('\n');

  useEffect(() => {
    if (localStorage.getItem(SAVE_KEY)) {
        setSaveExists(true);
    }
  }, []);

  const resetWorkflow = (clearCanvas: boolean = true) => {
    setGeneratedImage(null);
    setEvaluation(null);
    setFinalEvaluation(null);
    setInspiration('');
    setStage('concepting'); // Reset to concepting stage
    setSelectedKeywords([]);
    setError(null);
    if (clearCanvas) {
        drawingCanvasRef.current?.clearCanvas();
    }
  };

  const fetchAnalysis = useCallback(async () => {
    setIsLoadingAnalysis(true);
    try {
      const result = await geminiService.analyzePoem(poemText);
      setAnalysis(result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoadingAnalysis(false);
    }
  }, [poemText]);

  useEffect(() => {
    fetchAnalysis();
  }, [activePoem, fetchAnalysis]);

  const handleStartExperience = () => {
      setStage('concepting');
  };

  const handleStartDrawing = (keywords: string[]) => {
    setSelectedKeywords(keywords);
    setStage('drawing');
  };

  const handleGetInspiration = async () => {
    setIsLoadingInspiration(true);
    setError(null);
    try {
      const result = await geminiService.getInspiration(poemText);
      setInspiration(result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoadingInspiration(false);
    }
  };

  const handleRequestEvaluation = async () => {
    if (!drawingCanvasRef.current || !analysis) return;
    
    if (!canUndo) {
        setError('請先在畫布上創作，再請求點評喔！');
        return;
    }

    const drawingData = drawingCanvasRef.current.getImageData();
    if (!drawingData) {
        setError('畫布尚未準備好，請稍候片刻。');
        return;
    }
    setStage('evaluating');
    setError(null);
    setEvaluation(null);
    try {
        const result = await geminiService.evaluateDrawing(drawingData, activePoem, analysis, selectedKeywords);
        setEvaluation(result);
        setStage('feedback');
    } catch (err: any) {
        setError(err.message);
        setStage('drawing');
    }
  };

  const handleSubmitFinalArtwork = async () => {
    if (!drawingCanvasRef.current || !analysis) return;

    if (!canUndo) {
        setError('畫布是空的，請完成您的畫作再提交。');
        return;
    }

    const drawingData = drawingCanvasRef.current.getImageData();
     if (!drawingData) {
        setError('畫布尚未準備好，請稍候片刻。');
        return;
    }

    setStage('generating');
    setError(null);
    setGeneratedImage(null);
    setFinalEvaluation(null);
    try {
        const [artworkResult, evaluationResult] = await Promise.all([
            geminiService.generateArtwork(drawingData, activePoem.title, poemText, artStyle),
            geminiService.getFinalEvaluation(drawingData, activePoem, analysis, selectedKeywords)
        ]);
        setGeneratedImage(artworkResult);
        setFinalEvaluation(evaluationResult);
        setStage('final');
    } catch (err: any) {
        setError(err.message);
        setStage('revising');
    }
  };

  const handlePrimaryAction = () => {
    if (stage === 'drawing') {
      handleRequestEvaluation();
    } else if (stage === 'revising') {
      handleSubmitFinalArtwork();
    }
  };

  const selectPoem = (poem: Poem) => {
    if (stage !== 'generating' && stage !== 'evaluating') {
        setActivePoem(poem);
        if (stage !== 'concepting') {
            resetWorkflow(true);
        } else {
            setSelectedKeywords([]);
        }
    }
  };

  const handleAddPoem = (newPoem: Poem) => {
    const updatedPoems = [...poems, newPoem];
    setPoems(updatedPoems);
    setActivePoem(newPoem);
    setIsAddPoemModalOpen(false);
    if (stage !== 'concepting') {
      resetWorkflow(true);
    }
  };
  
  const handleHistoryChange = useCallback((undoable: boolean, redoable: boolean) => {
    setCanUndo(undoable);
    setCanRedo(redoable);
  }, []);

  const handleSave = () => {
    if (!drawingCanvasRef.current) return;
    const saveData = {
        drawing: drawingCanvasRef.current.getImageData(),
        poemTitle: activePoem.title,
        brushColor,
        brushSize,
        toolMode,
        stage: stage === 'welcome' ? 'concepting' : stage, 
        selectedKeywords
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
    setSaveExists(true);
    setSaveMessage('已儲存！');
    setTimeout(() => setSaveMessage(''), 2000);
  };

  const handleLoad = () => {
      const savedString = localStorage.getItem(SAVE_KEY);
      if (!savedString || !drawingCanvasRef.current) return;

      const saveData = JSON.parse(savedString);
      
      // Restore state
      setGeneratedImage(null);
      setEvaluation(null);
      setFinalEvaluation(null);
      setInspiration('');
      setError(null);

      const poemToLoad = poems.find(p => p.title === saveData.poemTitle) || poems[0];
      setActivePoem(poemToLoad);
      
      if (saveData.stage && saveData.stage !== 'welcome') {
        setStage(saveData.stage);
      } else {
        setStage('drawing');
      }
      
      if(saveData.selectedKeywords) {
          setSelectedKeywords(saveData.selectedKeywords);
      }

      setBrushColor(saveData.brushColor);
      setBrushSize(saveData.brushSize);
      setToolMode(saveData.toolMode);
      
      drawingCanvasRef.current.loadFromImageData(saveData.drawing);
  };

  const handleDownloadArtwork = () => {
    if (!generatedImage) return;
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = `AI-Poetry-${activePoem.title}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleWelcomeMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (stage !== 'welcome' || !welcomeRef.current) return;
    
    // Normalize coordinates (0 to 1) based on the window size to handle full screen correctly
    const { clientX, clientY } = e;
    const { innerWidth, innerHeight } = window;
    const x = clientX / innerWidth;
    const y = clientY / innerHeight;
    
    // Update CSS variables directly on the DOM element
    welcomeRef.current.style.setProperty('--mouse-x', x.toFixed(3));
    welcomeRef.current.style.setProperty('--mouse-y', y.toFixed(3));
  };


  const isLoading = stage === 'evaluating' || stage === 'generating';
  const isButtonDisabled = isLoading || isLoadingAnalysis;
  
  let primaryButtonText = '';
  let PrimaryButtonIcon = MagicWandIcon;
  if (stage === 'drawing') {
    primaryButtonText = '請求 AI 老師點評';
  } else if (stage === 'revising') {
    primaryButtonText = '提交最終作品';
  }

  const loadingText = stage === 'evaluating' 
        ? 'AI 老師正在點評您的畫作...' 
        : 'AI 正在揮灑創意...';
  const loadingSubText = stage === 'evaluating'
        ? '請稍候片刻'
        : '生成藝術品可能需要一些時間';

  const PoemSelector = () => (
      <div className="flex items-center gap-2 overflow-x-auto py-2 max-w-full no-scrollbar">
         {poems.map(p => (
             <button key={p.title} onClick={() => selectPoem(p)} className={`px-4 py-1.5 text-sm font-semibold rounded-full transition whitespace-nowrap flex-shrink-0 ${activePoem.title === p.title ? 'bg-emerald-600 text-white shadow-md' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'}`} disabled={isLoading}>
                 {p.title}
             </button>
         ))}
         <button onClick={() => setIsAddPoemModalOpen(true)} className="flex items-center justify-center w-8 h-8 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-full transition flex-shrink-0" title="新增詩歌" disabled={isLoading}>
            <PlusIcon className="w-5 h-5" />
         </button>
     </div>
  );

  return (
    <>
    {stage === 'welcome' ? (
        <div 
            ref={welcomeRef}
            className="h-[100dvh] w-full flex flex-col items-center justify-center bg-slate-50 relative overflow-hidden font-sans group select-none"
            onMouseMove={handleWelcomeMouseMove}
            style={{ '--mouse-x': '0.5', '--mouse-y': '0.5' } as React.CSSProperties}
        >
            {/* Dynamic Background Gradient Follower */}
             <div 
                className="absolute inset-0 pointer-events-none transition-opacity duration-500"
                style={{
                    background: `radial-gradient(circle at calc(var(--mouse-x) * 100%) calc(var(--mouse-y) * 100%), rgba(16, 185, 129, 0.15) 0%, transparent 25%)`
                }}
            ></div>

            {/* Interactive Animated Blobs Wrapper */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                 {/* Blob 1 */}
                <div 
                    className="absolute top-1/4 left-1/4 will-change-transform"
                    style={{
                        transform: `translate(calc((var(--mouse-x) - 0.5) * -100px), calc((var(--mouse-y) - 0.5) * -100px))`
                    }}
                >
                     <div className="w-96 h-96 bg-purple-300 rounded-full mix-blend-multiply filter blur-[64px] opacity-60 animate-blob"></div>
                </div>

                {/* Blob 2 */}
                <div 
                    className="absolute top-1/4 right-1/4 will-change-transform"
                     style={{
                        transform: `translate(calc((var(--mouse-x) - 0.5) * 100px), calc((var(--mouse-y) - 0.5) * 100px))`
                    }}
                >
                    <div className="w-96 h-96 bg-emerald-300 rounded-full mix-blend-multiply filter blur-[64px] opacity-60 animate-blob animation-delay-2000"></div>
                </div>

                {/* Blob 3 */}
                <div 
                    className="absolute bottom-0 left-1/3 will-change-transform"
                     style={{
                        transform: `translate(calc((var(--mouse-x) - 0.5) * 50px), calc((var(--mouse-y) - 0.5) * -50px))`
                    }}
                >
                    <div className="w-96 h-96 bg-pink-300 rounded-full mix-blend-multiply filter blur-[64px] opacity-60 animate-blob animation-delay-4000"></div>
                </div>
            </div>

            {/* Filter layer for hue rotation */}
            <div className="absolute inset-0 pointer-events-none" style={{ filter: 'hue-rotate(calc((var(--mouse-x) - 0.5) * 60deg))' }}></div>

            {/* Main Content */}
            <div className="relative z-10 text-center px-4 max-w-5xl animate-fade-in-up">
                <span className="text-slate-500 font-bold tracking-[0.2em] uppercase text-sm md:text-base mb-6 block">AI中文創意畫布</span>
                <h1 className="text-6xl md:text-8xl font-bold text-slate-900 mb-8 font-serif tracking-tight drop-shadow-sm">
                    繪製你的<span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-purple-600">詩意世界</span>
                </h1>
                <p className="text-xl md:text-2xl text-slate-600 mb-12 leading-relaxed max-w-3xl mx-auto font-light">
                    融合古典詩詞與現代AI技術<br/>
                    從構思意象到落筆成畫，將你對詩歌的獨特感悟，轉化為令人驚豔的藝術作品
                </p>
                <button
                    onClick={handleStartExperience}
                    className="bg-slate-900 hover:bg-slate-800 text-white text-lg md:text-xl font-bold py-5 px-12 rounded-full transition-all shadow-xl hover:shadow-2xl hover:-translate-y-1 active:translate-y-0"
                >
                    立即開始體驗
                </button>
            </div>
            
            {/* Footer */}
            <div className="absolute bottom-6 text-slate-400 text-lg md:text-2xl font-medium tracking-wide">
                AI 中文創意畫布 · 讓詩歌活靈活現
            </div>
             <style>{`
                @keyframes blob {
                    0% { transform: translate(0px, 0px) scale(1); }
                    33% { transform: translate(30px, -50px) scale(1.1); }
                    66% { transform: translate(-20px, 20px) scale(0.9); }
                    100% { transform: translate(0px, 0px) scale(1); }
                }
                .animate-blob {
                    animation: blob 7s infinite;
                }
                .animation-delay-2000 {
                    animation-delay: 2s;
                }
                .animation-delay-4000 {
                    animation-delay: 4s;
                }
                @keyframes fade-in-up {
                    0% { opacity: 0; transform: translateY(20px); }
                    100% { opacity: 1; transform: translateY(0); }
                }
                .animate-fade-in-up { animation: fade-in-up 0.8s ease-out forwards; }
            `}</style>
        </div>
    ) : (
        <div className="h-[100dvh] p-2 md:p-4 flex flex-col font-sans overflow-hidden bg-slate-50">
        <header className="text-center mb-2 md:mb-4 flex-shrink-0 relative flex items-center justify-center">
            <h1 className="text-2xl md:text-3xl xl:text-4xl font-bold text-slate-900 font-serif cursor-pointer hover:text-emerald-700 transition-colors" onClick={() => setStage('welcome')}>AI中文創意畫布</h1>
        </header>
        
        <main className="flex-grow flex flex-col min-h-0">
            {stage === 'concepting' ? (
                /* --- Concepting Phase (Full Page) --- */
                <div className="flex-grow flex flex-col items-center animate-fade-in min-h-0">
                    <div className="w-full max-w-[98%] lg:max-w-[95%] bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col h-full">
                        <div className="p-3 border-b border-slate-100 bg-slate-50/50 flex flex-col items-center flex-shrink-0">
                            <p className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">選擇詩歌</p>
                            <PoemSelector />
                        </div>
                        <div className="flex-grow overflow-hidden">
                            <ConceptingPanel 
                                poem={activePoem}
                                analysis={analysis}
                                isLoading={isLoadingAnalysis}
                                onStartDrawing={handleStartDrawing}
                            />
                        </div>
                    </div>
                </div>
            ) : (
                /* --- Workspace Phase (Split View) --- */
                <div className="grid grid-cols-1 lg:grid-cols-[28rem,1fr] xl:grid-cols-[36rem,1fr] 2xl:grid-cols-[40rem,1fr] gap-4 md:gap-6 h-full animate-fade-in">
                    {/* Left Panel: Analysis & Appreciation */}
                    <div className="flex flex-col gap-4 md:gap-6 bg-white rounded-xl shadow-lg border border-slate-200 p-4 md:p-6 overflow-y-auto max-h-[40vh] lg:max-h-full">
                        <div className="flex items-center justify-between flex-wrap gap-4 flex-shrink-0">
                            <h2 className="text-xl font-bold text-emerald-800 font-serif">詩歌鑑賞</h2>
                            <PoemSelector />
                        </div>
                        
                        <div className="text-center font-serif bg-slate-50/70 p-4 md:p-6 rounded-lg border border-slate-200 shrink-0">
                            <h3 className="text-2xl md:text-3xl text-slate-900 font-bold">{activePoem.title}</h3>
                            <p className="text-base md:text-lg text-slate-500 mt-1 mb-4">{activePoem.dynasty} · {activePoem.author}</p>
                            {activePoem.lines.map((line, i) => <p key={i} className="text-lg md:text-xl leading-loose text-slate-700">{line}</p>)}
                        </div>

                        <div className="flex-grow space-y-6 pt-6 border-t border-slate-200">
                            <div className="flex items-center justify-between">
                                <h4 className="font-bold text-lg text-emerald-800 font-serif">AI 詩歌助手</h4>
                                <button 
                                    onClick={() => resetWorkflow(true)} 
                                    className="text-xs text-slate-500 hover:text-emerald-600 underline underline-offset-4"
                                >
                                    重新構思
                                </button>
                            </div>
                            
                            {isLoadingAnalysis ? (
                                <div className="text-center p-8 text-slate-500">正在為您解析詩歌...</div>
                            ) : error ? (
                                <div className="text-red-600 bg-red-50 p-3 rounded-lg">{error}</div>
                            ) : analysis && (
                                <div className="space-y-6">
                                    <div>
                                        <h5 className="font-semibold text-lg text-slate-600 mb-2">詩歌意境</h5>
                                        <p className="text-slate-700 leading-relaxed text-xl md:text-2xl">{analysis.explanation}</p>
                                    </div>
                                    <div>
                                        <h5 className="font-semibold text-lg text-slate-600 mb-2">構思重點</h5>
                                        <div className="flex flex-wrap gap-2">
                                            {selectedKeywords.length > 0 ? (
                                                selectedKeywords.map(k => (
                                                    <span key={k} className="bg-emerald-600 text-white px-3 py-1 rounded-full text-base font-semibold shadow-sm">
                                                        ✓ {k}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="text-slate-400 italic text-base">未選擇特定意象</span>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <h5 className="font-semibold text-lg text-slate-600 mb-2">關鍵意象解析</h5>
                                        <div className="space-y-3">
                                        {analysis.keywords.map(kw => (
                                            <div key={kw.keyword}>
                                                <p className="text-lg md:text-xl">
                                                    <strong className="font-semibold text-emerald-700">{kw.keyword}：</strong>
                                                    <span className="text-slate-600">{kw.meaning}</span>
                                                </p>
                                            </div>
                                        ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Right Panel: Drawing & Interaction */}
                    <div className="flex flex-col gap-4 min-h-0">
                        <div className="flex-1 min-h-0 relative bg-white rounded-xl shadow-lg border border-slate-200 p-2 flex flex-col">

                        {stage === 'final' && generatedImage && finalEvaluation ? (
                            <div className="w-full flex-grow flex flex-col items-center justify-center relative p-4 gap-4">
                                <div className="absolute top-4 right-4 flex gap-3 z-10">
                                    <button
                                        onClick={() => setStage('revising')}
                                        className="bg-white hover:bg-slate-100 text-slate-700 font-bold px-4 py-2 rounded-lg transition text-sm shadow-lg flex items-center gap-2 border border-slate-200"
                                    >
                                        <UndoIcon className="w-4 h-4"/> 返回修改
                                    </button>
                                     <button
                                        onClick={handleDownloadArtwork}
                                        className="bg-white hover:bg-slate-100 text-slate-700 font-bold px-4 py-2 rounded-lg transition text-sm shadow-lg flex items-center gap-2 border border-slate-200"
                                    >
                                        <DownloadIcon className="w-4 h-4"/> 下載作品
                                    </button>
                                    <button
                                        onClick={() => resetWorkflow(true)}
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-lg transition text-sm shadow-lg"
                                    >
                                        重新創作
                                    </button>
                                </div>

                                <img src={generatedImage} alt="AI generated artwork based on the poem" className="w-full h-full object-contain rounded-lg shadow-xl"/>
                                
                                <div className="absolute bottom-6 left-6 right-6 bg-white/95 backdrop-blur-md p-6 rounded-xl shadow-2xl border border-slate-200 flex flex-col md:flex-row items-center gap-8 animate-fade-in-up">
                                    {/* Scores Section */}
                                    <div className="flex-1 w-full md:w-auto grid grid-cols-3 gap-4 border-b md:border-b-0 md:border-r border-slate-200 pb-4 md:pb-0 md:pr-8">
                                        <div className="space-y-2">
                                            <div className="flex justify-between text-xs font-bold text-teal-700"><span>意象</span><span>{finalEvaluation.imageryScore}</span></div>
                                            <div className="h-2 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-teal-500" style={{width: `${finalEvaluation.imageryScore * 10}%`}}></div></div>
                                        </div>
                                        <div className="space-y-2">
                                            <div className="flex justify-between text-xs font-bold text-amber-700"><span>氛圍</span><span>{finalEvaluation.atmosphereScore}</span></div>
                                            <div className="h-2 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-amber-500" style={{width: `${finalEvaluation.atmosphereScore * 10}%`}}></div></div>
                                        </div>
                                        <div className="space-y-2">
                                            <div className="flex justify-between text-xs font-bold text-sky-700"><span>構圖</span><span>{finalEvaluation.compositionScore}</span></div>
                                            <div className="h-2 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-sky-500" style={{width: `${finalEvaluation.compositionScore * 10}%`}}></div></div>
                                        </div>
                                        <div className="col-span-3 text-center mt-1">
                                            <span className="text-slate-500 text-xs font-bold uppercase tracking-wider mr-2">總分</span>
                                            <span className="text-3xl font-bold text-emerald-600">{finalEvaluation.totalScore}</span>
                                            <span className="text-sm text-slate-400 font-medium"> / 30</span>
                                        </div>
                                    </div>
                                    
                                    {/* Feedback Section */}
                                    <div className="flex-[2] text-left w-full md:w-auto">
                                        <p className="font-bold text-emerald-800 mb-1 flex items-center gap-2">
                                            <SparklesIcon className="w-5 h-5 text-yellow-500" />
                                            AI 老師的最終點評
                                        </p>
                                        <p className="text-slate-700 text-base leading-relaxed">“{finalEvaluation.finalPraise}”</p>
                                    </div>
                                </div>
                            </div>
                        ) : isLoading ? (
                            <div className="absolute inset-0 bg-white/70 backdrop-blur-sm flex flex-col items-center justify-center text-slate-700 rounded-xl z-10">
                                <MagicWandIcon className="w-12 h-12 animate-pulse text-emerald-500" />
                                <p className="mt-4 text-xl font-semibold">{loadingText}</p>
                                <p className="text-sm text-slate-500">{loadingSubText}</p>
                            </div>
                        ) : null }
                        
                        {stage === 'feedback' && evaluation && (
                            <FeedbackPanel evaluation={evaluation} onContinue={() => setStage('revising')} />
                        )}

                        <div className={`w-full flex-grow ${(stage === 'final') ? 'hidden' : ''}`}>
                            <DrawingCanvas ref={drawingCanvasRef} brushColor={brushColor} brushSize={brushSize} toolMode={toolMode} onHistoryChange={handleHistoryChange} />
                        </div>
                    </div>
                    
                    {/* Controls Panel */}
                    <div className={`flex-shrink-0 bg-white rounded-xl shadow-lg border border-slate-200 p-3 space-y-3 ${(stage === 'final') ? 'hidden' : ''}`}>
                        <div className="flex items-center justify-between gap-4 flex-wrap">
                            {/* Left Side Controls */}
                            <div className="flex items-center gap-2 flex-wrap">
                                {/* Tools */}
                                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                                    <button onClick={() => setToolMode('brush')} className={`p-2 rounded-md transition ${toolMode === 'brush' ? 'bg-emerald-600 text-white shadow' : 'hover:bg-slate-200 text-slate-600'}`} title="畫筆"><BrushIcon className="w-5 h-5"/></button>
                                    <button onClick={() => setToolMode('fill')} className={`p-2 rounded-md transition ${toolMode === 'fill' ? 'bg-emerald-600 text-white shadow' : 'hover:bg-slate-200 text-slate-600'}`} title="油漆桶工具"><PaintBucketIcon className="w-5 h-5"/></button>
                                    <button onClick={() => setToolMode('eraser')} className={`p-2 rounded-md transition ${toolMode === 'eraser' ? 'bg-emerald-600 text-white shadow' : 'hover:bg-slate-200 text-slate-600'}`} title="橡皮擦"><EraserIcon className="w-5 h-5"/></button>
                                </div>
                                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                                    <button onClick={() => drawingCanvasRef.current?.undo()} disabled={!canUndo} className="p-2 rounded-md transition hover:bg-slate-200 text-slate-600 disabled:text-slate-300 disabled:cursor-not-allowed disabled:hover:bg-transparent" title="上一步"><UndoIcon className="w-5 h-5"/></button>
                                    <button onClick={() => drawingCanvasRef.current?.redo()} disabled={!canRedo} className="p-2 rounded-md transition hover:bg-slate-200 text-slate-600 disabled:text-slate-300 disabled:cursor-not-allowed disabled:hover:bg-transparent" title="下一步"><RedoIcon className="w-5 h-5"/></button>
                                </div>
                                {/* Brush Size */}
                                <div className="flex items-center gap-2 bg-slate-50 px-2 py-1 rounded-lg">
                                    <input type="range" min="1" max="50" value={brushSize} onChange={e => setBrushSize(parseInt(e.target.value))} className="w-20 h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600" />
                                    <span className="text-xs font-mono w-5 text-center text-slate-600">{brushSize}</span>
                                </div>
                                {/* Color Palette */}
                                <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                                    {COLOR_PALETTE.map(color => (
                                        <button
                                            key={color}
                                            onClick={() => {
                                                if (toolMode === 'eraser') {
                                                    setToolMode('brush');
                                                }
                                                setBrushColor(color);
                                            }}
                                            className={`w-6 h-6 rounded-full border border-slate-200 transition transform hover:scale-110 ${brushColor.toLowerCase() === color && toolMode !== 'eraser' ? 'ring-2 ring-offset-2 ring-emerald-500' : ''}`}
                                            style={{ backgroundColor: color }}
                                            title={color}
                                        />
                                    ))}
                                    <input type="color" value={brushColor} onChange={e => { if (toolMode === 'eraser') { setToolMode('brush'); } setBrushColor(e.target.value); }} className="w-7 h-7 p-0.5 bg-white rounded-md border border-slate-300 cursor-pointer" title="自訂顏色" />
                                </div>
                            </div>

                            {/* Right Side Controls */}
                            <div className="flex items-center justify-end gap-2 ml-auto">
                                <button onClick={handleSave} className="flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold px-3 py-2 rounded-lg transition text-xs w-20">
                                    <SaveIcon className="w-4 h-4"/> {saveMessage || '儲存'}
                                </button>
                                <button onClick={handleLoad} disabled={!saveExists} className="flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold px-3 py-2 rounded-lg transition text-xs disabled:opacity-50 disabled:cursor-not-allowed">
                                    <LoadIcon className="w-4 h-4"/> 載入
                                </button>
                                <button onClick={() => drawingCanvasRef.current?.clearCanvas()} className="flex items-center justify-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold px-3 py-2 rounded-lg transition text-xs">
                                    <ClearIcon className="w-4 h-4"/> 清空
                                </button>
                                <select value={artStyle} onChange={e => setArtStyle(e.target.value)} className="bg-slate-100 border-slate-200 text-slate-700 font-semibold px-2 py-2 rounded-lg transition text-xs h-full">
                                    {ART_STYLES.map(style => <option key={style} value={style}>{style}</option>)}
                                </select>
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <button onClick={handleGetInspiration} disabled={isLoadingInspiration || isButtonDisabled} className="flex-1 flex items-center justify-center gap-2 bg-rose-500 hover:bg-rose-600 text-white font-bold px-4 py-2.5 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed text-sm">
                                <SparklesIcon className="w-4 h-4"/> {isLoadingInspiration ? '思考中...' : '給我靈感'}
                            </button>
                            <button onClick={handlePrimaryAction} disabled={isButtonDisabled} className="flex-[2] flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-lg transition disabled:opacity-50 disabled:cursor-not-allowed text-sm">
                                <PrimaryButtonIcon className="w-4 h-4"/> {primaryButtonText}
                            </button>
                        </div>
                        {inspiration && <p className="text-center text-xs text-rose-700 bg-rose-50 p-1.5 rounded-md">AI 靈感提示：{inspiration}</p>}
                    </div>
                    </div>
                </div>
            )}
        </main>
        <style>{`
            @keyframes fade-in-up {
                0% { opacity: 0; transform: translateY(20px); }
                100% { opacity: 1; transform: translateY(0); }
            }
            @keyframes fade-in {
                0% { opacity: 0; }
                100% { opacity: 1; }
            }
            .animate-fade-in-up { animation: fade-in-up 0.5s ease-out forwards; }
            .animate-fade-in { animation: fade-in 0.5s ease-out forwards; }
            .no-scrollbar::-webkit-scrollbar { display: none; }
            .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
        `}</style>
        </div>
    )}
    <AddPoemModal 
        isOpen={isAddPoemModalOpen}
        onClose={() => setIsAddPoemModalOpen(false)}
        onSave={handleAddPoem}
    />
    </>
  );
};

export default App;
