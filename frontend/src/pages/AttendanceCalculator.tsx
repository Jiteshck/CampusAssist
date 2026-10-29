import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, Clock3, CheckCircle2, XCircle, AlertTriangle, BookOpen,
  Plus, Trash2, Save, RefreshCw, Mail, PencilLine, LoaderCircle, GraduationCap
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
const DAYS = [
  { value: 0, label: 'Monday' }, { value: 1, label: 'Tuesday' },
  { value: 2, label: 'Wednesday' }, { value: 3, label: 'Thursday' },
  { value: 4, label: 'Friday' }
];
const emptyEntry = () => ({ subject: '', weekday: 0, start_time: '09:00', end_time: '10:00', room: '' });

function formatDate(value) {
  if (!value) return '';
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}

export function AttendanceCalculator({ onSelectTab, studentEmail, studentName }) {
  const [dashboard, setDashboard] = useState(null);
  const [entries, setEntries] = useState([emptyEntry()]);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [markingId, setMarkingId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const request = useCallback(async (path, options = {}) => {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.detail || 'Request failed. Please try again.');
    return payload;
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!studentEmail) return;
    setLoading(true);
    setError('');
    try {
      const data = await request(`/attendance/${encodeURIComponent(studentEmail)}/dashboard`);
      setDashboard(data);
      setEntries(data.timetable?.length ? data.timetable.map((item) => ({
        subject: item.subject, weekday: item.weekday, start_time: item.start_time,
        end_time: item.end_time || '', room: item.room || ''
      })) : [emptyEntry()]);
      if (!data.timetable?.length) setEditing(true);
    } catch (err) {
      setError(`${err.message} Make sure you have run database/migrations/002_timetable_attendance.sql in Supabase.`);
    } finally {
      setLoading(false);
    }
  }, [request, studentEmail]);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const summary = dashboard?.summary || { conducted: 0, attended: 0, absent: 0, percentage: 0, threshold: 80, below_threshold: false };
  const todaysClasses = dashboard?.today_classes || [];
  const hasTimetable = (dashboard?.timetable?.length || 0) > 0;
  const pendingCount = todaysClasses.filter((item) => !item.status).length;
  const progress = Math.min(100, Math.max(0, summary.percentage));

  const classesByDay = useMemo(() => DAYS.map((day) => ({
    ...day,
    entries: (dashboard?.timetable || []).filter((entry) => entry.weekday === day.value)
  })), [dashboard]);

  const updateEntry = (index, field, value) => {
    setEntries((current) => current.map((entry, i) => i === index ? { ...entry, [field]: value } : entry));
  };

  const saveTimetable = async (event) => {
    event.preventDefault();
    setError(''); setNotice('');
    const cleaned = entries.map((entry) => ({ ...entry, subject: entry.subject.trim(), room: entry.room.trim() || null, end_time: entry.end_time || null }));
    if (!cleaned.length || cleaned.some((entry) => !entry.subject)) {
      setError('Add a subject name for every timetable row before saving.'); return;
    }
    setSaving(true);
    try {
      await request(`/attendance/${encodeURIComponent(studentEmail)}/timetable`, {
        method: 'PUT', body: JSON.stringify({ entries: cleaned })
      });
      setEditing(false);
      setNotice('Weekly timetable saved. Only the lectures scheduled for each weekday will count.');
      await loadDashboard();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const markClass = async (classId, status) => {
    setError(''); setNotice(''); setMarkingId(classId);
    try {
      await request(`/attendance/${encodeURIComponent(studentEmail)}/classes/${classId}/mark`, {
        method: 'POST', body: JSON.stringify({ status })
      });
      setNotice('Attendance updated successfully.');
      await loadDashboard();
    } catch (err) { setError(err.message); }
    finally { setMarkingId(null); }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Attendance Tracker</h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 uppercase">80% Target</span>
          </div>
          <p className="text-sm text-slate-500 mt-1">Set your weekly timetable once, then mark each lecture present or absent every day.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={loadDashboard} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
          {hasTimetable && !editing && <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"><PencilLine className="w-3.5 h-3.5" /> Edit timetable</button>}
          {onSelectTab && <button type="button" onClick={() => onSelectTab('chat')} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-blue-600"><BookOpen className="w-3.5 h-3.5" /> Ask AI</button>}
        </div>
      </div>

      {error && <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">{error}</div>}
      {notice && <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{notice}</div>}
      {loading ? <div className="flex items-center justify-center gap-2 p-16 text-slate-500"><LoaderCircle className="w-5 h-5 animate-spin" /> Loading attendance...</div> : <>
        {editing && <form onSubmit={saveTimetable} className="p-5 sm:p-6 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"><CalendarDays className="w-5 h-5" /></div>
            <div><h3 className="font-bold text-slate-900">{hasTimetable ? 'Edit your weekly timetable' : 'Set up your weekly timetable'}</h3><p className="text-sm text-slate-500 mt-1">Add one row for each lecture. If Java occurs three times a week, add three Java rows on the correct days.</p></div>
          </div>
          <div className="space-y-3">
            {entries.map((entry, index) => <div key={index} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div className="sm:col-span-2 lg:col-span-2"><label className="block text-xs font-semibold text-slate-600 mb-1">Subject / lecture</label><input required maxLength={100} value={entry.subject} onChange={(e) => updateEntry(index, 'subject', e.target.value)} placeholder="e.g. Java Programming" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" /></div>
              <div><label className="block text-xs font-semibold text-slate-600 mb-1">Day</label><select value={entry.weekday} onChange={(e) => updateEntry(index, 'weekday', Number(e.target.value))} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm">{DAYS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}</select></div>
              <div><label className="block text-xs font-semibold text-slate-600 mb-1">Start time</label><input required type="time" value={entry.start_time} onChange={(e) => updateEntry(index, 'start_time', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-600 mb-1">End time</label><input type="time" value={entry.end_time || ''} onChange={(e) => updateEntry(index, 'end_time', e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm" /></div>
              <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><label className="block text-xs font-semibold text-slate-600 mb-1">Room (optional)</label><input maxLength={50} value={entry.room} onChange={(e) => updateEntry(index, 'room', e.target.value)} placeholder="Room" className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm" /></div><button type="button" aria-label="Remove lecture" onClick={() => setEntries((current) => current.filter((_, i) => i !== index))} disabled={entries.length === 1} className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 disabled:opacity-30"><Trash2 className="w-4 h-4" /></button></div>
            </div>)}
          </div>
          <div className="flex flex-wrap justify-between gap-3"><button type="button" onClick={() => setEntries((current) => [...current, emptyEntry()])} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Plus className="w-4 h-4" /> Add lecture</button><div className="flex gap-2"><button type="button" onClick={() => { setEditing(false); setEntries(dashboard?.timetable?.length ? dashboard.timetable.map((item) => ({ subject: item.subject, weekday: item.weekday, start_time: item.start_time, end_time: item.end_time || '', room: item.room || '' })) : [emptyEntry()]); }} className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700">Cancel</button><button disabled={saving} type="submit" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold"><Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save timetable'}</button></div></div>
          <p className="text-xs text-slate-500">Working days are Monday–Friday. Changing the timetable keeps existing attendance history; removed lectures are deactivated for future weeks.</p>
        </form>}

        {!editing && hasTimetable && <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="p-5 bg-white border border-slate-200 rounded-2xl"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Overall attendance</p><div className="mt-2 flex items-end gap-2"><span className={`text-3xl font-bold ${summary.percentage < 80 && summary.conducted ? 'text-red-600' : 'text-slate-900'}`}>{summary.percentage.toFixed(1)}%</span><span className="text-xs text-slate-500 mb-1">of 80% target</span></div><div className="h-2 bg-slate-100 rounded-full mt-3 overflow-hidden"><div className={`h-full rounded-full ${summary.percentage < 80 && summary.conducted ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${progress}%` }} /></div></div>
            <div className="p-5 bg-white border border-slate-200 rounded-2xl"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Lectures conducted</p><p className="text-3xl font-bold text-slate-900 mt-2">{summary.conducted}</p><p className="text-xs text-slate-500 mt-1">Only marked or auto-finalized classes</p></div>
            <div className="p-5 bg-white border border-slate-200 rounded-2xl"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Attended</p><p className="text-3xl font-bold text-emerald-600 mt-2">{summary.attended}</p><p className="text-xs text-slate-500 mt-1">Present records</p></div>
            <div className="p-5 bg-white border border-slate-200 rounded-2xl"><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Absent</p><p className="text-3xl font-bold text-red-600 mt-2">{summary.absent}</p><p className="text-xs text-slate-500 mt-1">Includes missed daily updates</p></div>
          </div>

          <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
            <div><h3 className="font-bold text-slate-900">Subject-wise attendance</h3><p className="text-sm text-slate-500 mt-1">You need at least 80% in every subject. Lectures marked “Not conducted” are excluded from the calculation.</p></div>
            {(dashboard.subject_summaries || []).length === 0 ? <p className="text-sm text-slate-500">Subject percentages will appear after attendance is recorded.</p> : <div className="space-y-4">{dashboard.subject_summaries.map((item) => <div key={item.subject} className="border border-slate-100 rounded-xl p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-slate-900">{item.subject}</p><p className="text-xs text-slate-500 mt-1">{item.attended} attended / {item.conducted} conducted · {item.absent} absent</p></div><span className={`text-sm font-bold ${item.conducted > 0 && item.percentage < 80 ? 'text-red-600' : 'text-emerald-600'}`}>{item.percentage.toFixed(1)}%</span></div><div className="h-2 bg-slate-100 rounded-full mt-3 overflow-hidden"><div className={`h-full rounded-full ${item.conducted > 0 && item.percentage < 80 ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, Math.max(0, item.percentage))}%` }} /></div>{item.conducted > 0 && item.percentage < 80 && <p className="text-xs text-red-600 mt-2">Below the 80% requirement — attend upcoming {item.subject} lectures.</p>}</div>)}</div>}
          </section>

          {summary.conducted > 0 && summary.percentage < 80 && <div className="flex gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950"><AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" /><div><p className="font-bold">Your attendance is below 80%</p><p className="text-sm mt-1">Attend upcoming lectures regularly. CampusAssist is configured to email a daily reminder on weekdays while your recorded attendance remains below 80%.</p></div></div>}

          <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2"><div><h3 className="font-bold text-slate-900 flex items-center gap-2"><CalendarDays className="w-5 h-5 text-blue-600" /> Today's lectures</h3><p className="text-sm text-slate-500 mt-1">{formatDate(dashboard.date)} · {pendingCount} lecture{pendingCount === 1 ? '' : 's'} waiting for an update</p></div><span className="text-xs text-slate-500">{studentName || dashboard.student_name}</span></div>
            {todaysClasses.length === 0 ? <div className="p-6 rounded-xl bg-slate-50 text-center text-sm text-slate-500">No lectures are scheduled for today. Your weekly timetable is still tracked below.</div> : <div className="space-y-3">{todaysClasses.map((lecture) => <div key={lecture.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-slate-200"><div className="flex gap-3 items-start"><div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0"><BookOpen className="w-5 h-5" /></div><div><p className="font-semibold text-slate-900">{lecture.subject}</p><p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-1"><Clock3 className="w-3.5 h-3.5" /> {lecture.start_time}{lecture.end_time ? `–${lecture.end_time}` : ''}{lecture.room ? ` · ${lecture.room}` : ''}</p></div></div><div className="flex items-center gap-2">{lecture.status ? <span className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold ${lecture.status === 'present' ? 'bg-emerald-50 text-emerald-700' : lecture.status === 'not_conducted' ? 'bg-slate-100 text-slate-700' : 'bg-red-50 text-red-700'}`}>{lecture.status === 'present' ? <CheckCircle2 className="w-4 h-4" /> : lecture.status === 'not_conducted' ? <CalendarDays className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}{lecture.status === 'present' ? 'Present' : lecture.status === 'not_conducted' ? 'Not conducted' : 'Absent'}</span> : <><button disabled={markingId === lecture.id} onClick={() => markClass(lecture.id, 'present')} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"><CheckCircle2 className="w-4 h-4" /> Present</button><button disabled={markingId === lecture.id} onClick={() => markClass(lecture.id, 'absent')} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white border border-red-200 hover:bg-red-50 disabled:opacity-50 text-red-700 text-xs font-semibold"><XCircle className="w-4 h-4" /> Absent</button><button disabled={markingId === lecture.id} onClick={() => markClass(lecture.id, 'not_conducted')} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold"><CalendarDays className="w-4 h-4" /> Not conducted</button></>}</div></div>)}</div>}
            <p className="text-xs text-slate-500 flex items-start gap-2"><Mail className="w-4 h-4 shrink-0" /> Unmarked lectures are automatically recorded as absent at 11:59 PM IST on weekdays. Keep the app's backend scheduler running for this automation.</p>
          </section>

          <section className="p-5 sm:p-6 bg-white border border-slate-200 rounded-2xl shadow-sm"><div className="flex items-center gap-2 mb-4"><GraduationCap className="w-5 h-5 text-blue-600" /><h3 className="font-bold text-slate-900">Weekly timetable</h3></div><div className="grid grid-cols-1 md:grid-cols-2 gap-3">{classesByDay.map((day) => <div key={day.value} className="rounded-xl border border-slate-200 p-4"><p className="text-sm font-bold text-slate-800 mb-2">{day.label}<span className="text-xs font-normal text-slate-400 ml-2">{day.entries.length} lecture{day.entries.length === 1 ? '' : 's'}</span></p>{day.entries.length ? <div className="space-y-2">{day.entries.map((entry) => <div key={entry.id} className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-700">{entry.subject}</span><span className="text-xs text-slate-500 whitespace-nowrap">{entry.start_time}{entry.end_time ? `–${entry.end_time}` : ''}</span></div>)}</div> : <p className="text-xs text-slate-400">No lectures</p>}</div>)}</div></section>
        </>}
      </>}
    </div>
  );
}

export default AttendanceCalculator;
