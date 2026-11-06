import React, { useEffect, useState } from 'react';
import { View, Text, KeyboardAvoidingView, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, TextInput, HelperText } from 'react-native-paper';
import { useAuthStore } from '@/stores';
import { api } from '@/services/api';
import { OrganizationInvitePreview, isHexColor } from '@/types';
import { useAppTheme } from '@/theme';
import { ColorSwatchField } from '@/components/settings/ColorSwatchField';
import { PasswordConfirmFields } from '@/components/auth/PasswordConfirmFields';
import { lightPalette } from '@/config/theme';
import { screenKeyboardBehavior } from '@/utils/keyboard';
import { useI18n, translateKnownError } from '@/i18n';
import { LanguageBar } from '@/components/settings/LanguageBar';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export default function RegisterScreen() {
  const { styles: __appStyles } = useAppTheme();
  const styles = __appStyles.registerScreenStyles;
  const { t } = useI18n();
  const params = useLocalSearchParams<{ invite?: string; token?: string }>();
  const inviteId = firstParam(params.invite);
  const token = firstParam(params.token);
  const isInvite = Boolean(inviteId && token);

  const [organizationName, setOrganizationName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [definingColors, setDefiningColors] = useState(false);
  const [primary, setPrimary] = useState(lightPalette.indigo);
  const [secondary, setSecondary] = useState(lightPalette.purple);
  const [accent, setAccent] = useState(lightPalette.green);
  const [preview, setPreview] = useState<OrganizationInvitePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(isInvite);

  const createOrganization = useAuthStore((state) => state.createOrganization);
  const acceptInvite = useAuthStore((state) => state.acceptInvite);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);

  useEffect(() => {
    if (!isInvite) return;
    let active = true;
    setLoadingPreview(true);
    api.auth
      .previewInvite(inviteId, token)
      .then((result) => {
        if (!active) return;
        setPreview(result);
        setPreviewError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPreview(null);
        setPreviewError(err instanceof Error ? err.message : t('auth.invalidInvite'));
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [isInvite, inviteId, token]);

  const inviteStatus = preview?.status ?? null;
  const inviteUsable = inviteStatus === 'pending';

  const handleSubmit = async () => {
    clearError();
    setLocalError(null);
    if (password !== confirmPassword) {
      setLocalError(t('errors.passwordsMismatch'));
      return;
    }
    try {
      if (isInvite) {
        await acceptInvite({ inviteId, token, name: name.trim(), password, confirmPassword });
      } else {
        await createOrganization({
          organizationName: organizationName.trim(),
          name: name.trim(),
          email: email.trim(),
          password,
          confirmPassword,
          brandColors:
            definingColors && isHexColor(primary) && isHexColor(secondary) && isHexColor(accent)
              ? { primary, secondary, accent }
              : undefined,
        });
      }
      router.replace('/');
    } catch {
      // handled in store
    }
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        style={__appStyles.screenFill}
        behavior={screenKeyboardBehavior}
      >
        <ScrollView style={__appStyles.screenFill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{isInvite ? t('auth.acceptInvite') : t('auth.createOrganization')}</Text>
        <Text style={styles.subtitle}>
          {isInvite ? t('auth.inviteTtl') : t('auth.firstManager')}
        </Text>

        {isInvite && loadingPreview ? (
          <HelperText type="info">{t('auth.loadingInvite')}</HelperText>
        ) : null}

        {previewError ? <HelperText type="error">{translateKnownError(t, previewError)}</HelperText> : null}

        {preview && !inviteUsable ? (
          <HelperText type="error">{t('auth.inviteUsed')}</HelperText>
        ) : null}

        {preview && inviteUsable ? (
          <View style={styles.inviteBox}>
            <Text style={styles.inviteOrg}>{preview.organizationName}</Text>
            <Text style={styles.inviteMeta}>
              {t(`domain.role.${preview.role}`)} · {preview.email}
            </Text>
          </View>
        ) : null}

        {!isInvite ? (
          <>
            <TextInput
              label={t('auth.organizationName')}
              value={organizationName}
              onChangeText={setOrganizationName}
              mode="outlined"
            />
            <TextInput
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              mode="outlined"
              style={styles.input}
            />
            {definingColors ? (
              <>
                <Text style={styles.hint}>{t('auth.brandHint')}</Text>
                <ColorSwatchField label={t('color.primary')} value={primary} onChange={setPrimary} />
                <ColorSwatchField label={t('color.secondary')} value={secondary} onChange={setSecondary} />
                <ColorSwatchField label={t('color.accent')} value={accent} onChange={setAccent} />
                <Button
                  mode="text"
                  onPress={() => {
                    setDefiningColors(false);
                    setPrimary(lightPalette.indigo);
                    setSecondary(lightPalette.purple);
                    setAccent(lightPalette.green);
                  }}
                  style={styles.colorToggle}
                >
                  {t('auth.skipColors')}
                </Button>
              </>
            ) : (
              <Button mode="outlined" onPress={() => setDefiningColors(true)} style={styles.colorToggle}>
                {t('auth.defineColors')}
              </Button>
            )}
          </>
        ) : null}

        <TextInput
          label={t('auth.yourName')}
          value={name}
          onChangeText={setName}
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
        />

        {localError ? <HelperText type="error">{localError}</HelperText> : null}
        {error ? <HelperText type="error">{translateKnownError(t, error)}</HelperText> : null}

        <Button
          mode="contained"
          onPress={handleSubmit}
          loading={isLoading}
          disabled={isInvite && !inviteUsable}
          style={styles.submit}
        >
          {isInvite ? t('auth.joinOrganization') : t('auth.createOrganization')}
        </Button>
        <Button mode="text" onPress={() => router.replace('/(auth)/login')}>
          {t('auth.backToLogin')}
        </Button>
        <Button mode="text" onPress={() => router.push('/privacy')} style={styles.privacyLink}>
          {t('auth.privacy')}
        </Button>
      </ScrollView>
      </KeyboardAvoidingView>
      <LanguageBar />
    </View>
  );
}
