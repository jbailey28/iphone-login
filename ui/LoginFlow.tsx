import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { Logins } from './logins';
import { SignInStart } from './screens/SignInStart';
import { SignInPassword } from './screens/SignInPassword';
import { SignedIn } from './screens/SignedIn';
import { CreateAccount } from './screens/CreateAccount';
import { CheckEmail } from './screens/CheckEmail';
import { ForgotPassword } from './screens/ForgotPassword';
import { theme } from './theme';

/**
 * Every sign-in page, in order, as one piece. It asks one question: is someone
 * logged in? Yes: the app's own page (`signedIn`). No: sign-in. One listener
 * hears every login and logout, so no page keeps its own copy of the answer.
 *
 * The app puts it inside its safe area.
 *
 * It never logs anyone in from a link that opened the app: that would let
 * someone send a link with their own token and swap a phone onto their account
 * (22). Confirm and reset links open the pages in `web/` instead.
 */
export function LoginFlow({
  supabase,
  logins,
  signedIn,
  logo,
}: {
  supabase: SupabaseClient | null;
  logins: Logins;
  signedIn?: (session: Session) => ReactNode;
  logo?: ReactNode;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(!!supabase);
  const [emailForPassword, setEmailForPassword] = useState<string | null>(null);
  const [signUp, setSignUp] = useState<'form' | 'sent' | null>(null);
  const [forgot, setForgot] = useState<{ email: string; sent: boolean } | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  const backToStart = () => {
    setForgot(null);
    setSignUp(null);
    setEmailForPassword(null);
  };

  let page;
  if (checking) page = <ActivityIndicator />;
  else if (session) page = signedIn ? signedIn(session) : <SignedIn logins={logins} who={session.user.email ?? 'your account'} />;
  else if (forgot?.sent) page = <CheckEmail after="reset" onBack={backToStart} />;
  else if (forgot) page = <ForgotPassword logins={logins} email={forgot.email} onBack={() => setForgot(null)} onSent={() => setForgot({ ...forgot, sent: true })} />;
  else if (signUp === 'sent') page = <CheckEmail after="create" onBack={backToStart} />;
  else if (signUp === 'form') page = <CreateAccount logins={logins} onBack={() => setSignUp(null)} onSent={() => setSignUp('sent')} />;
  else if (emailForPassword) page = <SignInPassword logins={logins} email={emailForPassword} onBack={() => setEmailForPassword(null)} onForgot={() => setForgot({ email: emailForPassword, sent: false })} />;
  else page = <SignInStart logins={logins} logo={logo} onContinue={setEmailForPassword} onCreate={() => setSignUp('form')} />;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>
          {page}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.background },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: theme.space.l },
  column: { width: '100%', maxWidth: 420, alignSelf: 'center' },
});
