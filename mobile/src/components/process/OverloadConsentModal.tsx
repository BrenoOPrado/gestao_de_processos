import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import {
  OVERLOAD_CONSENT_MIN_MESSAGE,
  OverloadAssignmentConsentView,
  validateOverloadConsentMessage,
} from '@/types';
import { useAppTheme } from '@/theme';
import { translateKnownError, useI18n } from '@/i18n';

interface OverloadConsentModalProps {
  consent: OverloadAssignmentConsentView | null;
  decision: 'accepted' | 'declined' | null;
  visible: boolean;
  submitting?: boolean;
  error?: string | null;
  onDismiss: () => void;
  onConfirm: (message: string) => void;
}

export function OverloadConsentModal({
  consent,
  decision,
  visible,
  submitting = false,
  error,
  onDismiss,
  onConfirm,
}: OverloadConsentModalProps) {
  const { colors, styles: __appStyles } = useAppTheme();
  const styles = __appStyles.overloadConsentModalStyles;
  const { t } = useI18n();
  const [message, setMessage] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const accepting = decision === 'accepted';
  const displayError = localError ?? error ?? null;

  useEffect(() => {
    if (!visible) return;
    setMessage('');
    setLocalError(null);
  }, [visible, consent?.id, decision]);

  const handleConfirm = () => {
    const invalid = validateOverloadConsentMessage(message, !accepting);
    if (invalid) {
      setLocalError(invalid);
      return;
    }
    onConfirm(message.trim());
  };

  if (!consent || !decision) return null;

  return (
    <Portal>
      <Modal visible={visible} onDismiss={onDismiss} contentContainerStyle={styles.shell}>
        <Text style={styles.title}>{accepting ? t('overload.acceptTitle') : t('overload.declineTitle')}</Text>
        <Text style={styles.subtitle}>
          {consent.processTitle} · {consent.stepTitle}
        </Text>
        <Text style={styles.hint}>
          {accepting
            ? t('overload.acceptHint')
            : t('overload.hint', { count: OVERLOAD_CONSENT_MIN_MESSAGE })}
        </Text>
        {accepting ? null : (
          <TextInput
            mode="outlined"
            value={message}
            onChangeText={setMessage}
            placeholder={t('overload.declinePlaceholder')}
            multiline
            numberOfLines={4}
            outlineColor={colors.border}
            activeOutlineColor={colors.indigo}
          />
        )}
        {displayError ? <Text style={styles.error}>{translateKnownError(t, displayError)}</Text> : null}
        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.btn} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button
            mode="contained"
            onPress={handleConfirm}
            style={styles.btn}
            loading={submitting}
            disabled={submitting}
            buttonColor={accepting ? colors.indigo : colors.red}
          >
            {t('common.confirm')}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}
