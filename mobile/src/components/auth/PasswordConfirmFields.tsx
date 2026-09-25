import React from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { TextInput } from 'react-native-paper';
import { MIN_PASSWORD_LENGTH } from '@/types';
import { useI18n } from '@/i18n';

interface PasswordConfirmFieldsProps {
  password: string;
  confirmPassword: string;
  onPasswordChange: (value: string) => void;
  onConfirmChange: (value: string) => void;
  inputStyle?: StyleProp<TextStyle>;
  hintStyle?: StyleProp<TextStyle>;
  passwordLabel?: string;
}

export function PasswordConfirmFields({
  password,
  confirmPassword,
  onPasswordChange,
  onConfirmChange,
  inputStyle,
  hintStyle,
  passwordLabel,
}: PasswordConfirmFieldsProps) {
  const { t } = useI18n();
  return (
    <>
      <TextInput
        label={passwordLabel ?? t('auth.password')}
        value={password}
        onChangeText={onPasswordChange}
        secureTextEntry
        mode="outlined"
        style={inputStyle}
      />
      <TextInput
        label={t('auth.confirmPassword')}
        value={confirmPassword}
        onChangeText={onConfirmChange}
        secureTextEntry
        mode="outlined"
        style={inputStyle}
      />
      <Text style={hintStyle}>{t('auth.minPassword', { count: MIN_PASSWORD_LENGTH })}</Text>
    </>
  );
}
