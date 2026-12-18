import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Asset, Page, Service } from '@fleetledger/shared';
import { params, shortDate, type Api } from './api';
import { Btn, Card, Loading, palette, ProtectedPhoto, s, useData } from './ui';

export function PreviousVisit({ api, token, assetId, asset, draft = false }: {
  api: Api; token: string; assetId: string; asset?: Asset; draft?: boolean;
}) {
  const records = useData<Page<Service>>(api, '/services' + params({ assetId, submitted: 'true', limit: 1 }));
  const [showAll, setShowAll] = useState(false);
  const previous = records.data?.items[0];
  const photos = previous ? [...previous.photos].sort((a, b) => Number(b.phase === 'AFTER') - Number(a.phase === 'AFTER')) : [];
  return <Card>
    <Text accessibilityRole="header" style={s.h2}>Previous visit</Text>
    <Loading error={records.error} retry={records.retry} pending={!records.data}/>
    {(asset || previous) && <View style={styles.facts}>
      <View style={styles.fact}><Text style={s.muted}>Last arrival</Text>
        <Text style={s.label}>{shortDate(draft ? previous?.arrivalDate : asset?.lastArrival ?? previous?.arrivalDate)}</Text></View>
      <View style={styles.fact}><Text style={s.muted}>Last service</Text><Text style={s.label}>{shortDate(previous?.submittedAt)}</Text></View>
    </View>}
    {records.data && !previous && <Text style={s.muted}>No previous service is available for this laptop.</Text>}
    {previous && <>
      <Text style={s.muted}>{previous.type.name} · {previous.engineer.name} · {previous.project.name}</Text>
      <Text style={s.label}>Condition after previous service</Text>
      <Text style={s.text}>{previous.after || previous.before}</Text>
      <View style={styles.facts}>{(['MISSING', 'FAULTY'] as const).map(action => {
        const components = previous.components.filter(component => component.action === action);
        return <View key={action} style={styles.componentList}>
          <Text style={s.label}>{action === 'MISSING' ? 'Missing parts' : 'Faulty parts'}</Text>
          {components.length ? components.map(item => <Text key={item.name} style={s.text}>{item.name}{item.details ? ' · ' + item.details : ''}</Text>)
            : <Text style={s.muted}>None recorded</Text>}
        </View>;
      })}</View>
      {!!photos.length && <>
        <Text style={s.label}>Previous condition photos</Text>
        <View style={styles.photos}>{(showAll ? photos : photos.slice(0, 2)).map(photo =>
          <View key={photo.id} style={styles.photo}><ProtectedPhoto photo={photo} token={token} thumbnail/></View>)}</View>
        {photos.length > 2 && <Btn label={showAll ? 'Show fewer photos' : `Show all ${photos.length} photos`} quiet onPress={() => setShowAll(value => !value)}/>}
      </>}
    </>}
  </Card>;
}
const styles = StyleSheet.create({
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fact: { flexGrow: 1, flexBasis: 112, backgroundColor: palette.soft, padding: 10, borderRadius: 10, gap: 4 },
  componentList: { gap: 5, flexGrow: 1, flexBasis: 115, borderTopWidth: 1, borderColor: palette.line, paddingTop: 9 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { flexGrow: 1, flexBasis: 124, minWidth: 0, padding: 8, backgroundColor: palette.background, borderRadius: 10 },
});
