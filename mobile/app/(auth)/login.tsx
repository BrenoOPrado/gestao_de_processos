import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Link, router } from 'expo-router';
import { Button, TextInput, HelperText } from 'react-native-paper';
import { loginScreenStyles as styles } from '@/config/styles';
import { useAuthStore } from '@/stores';
import { isFirebaseConfigured } from '@/config/firebase';

export default function LoginScreen() {
  const [email, setEmail] = useState('gestor@ascendra.demo');
  const [password, setPassword] = useState('demo123456');
  const { login, enterDemo, isLoading, error, clearError } = useAuthStore();

  const handleLogin = async () => {
    clearError();
    try {
      await login(email.trim(), password);
      router.replace('/');
    } catch {
      // error handled in store
    }
  };

  const handleDemo = async (role: 'manager' | 'employee') => {
    clearError();
    try {
      await enterDemo(role);
      router.replace('/');
    } catch {
      // error handled in store
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Image source={require('../../assets/images/icon.png')} style={styles.logo} />
          <Text style={styles.brand}>ASCENDRA</Text>
          <Text style={styles.subtitle}>Gestão inteligente de processos e tarefas</Text>
        </View>

        <View style={styles.form}>
          <TextInput
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            mode="outlined"
          />
          <TextInput
            label="Senha"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            mode="outlined"
            style={styles.input}
          />

          {error ? <HelperText type="error">{error}</HelperText> : null}

          <Button mode="contained" onPress={handleLogin} loading={isLoading} style={styles.button}>
            Entrar
          </Button>

          {!isFirebaseConfigured && (
            <View style={styles.demoBox}>
              <Text style={styles.demoTitle}>Modo demonstração (sem Firebase)</Text>
              <Button mode="outlined" onPress={() => handleDemo('manager')} style={styles.demoButton}>
                Entrar como Gestor
              </Button>
              <Button mode="outlined" onPress={() => handleDemo('employee')} style={styles.demoButton}>
                Entrar como Funcionário
              </Button>
            </View>
          )}

          <Link href="/(auth)/register" asChild>
            <Button mode="text">Criar organização</Button>
          </Link>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
