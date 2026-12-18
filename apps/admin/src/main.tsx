import React, { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Archive, Building2, ClipboardList, FolderKanban, Images, LayoutDashboard, ListChecks, LogOut, ScanLine, Settings2, Users, Laptop } from 'lucide-react';
import type { Project, Service, ServiceType, Session } from '@fleetledger/shared';
import { request, type Api } from './api';
import { Dialog, Editor, useLoad } from './ui';
import { Review } from './detail';
import { Assets, Audit, Management, Overview, Services } from './views';
import './styles.css';

const nav = [
  ['overview', 'Overview', LayoutDashboard, 'Monitor your laptop fleet and servicing activity.'],
  ['assets', 'Laptop assets', Laptop, 'Register devices, manage assignments, and inspect asset history.'],
  ['projects', 'Projects', FolderKanban, 'Organize projects and manage team access.'],
  ['people', 'Users', Users, 'Manage engineer and administrator accounts.'],
  ['clients', 'Clients', Building2, 'Manage the client organizations behind your projects.'],
  ['services', 'Service records', ClipboardList, 'Review repairs, cleaning, and follow-up work.'],
  ['gallery', 'Photo gallery', Images, 'Browse photographs attached to service records.'],
  ['types', 'Service types', Settings2, 'Configure workflows, checklists, and photo requirements.'],
  ['audit', 'Audit log', ListChecks, 'Review recorded changes across your workspace.'],
] as const;
type Section = typeof nav[number][0];
function Brand() {
  return <div className="brand"><span><Archive size={21}/></span><div>FleetLedger<small>ASSET OPERATIONS</small></div></div>;
}
function Login({ onLogin }: { onLogin: (session: Session) => void }) {
  return <main className="login"><section className="login-feature"><Brand/>
    <div className="login-illustration" aria-hidden="true"><Laptop size={124} strokeWidth={0.9}/><ScanLine size={53} strokeWidth={1.2}/></div>
    <div><p className="eyebrow">LAPTOP LIFECYCLE MANAGEMENT</p><h1>Every device.<br/>Its complete history.</h1>
      <p>Track your fleet from registration through every repair, inspection, and cleaning.</p></div></section>
    <section className="login-form"><div><h2>Sign in</h2><p className="muted">Access your FleetLedger workspace.</p>
      <Editor label="Sign in" action={async data => {
        const session = await request<Session>('/auth/login', undefined, 'POST', Object.fromEntries(data));
        if (session.user.role === 'ENGINEER') {
          await request('/auth/logout', session.token, 'POST');
          throw new Error('Use the engineer workspace for this account.');
        }
        onLogin(session);
      }}>
        <label>Email address<input name="email" type="email" autoComplete="username" required/></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required/></label>
      </Editor><a href="/engineer/">Open engineer workspace</a></div></section></main>;
}
function Workspace({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [area, setArea] = useState<Section>('overview');
  const [selected, select] = useState<Service>();
  const [revision, setRevision] = useState(0);
  const [menu, setMenu] = useState(false);
  const api: Api = useCallback((path, method, body) => request(path, session.token, method, body), [session.token]);
  const { data: projects, error: projectError } = useLoad<Project[]>(api, '/projects', revision);
  const { data: types } = useLoad<ServiceType[]>(api, '/service-types', revision);
  const common = { api, token: session.token, projects: projects ?? [], types: types ?? [], refresh: () => setRevision(v => v + 1) };
  const section = nav.find(row => row[0] === area)!;
  const superUser = session.user.role === 'SUPER_ADMIN';
  return <div className="layout">
    <aside className={menu ? 'sidebar expanded' : 'sidebar'}><Brand/>
      <button className="menu-button" onClick={() => setMenu(!menu)} aria-expanded={menu}>Workspace menu</button>
      <nav aria-label="Workspace">{nav.filter(row => superUser || row[0] !== 'types').map(([key, label, Icon]) =>
        <button key={key} className={area === key ? 'current' : ''} aria-current={area === key ? 'page' : undefined}
          onClick={() => { setArea(key); setMenu(false); }}><Icon size={18}/>{label}</button>)}</nav>
      <div className="account"><span className="avatar">{session.user.name.split(' ').slice(0, 2).map(v => v[0]).join('')}</span>
        <span><strong>{session.user.name}</strong><small>{superUser ? 'Super administrator' : 'Administrator'}</small></span>
        <button className="icon" aria-label="Sign out" onClick={onLogout}><LogOut size={19}/></button></div>
    </aside>
    <main><div className="topbar"><span>Workspace / {section[1]}</span><span className="environment"><span/> Development workspace</span></div>
      <div className="content"><header className="page-title"><h1>{area === 'overview' ? 'Operations overview' : section[1]}</h1><p>{section[3]}</p></header>
        {projectError && <p className="error" role="alert">{projectError} <button onClick={common.refresh}>Retry</button></p>}
        {area === 'overview' && <Overview common={common} open={select}/>}
        {area === 'assets' && <Assets common={common}/>}
        {(area === 'services' || area === 'gallery') && <Services key={area} common={common} gallery={area === 'gallery'}/>}
        {area === 'audit' && <Audit common={common}/>}
        {(area === 'people' || area === 'clients' || area === 'projects' || area === 'types') &&
          <Management key={area} area={area} common={common} role={session.user.role}/>}
      </div>
    </main>
    {selected && <Dialog title={selected.type.name} close={() => select(undefined)}><Review common={common} record={selected} onSave={select}/></Dialog>}
  </div>;
}
function App() {
  const [session, setSession] = useState<Session>();
  return session ? <Workspace session={session} onLogout={() => {
    void request('/auth/logout', session.token, 'POST').catch(() => undefined);
    setSession(undefined);
  }}/> : <Login onLogin={setSession}/>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
