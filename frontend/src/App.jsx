import React, { useState, useRef, useEffect } from 'react';
import { Send, User, GraduationCap, BookOpen, Loader2 } from 'lucide-react';

function App() {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Hello! I am CampusAssist, your MIT-WPU Student Service Assistant. How can I help you today?',
      sources: null
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    const userQuery = input.trim();
    setInput('');
    
    // Add user message to UI
    setMessages((prev) => [...prev, { role: 'user', content: userQuery, sources: null }]);
    setIsLoading(true);

    try {
      // Call your FastAPI backend
      const response = await fetch('http://127.0.0.1:8000/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: userQuery, limit: 5 })
      });

      if (!response.ok) throw new Error('Failed to fetch from CampusAssist API');

      const data = await response.json();

      // Add AI response to UI
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.answer, sources: data.sources }
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Sorry, I am having trouble connecting to the university knowledge base right now. Please ensure the backend is running.', sources: null }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex justify-center">
      <div className="w-full max-w-4xl bg-white shadow-2xl flex flex-col h-screen">
        
        {/* Header */}
        <header className="bg-blue-800 text-white p-4 shadow-md flex items-center gap-3 z-10">
          <GraduationCap size={32} />
          <div>
            <h1 className="text-xl font-bold">CampusAssist</h1>
            <p className="text-blue-200 text-xs">MIT-WPU Official Knowledge Assistant</p>
          </div>
        </header>

        {/* Chat Area */}
        <main className="flex-1 overflow-y-auto p-4 space-y-6 bg-slate-50">
          {messages.map((msg, index) => (
            <div key={index} className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              
              {/* Avatar */}
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-800 shrink-0 mt-1">
                  <GraduationCap size={20} />
                </div>
              )}

              {/* Message Bubble */}
              <div className={`max-w-[80%] rounded-2xl p-4 shadow-sm ${
                msg.role === 'user' 
                  ? 'bg-blue-600 text-white rounded-tr-none' 
                  : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
              }`}>
                <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                {/* Source Citations (Only show if sources exist and are not empty) */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-slate-100">
                    <h4 className="text-xs font-semibold text-slate-500 mb-2 uppercase tracking-wider flex items-center gap-1">
                      <BookOpen size={14} /> Official Sources
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {msg.sources.map((source, idx) => (
                        <div key={idx} className="bg-slate-50 border border-slate-200 rounded p-2 text-xs text-slate-600 max-w-xs">
                          <span className="font-semibold text-slate-700 block truncate" title={source.document_title}>
                            {source.document_title}
                          </span>
                          <span>Page {source.page_number}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* User Avatar */}
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 shrink-0 mt-1">
                  <User size={20} />
                </div>
              )}
            </div>
          ))}
          
          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex gap-4 justify-start">
               <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-800 shrink-0 mt-1">
                  <GraduationCap size={20} />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-none p-4 shadow-sm flex items-center gap-2 text-slate-500">
                  <Loader2 className="animate-spin" size={18} />
                  <span className="text-sm">Searching official documents...</span>
                </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </main>

        {/* Input Area */}
        <footer className="p-4 bg-white border-t border-slate-200">
          <form onSubmit={sendMessage} className="relative flex items-center">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about procedures, exams, or SSW services..."
              disabled={isLoading}
              className="w-full bg-slate-100 border border-slate-300 text-slate-800 rounded-full pl-5 pr-14 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="absolute right-2 p-2 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition-colors"
            >
              <Send size={18} />
            </button>
          </form>
        </footer>

      </div>
    </div>
  );
}

export default App;