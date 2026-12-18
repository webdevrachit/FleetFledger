import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { randomUUID } from 'expo-crypto';
import type { Asset, Page, Person, Project, Service, ServiceType, Session } from '@fleetledger/shared';
import { displayStatus } from '@fleetledger/shared';
import { type Api, params, request, savedToken, saveToken, shortDate, today } from './api';
import { Camera, purgeCaptures } from './camera';
import { Btn, Card, ErrorText, Field, Header, Loading, Pager, ServiceCard, StatusBadge, palette, s, useData } from './ui';
import { Workflow } from './workflow';
import { Login } from './auth';
import { PreviousVisit } from './arrival';

type Screen = 'home' | 'projects' | 'assets' | 'register' | 'detail' | 'start' | 'workflow' | 'confirmed' | 'history' | 'profile' | 'settings';
const tabs = [
  ['home', 'Home', 'grid-outline'],
  ['projects', 'Projects', 'folder-outline'],
  ['assets', 'Assets', 'laptop-outline'],
  ['history', 'History', 'time-outline'],
] as const;
function Assets({ api, project, open, register }: { api: Api; project?: Project; open: (asset: Asset) => void; register: () => void }) {
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(false);
  const [scan, setScan] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [scanError, setScanError] = useState('');
  const result = useData<Page<Asset>>(api, '/assets' + params({ q: search, projectId: scanned ? undefined : project?.id, sort, status, page, limit: 15 }));
  function apply(value: string, fromScan = false) {
    setInput(value); setSearch(value.trim()); setPage(1); setScanned(fromScan); setScanError('');
    if (fromScan) setStatus('');
  }
  return <><Header title="Laptop assets" hint={scanned ? 'Searching all assigned projects' : project?.name ?? 'All assigned projects'}/>
    <Card>
      <View style={layout.assetSearch}>
        <View style={layout.searchInput}><Field label="Search tag, serial or model" placeholder="e.g. DEV-001" value={input}
          onChangeText={setInput} returnKeyType="search" onSubmitEditing={() => apply(input)}/></View>
        <Btn label="Search" onPress={() => apply(input)}/>
      </View>
      <View style={s.row}>
        {Platform.OS !== 'web' && <Btn label="Scan label" onPress={() => setScan(true)} quiet icon="scan-outline"/>}
        <Btn label="Register asset" onPress={register} quiet icon="add-outline"/>
        <Btn label={filters ? 'Hide filters' : 'Filter and sort'} onPress={() => setFilters(value => !value)} quiet icon="options-outline"/>
      </View>
      {filters && <>
        <Text style={s.label}>Status</Text>
        <View style={s.row}>{['', 'REGISTERED', 'DRAFT', 'COMPLETED', 'NEEDS_FOLLOW_UP'].map(value =>
          <Btn key={value} label={value ? displayStatus(value) : 'All'} selected={status === value} onPress={() => { setStatus(value); setPage(1); }}/>)}</View>
        <Text style={s.label}>Sort assets</Text>
        <View style={s.row}>{[['newest', 'Newest'], ['oldest', 'Oldest'], ['tag', 'Tag']].map(([value, label]) =>
          <Btn key={value} label={label} selected={sort === value} onPress={() => { setSort(value); setPage(1); }}/>)}</View>
      </>}
    </Card>
    <ErrorText error={scanError}/>
    <Loading error={result.error} retry={result.retry} pending={!result.data}/>
    {result.data?.items.length === 0 && <Text style={s.muted}>No laptops match your search.</Text>}
    {!!result.data?.items.length && <View style={s.list}>{result.data.items.map((asset, index) =>
      <Pressable key={asset.id} accessibilityRole="button" accessibilityLabel={`Open laptop, ${asset.tag}, ${asset.brand} ${asset.model}`}
        onPress={() => open(asset)} style={({ pressed }) => [s.listRow, index > 0 && s.divider, pressed && layout.rowPressed]}>
        <View style={s.tileIcon}><Ionicons name="laptop-outline" size={20} color={palette.primary}/></View>
        <View style={s.rowCopy}>
          <Text style={s.label}>{asset.brand} {asset.model}</Text>
          <Text style={s.muted}>{asset.tag} · {asset.project.name}</Text>
          <StatusBadge value={asset.status}/>
        </View>
        <Ionicons name="chevron-forward" size={17} color={palette.muted}/>
      </Pressable>)}</View>}
    <Pager data={result.data} page={page} setPage={setPage}/>
    {scan && <Camera mode="scan" close={() => setScan(false)} scanned={value => {
      setScan(false);
      const suffix = /(?:^|\/)([a-f0-9-]{36})(?:\/?$)/i.exec(value)?.[1];
      const code = suffix ?? value;
      apply(code, true);
      void api<Asset | null>('/assets/lookup' + params({ value: code })).then(result => {
        if (result) open(result);
      }).catch(error => setScanError(error.message));
    }}/>}
  </>;
}
function Register({ api, projects, active, open }: { api: Api; projects: Project[]; active?: Project; open: (asset: Asset) => void }) {
  const [projectId, setProject] = useState(active?.id ?? '');
  const fields = { serial: 'Serial number', tag: 'Asset tag', brand: 'Brand', model: 'Model', processor: 'Processor', ram: 'RAM', storage: 'Storage', condition: 'Current physical condition', remarks: 'Additional remarks' };
  const [data, setData] = useState<Partial<Record<keyof typeof fields, string>>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function register() {
    setError('');
    if (!projectId || Object.keys(fields).some(key => key !== 'remarks' && !data[key as keyof typeof fields]?.trim())) {
      setError('Choose a project and complete all required laptop fields.'); return;
    }
    setBusy(true);
    try {
      for (const identifier of [data.serial!, data.tag!]) {
        const match = await api<Asset | null>('/assets/lookup' + params({ value: identifier.trim() }));
        if (match) { open(match); return; }
      }
      open(await api<Asset>('/assets', 'POST', { ...data, projectId }));
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <><Header title="Register laptop" hint="Existing serial numbers and asset tags open the registered laptop."/>
    <Card><Text style={s.label}>Assigned project</Text><View style={s.row}>{projects.filter(p => p.active).map(p =>
      <Btn key={p.id} label={p.name} selected={projectId === p.id} onPress={() => setProject(p.id)}/>)}</View>
      {(Object.entries(fields) as [keyof typeof fields, string][]).map(([key, label]) =>
        <Field key={key} label={label} value={data[key] ?? ''} onChangeText={value => setData({ ...data, [key]: value })} maxLength={key === 'remarks' ? 5000 : 150} multiline={key === 'remarks'}/>)}
      <ErrorText error={error}/><Btn label={busy ? 'Checking registry…' : 'Register laptop'} onPress={() => void register()} disabled={busy}/>
    </Card></>;
}
function History({ api, token, user, asset, resume }: { api: Api; token: string; user: Person; asset?: Asset; resume: (row: Service) => void }) {
  const [page, setPage] = useState(1);
  const records = useData<Page<Service>>(api, '/services' + params({ page, assetId: asset?.id, mine: asset ? undefined : 'true', limit: 10 }));
  return <>
    {asset && <Text style={s.h2}>Lifecycle timeline</Text>}
    <Loading error={records.error} retry={records.retry} pending={!records.data}/>
    {records.data?.items.length === 0 && <Text style={s.muted}>No service records yet.</Text>}
    {records.data?.items.map(row => <ServiceCard key={row.id} record={row} token={token}
      resume={row.engineer.id === user.id && row.status === 'DRAFT' ? () => resume(row) : undefined}/>)}
    <Pager data={records.data} page={page} setPage={setPage}/>
  </>;
}
function Detail({ api, token, user, asset, start, resume }: { api: Api; token: string; user: Person; asset: Asset; start: () => void; resume: (row: Service) => void }) {
  return <><Header title={asset.brand + ' ' + asset.model} hint={asset.tag + ' · ' + asset.serial}/>
    <Card>
      <View style={s.between}><Text style={s.h2}>Asset details</Text><StatusBadge value={asset.status}/></View>
      <Text style={s.muted}>{asset.project.name} · {asset.project.client.name}</Text>
      <Text style={s.muted}>{asset.processor} · {asset.ram} · {asset.storage}</Text>
      <Text style={s.text}>{asset.condition}</Text>
      <View style={layout.assetFacts}>
        <View style={layout.fact}><Text style={s.muted}>Last arrival</Text><Text style={s.label}>{shortDate(asset.lastArrival)}</Text></View>
        <View style={layout.fact}><Text style={s.muted}>Last service</Text><Text style={s.label}>{shortDate(asset.lastService)}</Text></View>
      </View>
      {!!asset.remarks && <Text style={s.text}>{asset.remarks}</Text>}
      <Btn label="Start service" onPress={start} disabled={!asset.project.active}/>
    </Card>
    <History api={api} token={token} user={user} asset={asset} resume={resume}/>
  </>;
}
function Start({ api, token, asset, begin }: { api: Api; token: string; asset: Asset; begin: (row: Service) => void }) {
  const [typeId, setType] = useState('');
  const [arrivalDate, setArrival] = useState(today);
  const [before, setBefore] = useState(asset.condition);
  const [requestId] = useState(randomUUID);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const types = useData<ServiceType[]>(api, '/service-types');
  async function start() {
    setError('');
    if (!typeId) { setError('Choose a service type.'); return; }
    setBusy(true);
    try { begin(await api<Service>('/services', 'POST', { requestId, assetId: asset.id, typeId, arrivalDate, before })); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <><Header title="Start service" hint={asset.tag + ' · ' + asset.project.name}/>
    <PreviousVisit api={api} token={token} assetId={asset.id} asset={asset}/>
    <Loading error={types.error} retry={types.retry} pending={!types.data}/>
    <Card><Text style={s.h2}>Service type</Text>
      {types.data?.filter(t => (t as ServiceType & { active?: boolean }).active !== false).map(type =>
        <Pressable key={type.id} accessibilityRole="radio" accessibilityLabel={'Select ' + type.name}
          accessibilityState={{ checked: typeId === type.id, disabled: busy }} disabled={busy} onPress={() => setType(type.id)}
          style={[layout.serviceOption, typeId === type.id && layout.selectedOption]}>
          <Ionicons name={type.workflow === 'REPAIR' ? 'build-outline' : 'sparkles-outline'} size={19} color={palette.primary}/>
          <View style={s.rowCopy}><Text style={s.label}>{type.name}</Text>
            <Text style={s.muted}>{type.minPhotos}–{type.maxPhotos} photographs</Text></View>
          <Ionicons name={typeId === type.id ? 'radio-button-on' : 'radio-button-off'} size={19}
            color={typeId === type.id ? palette.primary : palette.muted}/>
        </Pressable>)}
      <Field label="Arrival date (YYYY-MM-DD)" value={arrivalDate} onChangeText={setArrival} maxLength={10}/>
      <Field label="Condition before service" value={before} onChangeText={setBefore} multiline maxLength={5000}/>
      <ErrorText error={error}/><Btn label={busy ? 'Starting…' : 'Open service form'} disabled={busy} onPress={() => void start()}/></Card>
  </>;
}
function Workspace({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [screen, setScreen] = useState<Screen>('home');
  const [project, setProject] = useState<Project>();
  const [asset, setAsset] = useState<Asset>();
  const [work, setWork] = useState<Service>();
  const [error, setError] = useState('');
  const [returnTo, setReturnTo] = useState<Screen>('detail');
  const api: Api = useCallback((path, method, data) => request(path, session.token, method, data), [session.token]);
  const projects = useData<Project[]>(api, '/projects');
  const summary = useData<Page<Service>>(api, screen === 'home' ? '/services?mine=true&limit=3' : '');
  const open = useCallback((row: Asset) => { setAsset(row); setScreen('detail'); setError(''); }, []);
  function resume(row: Service, back: Screen) { setWork(row); setReturnTo(back); setScreen('workflow'); }
  async function refreshAsset() {
    if (!asset) { setScreen('history'); return; }
    try { open(await api<Asset>('/assets/' + asset.id)); }
    catch (err) { setError((err as Error).message); }
  }
  const locked = screen === 'workflow';
  const activeTab = screen === 'detail' || screen === 'start' || screen === 'register' ? 'assets' : screen;
  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}><View style={s.headerInner}><View style={[s.row, { flexShrink: 1 }]}>
      <View style={s.tileIcon}><Ionicons name="layers-outline" size={21} color={palette.primary}/></View>
      <Text style={s.brand}>FleetLedger</Text>
    </View>{!locked && <Pressable accessibilityLabel="Profile" accessibilityRole="button" style={s.avatar} onPress={() => { setError(''); setScreen('profile'); }}>
      <Text style={[s.label, s.quietText]}>{session.user.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</Text>
    </Pressable>}</View></View>
    <ScrollView key={screen} keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
      <ErrorText error={error}/>
      {screen === 'home' && <>
        <Header title="Engineer dashboard" hint={session.user.name}/>
        {projects.data?.length === 0 ? <Card>
          <Text style={s.h2}>Awaiting project assignment</Text>
          <Text style={s.muted}>Ask your FleetLedger administrator to assign you a project.</Text>
          <Btn label="Refresh project access" onPress={projects.retry} secondary/>
        </Card> : <>
          <Pressable accessibilityRole="button" accessibilityLabel="Find a laptop" onPress={() => setScreen('assets')}
            style={({ pressed }) => [layout.searchHero, pressed && { opacity: 0.86 }]}>
            <View style={layout.heroIcon}><Ionicons name="search-outline" size={23} color={palette.mint}/></View>
            <View style={s.rowCopy}><Text style={layout.heroTitle}>Find a laptop</Text>
              <Text style={layout.heroHint}>Search by asset tag, serial or model</Text></View>
            <Ionicons name="arrow-forward" size={21} color={palette.mint}/>
          </Pressable>
          <View style={s.between}>
            <Text style={s.muted}>{project?.name ?? 'All assigned projects'}</Text>
            <Btn label="Choose project" quiet icon="folder-outline" onPress={() => setScreen('projects')}/>
          </View>
        </>}
        <View style={s.between}><Text style={s.h2}>Recent work</Text>
          {!!summary.data?.items.length && <Btn label="View history" quiet onPress={() => setScreen('history')}/>}</View>
        <Loading error={summary.error} retry={summary.retry} pending={!summary.data}/>
        {summary.data?.items.length === 0 && <Text style={s.muted}>No recent services yet.</Text>}
        {summary.data?.items.map(row => <ServiceCard key={row.id} record={row} token={session.token} resume={() => resume(row, 'home')}/>)}
      </>}
      {screen === 'projects' && <><Header title="Assigned projects"/><Loading error={projects.error} retry={projects.retry} pending={!projects.data}/>
        <Btn label="Browse all assigned projects" onPress={() => { setProject(undefined); setScreen('assets'); }}/>
        {projects.data?.length === 0 && <Text style={s.muted}>You have no assigned projects.</Text>}
        {projects.data?.map(row => <Card key={row.id}><Text style={s.h2}>{row.name}</Text><Text style={s.muted}>{row.client.name}{row.active ? '' : ' · Archived'}</Text>
          <Text style={s.text}>{row.description}</Text><Btn label="Open project" secondary onPress={() => { setProject(row); setScreen('assets'); }}/></Card>)}</>}
      {screen === 'assets' && <Assets api={api} project={project} open={open} register={() => setScreen('register')}/>}
      {screen === 'register' && <><Loading error={projects.error} retry={projects.retry} pending={!projects.data}/><Register api={api} projects={projects.data ?? []} active={project} open={open}/></>}
      {screen === 'detail' && asset && <Detail key={asset.id} api={api} token={session.token} user={session.user} asset={asset} start={() => setScreen('start')} resume={row => resume(row, 'detail')}/>}
      {screen === 'start' && asset && <>
        <View style={s.row}><Btn label="Back to laptop" quiet icon="arrow-back" onPress={() => setScreen('detail')}/></View>
        <Start api={api} token={session.token} asset={asset} begin={row => resume(row, 'detail')}/>
      </>}
      {screen === 'workflow' && work && <Workflow key={work.id} api={api} token={session.token} service={work} close={() => setScreen(returnTo)}
        complete={row => { setWork(row); setScreen('confirmed'); }}/>}
      {screen === 'confirmed' && <><Header title="Service submitted" hint="The record and confirmed photographs are available in the laptop timeline."/>
        <Card><Text style={s.h2}>{work?.type.name}</Text><Text style={s.chip}>{displayStatus(work?.status ?? 'COMPLETED')}</Text><Text style={s.muted}>Record {work?.id}</Text></Card>
        <Btn label="View laptop history" onPress={() => {
          if (!work) return;
          void api<Asset>('/assets/' + work.assetId).then(open).catch(err => setError(err.message));
        }}/><Btn label="My work history" secondary onPress={() => setScreen('history')}/></>}
      {screen === 'history' && <><Header title="Work history"/><History api={api} token={session.token} user={session.user} resume={row => resume(row, 'history')}/></>}
      {screen === 'profile' && <><Header title="Profile"/><Card><Text style={s.h2}>{session.user.name}</Text>
        <Text style={s.text}>{session.user.email}</Text><Text style={s.chip}>{session.user.role.replace('_', ' ')}</Text>
        <Btn label="Settings" secondary onPress={() => setScreen('settings')}/></Card></>}
      {screen === 'settings' && <><Header title="Settings"/><Card><Text style={s.h2}>Session</Text>
        <Text style={s.muted}>Development workspace</Text><Btn label="Sign out" onPress={onLogout}/></Card></>}
      {screen === 'detail' && error && <Btn label="Refresh laptop" onPress={() => void refreshAsset()}/>}
    </ScrollView>
    {!locked && <View style={s.navShell}><View style={s.nav}>{tabs.map(([key, label, icon]) =>
      <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: activeTab === key }}
        style={[s.navItem, activeTab === key && s.navCurrent]} onPress={() => { setError(''); setScreen(key); }}>
        <Ionicons name={icon} size={20} color={activeTab === key ? palette.primary : palette.muted}/>
        <Text style={[s.navText, activeTab === key && { color: palette.primary }]}>{label}</Text>
      </Pressable>)}</View></View>}
  </KeyboardAvoidingView>;
}
export default function App() {
  const [session, setSession] = useState<Session>();
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { purgeCaptures(); }, []);
  useEffect(() => {
    let current = true;
    setLoading(true); setRestoreError('');
    savedToken().then(async token => {
      if (!token) return;
      try {
        const user = await request<Person>('/auth/me', token);
        if (current) setSession({ token, user });
      } catch (err) {
        const message = (err as Error).message;
        if (message.includes('expired')) await saveToken();
        else if (current) setRestoreError(message);
      }
    }).catch(() => { if (current) setRestoreError('Could not restore the saved session.'); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [attempt]);
  return <SafeAreaProvider><SafeAreaView style={s.screen}><StatusBar style="dark"/>
    {loading ? <View style={[s.header, { flex: 1, justifyContent: 'center' }]}><Text style={s.brand}>FleetLedger</Text><ActivityIndicator color={palette.primary}/></View>
      : session ? <Workspace session={session} onLogout={() => {
        setSession(undefined);
        void Promise.allSettled([request('/auth/logout', session.token, 'POST'), saveToken()]);
      }}/>
      : restoreError ? <View style={[s.screen, s.body]}><Header title="FleetLedger"/><ErrorText error={restoreError}/>
        <Btn label="Retry connection" onPress={() => setAttempt(value => value + 1)}/>
        <Btn label="Return to login" secondary onPress={() => { void saveToken().catch(() => undefined); setRestoreError(''); }}/></View>
      : <Login onLogin={async value => { await saveToken(value.token); setSession(value); }}/>
    }</SafeAreaView></SafeAreaProvider>;
}

const layout = StyleSheet.create({
  assetSearch: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  searchInput: { flexGrow: 1, flexBasis: 165, minWidth: 0 },
  rowPressed: { backgroundColor: palette.background },
  searchHero: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: palette.night,
    paddingHorizontal: 15, paddingVertical: 19, minHeight: 95, borderRadius: 17 },
  heroIcon: { width: 43, height: 43, borderRadius: 13, backgroundColor: '#ffffff19', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: palette.white, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  heroHint: { color: palette.mint, fontSize: 14, lineHeight: 20 },
  assetFacts: { borderTopWidth: 1, borderColor: palette.line, paddingTop: 11, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { flexGrow: 1, flexBasis: 105, gap: 3 },
  serviceOption: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 53, padding: 10,
    borderWidth: 1, borderColor: palette.line, borderRadius: 11 },
  selectedOption: { backgroundColor: palette.soft, borderColor: palette.primary },
});
