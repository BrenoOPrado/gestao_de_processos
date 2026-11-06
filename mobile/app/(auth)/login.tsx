import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { Link, router } from 'expo-router';
import { Button, TextInput, HelperText } from 'react-native-paper';
import { useAuthStore } from '@/stores';
import { useAppTheme } from '@/theme';
import { screenKeyboardBehavior } from '@/utils/keyboard';
import { useI18n, translateKnownError } from '@/i18n';
import { LanguageBar } from '@/components/settings/LanguageBar';

export default function LoginScreen() {
  const { styles: allStyles } = useAppTheme();
  const styles = allStyles.loginScreenStyles;
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const login = useAuthStore((state) => state.login);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);

  const handleLogin = async () => {
    clearError();
    try {
      await login(email.trim(), password);
      router.replace('/');
    } catch {
      // error handled in store
    }
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        style={allStyles.screenFill}
        behavior={screenKeyboardBehavior}
      >
        <ScrollView style={allStyles.screenFill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Image source={require('../../assets/images/icon.png')} style={styles.logo} />
          <Text style={styles.brand}>ASCENDRA</Text>
          <Text style={styles.subtitle}>{t('auth.subtitle')}</Text>
        </View>

        <View style={styles.form}>
          <TextInput
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            mode="outlined"
          />
          <TextInput
            label={t('auth.password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            mode="outlined"
            style={styles.input}
          />

          {error ? <HelperText type="error">{translateKnownError(t, error)}</HelperText> : null}

          <Button mode="contained" onPress={handleLogin} loading={isLoading} style={styles.button}>
            {t('auth.enter')}
          </Button>

          <Link href="/(auth)/forgot-password" asChild>
            <Button mode="text">{t('auth.forgotPassword')}</Button>
          </Link>

          <View style={styles.firstAccess}>
            <Text style={styles.firstAccessTitle}>{t('auth.firstAccessTitle')}</Text>
            <Text style={styles.firstAccessHint}>{t('auth.firstAccessHint')}</Text>
            <Link href="/(auth)/register" asChild>
              <Button mode="contained-tonal">{t('auth.createOrganization')}</Button>
            </Link>
          </View>
          <Link href="/privacy" asChild>
            <Button mode="text" style={styles.privacyLink}>{t('auth.privacy')}</Button>
          </Link>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
      <LanguageBar />
    </View>
  );
}
