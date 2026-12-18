import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Component, ComponentAction, Photo, PhotoPhase, Service } from '@fleetledger/shared';
import { componentNames, displayStatus } from '@fleetledger/shared';
import { type Api, type Capture, upload } from './api';
import { Btn, Card, ErrorText, Field, Header, palette, s } from './ui';
import { Camera, removeCapture } from './camera';
import { PreviousVisit } from './arrival';

const photoLabels: Record<PhotoPhase, string[]> = {
  BEFORE: ['Front + display', 'Keyboard', 'Vents + ports', 'Serial label', 'Damage detail'],
  AFTER: ['Final condition', 'Powered-on display', 'Cleaned areas'],
};
const actions: ComponentAction[] = ['MISSING', 'FAULTY', 'REPAIRED', 'REPLACED'];
export function Workflow({ service, api, token, complete, close }: {
  service: Service; api: Api; token: string; complete: (row: Service) => void; close: () => void;
}) {
  const [repair, setRepair] = useState({ problem: '', diagnosis: '', actions: '', tests: '' });
  const [observations, observe] = useState('');
  const [checklist, check] = useState<string[]>([]);
  const [components, setComponents] = useState<Component[]>([]);
  const [component, setComponent] = useState('');
  const [showParts, setShowParts] = useState(false);
  const [action, setAction] = useState<ComponentAction>('MISSING');
  const [details, setDetails] = useState('');
  const [after, setAfter] = useState('');
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState<'COMPLETED' | 'NEEDS_FOLLOW_UP'>('COMPLETED');
  const [phase, setPhase] = useState<PhotoPhase>('BEFORE');
  const [label, setLabel] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [camera, setCamera] = useState(false);
  const [capture, setCapture] = useState<Capture>();
  const heldCapture = useRef<string | undefined>(undefined);
  useEffect(() => () => { if (heldCapture.current) removeCapture(heldCapture.current); }, []);
  const [photos, setPhotos] = useState<Photo[]>(service.photos);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [photoError, setPhotoError] = useState('');
  const [review, setReview] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [error, setError] = useState('');
  const repairing = service.type.workflow === 'REPAIR';
  const matchingParts = component
    ? componentNames.filter(name => name.toLowerCase().includes(component.toLowerCase()))
    : componentNames;
  const payload = { after, remarks, status, components, ...(repairing ? { repair } : { cleaning: { observations, completed: checklist } }) };
  function validate() {
    if (!after.trim()) return 'Enter the final condition.';
    if (repairing && Object.values(repair).some(value => !value.trim())) return 'Complete every repair field.';
    if (capture) return 'Upload or remove the photograph waiting in preview.';
    if (photos.length < service.type.minPhotos) return 'Upload the required number of photographs.';
    if (service.type.minPhotos >= 2 && (!photos.some(p => p.phase === 'BEFORE') || !photos.some(p => p.phase === 'AFTER'))) return 'Upload a before and an after photograph.';
    return '';
  }
  async function run(operation: () => Promise<void>, reportError = setError) {
    setBusy(true); reportError('');
    try { await operation(); } catch (err) { reportError((err as Error).message); }
    finally { setBusy(false); setProgress(undefined); }
  }
  function clearCapture() {
    if (heldCapture.current) removeCapture(heldCapture.current);
    heldCapture.current = undefined;
    setCapture(undefined); setPhotoError('');
  }
  function addComponent() {
    if (!component.trim() || (action === 'REPLACED' && !details.trim())) {
      setError('Enter a component name and add details for replacements.'); return;
    }
    if (components.some(row => row.name.toLowerCase() === component.trim().toLowerCase() && row.action === action)) {
      setError('That component and action are already recorded.'); return;
    }
    setComponents([...components, { name: component.trim(), action, details: details.trim() }]);
    setComponent(''); setDetails(''); setError('');
  }
  if (review) return <><Header title="Review service" hint="Check the final details before completing this historical entry."/>
    <Card><Text style={s.h2}>{service.type.name}</Text><Text style={s.text}>{service.before} → {after}</Text>
      <Text style={s.chip}>{displayStatus(status)}</Text>
      {repairing ? Object.entries(repair).map(([key, value]) => <Text style={s.text} key={key}>{key} · {value}</Text>)
        : <><Text style={s.text}>{checklist.length} of {service.type.checklist.length} cleaning tasks completed</Text>
          {checklist.map(item => <Text key={item} style={s.muted}>✓ {item}</Text>)}<Text style={s.text}>{observations}</Text></>}
      {components.map(item => <Text key={item.name + item.action} style={s.text}>{item.name} · {item.action.toLowerCase()} {item.details}</Text>)}
      {photos.map(item => <Text key={item.id} style={s.muted}>{item.phase} · {item.label}</Text>)}
      <Text style={s.text}>{remarks}</Text>
    </Card><ErrorText error={error}/>
    <Btn label={busy ? 'Submitting…' : 'Submit service'} disabled={busy} onPress={() => void run(async () => {
      complete(await api<Service>('/services/' + service.id + '/submit', 'POST', payload));
    })}/>
    <Btn label="Back to form" disabled={busy} onPress={() => setReview(false)} secondary/></>;
  return <>
    <Header title={repairing ? 'Repairing workflow' : 'Cleaning workflow'} hint={'Arrival ' + service.arrivalDate.slice(0, 10)}/>
    <View style={s.row}><Btn label={showHistory ? 'Hide previous visit' : 'See previous visit'} quiet icon="time-outline"
      onPress={() => setShowHistory(value => !value)}/></View>
    {showHistory && <PreviousVisit api={api} token={token} assetId={service.assetId} draft/>}
    <Card><Text style={s.h2}>Condition before service</Text><Text style={s.text}>{service.before}</Text></Card>
    <Card><Text style={s.h2}>{repairing ? 'Repair details' : 'Cleaning checklist'}</Text>
      {repairing ? (Object.entries({ problem: 'Reported problem', diagnosis: 'Engineer diagnosis', actions: 'Repair actions', tests: 'Testing results' }) as [keyof typeof repair, string][])
        .map(([key, title]) => <Field key={key} label={title} value={repair[key]} onChangeText={value => setRepair({ ...repair, [key]: value })} multiline maxLength={5000}/>)
        : <><View style={s.list}>{service.type.checklist.map((item, index) => {
          const checked = checklist.includes(item);
          return <Pressable key={item} accessibilityRole="checkbox" accessibilityLabel={item} accessibilityState={{ checked }}
            style={[styles.check, index > 0 && s.divider]} onPress={() => check(checked ? checklist.filter(value => value !== item) : [...checklist, item])}>
            <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={21} color={checked ? palette.primary : palette.muted}/>
            <Text style={s.text}>{item}</Text>
          </Pressable>;
        })}</View><Field label="Cleaning observations" value={observations} onChangeText={observe} multiline maxLength={5000}/></>}
    </Card>
    <Card><Text style={s.h2}>Components</Text>
      {components.map((item, index) => <View key={item.name + item.action} style={s.between}><Text style={s.text}>{item.name} · {item.action.toLowerCase()} {item.details}</Text>
        <Btn label="Remove entry" secondary onPress={() => setComponents(components.filter((_, i) => i !== index))}/></View>)}
      <Field label="Component or custom name" value={component} onChangeText={setComponent} maxLength={150}/>
      {!!matchingParts.length && <View style={s.row}>{(component || showParts ? matchingParts : matchingParts.slice(0, 5)).map(name =>
        <Btn key={name} label={name} selected={component === name} onPress={() => setComponent(name)}/>)}
        {!component && <Btn label={showParts ? 'Show fewer' : 'More parts'} quiet onPress={() => setShowParts(value => !value)}/>}
      </View>}
      <View style={s.row}>{actions.map(value => <Btn key={value} label={value.toLowerCase()} selected={value === action} onPress={() => setAction(value)}/>)}</View>
      <Field label={action === 'REPLACED' ? 'Replacement details (required)' : 'Component notes'} value={details} onChangeText={setDetails} maxLength={5000}/>
      <Btn label="Add component entry" onPress={addComponent} secondary/>
    </Card>
    <Card><Text style={s.h2}>Service photographs</Text><Text style={s.muted}>{photos.length} uploaded · Required {service.type.minPhotos} · Maximum {service.type.maxPhotos}</Text>
      {service.type.maxPhotos > 0 && <View style={{ flexDirection: 'row', gap: 4 }} accessibilityElementsHidden>
        {Array.from({ length: service.type.maxPhotos }, (_, index) => <View key={index}
          style={{ flex: 1, height: 5, borderRadius: 4, backgroundColor: index < photos.length ? palette.primary : palette.line }}/>)}
      </View>}
      <Text style={s.muted}>Stored in FleetLedger and cleared from your device after upload.</Text>
      {photos.map(photo => <View key={photo.id} style={s.between}><Text style={s.text}>{photo.phase} · {photo.label}</Text>
        <Btn label="Remove photo" quiet icon="trash-outline" disabled={busy} onPress={() => void run(async () => {
          await api('/photos/' + photo.id, 'DELETE'); setPhotos(rows => rows.filter(row => row.id !== photo.id));
        }, setPhotoError)}/></View>)}
      <ErrorText error={photoError}/>
      {capture ? <View style={s.stack}><Image source={{ uri: capture.uri }} style={s.image} resizeMode="contain" accessibilityLabel="Photograph preview"/>
        <Text style={s.text}>{capture.phase} · {capture.label}</Text>
        {progress !== undefined && <Text accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={s.text}>
          {progress < 1 ? 'Uploading ' + Math.round(progress * 100) + '%' : 'Confirming upload…'}</Text>}
        <Btn label={busy ? 'Uploading…' : photoError ? 'Retry upload' : 'Upload photograph'} disabled={busy} onPress={() => void run(async () => {
          setProgress(0);
          const photo = await upload(service.id, token, capture, setProgress);
          const duplicate = photos.some(row => row.id === photo.id);
          clearCapture();
          if (duplicate) throw new Error('This photograph has already been uploaded. Capture a different view.');
          setPhotos(rows => [...rows, photo]); setLabel('');
        }, setPhotoError)}/>
        <View style={s.row}><Btn label="Retake" secondary disabled={busy} onPress={() => { clearCapture(); setCamera(true); }}/>
          <Btn label="Remove preview" secondary disabled={busy} onPress={clearCapture}/></View></View>
        : photos.length < service.type.maxPhotos && <>
          <View style={s.row}><Btn label="Before" selected={phase === 'BEFORE'} onPress={() => { setPhase('BEFORE'); setLabel(''); }}/>
            <Btn label="After" selected={phase === 'AFTER'} onPress={() => { setPhase('AFTER'); setLabel(''); }}/></View>
          <View style={s.row}>{photoLabels[phase].map(value => <Btn key={value} label={value}
            selected={label === value} onPress={() => setLabel(value)}/>)}</View>
          <Field label="Photograph label" placeholder="Front, serial number, keyboard…" value={label} onChangeText={setLabel} maxLength={150}/>
          <Btn label="Open camera" icon="camera-outline" disabled={busy} onPress={() => { setPhotoError(''); setCamera(true); }}/></>}
    </Card>
    <Card><Text style={s.h2}>Final condition</Text><Field label="Condition after service" value={after} onChangeText={setAfter} multiline maxLength={5000}/>
      <Field label="Engineer remarks" value={remarks} onChangeText={setRemarks} multiline maxLength={5000}/>
      <View style={s.row}><Btn label="Completed" selected={status === 'COMPLETED'} onPress={() => setStatus('COMPLETED')}/>
        <Btn label="Needs follow-up" selected={status === 'NEEDS_FOLLOW_UP'} onPress={() => setStatus('NEEDS_FOLLOW_UP')}/></View>
    </Card>
    <ErrorText error={error}/>
    <Btn label="Review submission" disabled={busy} onPress={() => { const invalid = validate(); setError(invalid); if (!invalid) setReview(true); }}/>
    {exiting ? <Card><Text style={s.text}>The server draft and uploaded photos will stay available. This form and any unuploaded preview will be discarded.</Text>
      <Btn label="Leave service" onPress={() => { clearCapture(); close(); }}/><Btn label="Keep editing" onPress={() => setExiting(false)} secondary/></Card>
      : <Btn label="Exit service" disabled={busy} onPress={() => setExiting(true)} quiet/>}
    {camera && <Camera mode="photo" close={() => setCamera(false)} captured={uri => {
      heldCapture.current = uri;
      setCapture({ uri, phase, label: label.trim() || (phase === 'BEFORE' ? 'Before service' : 'After service') }); setCamera(false);
    }}/>}
  </>;
}

const styles = StyleSheet.create({
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, paddingHorizontal: 12, paddingVertical: 8 },
});
