import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Image, X } from 'lucide-react';
import { displayStatus, type Named, type Photo as PhotoData } from '@fleetledger/shared';
import type { Api, Paged } from './api';

export function useLoad<T>(api: Api, path: string, revision = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!path) return;
    let current = true;
    setData(undefined);
    setError('');
    api<T>(path).then(value => { if (current) setData(value); }).catch(value => { if (current) setError(value.message); });
    return () => { current = false; };
  }, [api, path, revision]);
  return { data, error };
}
export function State({ error, loading, empty, children }: { error?: string; loading?: boolean; empty?: boolean; children: ReactNode }) {
  if (error) return <p className="notice error" role="alert">{error}</p>;
  if (loading) return <p className="notice" role="status">Loading…</p>;
  if (empty) return <p className="notice">No matching records.</p>;
  return children;
}
export const Status = ({ value }: { value: string }) => <span className={'status ' + value.toLowerCase()}>{displayStatus(value)}</span>;
export function Pagination<T>({ data, page, setPage }: Paged<T>) {
  if (!data || (page === 1 && data.total <= data.limit)) return null;
  return <div className="pagination"><span>{(page - 1) * data.limit + 1}–{Math.min(page * data.limit, data.total)} of {data.total}</span>
    <button aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={17}/></button>
    <button aria-label="Next page" disabled={page * data.limit >= data.total} onClick={() => setPage(page + 1)}><ChevronRight size={17}/></button></div>;
}
export function Select({ label, items, value, onChange, empty = 'All projects', required = false }: {
  label: string; items: Named[]; value: string; onChange: (value: string) => void; empty?: string; required?: boolean;
}) {
  return <label>{label}<select required={required} value={value} onChange={e => onChange(e.target.value)}>
    <option value="">{empty}</option>{items.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
  </select></label>;
}
export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => { element.close(); };
  }, []);
  function dismiss() {
    dialog.current?.close();
    close();
  }
  return <dialog ref={dialog} className="dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <header><h2 id={titleId}>{title}</h2><button type="button" className="icon" aria-label="Close" onClick={dismiss}><X size={20}/></button></header>
    {children}
  </dialog>;
}
export function Editor({ action, children, label = 'Save changes' }: {
  action: (data: FormData) => Promise<void>; children: ReactNode; label?: string;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await action(new FormData(e.currentTarget)); }
    catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <form className="editor" onSubmit={submit}>{children}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy ? 'Saving…' : label}</button>
  </form>;
}
export function Photo({ photo, token }: { photo: PhotoData; token: string }) {
  const [show, setShow] = useState(false);
  const [uri, setUri] = useState('');
  const [full, setFull] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!show) return;
    const abort = new AbortController();
    let url: string | undefined;
    setError('');
    setUri('');
    fetch('/api/photos/' + photo.id + (full ? '' : '?thumb=1'), {
      signal: abort.signal, headers: { Authorization: 'Bearer ' + token },
    }).then(res => { if (!res.ok) throw new Error('Photo unavailable'); return res.blob(); })
      .then(blob => { if (!abort.signal.aborted) { url = URL.createObjectURL(blob); setUri(url); } })
      .catch(error => { if (!abort.signal.aborted) setError(error.message); });
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [photo.id, token, show, full]);
  return <figure className="photo">
    {uri ? <img src={uri} alt={photo.label}/> : <button type="button" onClick={() => setShow(true)} disabled={show}>
      <Image size={18}/> {error || (show ? 'Loading…' : 'Load photo')}
    </button>}
    <figcaption>{photo.phase === 'BEFORE' ? 'Before' : 'After'} · {photo.label}</figcaption>
    {uri && !full && <button type="button" onClick={() => setFull(true)}>Full size</button>}
    {error && <button type="button" onClick={() => setShow(false)}>Reset photo</button>}
  </figure>;
}
