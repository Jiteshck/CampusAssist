import React, { useState, useMemo } from 'react';
import {
  Calculator,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  TrendingUp,
  Info,
  BookOpen,
  Check
} from 'lucide-react';

export const AttendanceCalculator = ({ onSelectTab }) => {
  const REQUIRED_THRESHOLD = 80; // MIT-WPU standard threshold

  const [conductedInput, setConductedInput] = useState('0');
  const [attendedInput, setAttendedInput] = useState('0');
  const [remainingInput, setRemainingInput] = useState('');

  const conducted = Math.max(0, parseInt(conductedInput, 10) || 0);
  const attended = Math.max(0, Math.min(conducted, parseInt(attendedInput, 10) || 0));
  const missed = Math.max(0, conducted - attended);
  const remaining = remainingInput === '' ? null : Math.max(0, parseInt(remainingInput, 10) || 0);

  const currentAttendance = useMemo(() => {
    if (conducted === 0) return 0;
    return (attended / conducted) * 100;
  }, [attended, conducted]);

  const formattedAttendance = currentAttendance.toFixed(1);

  const statusState = useMemo(() => {
    if (conducted === 0) return 'green';
    if (currentAttendance >= REQUIRED_THRESHOLD + 3) return 'green';
    if (currentAttendance >= REQUIRED_THRESHOLD) return 'warning';
    return 'red';
  }, [currentAttendance, conducted]);

  const infiniteForecast = useMemo(() => {
    let canMiss = 0;
    let neededToAttend = 0;

    if (conducted > 0) {
      if (currentAttendance >= REQUIRED_THRESHOLD) {
        const maxTotalClasses = (attended * 100) / REQUIRED_THRESHOLD;
        canMiss = Math.max(0, Math.floor(maxTotalClasses - conducted));
      } else {
        const numerator = (REQUIRED_THRESHOLD * conducted) - (100 * attended);
        const denominator = 100 - REQUIRED_THRESHOLD;
        neededToAttend = Math.max(0, Math.ceil(numerator / denominator));
      }
    }
    return { canMiss, neededToAttend };
  }, [attended, conducted, currentAttendance]);

  const boundedForecast = useMemo(() => {
    if (remaining === null || conducted === 0) return null;

    const totalFutureConducted = conducted + remaining;
    const maxPossibleAttendance = ((attended + remaining) / totalFutureConducted) * 100;
    const targetTotalAttended = Math.ceil((REQUIRED_THRESHOLD / 100) * totalFutureConducted);
    const requiredFromRemaining = Math.max(0, targetTotalAttended - attended);

    const isDetained = requiredFromRemaining > remaining;
    const canMissFromRemaining = isDetained ? 0 : (remaining - requiredFromRemaining);

    return {
      maxPossibleAttendance,
      requiredFromRemaining,
      canMissFromRemaining,
      isDetained
    };
  }, [attended, conducted, remaining]);

  const classesForTarget = (target) => {
    if (currentAttendance >= target) return 0;
    const numerator = target * conducted - 100 * attended;
    const denominator = 100 - target;
    return Math.max(0, Math.ceil(numerator / denominator));
  };

  const handleReset = () => {
    setConductedInput('0');
    setAttendedInput('0');
    setRemainingInput('');
  };

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(100, currentAttendance) / 100) * circumference;

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      {/* PAGE HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Attendance Risk Calculator
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 uppercase font-mono">
              75% Rule
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Calculate your exact attendance standing and forecast your exam eligibility based on MIT-WPU guidelines.
          </p>
        </div>

        {onSelectTab && (
          <button
            type="button"
            onClick={() => onSelectTab('chat')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-blue-600 transition-colors shadow-sm cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Ask AI About Attendance Policy</span>
          </button>
        )}
      </div>

      {/* Main Layout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 sm:p-7 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-6">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-100">
                <Calculator className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Lecture Metrics</h3>
                <p className="text-xs text-slate-500">Input your current academic records</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Total Conducted</label>
                <input
                  type="number"
                  min="1"
                  value={conductedInput}
                  onChange={(e) => setConductedInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-3 font-mono text-base font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Classes Attended</label>
                <input
                  type="number"
                  min="0"
                  max={conducted}
                  value={attendedInput}
                  onChange={(e) => setAttendedInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-3 font-mono text-base font-semibold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5">Remaining Classes in Semester (Optional)</label>
                <input
                  type="number"
                  min="0"
                  value={remainingInput}
                  onChange={(e) => setRemainingInput(e.target.value)}
                  placeholder="e.g. 15"
                  className="w-full bg-purple-50/20 border border-purple-200 rounded-xl px-4 py-3 font-mono text-base font-semibold text-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400"
                />
                <p className="mt-1.5 text-[11px] text-slate-400">Provide remaining classes to calculate end-of-semester boundary forecasts.</p>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                onClick={handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
                <span>Reset Values</span>
              </button>
            </div>
          </div>

          {/* FORECAST CARD */}
          <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                <h4 className="text-sm font-bold text-slate-900 tracking-tight">Eligibility Forecast</h4>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {remaining !== null ? 'Bounded Projection' : 'Standard Projection'}
              </span>
            </div>

            <div className="space-y-3">
              {boundedForecast ? (
                boundedForecast.isDetained ? (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 leading-relaxed">
                    <div className="flex items-center gap-2 font-bold text-red-950 mb-1">
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>Future Eligibility: IMPOSSIBLE</span>
                    </div>
                    <p className="pl-6">
                      Even with 100% attendance for the remaining <strong className="font-mono">{remaining}</strong> classes, your peak attendance will be <strong className="font-mono text-red-700">{boundedForecast.maxPossibleAttendance.toFixed(1)}%</strong> (Below 75%).
                    </p>
                  </div>
                ) : (
                  <div className={`p-4 rounded-xl border text-sm leading-relaxed ${
                    boundedForecast.canMissFromRemaining > 0 
                      ? 'bg-blue-50 border-blue-200 text-blue-900' 
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}>
                    <div className="flex items-center gap-2 font-bold mb-1">
                      {boundedForecast.canMissFromRemaining > 0 
                        ? <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                        : <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      }
                      <span>Future Eligibility: ACHIEVABLE</span>
                    </div>
                    <p className="pl-6">
                      You must attend <strong className="font-mono font-bold underline">{boundedForecast.requiredFromRemaining}</strong> out of the <strong className="font-mono">{remaining}</strong> remaining classes. You can safely skip up to <strong className="font-mono font-bold">{boundedForecast.canMissFromRemaining}</strong> classes.
                    </p>
                  </div>
                )
              ) : (
                currentAttendance >= REQUIRED_THRESHOLD ? (
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900 leading-relaxed">
                    <div className="flex items-center gap-2 font-bold text-blue-950 mb-1">
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>Safe Leave Buffer:</span>
                    </div>
                    <p className="pl-6">
                      You can skip the next <strong className="text-blue-900 text-base font-extrabold underline font-mono">{infiniteForecast.canMiss}</strong> consecutive classes and remain at or above 75%.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 leading-relaxed">
                    <div className="flex items-center gap-2 font-bold text-red-950 mb-1">
                      <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>Recovery Requirement:</span>
                    </div>
                    <p className="pl-6">
                      You must attend the next <strong className="text-red-900 text-base font-extrabold underline font-mono">{infiniteForecast.neededToAttend}</strong> consecutive classes to cross the 75% threshold.
                    </p>
                  </div>
                )
              )}

              {/* Milestone Targets */}
              {!boundedForecast?.isDetained && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {[85, 90].map((target) => {
                    const needed = classesForTarget(target);
                    return (
                      <div key={target} className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                          Target: {target}% Academic Goal
                        </span>
                        <p className="text-slate-700 leading-snug">
                          {currentAttendance >= target ? (
                            <span className="text-emerald-700 font-semibold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Already Achieved
                            </span>
                          ) : (
                            <span>Attend <strong className="font-mono text-slate-900 font-bold">{needed} consecutive</strong> classes to reach {target}%.</span>
                          )}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 sm:p-7 bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col justify-between sticky top-6">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-5">
                <h3 className="text-base font-bold text-slate-900 tracking-tight">Status Dashboard</h3>
              </div>

              {/* Circular Gauge */}
              <div className="flex flex-col items-center justify-center text-center py-4">
                <div className="relative w-40 h-40 flex items-center justify-center mb-4">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
                    <circle cx="60" cy="60" r={radius} stroke="#E2E8F0" strokeWidth="8" fill="transparent" />
                    <circle
                      cx="60" cy="60" r={radius}
                      stroke={statusState === 'green' ? '#16A34A' : statusState === 'warning' ? '#D97706' : '#DC2626'}
                      strokeWidth="8"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      fill="transparent"
                      className="transition-all duration-700 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-4xl font-extrabold text-slate-900 tracking-tight font-mono">
                      {formattedAttendance}%
                    </span>
                  </div>
                </div>

                <div>
                  {statusState === 'green' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-xs uppercase tracking-wide">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Status: Eligible</span>
                    </div>
                  )}
                  {statusState === 'warning' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs uppercase tracking-wide">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Status: Borderline</span>
                    </div>
                  )}
                  {statusState === 'red' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 font-bold text-xs uppercase tracking-wide">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Status: Detained</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Breakdown */}
              <div className="space-y-2.5 pt-6 border-t border-slate-100 text-xs mt-2">
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Classes Conducted:</span>
                  <span className="font-mono font-bold text-slate-900">{conducted}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Classes Attended:</span>
                  <span className="font-mono font-bold text-emerald-700">{attended}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-slate-500">Classes Missed:</span>
                  <span className="font-mono font-bold text-slate-700">{missed}</span>
                </div>
                {remaining !== null && (
                  <div className="flex items-center justify-between py-1 border-t border-slate-100 pt-3 mt-1">
                    <span className="text-slate-500 font-semibold">Remaining in Sem:</span>
                    <span className="font-mono font-bold text-purple-700">{remaining}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-100 text-[11px] text-slate-400 flex items-start gap-2 leading-relaxed">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <p>Calculations strictly follow MIT-WPU attendance policy rules. Always confirm official counts via ERP.</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};