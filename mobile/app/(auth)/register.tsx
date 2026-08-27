import React, { useEffect, useState } from 'react';
import { View, Text, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, TextInput, HelperText } from 'react-native-paper';
import { registerScreenStyles as styles } from '@/config/styles';
import { useAuthStore } from '@/stores';
import { api } from '@/services/api';
import { MIN_PASSWORD_LENGTH, OrganizationInvitePreview } from '@/types';

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

const ROLE_LABEL = { manager: 'Gestor', employee: 'Colaborador' } as const;

export default function RegisterScreen() {
  const params = useLocalSearchParams<{ invite?: string; token?: string }>();
  const inviteId = firstParam(params.invite);
  const token = firstParam(params.token);
  const isInvite = Boolean(inviteId && token);

  const [organizationName, setOrganizationName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [preview, setPreview] = useState<OrganizationInvitePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(isInvite);

  const { createOrganization, acceptInvite, isLoading, error, clearError } = useAuthStore();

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
        setPreviewError(err instanceof Error ? err.message : 'Convite inválido.');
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
    try {
      if (isInvite) {
        await acceptInvite({ inviteId, token, name: name.trim(), password });
      } else {
        await createOrganization({
          organizationName: organizationName.trim(),
          name: name.trim(),
          email: email.trim(),
          password,
        });
      }
      router.replace('/');
    } catch {
      // handled in store
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{isInvite ? 'Aceitar convite' : 'Criar organização'}</Text>
        <Text style={styles.subtitle}>
          {isInvite
            ? 'O convite vale por 12 horas e só pode ser usado uma vez.'
            : 'Você será o primeiro gestor. Depois convide a equipe por e-mail.'}
        </Text>

        {isInvite && loadingPreview ? (
          <HelperText type="info">Carregando convite…</HelperText>
        ) : null}

        {previewError ? <HelperText type="error">{previewError}</HelperText> : null}

        {preview && !inviteUsable ? (
          <HelperText type="error">
            Este convite já foi usado ou expirou. Peça ao gestor que envie novamente.
          </HelperText>
        ) : null}

        {preview && inviteUsable ? (
          <View style={styles.inviteBox}>
            <Text style={styles.inviteOrg}>{preview.organizationName}</Text>
            <Text style={styles.inviteMeta}>
              {ROLE_LABEL[preview.role]} · {preview.email}
            </Text>
          </View>
        ) : null}

        {!isInvite ? (
          <>
            <TextInput
              label="Nome da organização"
              value={organizationName}
              onChangeText={setOrganizationName}
              mode="outlined"
            />
            <TextInput
              label="E-mail"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              mode="outlined"
              style={styles.input}
            />
          </>
        ) : null}

        <TextInput
          label="Seu nome"
          value={name}
          onChangeText={setName}
          mode="outlined"
          style={styles.input}
        />
        <TextInput
          label="Senha"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          mode="outlined"
          style={styles.input}
        />
        <Text style={styles.hint}>Mínimo de {MIN_PASSWORD_LENGTH} caracteres.</Text>

        {error ? <HelperText type="error">{error}</HelperText> : null}

        <Button
          mode="contained"
          onPress={handleSubmit}
          loading={isLoading}
          disabled={isInvite && !inviteUsable}
          style={styles.submit}
        >
          {isInvite ? 'Entrar na organização' : 'Criar organização'}
        </Button>
        <Button mode="text" onPress={() => router.back()}>
          Voltar ao login
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
