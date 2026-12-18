import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Page, Photo, Service } from '@fleetledger/shared';
import { displayStatus } from '@fleetledger/shared';
import { type Api, photoSource, shortDate, webPhoto } from './api';

export const palette = {
  ink: '#172b32', primary: '#14665d', background: '#f5f7f5', white: '#fff',
  muted: '#516469', line: '#dce5e2', red: '#a62d34', soft: '#e5f2ed', night: '#142f36',
  mint: '#cde4df', warnInk: '#73512b', warnBackground: '#fbefdc', stroke: '#b6c9c3',
};
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  body: { paddingHorizontal: 16, paddingTop: 22, gap: 17, maxWidth: 760, width: '100%', alignSelf: 'center', paddingBottom: 26 },
  header: { backgroundColor: palette.white, borderBottomWidth: 1, borderColor: palette.line },
  headerInner: { maxWidth: 760, width: '100%', paddingHorizontal: 16, paddingVertical: 8, alignSelf: 'center',
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  brand: { fontSize: 23, fontWeight: '800', color: palette.ink, letterSpacing: -0.85, flexShrink: 1 },
  navShell: { borderTopWidth: 1, borderColor: palette.line, backgroundColor: palette.white },
  nav: { flexDirection: 'row', gap: 2, paddingHorizontal: 8, paddingVertical: 6, width: '100%', maxWidth: 540, alignSelf: 'center' },
  navItem: { flex: 1, minWidth: 0, minHeight: 48, padding: 3, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12 },
  navCurrent: { backgroundColor: palette.soft },
  navText: { fontSize: 12, color: palette.muted, fontWeight: '700', textAlign: 'center' },
  h1: { fontSize: 31, fontWeight: '800', lineHeight: 36, letterSpacing: -1.2, color: palette.ink, flexShrink: 1 },
  h2: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4, color: palette.ink, flexShrink: 1 },
  text: { fontSize: 15, lineHeight: 23, color: palette.ink, flexShrink: 1 },
  muted: { fontSize: 14, lineHeight: 21, color: palette.muted, flexShrink: 1 },
  label: { fontSize: 14, fontWeight: '700', color: palette.ink },
  card: { borderRadius: 18, backgroundColor: palette.white, padding: 16, gap: 12, borderWidth: 1, borderColor: palette.line },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  between: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  stack: { gap: 10 },
  field: { gap: 6 },
  input: { backgroundColor: palette.white, color: palette.ink, borderColor: palette.stroke, borderWidth: 1, borderRadius: 11, padding: 11, minHeight: 48, fontSize: 16 },
  error: { color: palette.red, backgroundColor: '#fff0f0', borderRadius: 10, padding: 12 },
  info: { color: palette.ink, backgroundColor: palette.soft, borderRadius: 10, padding: 12, lineHeight: 21 },
  button: { maxWidth: '100%', backgroundColor: palette.primary, borderRadius: 11, minHeight: 46, paddingHorizontal: 13, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: palette.white, borderColor: palette.line, borderWidth: 1 },
  selected: { backgroundColor: palette.soft, borderColor: '#9abbaf' },
  buttonText: { color: palette.white, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  secondaryText: { color: palette.ink },
  chip: { alignSelf: 'flex-start', color: palette.primary, backgroundColor: palette.soft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, fontWeight: '700', fontSize: 12 },
  quiet: { backgroundColor: 'transparent', minHeight: 44, paddingHorizontal: 5, flexDirection: 'row', gap: 5 },
  quietText: { color: palette.primary },
  avatar: { minWidth: 44, minHeight: 44, padding: 7, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.soft },
  list: { borderRadius: 16, backgroundColor: palette.white, borderWidth: 1, borderColor: palette.line },
  listRow: { minWidth: 0, flexDirection: 'row', paddingHorizontal: 13, paddingVertical: 12, alignItems: 'center', gap: 10, minHeight: 60 },
  divider: { borderTopWidth: 1, borderColor: palette.line },
  rowCopy: { minWidth: 0, flex: 1, gap: 4 },
  tileIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.soft },
  draftChip: { color: '#354e61', backgroundColor: '#edf2f6' },
  registeredChip: { color: palette.muted, backgroundColor: '#edf1ef' },
  image: { width: '100%', height: 220, backgroundColor: palette.soft, borderRadius: 11 },
});
export function Btn({ label, onPress, secondary, quiet, disabled, icon, selected }: {
  label: string; onPress: () => void; secondary?: boolean; quiet?: boolean; disabled?: boolean; selected?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const outlined = secondary || selected !== undefined;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled, selected }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.button, outlined && s.secondary, selected && s.selected, quiet && s.quiet, (pressed || disabled) && { opacity: disabled ? 0.5 : 0.8 }]}>
    {icon && <Ionicons name={icon} size={17} color={quiet || selected ? palette.primary : outlined ? palette.ink : palette.white}/>}
    <Text style={[s.buttonText, outlined && s.secondaryText, (quiet || selected) && s.quietText]}>{label}</Text>
  </Pressable>;
}
export function StatusBadge({ value }: { value: string }) {
  return <Text style={[s.chip, value === 'DRAFT' && s.draftChip, value === 'REGISTERED' && s.registeredChip,
    value === 'NEEDS_FOLLOW_UP' && { color: palette.warnInk, backgroundColor: palette.warnBackground }]}>
    {displayStatus(value)}
  </Text>;
}
export function Field({ label, labelAction, style, ...props }: TextInputProps & { label: string; labelAction?: ReactNode }) {
  return <View style={s.field}>
    {labelAction ? <View style={s.between}><Text style={s.label}>{label}</Text>{labelAction}</View> : <Text style={s.label}>{label}</Text>}
    <TextInput accessibilityLabel={label} placeholderTextColor={palette.muted}
      style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }, style]} {...props}/>
  </View>;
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
  if (!data || (page === 1 && data.total <= data.limit)) return null;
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
    <ErrorText error={error}/>
    {mode === 0 ? <Btn label="Load photograph" quiet onPress={() => { setError(''); setMode(1); }}/>
      : <View style={s.row}>
        {mode === 1 && <Btn label="Full image" quiet icon="expand-outline" onPress={() => { setUri(''); setError(''); setMode(2); }}/>}
        {(mode === 2 || !thumbnail || !!error) && <Btn
          label={thumbnail ? mode === 2 ? 'Back to thumbnail' : 'Hide photograph' : 'Hide photograph'}
          quiet onPress={() => { setMode(thumbnail && mode === 2 ? 1 : 0); setUri(''); setError(''); }}/>}
      </View>}

  </View>;
}
export function ServiceCard({ record, token, resume }: { record: Service; token: string; resume?: () => void }) {
  const [expanded, expand] = useState(false);
  const canResume = resume && record.status === 'DRAFT';
  return <View style={s.list}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => expand(value => !value)}
      accessibilityLabel={(expanded ? 'Hide service details for ' : 'View service details for ') + record.type.name}
      style={({ pressed }) => [s.listRow, pressed && { backgroundColor: palette.background }]}>
      <View style={s.tileIcon}><Ionicons name={record.type.workflow === 'REPAIR' ? 'build-outline' : 'sparkles-outline'} size={19} color={palette.primary}/></View>
      <View style={s.rowCopy}>
        <Text style={s.label}>{record.asset?.tag ? record.asset.tag + ' · ' : ''}{record.type.name}</Text>
        <Text style={s.muted}>{shortDate(record.submittedAt ?? record.createdAt)} · {record.project.name}</Text>
      </View>
      <View style={s.row}><StatusBadge value={record.status}/>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={palette.muted}/>
      </View>
    </Pressable>
    {expanded && <View style={[s.divider, { padding: 13, gap: 10 }]}>
      <Text style={s.muted}>{record.engineer.name} · Arrival {shortDate(record.arrivalDate)}</Text>
      <Text style={s.text}>Before · {record.before}</Text>
      <Text style={s.text}>After · {record.after || 'Awaiting submission'}</Text>
      {record.repair && (['problem', 'diagnosis', 'actions', 'tests'] as const).map(key =>
        <Text key={key} style={s.text}>{key[0].toUpperCase() + key.slice(1)} · {record.repair?.[key]}</Text>)}
      {record.cleaning && <>{record.cleaning.checklist.map(item => <Text key={item.label} style={s.text}>{item.completed ? '✓' : '○'} {item.label}</Text>)}
        <Text style={s.text}>{record.cleaning.observations}</Text></>}
      {record.components.map(item => <Text key={item.name + item.action} style={s.text}>{item.name} · {item.action.toLowerCase()} {item.details}</Text>)}
      {!!record.remarks && <Text style={s.text}>{record.remarks}</Text>}
      {record.photos.map(photo => <ProtectedPhoto photo={photo} token={token} key={photo.id}/>)}
    </View>}
    {canResume && <View style={[s.divider, { paddingHorizontal: 12, alignItems: 'flex-start' }]}>
      <Btn label="Resume service" quiet icon="play-outline" onPress={resume}/>
    </View>}
  </View>;
}
