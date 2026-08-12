import React, { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Button, TextInput, HelperText, SegmentedButtons } from 'react-native-paper';
import { colors, spacing } from '@/config/theme';
import { useAuthStore } from '@/stores';
import { UserRole } from '@/types';

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const { register, isLoading, error, clearError } = useAuthStore();

  const handleRegister = async () => {
    clearError();
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        organizationId: 'default-org',
        jobTitle: role === 'manager' ? 'Gestor' : 'Colaborador',
      });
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
        <TextInput label="Nome completo" value={name} onChangeText={setName} mode="outlined" />
        <TextInput
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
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

        <SegmentedButtons
          value={role}
          onValueChange={(value) => setRole(value as UserRole)}
          buttons={[
            { value: 'employee', label: 'Funcionário' },
            { value: 'manager', label: 'Gestor' },
          ]}
          style={styles.segment}
        />

        {error ? <HelperText type="error">{error}</HelperText> : null}

        <Button mode="contained" onPress={handleRegister} loading={isLoading}>
          Cadastrar
        </Button>
        <Button mode="text" onPress={() => router.back()}>
          Voltar ao login
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.lightGray },
  content: { padding: spacing.xl, gap: spacing.sm },
  input: { marginTop: spacing.sm },
  segment: { marginVertical: spacing.md },
});
