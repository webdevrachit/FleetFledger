import { useRef, useState } from 'react';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Capture } from './api';
import { Btn, ErrorText, palette, s } from './ui';

export function purgeCaptures() {
  if (Platform.OS === 'web') return;
  try {
    const directory = new Directory(Paths.cache, 'fleetledger-captures');
    if (directory.exists) directory.delete();
  } catch { /* The operating system may have already removed temporary files. */ }
}
export function removeCapture(uri: string) {
  if (Platform.OS === 'web') {
    if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
    return;
  }
  try { const file = new File(uri); if (file.exists) file.delete(); }
  catch { /* Temporary storage is reclaimed on the next launch. */ }
}

export function Camera({ mode, close, captured, scanned }: {
  mode: 'scan' | 'photo'; close: () => void;
  captured?: (uri: Capture['uri']) => void; scanned?: (value: string) => void;
}) {
  const [permission, ask] = useCameraPermissions();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const camera = useRef<CameraView>(null);
  const consumed = useRef(false);
  const mounted = useRef(true);
  function dismiss() { mounted.current = false; close(); }
  async function takePicture() {
    for (let attempt = 0; mounted.current && attempt < 5; attempt++) {
      try {
        return await camera.current?.takePictureAsync({ quality: 0.8 });
      } catch (error) {
        const waitingForFrame = Platform.OS === 'web' && error instanceof Error &&
          error.message.includes('does not have enough camera data');
        if (!waitingForFrame) throw error;
        if (attempt === 4) throw new Error('The camera is still starting. Wait for the live picture and try again.');
        await new Promise(resolve => setTimeout(resolve, 120));
      }
    }
  }
  async function shoot() {
    if (!camera.current || busy || !ready) return;
    setBusy(true); setError('');
    let raw: string | undefined;
    let compressed: string | undefined;
    try {
      const image = await takePicture();
      raw = image?.uri;
      if (!image || !raw) throw new Error('No photo was captured.');
      const context = ImageManipulator.manipulate(raw);
      if (Math.max(image.width, image.height) > 1600) {
        context.resize(image.width >= image.height ? { width: 1600 } : { height: 1600 });
      }
      const rendered = await context.renderAsync();
      compressed = (await rendered.saveAsync({ compress: 0.76, format: SaveFormat.JPEG })).uri;
      if (Platform.OS !== 'web') {
        const directory = new Directory(Paths.cache, 'fleetledger-captures');
        directory.create({ intermediates: true, idempotent: true });
        const file = new File(compressed);
        file.move(new File(directory, file.name));
        compressed = file.uri;
      }
      if (mounted.current && captured) { captured(compressed); compressed = undefined; }
    } catch (error) { if (mounted.current) setError((error as Error).message || 'Capture failed. Try again.'); }
    finally {
      if (raw && raw !== compressed) removeCapture(raw);
      if (compressed) removeCapture(compressed);
      if (mounted.current) setBusy(false);
    }
  }
  function barcode(event: BarcodeScanningResult) {
    if (consumed.current || !event.data.trim()) return;
    consumed.current = true;
    scanned?.(event.data.trim());
  }
  return <Modal visible animationType="none" onRequestClose={dismiss}>
    <SafeAreaView style={styles.frame}><View style={s.between}><Text style={[s.brand, { color: palette.white }]}>{mode === 'scan' ? 'Scan asset label' : 'Capture photograph'}</Text>
      <Btn label="Close" secondary onPress={dismiss}/></View>
      <ErrorText error={error}/>
      {permission?.granted ? <>
        <View style={styles.camera}>
          <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)}
            onMountError={event => setError(event.message)}
            onBarcodeScanned={mode === 'scan' ? barcode : undefined}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'ean8', 'upc_a', 'upc_e'] }}/>
        </View>
        {mode === 'photo' ? <Btn label={busy ? 'Processing…' : 'Take photograph'} disabled={!ready || busy} onPress={() => void shoot()}/>
          : <Text style={[s.brand, { color: palette.white }]}>Center the asset label in the camera.</Text>}
      </> : <View style={s.card}><Text style={s.text}>Camera access is required for capture and scanning.</Text>
        <Btn label={permission?.canAskAgain === false && Platform.OS !== 'web' ? 'Open device settings' : 'Allow camera access'}
          onPress={() => {
            const operation = permission?.canAskAgain === false && Platform.OS !== 'web' ? Linking.openSettings() : ask();
            void operation.catch(() => setError('Enable camera permission in your device or browser settings.'));
          }}/></View>}
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  frame: { flex: 1, gap: 15, padding: 16, backgroundColor: palette.night },
  camera: { flex: 1, minHeight: 120, borderRadius: 12, overflow: 'hidden' },
});
