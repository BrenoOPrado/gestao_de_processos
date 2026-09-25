import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Button, TextInput } from 'react-native-paper';
import { PasswordConfirmFields } from '@/components/auth/PasswordConfirmFields';
import { useAppTheme } from '@/theme';
import { api } from '@/services/api';
import { MIN_PASSWORD_LENGTH } from '@/types';
import { translateKnownError, useI18n } from '@/i18n';

export function ChangePasswordSettings() {
  const { styles } = useAppTheme();
  const ui = styles.settingsScreenStyles;
  const profileStyles = styles.profileScreenStyles;
  const { t } = useI18n();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSave = async () => {
    setError(null);
    setDone(false);
    if (password !== confirmPassword) {
      setError(t('errors.passwordsMismatch'));
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('errors.minPassword', { count: MIN_PASSWORD_LENGTH }));
      return;
    }
    setSaving(true);
    try {
      await api.auth.changePassword({ currentPassword, password, confirmPassword });
      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('settings.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={ui.stackLg}>
      <Text style={profileStyles.effortTitle}>{t('settings.changePassword')}</Text>
      <TextInput
        label={t('settings.currentPassword')}
        value={currentPassword}
        onChangeText={setCurrentPassword}
        secureTextEntry
        mode="outlined"
      />
      <PasswordConfirmFields
        password={password}
        confirmPassword={confirmPassword}
        onPasswordChange={setPassword}
        onConfirmChange={setConfirmPassword}
        inputStyle={profileStyles.effortInput}
        hintStyle={profileStyles.effortHint}
        passwordLabel={t('settings.newPassword')}
      />
      {error ? <Text style={profileStyles.effortError}>{translateKnownError(t, error)}</Text> : null}
      {done ? <Text style={profileStyles.effortHint}>{t('settings.passwordChanged')}</Text> : null}
      <Button mode="contained" onPress={() => void handleSave()} loading={saving} disabled={saving}>
        {t('common.confirm')}
      </Button>
    </View>
  );
}
