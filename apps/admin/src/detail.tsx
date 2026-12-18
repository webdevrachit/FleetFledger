import { useState } from 'react';
import { type Asset, type Page, type Service } from '@fleetledger/shared';
import { date, query, type Common } from './api';
import { Editor, Pagination, Photo, State, Status, useLoad } from './ui';

export function ServiceDetail({ record, token }: { record: Service; token: string }) {
  return <div className="service-detail">
    <p><strong>Arrival</strong> {date(record.arrivalDate.slice(0, 10))} · <strong>Project</strong> {record.project.name} · <strong>Engineer</strong> {record.engineer.name}</p>
    <div className="condition"><div><small>Before service</small><p>{record.before}</p></div><div><small>After service</small><p>{record.after || 'Awaiting submission'}</p></div></div>
    {record.repair && <dl>{Object.entries(record.repair).filter(([key]) => key !== 'serviceId').map(([key, value]) =>
      <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}
    {record.cleaning && <><ul>{record.cleaning.checklist.map(item => <li key={item.label}>{item.completed ? '✓' : '○'} {item.label}</li>)}</ul><p>{record.cleaning.observations}</p></>}
    {record.components.length > 0 && <ul>{record.components.map(component =>
      <li key={component.name + component.action}>{component.name} · {component.action.toLowerCase()}{component.details && ' · ' + component.details}</li>)}</ul>}
    {record.remarks && <p><strong>Engineer remarks</strong> {record.remarks}</p>}
    {!!record.photos.length && <div className="gallery">{record.photos.map(photo => <Photo photo={photo} token={token} key={photo.id}/>)}</div>}
  </div>;
}
export async function downloadReport(token: string, params: Record<string, string>) {
  const res = await fetch('/api/reports/services.csv' + query(params), { headers: { Authorization: 'Bearer ' + token } });
  if (!res.ok) throw new Error('Report download failed.');
  const uri = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = uri; link.download = 'fleetledger-services.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(uri), 2000);
}
export function Timeline({ common, asset }: { common: Common; asset: Asset }) {
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const { data, error: loadError } = useLoad<Page<Service>>(common.api, '/services' + query({ assetId: asset.id, page }));
  return <>
    <dl className="asset-meta">
      {Object.entries({ tag: asset.tag, serial: asset.serial, processor: asset.processor, RAM: asset.ram, storage: asset.storage,
        project: asset.project.name, client: asset.project.client.name, condition: asset.condition,
        registered: date(asset.createdAt), lastArrival: date(asset.lastArrival?.slice(0, 10)), lastService: date(asset.lastService),
        engineer: asset.engineer?.name || 'Unassigned', remarks: asset.remarks || '—', 'Asset ID': asset.id,
      }).map(([key, value]) => <div key={key}><dt>{key.replace(/([a-z])([A-Z])/g, '$1 $2')}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="section-title"><h3>Lifecycle timeline</h3><button onClick={() => downloadReport(common.token, { assetId: asset.id }).catch(e => setError(e.message))}>Export CSV</button></div>
    {error && <p role="alert" className="error">{error}</p>}
    <State error={loadError} loading={!data} empty={!data?.items.length}>
      <div className="timeline">{data?.items.map(row => <details key={row.id}>
        <summary>{row.type.name} · {date(row.submittedAt || row.createdAt)} <Status value={row.status}/></summary>
        <ServiceDetail record={row} token={common.token}/>
      </details>)}</div>
    </State>
    <Pagination data={data} page={page} setPage={setPage}/>
  </>;
}
export function Review({ common, record, onSave }: { common: Common; record: Service & { review?: string }; onSave: (record: Service) => void }) {
  return <><ServiceDetail record={record} token={common.token}/>
    {record.status !== 'DRAFT' && <Editor label="Save review" action={async data => {
      onSave(await common.api<Service>('/services/' + record.id + '/review', 'PUT', { review: data.get('review') }));
    }}><label>Administrator review<textarea name="review" required defaultValue={record.review}/></label></Editor>}
  </>;
}
