import { useState } from 'react';
import { ArrowUpRight, ChevronRight, Download, Laptop, Sparkles, Wrench } from 'lucide-react';
import type { Asset, Assignment, Named, Page, Person, Project, Role, Service, ServiceType } from '@fleetledger/shared';
import { displayStatus } from '@fleetledger/shared';
import { date, query, type AuditEntry, type Common, type Dashboard } from './api';
import { Dialog, Editor, Pagination, Select, State, Status, useLoad } from './ui';
import { downloadReport, Review, Timeline } from './detail';

const count = new Intl.NumberFormat();

export function Overview({ common, open, showServices }: {
  common: Common; open: (service: Service) => void; showServices: () => void;
}) {
  const [projectId, setProject] = useState('');
  const { data, error } = useLoad<Dashboard>(common.api, '/dashboard' + query({ projectId }));
  return <>
    <header className="overview-heading">
      <div className="page-title"><h1>Operations overview</h1><p>Track fleet health and service activity across projects.</p></div>
      <Select label="Project" items={common.projects} value={projectId} onChange={setProject}/>
    </header>
    <State error={error} loading={!data}>
      {data && <>
        <section className="fleet-summary" aria-label="Fleet at a glance">
          <div className="fleet-total">
            <div className="fleet-icon"><Laptop size={22} strokeWidth={1.7}/></div>
            <div><p>Laptops in fleet</p><strong>{count.format(data.assets)}</strong></div>
          </div>
          <dl className="fleet-team">
            <div><dt>Active projects</dt><dd>{count.format(data.activeProjects)}</dd></div>
            <div><dt>Registered engineers</dt><dd>{count.format(data.engineers)}</dd></div>
          </dl>
        </section>
        <section className="panel service-summary"><h2>Service status</h2>
          <dl>{([
            ['Pending tasks', data.pending], ['Under repair', data.repairing],
            ['Under cleaning', data.cleaning], ['Completed tasks', data.completed],
          ] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{count.format(value)}</dd></div>)}</dl>
        </section>

        <div className="dashboard-grid">
          <section className="panel recent">
            <div className="section-title"><h2>Recent activity</h2><button className="text-action" onClick={showServices}>All services <ArrowUpRight size={15}/></button></div>
            {!data.recent.length && <p className="muted">No service records yet.</p>}
            {data.recent.map(row => {
              const Icon = row.type.workflow === 'REPAIR' ? Wrench : Sparkles;
              return <button className="activity activity-entry" key={row.id} onClick={() => open(row)}>
                <span className="activity-symbol" aria-hidden="true"><Icon size={17} strokeWidth={1.8}/></span>
                <span className="activity-copy"><strong>{row.asset?.tag ? row.asset.tag + ' · ' : ''}{row.type.name}</strong>
                  <small>{row.project.name} · {row.engineer.name}</small></span>
                <span className="activity-meta"><Status value={row.status}/><small>{date(row.createdAt)}</small></span>
                <ChevronRight className="activity-arrow" size={17} aria-hidden="true"/>
              </button>;
            })}
          </section>
          <section className="panel team-activity">
            <h2>Project progress</h2>
            {!data.progress.length && <p className="muted">No project activity yet.</p>}
            {data.progress.map(row => {
              const total = row.counts.reduce((sum, value) => sum + value.count, 0);
              const completed = row.counts.find(value => value.status === 'COMPLETED')?.count ?? 0;
              return <div className="progress" key={row.id}>
                <div><strong>{row.name}</strong><span>{completed}/{total} completed</span></div>
                <progress aria-label={row.name + ' completion'} value={completed} max={total}/>
              </div>;
            })}
            <h2 className="team-heading">Engineer activity</h2>
            {!data.engineersActivity.length && <p className="muted">No engineer activity yet.</p>}
            {data.engineersActivity.map(row => <div className="progress" key={row.id}><strong>{row.name}</strong>
              <p>{row.counts.map(value => value.count + ' ' + displayStatus(value.status).toLowerCase()).join(' · ')}</p>
            </div>)}
          </section>
        </div>
      </>}
    </State>
  </>;
}
const assetFields = ['tag', 'serial', 'brand', 'model', 'processor', 'ram', 'storage', 'condition', 'remarks'] as const;
export function Assets({ common }: { common: Common }) {
  const [search, setSearch] = useState('');
  const [projectId, setProject] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [revision, bump] = useState(0);
  const [selected, select] = useState<Asset>();
  const [form, setForm] = useState(false);
  const [targetProject, setTarget] = useState('');
  const { data, error } = useLoad<Page<Asset>>(common.api, '/assets' + query({ q: search, projectId, page, status, sort }), revision);
  const { data: assignments } = useLoad<Assignment[]>(common.api, form && targetProject ? '/projects/' + targetProject + '/assignments' : '');
  return <>
    <div className="filter"><label>Search assets<input type="search" placeholder="Tag, serial, brand or model" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/></label>
      <Select label="Project" items={common.projects} value={projectId} onChange={value => { setProject(value); setPage(1); }}/>
      <label>Status<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>
        {['REGISTERED','DRAFT','COMPLETED','NEEDS_FOLLOW_UP'].map(v => <option key={v} value={v}>{displayStatus(v)}</option>)}</select></label>
      <label>Sort<select value={sort} onChange={e => { setSort(e.target.value); setPage(1); }}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="tag">Asset tag</option></select></label>
      <button className="primary" onClick={() => { select(undefined); setTarget(projectId); setForm(true); }}>Register asset</button>
    </div>
    <section className="panel table-panel"><State error={error} loading={!data} empty={!data?.items.length}>
      <table className="responsive-table"><thead><tr><th>Asset tag</th><th>Laptop</th><th>Project</th><th>Status</th><th>Last service</th></tr></thead>
        <tbody>{data?.items.map(asset => <tr key={asset.id}><td data-label="Asset tag"><span><button className="link" onClick={() => select(asset)}>{asset.tag}</button><small>{asset.serial}</small></span></td>
          <td data-label="Laptop">{asset.brand} {asset.model}</td><td data-label="Project">{asset.project.name}</td><td data-label="Status"><Status value={asset.status}/></td><td data-label="Last service">{date(asset.lastService)}</td></tr>)}</tbody></table>
    </State><Pagination data={data} page={page} setPage={setPage}/></section>
    {selected && !form && <Dialog title={selected.brand + ' ' + selected.model} close={() => select(undefined)}>
      <button onClick={() => { setTarget(selected.project.id); setForm(true); }}>Edit asset or assignment</button><Timeline common={common} asset={selected}/>
    </Dialog>}
    {form && <Dialog title={selected ? 'Edit asset' : 'Register asset'} close={() => setForm(false)}>
      <Editor action={async data => {
        const saved = await common.api<Asset>(selected ? '/assets/' + selected.id : '/assets', selected ? 'PATCH' : 'POST', {
          ...Object.fromEntries([...data].filter(([field]) => field !== 'engineerId')), projectId: targetProject,
          ...(selected ? { engineerId: data.get('engineerId') || null } : {}),
        });
        select(saved); setForm(false); bump(revision + 1);
      }}>
        <Select label="Project" items={common.projects.filter(p => p.active)} value={targetProject} onChange={setTarget} empty="Choose project" required/>
        {assetFields.filter(key => !selected || key !== 'condition').map(key => <label key={key}>{key.toUpperCase()}
          <input name={key} defaultValue={selected?.[key]} required={key !== 'remarks'}/></label>)}
        {selected && <label>Assigned engineer<select key={targetProject} name="engineerId" defaultValue={targetProject === selected.project.id ? selected.engineer?.id : ''}>
          <option value="">Unassigned</option>{assignments?.filter(row => row.user.role === 'ENGINEER' && row.user.active).map(({ user }) => <option key={user.id} value={user.id}>{user.name}</option>)}
        </select></label>}
      </Editor>
    </Dialog>}
  </>;
}
export function Services({ common, gallery }: { common: Common; gallery: boolean }) {
  const [projectId, setProject] = useState('');
  const [typeId, setType] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, select] = useState<Service>();
  const [reportError, setReportError] = useState('');
  const { data, error } = useLoad<Page<Service>>(common.api, '/services' + query({ page, projectId, typeId, status, q: search }));
  return <>
    <div className="filter"><label>Search by asset<input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/></label>
      <Select label="Project" items={common.projects} value={projectId} onChange={v => { setProject(v); setPage(1); }}/>
      <Select label="Service type" items={common.types} value={typeId} onChange={v => { setType(v); setPage(1); }} empty="All types"/>
      <label>Status<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>
        {['DRAFT','COMPLETED','NEEDS_FOLLOW_UP'].map(v => <option key={v} value={v}>{displayStatus(v)}</option>)}</select></label>
      <button onClick={() => { setReportError(''); downloadReport(common.token, { projectId, typeId, status }).catch(e => setReportError(e.message)); }}><Download size={16}/> Export CSV</button></div>
    {reportError && <p role="alert" className="error">{reportError}</p>}
    <section className="panel"><State error={error} loading={!data} empty={!data?.items.length}>
      {data?.items.filter(row => !gallery || row.photos.length).map(row => gallery
        ? <details className="gallery-row" key={row.id}><summary>{row.asset?.tag} · {row.type.name} · {row.photos.length} photographs</summary><Review common={common} record={row} onSave={select}/></details>
        : <button className="activity" key={row.id} onClick={() => select(row)}>
          <span><strong>{row.asset?.tag} · {row.type.name}</strong><small>{row.engineer.name} · {row.project.name}</small></span>
          <span>{date(row.createdAt)} <Status value={row.status}/></span></button>)}
      {gallery && data && data.items.every(row => !row.photos.length) && <p className="notice">No photographs on this page.</p>}
    </State><Pagination data={data} page={page} setPage={setPage}/></section>
    {selected && <Dialog title={selected.type.name + ' · ' + (selected.asset?.tag ?? 'Asset')} close={() => select(undefined)}>
      <Review common={common} record={selected} onSave={select}/>
    </Dialog>}
  </>;
}
export function Management({ common, area, role }: { common: Common; area: 'projects' | 'people' | 'clients' | 'types'; role: Role }) {
  const [edit, setEdit] = useState<Named | 'new'>();
  const [clientId, setClient] = useState('');
  const [projectId, setProject] = useState('');
  const [personId, setPerson] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [revision, bump] = useState(0);
  const [assigning, setAssigning] = useState(false);
  const { data: clients, error: clientError } = useLoad<Named[]>(common.api, '/clients', revision);
  const { data: people, error: peopleError } = useLoad<Page<Person>>(common.api, '/users' + query({ q: search, page }), revision);
  const { data: assignments, error: assignmentError } = useLoad<Assignment[]>(common.api, assigning && projectId ? '/projects/' + projectId + '/assignments' : '', revision);
  const rows = area === 'clients' ? clients : area === 'people' ? people?.items : area === 'projects' ? common.projects : common.types;
  const edited = edit && edit !== 'new' ? edit : undefined;
  const project = (area === 'projects' ? edited : undefined) as Project | undefined;
  const person = (area === 'people' ? edited : undefined) as Person | undefined;
  const type = (area === 'types' ? edited : undefined) as ServiceType | undefined;
  const editable = role === 'SUPER_ADMIN' || area === 'projects';
  const noun = { projects: 'project', people: 'user', clients: 'client', types: 'service type' }[area];
  const assignedPerson = assignments?.find(row => row.user.id === personId);
  const refresh = () => { common.refresh(); bump(revision + 1); };
  return <>
    <div className="filter">{area === 'people' && <label>Search users<input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/></label>}
      {(editable || area === 'people') && <button className="primary" onClick={() => { setEdit('new'); setProject(''); setClient(''); }}>Create {noun}</button>}
      {area === 'projects' && <button onClick={() => { setProject(''); setPerson(''); setAssigning(true); }}>Manage assignments</button>}
    </div>
    <section className="panel"><State error={area === 'clients' ? clientError : area === 'people' ? peopleError : ''} loading={!rows} empty={!rows?.length}>
      {rows?.map(row => <div className="activity" key={row.id}><span><strong>{row.name}</strong>
        <small>{'email' in row ? String(row.email) + ' · ' + String('role' in row ? row.role : '') : 'description' in row ? String(row.description) : ''}</small></span>
        <span>{'active' in row && !row.active && 'Inactive'} {editable && (!('role' in row) || row.role !== 'SUPER_ADMIN') && <button onClick={() => { setEdit(row); setClient((row as Project).client?.id ?? ''); }}>Edit</button>}</span>
      </div>)}
    </State>{area === 'people' && <Pagination data={people} page={page} setPage={setPage}/>}</section>
    {edit && <Dialog title={(edited ? 'Edit ' : 'Create ') + noun} close={() => setEdit(undefined)}>
      <Editor action={async data => {
        const values = Object.fromEntries(data);
        let path = '/' + area;
        let body: Record<string, unknown> = values;
        if (area === 'people') {
          path = '/users';
          body = edited ? { name: values.name, active: data.has('active'), ...(values.password ? { password: values.password } : {}) }
            : { ...values, ...(projectId ? { projectId } : {}) };
        }
        if (area === 'types') {
          path = '/service-types';
          body = { ...values, minPhotos: Number(values.minPhotos), maxPhotos: Number(values.maxPhotos), active: data.has('active'),
            workflow: type?.workflow ?? values.workflow, checklist: String(values.checklist).split('\n').map(v => v.trim()).filter(Boolean) };
        }
        if (area === 'projects') body = { ...values, active: data.has('active'), ...(edited ? {} : { clientId }) };
        await common.api(path + (edited ? '/' + edited.id : ''), edited ? area === 'types' ? 'PUT' : 'PATCH' : 'POST', body);
        setEdit(undefined); refresh();
      }}>
        <label>Name<input name="name" required maxLength={150} defaultValue={edited?.name}/></label>
        {area === 'projects' && <>{!project && <Select label="Client" items={clients ?? []} value={clientId} onChange={setClient} empty="Choose client" required/>}
          <label>Description<textarea name="description" defaultValue={project?.description}/></label>
          <label className="check"><input type="checkbox" name="active" defaultChecked={project?.active ?? true}/> Active</label></>}
        {area === 'people' && <>{!person && <><label>Email<input type="email" name="email" required/></label>
          <label>Role<select name="role"><option value="ENGINEER">Engineer</option>{role === 'SUPER_ADMIN' && <option value="ADMIN">Administrator</option>}</select></label>
          <Select label="Initial project" items={common.projects.filter(p => p.active)} value={projectId} onChange={setProject} empty="Choose project" required={role !== 'SUPER_ADMIN'}/></>}
          <label>{person ? 'Reset password (optional)' : 'Initial password'}<input name="password" type="password" minLength={12} autoComplete="new-password" required={!person}/></label>
          {person && <label className="check"><input type="checkbox" name="active" defaultChecked={person.active}/> Active account</label>}</>}
        {area === 'types' && <>{!type && <label>Workflow<select name="workflow"><option value="REPAIR">Repair</option><option value="CLEAN">Cleaning</option></select></label>}
          <label>Minimum photos<input type="number" name="minPhotos" min="0" max="12" defaultValue={type?.minPhotos ?? 6} required/></label>
          <label>Maximum photos<input type="number" name="maxPhotos" min="0" max="12" defaultValue={type?.maxPhotos ?? 7} required/></label>
          <label>Cleaning checklist (one task per line)<textarea name="checklist" defaultValue={type?.checklist.join('\n')}/></label>
          <label className="check"><input type="checkbox" name="active" defaultChecked={(type as ServiceType & { active?: boolean })?.active ?? true}/> Active</label></>}
      </Editor></Dialog>}
    {assigning && <Dialog title="Project assignments" close={() => setAssigning(false)}>
      <Editor action={async data => {
        if (!projectId || !personId) throw new Error('Choose a project and user.');
        await common.api('/projects/' + projectId + '/assignments/' + personId, 'PUT', { assigned: data.has('assigned'), canRegister: data.has('canRegister') });
        refresh();
      }}>
        <Select label="Project" items={common.projects} value={projectId} onChange={v => { setProject(v); setPerson(''); }} empty="Choose project" required/>
        <label>Find user<input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/></label>
        <Select label="User" items={Array.from(new Map([...(assignments?.map(a => a.user) ?? []), ...(people?.items ?? [])].filter(p => p.role !== 'SUPER_ADMIN').map(p => [p.id, p])).values())} value={personId} onChange={setPerson} empty="Choose user" required/>
        {assignmentError && <p role="alert">{assignmentError}</p>}
        <div key={projectId + personId + String(!!assignedPerson) + revision}>
          <label className="check"><input type="checkbox" name="assigned" defaultChecked={!!assignedPerson}/> Assigned to project</label>
          <label className="check"><input type="checkbox" name="canRegister" defaultChecked={assignedPerson?.canRegister}/> Can register assets</label>
        </div>
        {assignments?.map(row => <small key={row.user.id}>{row.user.name} · {row.user.role}{row.canRegister && ' · can register assets'}</small>)}
      </Editor></Dialog>}
  </>;
}
export function Audit({ common }: { common: Common }) {
  const [page, setPage] = useState(1);
  const [projectId, setProject] = useState('');
  const [search, setSearch] = useState('');
  const { data, error } = useLoad<Page<AuditEntry>>(common.api, '/audit' + query({ page, projectId, q: search }));
  return <><div className="filter"><Select label="Project" items={common.projects} value={projectId} onChange={v => { setProject(v); setPage(1); }}/>
    <label>Filter event<input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/></label></div>
    <section className="panel table-panel"><State error={error} loading={!data} empty={!data?.items.length}>
      <table className="responsive-table"><thead><tr><th>Event</th><th>User</th><th>Date and time</th><th>Record</th></tr></thead>
        <tbody>{data?.items.map(row => <tr key={row.id}><td data-label="Event">{row.action}</td><td data-label="User">{row.user?.name ?? 'System'}</td><td data-label="Date and time">{new Date(row.createdAt).toLocaleString()}</td><td data-label="Record">{row.target}</td></tr>)}</tbody></table>
    </State><Pagination data={data} page={page} setPage={setPage}/></section></>;
}
