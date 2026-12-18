import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import type { Component, ComponentAction, Photo, PhotoPhase, Service } from '@fleetledger/shared';
import { componentNames, displayStatus } from '@fleetledger/shared';
import { type Api, type Capture, upload } from './api';
import { Btn, Card, ErrorText, Field, Header, s } from './ui';
import { Camera, removeCapture } from './camera';

const actions: ComponentAction[] = ['MISSING', 'FAULTY', 'REPAIRED', 'REPLACED'];
export function Workflow({ service, api, token, complete, close }: {
  service: Service; api: Api; token: string; complete: (row: Service) => void; close: () => void;
}) {
  const [repair, setRepair] = useState({ problem: '', diagnosis: '', actions: '', tests: '' });
  const [observations, observe] = useState('');
  const [checklist, check] = useState<string[]>([]);
  const [components, setComponents] = useState<Component[]>([]);
  const [component, setComponent] = useState('');
  const [action, setAction] = useState<ComponentAction>('MISSING');
  const [details, setDetails] = useState('');
  const [after, setAfter] = useState('');
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState<'COMPLETED' | 'NEEDS_FOLLOW_UP'>('COMPLETED');
  const [phase, setPhase] = useState<PhotoPhase>('BEFORE');
  const [label, setLabel] = useState('');
  const [camera, setCamera] = useState(false);
  const [capture, setCapture] = useState<Capture>();
  const [photos, setPhotos] = useState<Photo[]>(service.photos);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [review, setReview] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [error, setError] = useState('');
  const repairing = service.type.workflow === 'REPAIR';
  const payload = { after, remarks, status, components, ...(repairing ? { repair } : { cleaning: { observations, completed: checklist } }) };
  function validate() {
    if (!after.trim()) return 'Enter the final condition.';
    if (repairing && Object.values(repair).some(value => !value.trim())) return 'Complete every repair field.';
    if (capture) return 'Upload or remove the photograph waiting in preview.';
    if (photos.length < service.type.minPhotos) return 'Upload the required number of photographs.';
    if (service.type.minPhotos >= 2 && (!photos.some(p => p.phase === 'BEFORE') || !photos.some(p => p.phase === 'AFTER'))) return 'Upload a before and an after photograph.';
    return '';
  }
  async function run(operation: () => Promise<void>) {
    setBusy(true); setError('');
    try { await operation(); } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); setProgress(undefined); }
  }
  function clearCapture() {
    if (capture) removeCapture(capture.uri);
    setCapture(undefined);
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
    <Card><Text style={s.h2}>Condition before service</Text><Text style={s.text}>{service.before}</Text></Card>
    <Card><Text style={s.h2}>{repairing ? 'Repair details' : 'Cleaning checklist'}</Text>
      {repairing ? (Object.entries({ problem: 'Reported problem', diagnosis: 'Engineer diagnosis', actions: 'Repair actions', tests: 'Testing results' }) as [keyof typeof repair, string][])
        .map(([key, title]) => <Field key={key} label={title} value={repair[key]} onChangeText={value => setRepair({ ...repair, [key]: value })} multiline maxLength={5000}/>)
        : <>{service.type.checklist.map(item => <Btn key={item} label={(checklist.includes(item) ? '✓ ' : '○ ') + item} secondary={!checklist.includes(item)}
          onPress={() => check(checklist.includes(item) ? checklist.filter(value => value !== item) : [...checklist, item])}/>)}
          <Field label="Cleaning observations" value={observations} onChangeText={observe} multiline maxLength={5000}/></>}
    </Card>
    <Card><Text style={s.h2}>Components</Text>
      {components.map((item, index) => <View key={item.name + item.action} style={s.between}><Text style={s.text}>{item.name} · {item.action.toLowerCase()} {item.details}</Text>
        <Btn label="Remove entry" secondary onPress={() => setComponents(components.filter((_, i) => i !== index))}/></View>)}
      <Field label="Component or custom name" value={component} onChangeText={setComponent} maxLength={150}/>
      <View style={s.row}>{componentNames.filter(name => !component || name.toLowerCase().includes(component.toLowerCase())).map(name =>
        <Btn key={name} label={name} secondary={component !== name} onPress={() => setComponent(name)}/>)}</View>
      <View style={s.row}>{actions.map(value => <Btn key={value} label={value.toLowerCase()} secondary={value !== action} onPress={() => setAction(value)}/>)}</View>
      <Field label={action === 'REPLACED' ? 'Replacement details (required)' : 'Component notes'} value={details} onChangeText={setDetails} maxLength={5000}/>
      <Btn label="Add component entry" onPress={addComponent} secondary/>
    </Card>
    <Card><Text style={s.h2}>Service photographs</Text><Text style={s.muted}>{photos.length} uploaded · Required {service.type.minPhotos} · Maximum {service.type.maxPhotos}</Text>
      {photos.map(photo => <View key={photo.id} style={s.between}><Text style={s.text}>{photo.phase} · {photo.label}</Text>
        <Btn label="Remove photo" secondary disabled={busy} onPress={() => void run(async () => {
          await api('/photos/' + photo.id, 'DELETE'); setPhotos(rows => rows.filter(row => row.id !== photo.id));
        })}/></View>)}
      {capture ? <View style={s.stack}><Image source={{ uri: capture.uri }} style={s.image} resizeMode="contain" accessibilityLabel="Photograph preview"/>
        <Text style={s.text}>{capture.phase} · {capture.label}</Text>
        {progress !== undefined && <Text accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={s.text}>
          {progress < 1 ? 'Uploading ' + Math.round(progress * 100) + '%' : 'Confirming upload…'}</Text>}
        <Btn label={busy ? 'Uploading…' : error ? 'Retry upload' : 'Upload photograph'} disabled={busy} onPress={() => void run(async () => {
          setProgress(0);
          const photo = await upload(service.id, token, capture, setProgress);
          setPhotos(rows => rows.some(row => row.id === photo.id) ? rows : [...rows, photo]); clearCapture();
        })}/>
        <View style={s.row}><Btn label="Retake" secondary disabled={busy} onPress={() => { clearCapture(); setCamera(true); }}/>
          <Btn label="Remove preview" secondary disabled={busy} onPress={clearCapture}/></View></View>
        : photos.length < service.type.maxPhotos && <>
          <View style={s.row}><Btn label="Before" secondary={phase !== 'BEFORE'} onPress={() => setPhase('BEFORE')}/>
            <Btn label="After" secondary={phase !== 'AFTER'} onPress={() => setPhase('AFTER')}/></View>
          <Field label="Photograph label" placeholder="Front, serial number, keyboard…" value={label} onChangeText={setLabel} maxLength={150}/>
          <Btn label="Open camera" disabled={busy} onPress={() => { setError(''); setCamera(true); }}/></>}
    </Card>
    <Card><Text style={s.h2}>Final condition</Text><Field label="Condition after service" value={after} onChangeText={setAfter} multiline maxLength={5000}/>
      <Field label="Engineer remarks" value={remarks} onChangeText={setRemarks} multiline maxLength={5000}/>
      <View style={s.row}><Btn label="Completed" secondary={status !== 'COMPLETED'} onPress={() => setStatus('COMPLETED')}/>
        <Btn label="Needs follow-up" secondary={status !== 'NEEDS_FOLLOW_UP'} onPress={() => setStatus('NEEDS_FOLLOW_UP')}/></View>
    </Card>
    <ErrorText error={error}/>
    <Btn label="Review submission" disabled={busy} onPress={() => { const invalid = validate(); setError(invalid); if (!invalid) setReview(true); }}/>
    {exiting ? <Card><Text style={s.text}>The server draft and uploaded photos will stay available. This form and any unuploaded preview will be discarded.</Text>
      <Btn label="Leave service" onPress={() => { clearCapture(); close(); }}/><Btn label="Keep editing" onPress={() => setExiting(false)} secondary/></Card>
      : <Btn label="Exit service" disabled={busy} onPress={() => setExiting(true)} secondary/>}
    {camera && <Camera mode="photo" close={() => setCamera(false)} captured={uri => {
      setCapture({ uri, phase, label: label.trim() || (phase === 'BEFORE' ? 'Before service' : 'After service') }); setCamera(false);
    }}/>}
  </>;
}
