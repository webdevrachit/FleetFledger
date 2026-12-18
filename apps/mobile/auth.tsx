import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Session } from '@fleetledger/shared';
import { request } from './api';
import { Btn, Card, ErrorText, Header, palette, s, Field } from './ui';

export function Login({ onLogin }: { onLogin: (session: Session) => Promise<void> }) {
  const [signup, setSignup] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    void request<{ signupEnabled: boolean }>('/auth/options').then(result => {
      if (mounted) setEnabled(result.signupEnabled);
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, []);

  function changeMode(next: boolean) {
    setSignup(next);
    setPassword('');
    setConfirm('');
    setVisible(false);
    setError('');
    setInfo('');
  }
  async function submit() {
    if (busy) return;
    setError('');
    if (!email.trim() || !password || (signup && !name.trim())) { setError('Complete all fields to continue.'); return; }
    if (signup && password.length < 12) { setError('Use a password with at least 12 characters.'); return; }
    if (signup && password !== confirm) { setError('The passwords must match.'); return; }
    setBusy(true);
    try {
      if (signup) {
        await request('/auth/signup', undefined, 'POST', { name: name.trim(), email: email.trim(), password });
        changeMode(false);
        setInfo('You can sign in if this is your new account. Ask your FleetLedger administrator to assign your projects.');
      } else {
        await onLogin(await request<Session>('/auth/login', undefined, 'POST', { email: email.trim(), password }));
      }
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.body, styles.content]}>
      <View style={styles.identity}>
        <View style={styles.mark}><Ionicons name="layers-outline" size={23} color="#fff"/></View>
        <Text style={s.brand}>FleetLedger</Text>
      </View>
      <Header title={signup ? 'Create your account' : 'Engineer workspace'}
        hint={signup ? 'Create an engineer account. Your administrator assigns project access.' : 'Sign in to inspect laptops and record service.'}/>
      <Card>
        {signup && <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" maxLength={150}/>}
        <Field label="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" maxLength={254}/>
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!visible}
          autoComplete={signup ? 'new-password' : 'current-password'} maxLength={128} onSubmitEditing={signup ? undefined : () => void submit()}/>
        {signup && <Field label="Confirm password" value={confirm} onChangeText={setConfirm} secureTextEntry={!visible}
          autoComplete="new-password" maxLength={128} onSubmitEditing={() => void submit()}/>}
        <View style={s.row}><Btn label={visible ? 'Hide password' : 'Show password'} secondary onPress={() => setVisible(value => !value)}/></View>
        {!!info && <Text accessibilityRole="alert" style={s.info}>{info}</Text>}
        <ErrorText error={error}/>
        <Btn label={busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'} disabled={busy} onPress={() => void submit()}/>
      </Card>
      {(signup || enabled) && <Btn label={signup ? 'Back to sign in' : 'Create an engineer account'}
        secondary disabled={busy} onPress={() => changeMode(!signup)}/>}
    </ScrollView>
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  content: { maxWidth: 460, flexGrow: 1, justifyContent: 'center', paddingVertical: 28 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  mark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: palette.primary },
});
