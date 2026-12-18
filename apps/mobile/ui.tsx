import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import type { Page, Photo, Service } from '@fleetledger/shared';
import { displayStatus } from '@fleetledger/shared';
import { type Api, photoSource, shortDate, webPhoto } from './api';

export const palette = {
  ink: '#161a35', primary: '#3936c8', background: '#f4f5fb', white: '#fff',
  muted: '#555c77', line: '#dce0ee', red: '#a62d34', soft: '#ececfe', night: '#181941',
};
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  body: { paddingHorizontal: 16, paddingTop: 20, gap: 16, maxWidth: 760, width: '100%', alignSelf: 'center', paddingBottom: 26 },
  header: { backgroundColor: palette.white, borderBottomWidth: 1, borderColor: palette.line },
  headerInner: { maxWidth: 760, width: '100%', paddingHorizontal: 16, paddingVertical: 8, alignSelf: 'center',
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brand: { fontSize: 23, fontWeight: '800', color: palette.ink, letterSpacing: -0.9, flexShrink: 1 },
  navShell: { borderTopWidth: 1, borderColor: palette.line, backgroundColor: palette.white },
  nav: { flexDirection: 'row', gap: 2, paddingHorizontal: 8, paddingVertical: 5, width: '100%', maxWidth: 540, alignSelf: 'center' },
  navItem: { flex: 1, minWidth: 0, minHeight: 49, padding: 3, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12 },
  navCurrent: { backgroundColor: palette.soft },
  navText: { fontSize: 12, color: palette.muted, fontWeight: '700', textAlign: 'center' },
  h1: { fontSize: 32, fontWeight: '800', lineHeight: 38, letterSpacing: -1.25, color: palette.ink, flexShrink: 1 },
  h2: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4, color: palette.ink, flexShrink: 1 },
  text: { fontSize: 15, lineHeight: 23, color: palette.ink, flexShrink: 1 },
  muted: { fontSize: 14, lineHeight: 21, color: palette.muted, flexShrink: 1 },
  label: { fontSize: 14, fontWeight: '700', color: palette.ink },
  card: { borderRadius: 18, backgroundColor: palette.white, padding: 16, gap: 12, borderWidth: 1, borderColor: palette.line },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  between: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  stack: { gap: 10 },
  field: { gap: 6 },
  input: { backgroundColor: palette.white, color: palette.ink, borderColor: '#bfc5df', borderWidth: 1, borderRadius: 11, padding: 11, minHeight: 48, fontSize: 16 },
  error: { color: palette.red, backgroundColor: '#fff0f0', borderRadius: 10, padding: 12 },
  info: { color: palette.ink, backgroundColor: palette.soft, borderRadius: 10, padding: 12, lineHeight: 21 },
  button: { maxWidth: '100%', backgroundColor: palette.primary, borderRadius: 11, minHeight: 46, paddingHorizontal: 13, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: palette.white, borderColor: palette.line, borderWidth: 1 },
  buttonText: { color: palette.white, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  secondaryText: { color: palette.ink },
  chip: { alignSelf: 'flex-start', color: '#3432a3', backgroundColor: palette.soft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, fontWeight: '700', fontSize: 12 },
  image: { width: '100%', height: 220, backgroundColor: palette.soft, borderRadius: 11 },
});
export function Btn({ label, onPress, secondary, disabled }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, secondary && s.secondary, (pressed || disabled) && { opacity: disabled ? 0.5 : 0.82 }]}><Text style={[s.buttonText, secondary && s.secondaryText]}>{label}</Text></Pressable>;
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
export function ProtectedPhoto({ photo, token, thumbnail = false }: { photo: Photo; token: string; thumbnail?: boolean }) {
  const [mode, setMode] = useState<0 | 1 | 2>(thumbnail ? 1 : 0);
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
    {mode > 0 && source && <Image source={source} style={[s.image, thumbnail && mode === 1 && { height: 120 }]} resizeMode={thumbnail && mode === 1 ? 'cover' : 'contain'} accessibilityLabel={photo.label} onError={() => setError('Photograph unavailable.')}/>}
    {mode > 0 && !source && !error && <ActivityIndicator accessibilityLabel="Loading photograph" color={palette.primary}/>}
    <ErrorText error={error}/>{mode === 0 ? <Btn label="Load photograph" secondary onPress={() => { setError(''); setMode(1); }}/>
      : <View style={s.row}><Btn label={thumbnail && mode === 2 ? 'Back to thumbnail' : 'Hide photograph'} secondary onPress={() => { setMode(thumbnail && mode === 2 ? 1 : 0); setUri(''); setError(''); }}/>
        {mode === 1 && <Btn label="Full image" secondary onPress={() => { setUri(''); setError(''); setMode(2); }}/>}</View>}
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
