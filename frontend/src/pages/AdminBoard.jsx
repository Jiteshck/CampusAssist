import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, CheckCircle2, FileText, KeyRound, LoaderCircle, LogIn, LogOut, RefreshCw, ShieldCheck, UploadCloud, XCircle } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

async function readResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || `Request failed (${response.status})`);
  return data;
}

export function AdminBoard() {
  const [adminKey, setAdminKey] = useState(() => sessionStorage.getItem('campusassist_admin_key') || '');
  const [keyInput, setKeyInput] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [documents, setDocuments] = useState([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('general');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [lastResult, setLastResult] = useState(null);

  const headers = useCallback(() => ({ 'X-Admin-Key': adminKey }), [adminKey]);

  const loadDocuments = useCallback(async (key = adminKey) => {
    if (!key) return;
    setLoadingDocs(true);
    setError('');
    try {
      const response = await fetch(`${API_BASE}/admin/documents`, { headers: { 'X-Admin-Key': key } });
      const data = await readResponse(response);
      setDocuments(data.documents || []);
      setAuthorized(true);
      sessionStorage.setItem('campusassist_admin_key', key);
      setAdminKey(key);
    } catch (err) {
      setAuthorized(false);
      setError(err.message || 'Unable to connect to the admin API.');
    } finally {
      setLoadingDocs(false);
    }
  }, [adminKey]);

  useEffect(() => {
    if (adminKey) loadDocuments(adminKey);
  }, []); // Validate a key remembered for this browser tab once on mount.

  const handleLogin = async (event) => {
    event.preventDefault();
    const key = keyInput.trim();
    if (!key) return;
    setAdminKey(key);
    await loadDocuments(key);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('campusassist_admin_key');
    setAdminKey('');
    setKeyInput('');
    setAuthorized(false);
    setDocuments([]);
    setError('');
    setNotice('');
    setLastResult(null);
  };

  const handleUpload = async (event) => {
    event.preventDefault();
    if (!file) {
      setError('Choose a PDF document first.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    setLastResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('title', title.trim());
      form.append('category', category.trim() || 'general');
      const response = await fetch(`${API_BASE}/admin/documents/upload`, {
        method: 'POST', headers: headers(), body: form,
      });
      const data = await readResponse(response);
      setLastResult(data);
      setNotice(`“${data.title}” was processed and indexed successfully.`);
      setFile(null);
      setTitle('');
      event.target.reset();
      await loadDocuments(adminKey);
    } catch (err) {
      setError(err.message || 'The document could not be processed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-600 p-2.5 text-white"><BookOpen size={22} /></div>
            <div><h1 className="text-lg font-bold">CampusAssist Admin</h1><p className="text-xs text-slate-500">Knowledge base management</p></div>
          </div>
          <div className="flex items-center gap-2">
            <a href="/" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"><ArrowLeft size={16} /> Student app</a>
            {authorized && <button onClick={handleLogout} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600"><LogOut size={16} /> Sign out</button>}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-8">
        {!authorized ? (
          <section className="mx-auto mt-12 max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><ShieldCheck size={25} /></div>
            <h2 className="text-xl font-bold">Administrator sign in</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">Enter the admin key configured by the project owner. This is separate from student login.</p>
            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              <label className="block text-sm font-medium text-slate-700">Admin key
                <div className="relative mt-1.5"><KeyRound size={17} className="absolute left-3 top-3 text-slate-400" /><input type="password" autoComplete="current-password" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" placeholder="Enter admin key" required /></div>
              </label>
              <button disabled={loadingDocs} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"><LogIn size={17} /> {loadingDocs ? 'Checking key…' : 'Sign in'}</button>
            </form>
            {error && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          </section>
        ) : (
          <>
            <section className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl bg-slate-900 p-5 text-white md:col-span-2"><p className="text-sm text-slate-300">Knowledge base</p><h2 className="mt-1 text-2xl font-bold">Manage university documents</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Upload an official PDF. CampusAssist extracts text, runs OCR when needed, creates chunks, generates embeddings, and indexes them in Supabase for the AI assistant.</p></div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Indexed documents</p><p className="mt-1 text-3xl font-bold">{documents.length}</p><p className="mt-1 text-xs text-slate-500">Unique document IDs currently in the vector database</p></div>
            </section>

            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><XCircle size={18} className="mt-0.5 shrink-0" />{error}</div>}
            {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 size={18} className="mt-0.5 shrink-0" />{notice}</div>}

            <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <form onSubmit={handleUpload} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-5 flex items-center gap-3"><div className="rounded-lg bg-blue-50 p-2 text-blue-700"><UploadCloud size={21} /></div><div><h3 className="font-bold">Upload a new document</h3><p className="text-xs text-slate-500">PDF only · maximum 25 MB</p></div></div>
                <label className="mb-4 block text-sm font-medium text-slate-700">Document title <span className="font-normal text-slate-400">(optional)</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="e.g. Examination Rules 2026" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" /></label>
                <label className="mb-4 block text-sm font-medium text-slate-700">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-500"><option value="general">General</option><option value="academics">Academics</option><option value="examinations">Examinations</option><option value="admissions">Admissions</option><option value="attendance">Attendance</option><option value="student_services">Student services</option><option value="fees">Fees and finance</option><option value="policies">Policies and regulations</option></select></label>
                <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-blue-400 hover:bg-blue-50/40"><FileText size={28} className="mb-2 text-slate-400" /><span className="text-sm font-semibold text-slate-700">{file ? file.name : 'Choose a PDF file'}</span><span className="mt-1 text-xs text-slate-500">Click here to browse your computer</span><input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
                {busy && <div className="mt-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-800"><div className="flex items-center gap-2 font-semibold"><LoaderCircle size={17} className="animate-spin" /> Processing document…</div><p className="mt-1 text-xs leading-5">Text extraction/OCR, chunking, embeddings, and database indexing may take a few minutes for large PDFs. Keep this page open.</p></div>}
                <button type="submit" disabled={busy || !file} className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle size={18} className="animate-spin" /> : <UploadCloud size={18} />}{busy ? 'Running RAG pipeline…' : 'Upload and index document'}</button>
                <p className="mt-3 text-xs leading-5 text-slate-500">Only upload documents you are authorized to publish. Uploaded PDFs are processed by the backend and indexed for student questions.</p>
              </form>

              <div className="space-y-5">
                {lastResult && <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm"><h3 className="font-bold text-emerald-800">Pipeline result</h3><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Pages', lastResult.page_count], ['Chunks created', lastResult.chunk_count], ['Chunks indexed', lastResult.indexed_chunks], ['PDF type', lastResult.classification]].map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-words text-lg font-bold">{value}</p></div>)}</div>{lastResult.warnings?.length > 0 && <div className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><strong>Extraction warnings:</strong><ul className="mt-1 list-disc pl-5">{lastResult.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}</section>}
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-200 p-5"><div><h3 className="font-bold">Indexed documents</h3><p className="mt-1 text-xs text-slate-500">Documents currently available to semantic search</p></div><button onClick={() => loadDocuments()} disabled={loadingDocs} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={15} className={loadingDocs ? 'animate-spin' : ''} /> Refresh</button></div>
                  {loadingDocs ? <div className="p-8 text-center text-sm text-slate-500">Loading indexed documents…</div> : documents.length === 0 ? <div className="p-8 text-center"><FileText size={30} className="mx-auto text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-600">No indexed documents found</p><p className="mt-1 text-xs text-slate-500">Upload a PDF to start building the knowledge base.</p></div> : <div className="divide-y divide-slate-100">{documents.map((doc) => <div key={doc.document_id} className="flex items-start gap-3 p-4"><div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600"><FileText size={18} /></div><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold text-slate-800">{doc.title}</p><p className="mt-1 break-all text-xs text-slate-500">{doc.file_name} · {doc.category}</p><p className="mt-1 text-xs text-slate-500">{doc.pages} pages · {doc.chunks} chunks · ID: {doc.document_id}</p></div></div>)}</div>}
                </section>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
