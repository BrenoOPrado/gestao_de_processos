import React, { useState } from 'react';
import { View, Text, KeyboardAvoidingView, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Button, TextInput, HelperText } from 'react-native-paper';
import { PasswordConfirmFields } from '@/components/auth/PasswordConfirmFields';
import { LanguageBar } from '@/components/settings/LanguageBar';
import { useAppTheme } from '@/theme';
import { api } from '@/services/api';
import { MIN_PASSWORD_LENGTH } from '@/types';
import { screenKeyboardBehavior } from '@/utils/keyboard';
import { translateKnownError, useI18n } from '@/i18n';

export default function ForgotPasswordScreen() {
  const { styles: __appStyles } = useAppTheme();
  const styles = __appStyles.registerScreenStyles;
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleSendCode = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await api.auth.forgotPassword(email.trim());
      setStep('reset');
      setInfo(t('auth.codeSent'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('errors.mailFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setError(null);
    setInfo(null);
    if (password !== confirmPassword) {
      setError(t('errors.passwordsMismatch'));
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('errors.minPassword', { count: MIN_PASSWORD_LENGTH }));
      return;
    }
    setLoading(true);
    try {
      await api.auth.resetPassword({
        email: email.trim(),
        code: code.trim(),
        password,
        confirmPassword,
      });
      router.replace('/(auth)/login');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('settings.saveError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView style={__appStyles.screenFill} behavior={screenKeyboardBehavior}>
        <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{t('auth.forgotPassword')}</Text>
          <Text style={styles.subtitle}>{t('auth.forgotHint')}</Text>

          <TextInput
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            mode="outlined"
            editable={step === 'request'}
          />

          {step === 'reset' ? (
            <>
              <TextInput
                label={t('auth.verificationCode')}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
                maxLength={6}
                mode="outlined"
                style={styles.input}
              />
              <PasswordConfirmFields
                password={password}
                confirmPassword={confirmPassword}
                onPasswordChange={setPassword}
                onConfirmChange={setConfirmPassword}
                inputStyle={styles.input}
                hintStyle={styles.hint}
                passwordLabel={t('settings.newPassword')}
              />
            </>
          ) : null}

          {info ? <HelperText type="info">{info}</HelperText> : null}
          {error ? <HelperText type="error">{translateKnownError(t, error)}</HelperText> : null}

          {step === 'request' ? (
            <Button mode="contained" onPress={() => void handleSendCode()} loading={loading} style={styles.submit}>
              {t('auth.sendCode')}
            </Button>
          ) : (
            <>
              <Button mode="contained" onPress={() => void handleReset()} loading={loading} style={styles.submit}>
                {t('auth.resetPassword')}
              </Button>
              <Button mode="text" onPress={() => void handleSendCode()} disabled={loading}>
                {t('auth.resendCode')}
              </Button>
            </>
          )}
          <Button mode="text" onPress={() => router.replace('/(auth)/login')}>
            {t('auth.backToLogin')}
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
      <LanguageBar />
    </View>
  );
}
