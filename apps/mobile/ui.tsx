import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import type { Page, Photo, Service } from '@fleetledger/shared';
import { displayStatus } from '@fleetledger/shared';
import { type Api, photoSource, shortDate, webPhoto } from './api';

export const palette = { ink: '#192b23', green: '#cce88b', background: '#f2f5ed', white: '#fff', muted: '#54665b', line: '#d8e1d5', red: '#a52f22' };
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  body: { padding: 18, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center', paddingBottom: 36 },
  header: { backgroundColor: palette.ink, padding: 17, paddingTop: Platform.OS === 'web' ? 17 : 54, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  brand: { fontSize: 22, fontWeight: '800', color: palette.white, letterSpacing: -0.8 },
  nav: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, padding: 10, borderTopWidth: 1, borderColor: palette.line, backgroundColor: palette.white, justifyContent: 'center' },
  h1: { fontSize: 29, fontWeight: '800', letterSpacing: -1, color: palette.ink },
  h2: { fontSize: 19, fontWeight: '700', color: palette.ink },
  text: { fontSize: 15, lineHeight: 22, color: palette.ink },
  muted: { fontSize: 14, lineHeight: 20, color: palette.muted },
  label: { fontSize: 14, fontWeight: '700', color: palette.ink },
  card: { borderRadius: 15, backgroundColor: palette.white, padding: 15, gap: 9, borderWidth: 1, borderColor: palette.line },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  between: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  stack: { gap: 10 },
  field: { gap: 5 },
  input: { backgroundColor: palette.white, color: palette.ink, borderColor: '#b9c8bb', borderWidth: 1, borderRadius: 9, padding: 11, minHeight: 45, fontSize: 16 },
  error: { color: palette.red, backgroundColor: '#fceee9', borderRadius: 8, padding: 10 },
  button: { backgroundColor: palette.green, borderRadius: 9, minHeight: 43, paddingHorizontal: 13, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: palette.white, borderColor: palette.line, borderWidth: 1 },
  buttonText: { color: palette.ink, fontWeight: '700', fontSize: 14 },
  chip: { alignSelf: 'flex-start', color: '#34542d', backgroundColor: '#e8f0dc', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, fontWeight: '700', fontSize: 12 },
  image: { width: '100%', minHeight: 200, height: 230, backgroundColor: '#e4e9e1', borderRadius: 9 },
});
export function Btn({ label, onPress, secondary, disabled }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={[s.button, secondary && s.secondary, disabled && { opacity: 0.5 }]}><Text style={s.buttonText}>{label}</Text></Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <View style={s.field}><Text style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={palette.muted} style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }]} {...props}/></View>;
}
export function ErrorText({ error }: { error?: string }) { return error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null; }
export function Card({ children }: { children: ReactNode }) { return <View style={s.card}>{children}</View>; }
export function Header({ title, hint }: { title: string; hint?: string }) {
  return <View style={s.stack}><Text accessibilityRole="header" style={s.h1}>{title}</Text>{hint && <Text style={s.muted}>{hint}</Text>}</View>;
}
export function useData<T>(api: Api, path: string, revision = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!path) return;
    let current = true;
    setData(undefined); setError('');
    api<T>(path).then(result => { if (current) setData(result); }).catch(err => { if (current) setError(err.message); });
    return () => { current = false; };
  }, [api, path, revision, retry]);
  return { data, error, retry: () => setRetry(n => n + 1) };
}
export function Loading({ error, retry, pending }: { error: string; retry: () => void; pending: boolean }) {
  return error ? <><ErrorText error={error}/><Btn label="Retry" onPress={retry} secondary/></> : pending ? <ActivityIndicator accessibilityLabel="Loading" color={palette.ink}/> : null;
}
export function Pager<T>({ data, page, setPage }: { data?: Page<T>; page: number; setPage: (p: number) => void }) {
  if (!data?.total) return null;
  return <View style={s.between}><Btn secondary label="Previous" disabled={page <= 1} onPress={() => setPage(page - 1)}/>
    <Text style={s.muted}>{data.total} records · Page {page}</Text>
    <Btn secondary label="Next" disabled={page * data.limit >= data.total} onPress={() => setPage(page + 1)}/></View>;
}
function ProtectedPhoto({ photo, token }: { photo: Photo; token: string }) {
  const [mode, setMode] = useState<0 | 1 | 2>(0);
  const [uri, setUri] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!mode || Platform.OS !== 'web') return;
    const controller = new AbortController();
    let temp: string | undefined;
    webPhoto(photo.id, token, mode === 2, controller.signal).then(url => {
      if (controller.signal.aborted) URL.revokeObjectURL(url);
      else { temp = url; setUri(url); }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => { controller.abort(); if (temp) URL.revokeObjectURL(temp); };
  }, [photo.id, token, mode]);
  const source = Platform.OS === 'web' ? uri ? { uri } : undefined : photoSource(photo.id, token, mode === 2);
  return <View style={s.stack}><Text style={s.label}>{photo.phase === 'BEFORE' ? 'Before' : 'After'} · {photo.label}</Text>
    {mode > 0 && source && <Image source={source} style={s.image} resizeMode="contain" accessibilityLabel={photo.label} onError={() => setError('Photograph unavailable.')}/>}
    <ErrorText error={error}/>{mode === 0 ? <Btn label="Load photograph" secondary onPress={() => { setError(''); setMode(1); }}/>
      : <View style={s.row}><Btn label="Hide photograph" secondary onPress={() => { setMode(0); setUri(''); }}/>
        {mode === 1 && <Btn label="Full image" secondary onPress={() => { setUri(''); setMode(2); }}/>}</View>}
  </View>;
}
export function ServiceCard({ record, token, resume }: { record: Service; token: string; resume?: () => void }) {
  const [expanded, expand] = useState(false);
  return <Card><View style={s.between}><Text style={s.h2}>{record.type.name}</Text><Text style={s.chip}>{displayStatus(record.status)}</Text></View>
    <Text style={s.muted}>{shortDate(record.submittedAt ?? record.createdAt)} · {record.engineer.name} · {record.project.name}</Text>
    <Text style={s.text}>{record.before} → {record.after || 'Awaiting submission'}</Text>
    {resume && record.status === 'DRAFT' && <Btn label="Resume service" onPress={resume}/>}
    <Btn label={expanded ? 'Hide service details' : 'View service details'} secondary onPress={() => expand(!expanded)}/>
    {expanded && <View style={s.stack}><Text style={s.text}>Arrival {shortDate(record.arrivalDate)}</Text>
      {record.repair && <>{(['problem', 'diagnosis', 'actions', 'tests'] as const).map(key => <Text key={key} style={s.text}>{key[0].toUpperCase() + key.slice(1)} · {record.repair?.[key]}</Text>)}</>}
      {record.cleaning && <>{record.cleaning.checklist.map(item => <Text key={item.label} style={s.text}>{item.completed ? '✓' : '○'} {item.label}</Text>)}<Text style={s.text}>{record.cleaning.observations}</Text></>}
      {record.components.map(item => <Text key={item.name + item.action} style={s.text}>{item.name} · {item.action.toLowerCase()} {item.details}</Text>)}
      {!!record.remarks && <Text style={s.text}>{record.remarks}</Text>}
      {record.photos.map(photo => <ProtectedPhoto photo={photo} token={token} key={photo.id}/>)}
    </View>}
  </Card>;
}
