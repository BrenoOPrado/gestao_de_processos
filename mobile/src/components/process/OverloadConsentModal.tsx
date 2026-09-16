import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import {
  OVERLOAD_CONSENT_MIN_MESSAGE,
  OverloadAssignmentConsentView,
  validateOverloadConsentMessage,
} from '@/types';
import { useAppTheme } from '@/theme';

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
    const invalid = validateOverloadConsentMessage(message);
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
        <Text style={styles.title}>{accepting ? 'Aceitar atribuição' : 'Recusar atribuição'}</Text>
        <Text style={styles.subtitle}>
          {consent.processTitle} · {consent.stepTitle}
        </Text>
        <Text style={styles.hint}>
          Explique o motivo em pelo menos {OVERLOAD_CONSENT_MIN_MESSAGE} caracteres. O gestor
          recebe esta mensagem.
        </Text>
        <TextInput
          mode="outlined"
          value={message}
          onChangeText={setMessage}
          placeholder={accepting ? 'Por que você aceita esta carga extra?' : 'Por que você recusa?'}
          multiline
          numberOfLines={4}
          outlineColor={colors.border}
          activeOutlineColor={colors.indigo}
        />
        {displayError ? <Text style={styles.error}>{displayError}</Text> : null}
        <View style={styles.actions}>
          <Button mode="outlined" onPress={onDismiss} style={styles.btn} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            mode="contained"
            onPress={handleConfirm}
            style={styles.btn}
            loading={submitting}
            disabled={submitting}
            buttonColor={accepting ? colors.indigo : colors.red}
          >
            Confirmar
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}
