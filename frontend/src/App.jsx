import React, { useState, useRef, useEffect } from 'react';
import { Send, User, GraduationCap, BookOpen, Loader2, Menu, X, MessageSquare, Calculator, FileCheck, XCircle, ArrowRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { AttendanceCalculator } from './pages/AttendanceCalculator';

function App() {
  // Navigation & User State
  const [activeView, setActiveView] = useState('chat'); 
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const userName = "Jitesh"; // Temporary username for login simulation

  // Chat State (Starts empty now)
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Tool State
  const [showCalculator, setShowCalculator] = useState(false);
  const [attConducted, setAttConducted] = useState('');
  const [attAttended, setAttAttended] = useState('');
  const [attResult, setAttResult] = useState(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (activeView === 'chat') {
      scrollToBottom();
    }
  }, [messages, activeView, isLoading]);

  // Dynamic Greeting Logic
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  // Handle Chat Submission
  const handleSend = async (queryText) => {
    if (!queryText.trim()) return;

    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: queryText }]);
    setIsLoading(true);

    try {
      const response = await fetch('http://127.0.0.1:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: queryText, limit: 5 })
      });

      if (!response.ok) throw new Error('API Error');
      const data = await response.json();

      setMessages((prev) => [...prev, { role: 'assistant', content: data.answer, sources: data.sources }]);
    } catch (error) {
      setMessages((prev) => [...prev, { role: 'assistant', content: '⚠️ Connection error. Please ensure the backend server is running.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault();
    handleSend(input);
  };

  // Handle Attendance Calculation
  const calculateAttendance = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('http://127.0.0.1:8000/tools/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conducted: parseInt(attConducted), attended: parseInt(attAttended) })
      });
      if (!res.ok) throw new Error("Invalid input");
      const data = await res.json();
      setAttResult(data);
    } catch (err) {
      alert("Please enter valid attendance numbers.");
    }
  };

  const suggestionCards = [
    { category: 'ACADEMIC', text: 'What are the requirements for appearing in the semester examination?' },
    { category: 'ATTENDANCE', text: 'What is the procedure for condonation of medical leave?' },
    { category: 'EXAMINATIONS', text: 'What happens if I miss my mid-term exam?' },
    { category: 'CAMPUS SERVICES', text: 'What is the exact procedure to get a bonafide certificate?' }
  ];

  return (
    <div className="flex h-screen bg-white font-sans overflow-hidden">
      
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? 'w-[260px]' : 'w-0'} transition-all duration-300 bg-[#0f172a] text-slate-300 flex flex-col overflow-hidden shrink-0 z-20`}>
        <div className="p-5 flex items-center gap-3 text-white border-b border-slate-800">
          <div className="bg-blue-600 p-2 rounded-lg">
            <GraduationCap size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight leading-tight">CampusAssist</h1>
            <p className="text-[10px] uppercase tracking-widest text-slate-400">MIT-WPU Assistant</p>
          </div>
        </div>
        
        <nav className="flex-1 p-3 space-y-1">
          <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 px-3 mt-4">Features</p>
          <button 
            onClick={() => setActiveView('chat')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors border ${activeView === 'chat' ? 'bg-blue-600/20 text-blue-400 border-blue-600/30' : 'hover:bg-slate-800 border-transparent text-slate-400'}`}
          >
            <MessageSquare size={18} />
            <span className="font-medium text-sm">AI Assistant</span>
          </button>
          
          <button 
            onClick={() => setActiveView('calculator')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors border ${activeView === 'calculator' ? 'bg-blue-600/20 text-blue-400 border-blue-600/30' : 'hover:bg-slate-800 border-transparent text-slate-400'}`}
          >
            <Calculator size={18} />
            <span className="font-medium text-sm">Attendance Calculator</span>
          </button>

          <button className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-800 rounded-lg transition-colors opacity-50 cursor-not-allowed text-slate-400 border border-transparent">
            <FileCheck size={18} />
            <span className="font-medium text-sm">Eligibility Checker</span>
          </button>
        </nav>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-full relative w-full overflow-hidden bg-white">
        
        {/* Header */}
        <header className="h-14 bg-white border-b border-slate-200 flex items-center px-4 shrink-0 w-full z-10 justify-between">
          <div className="flex items-center">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-1.5 hover:bg-slate-100 rounded-md text-slate-500 transition-colors mr-3">
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <h2 className="font-semibold text-slate-800 text-sm">Student Service Desk <span className="font-normal text-slate-400 ml-1">· MIT World Peace University</span></h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 text-right mr-2 hidden sm:block">
              <p className="text-sm font-semibold text-slate-800 leading-none">{userName}</p>
              <p className="text-[11px] text-slate-500">Student</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold shrink-0">
              {userName.substring(0, 2).toUpperCase()}
            </div>
          </div>
        </header>

        {/* View Router */}
        <div className="flex-1 overflow-y-auto w-full relative">
          
          {/* VIEW 1: Calculator */}
          {activeView === 'calculator' && (
            <div className="max-w-5xl mx-auto p-8">
              <AttendanceCalculator onSelectTab={(tab) => setActiveView(tab === 'ai-assistant' ? 'chat' : tab)} />
            </div>
          )}

          {/* VIEW 2: Chat Interface */}
          {activeView === 'chat' && (
            <div className="flex flex-col h-full">
              
              {/* Empty State Welcome Screen */}
              {messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 pb-32 animate-in fade-in duration-500">
                  <h1 className="text-[32px] sm:text-[40px] font-medium text-slate-800 tracking-tight mb-2 text-center">
                    {getGreeting()}, {userName}
                  </h1>
                  <p className="text-slate-500 mb-12 text-center text-lg">
                    How can CampusAssist help you today?
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl w-full">
                    {suggestionCards.map((card, idx) => (
                      <button 
                        key={idx}
                        onClick={() => handleSend(card.text)}
                        className="text-left p-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 transition-all flex flex-col justify-between min-h-[110px] group"
                      >
                        <div>
                          <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-2">{card.category}</p>
                          <p className="text-sm text-slate-700 leading-snug">{card.text}</p>
                        </div>
                        <div className="flex justify-end w-full mt-2">
                          <ArrowRight size={16} className="text-slate-300 group-hover:text-blue-500 transition-colors" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                /* Active Chat Messages */
                <div className="flex-1 overflow-y-auto px-4 md:px-12 pt-8 pb-36">
                  <div className="max-w-3xl mx-auto space-y-8">
                    {messages.map((msg, index) => (
                      <div key={index} className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        
                        {msg.role === 'assistant' && (
                          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm mt-1">
                            <GraduationCap size={16} />
                          </div>
                        )}

                        <div className={`max-w-[85%] rounded-2xl p-5 shadow-sm ${
                          msg.role === 'user' 
                            ? 'bg-slate-100 text-slate-800 rounded-tr-sm' 
                            : 'bg-white border border-slate-200 text-slate-800 rounded-tl-sm'
                        }`}>
                          
                          {msg.role === 'assistant' ? (
                            <div className="prose prose-slate prose-sm max-w-none prose-p:leading-relaxed prose-pre:bg-slate-100 prose-pre:text-slate-800">
                              <ReactMarkdown>{msg.content}</ReactMarkdown>
                            </div>
                          ) : (
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          )}

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-5 pt-4 border-t border-slate-100">
                              <h4 className="text-[11px] font-bold text-slate-400 mb-2 uppercase tracking-wider flex items-center gap-1.5">
                                <BookOpen size={12} /> Sources
                              </h4>
                              <div className="flex flex-wrap gap-2">
                                {msg.sources.map((source, idx) => (
                                  <div key={idx} className="bg-slate-50 border border-slate-200 rounded-md py-1.5 px-2.5 hover:border-blue-300 transition-colors flex items-center gap-2">
                                    <span className="font-medium text-slate-600 text-xs truncate max-w-[150px]" title={source.document_title}>
                                      {source.document_title}
                                    </span>
                                    <div className="w-1 h-1 rounded-full bg-slate-300"></div>
                                    <span className="text-[10px] text-slate-500 font-medium">Pg {source.page_number}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}

                    {isLoading && (
                      <div className="flex gap-4 justify-start">
                         <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm mt-1">
                            <GraduationCap size={16} />
                          </div>
                          <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm p-5 shadow-sm flex items-center gap-3 text-slate-500">
                            <Loader2 className="animate-spin text-blue-600" size={18} />
                            <span className="text-sm font-medium">Analyzing MIT-WPU documents...</span>
                          </div>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Input Area (Only visible in Chat View) */}
        {activeView === 'chat' && (
          <div className="absolute bottom-0 w-full bg-gradient-to-t from-white via-white to-transparent pt-10 pb-6 px-4 md:px-12">
            <div className="max-w-3xl mx-auto relative">
              <form onSubmit={onSubmit} className="relative flex items-center shadow-lg rounded-2xl bg-white border border-slate-200 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-400 transition-all">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask a question about SSW services, exams, or policies..."
                  disabled={isLoading}
                  className="w-full bg-transparent text-slate-800 pl-5 pr-16 py-4 text-sm focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  className="absolute right-2 p-2 bg-slate-900 text-white rounded-xl hover:bg-blue-600 disabled:opacity-50 disabled:hover:bg-slate-900 transition-colors shadow-sm"
                >
                  <Send size={16} className={input.trim() ? "translate-x-0.5 -translate-y-0.5 transition-transform" : ""} />
                </button>
              </form>
              <p className="text-center text-[10px] text-slate-400 mt-3">
                CampusAssist can make mistakes. Always verify critical procedures with the SSW desk.
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Attendance Calculator Modal */}
      {showCalculator && (
        <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
            <div className="bg-slate-50 border-b border-slate-200 p-4 flex justify-between items-center">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <Calculator size={18} className="text-blue-600"/> Attendance Risk Calculator
              </h3>
              <button onClick={() => {setShowCalculator(false); setAttResult(null);}} className="text-slate-400 hover:text-slate-600">
                <XCircle size={20} />
              </button>
            </div>
            
            <div className="p-6">
              <form onSubmit={calculateAttendance} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Classes Conducted</label>
                  <input type="number" required value={attConducted} onChange={e => setAttConducted(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Classes Attended</label>
                  <input type="number" required value={attAttended} onChange={e => setAttAttended(e.target.value)} className="w-full border border-slate-300 rounded-lg p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
                </div>
                <button type="submit" className="w-full bg-blue-600 text-white font-medium rounded-lg p-2.5 hover:bg-blue-700 transition-colors">
                  Calculate Risk
                </button>
              </form>

              {attResult && (
                <div className={`mt-6 p-4 rounded-xl border ${attResult.status === 'Safe' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                  <div className="text-3xl font-bold mb-1">{attResult.current_percentage}%</div>
                  <div className="text-sm font-medium">{attResult.action_required}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;