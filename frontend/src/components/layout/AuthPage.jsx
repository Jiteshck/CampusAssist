import React, { useState, useEffect } from 'react';
import { GraduationCap, ArrowRight, Lock, Mail, User, ShieldCheck, CheckCircle2, KeyRound } from 'lucide-react';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/$/, '');

function AuthContent({ onLoginSuccess }) {
  const [isLogin, setIsLogin] = useState(true);
  const [step, setStep] = useState('form');
  
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);


  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      if (!isLogin && step === 'form') {
        const res = await fetch(`${API_BASE}/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Signup failed');
        
        setStep('verify');
        setIsLoading(false);
        return;
      }

      if (!isLogin && step === 'verify') {
        const res = await fetch(`${API_BASE}/auth/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, otp })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Verification failed');

        onLoginSuccess({ name: data.name, email: data.email });
        return;
      }

      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Invalid credentials');

      onLoginSuccess({ name: data.name, email: data.email });
    } catch (err) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: credentialResponse.credential })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Google authentication failed');
      onLoginSuccess({ name: data.name, email: data.email });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-slate-900 font-sans overflow-hidden relative">
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-3xl pointer-events-none"></div>

      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 relative border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600 p-2.5 rounded-xl shadow-lg">
            <GraduationCap size={28} className="text-white" />
          </div>
          <div>
            <span className="font-bold text-lg tracking-tight text-white">CampusAssist</span>
            <span className="block text-[10px] uppercase tracking-widest text-slate-400">MIT-WPU Portal</span>
          </div>
        </div>

        <div className="max-w-md space-y-4 my-auto">
          <span className="px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 text-xs font-semibold uppercase border border-blue-500/30">
            Student Service Intelligence
          </span>
          <h2 className="text-4xl font-extrabold text-white tracking-tight leading-tight">
            Secure, verified access to university procedures.
          </h2>
        </div>

        <div className="text-xs text-slate-500 flex items-center gap-2">
          <ShieldCheck size={16} className="text-emerald-500" />
          <span>Google OAuth & PostgreSQL Authentication</span>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 sm:p-12 bg-white">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1">
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
              {step === 'verify' ? 'Check your email' : (isLogin ? 'Welcome back' : 'Create an account')}
            </h3>
            <p className="text-sm text-slate-500">
              {step === 'verify' ? `Enter the 6-digit code sent to ${email}` : 'Sign in using your credentials or Google'}
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {step === 'verify' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Verification Code</label>
                <div className="relative flex items-center">
                  <KeyRound size={18} className="absolute left-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-11 pr-4 py-3 text-sm font-mono tracking-widest font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-blue-600 text-white font-semibold rounded-xl py-3.5 hover:bg-blue-700 transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Verify & Complete Signup</span>
                <CheckCircle2 size={16} />
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                {!isLogin && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Full Name</label>
                    <div className="relative flex items-center">
                      <User size={18} className="absolute left-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Jitesh Choudhary"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-11 pr-4 py-3 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Email Address</label>
                  <div className="relative flex items-center">
                    <Mail size={18} className="absolute left-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@mitwpu.edu.in"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-11 pr-4 py-3 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Password</label>
                  <div className="relative flex items-center">
                    <Lock size={18} className="absolute left-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-11 pr-4 py-3 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 bg-blue-600 text-white font-semibold rounded-xl py-3.5 hover:bg-blue-700 transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <span>{isLogin ? 'Sign In' : 'Send Verification Code'}</span>
                  <ArrowRight size={16} />
                </button>
              </form>

              <div className="flex items-center my-4">
                <div className="flex-grow border-t border-slate-200"></div>
                <span className="px-3 text-xs uppercase tracking-widest text-slate-400 font-medium">Or</span>
                <div className="flex-grow border-t border-slate-200"></div>
              </div>

              {/* GOOGLE SIGN-IN BUTTON (MOVED TO BOTTOM) */}
              <div className="w-full flex justify-center">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={() => setError('Google Login Failed')}
                  useOneTap={false}
                  theme="outline"
                  size="large"
                  width="100%"
                />
              </div>
            </>
          )}

          <div className="text-center pt-2">
            <button
              onClick={() => { setIsLogin(!isLogin); setStep('form'); setError(''); }}
              className="text-xs font-medium text-blue-600 hover:text-blue-800 transition-colors cursor-pointer"
            >
              {isLogin ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthPage({ onLoginSuccess }) {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <AuthContent onLoginSuccess={onLoginSuccess} />
    </GoogleOAuthProvider>
  );
}