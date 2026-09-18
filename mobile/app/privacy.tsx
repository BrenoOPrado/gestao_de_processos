import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Button, HelperText } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getPrivacyPolicy } from '@ascendra/shared';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';
import { useAuthStore } from '@/stores';
import { api } from '@/services/api';
import { LanguageBar } from '@/components/settings/LanguageBar';

export default function PrivacyScreen() {
  const { colors, styles: allStyles } = useAppTheme();
  const styles = allStyles.privacyScreenStyles;
  const { t, language } = useI18n();
  const session = useAuthStore((state) => state.session);
  const deleteAccount = useAuthStore((state) => state.deleteAccount);
  const policy = getPrivacyPolicy(language === 'en' ? 'en' : 'pt');
  const [confirming, setConfirming] = useState(false);
  const [deletesOrganization, setDeletesOrganization] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let active = true;
    void api.auth
      .deletionPreview()
      .then((preview) => {
        if (active) setDeletesOrganization(preview.deletesOrganization);
      })
      .catch(() => {
        if (active) setDeletesOrganization(false);
      });
    return () => {
      active = false;
    };
  }, [session]);

  const handleDelete = async () => {
    setError(null);
    setBusy(true);
    try {
      await deleteAccount();
      router.replace('/(auth)/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('privacy.deleteFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Pressable onPress={() => router.back()} style={styles.back} accessibilityLabel={t('common.back')}>
        <MaterialCommunityIcons name="chevron-left" size={24} color={colors.nearBlack} />
        <Text style={styles.backLabel}>{t('common.back')}</Text>
      </Pressable>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{policy.title}</Text>
        <Text style={styles.updated}>
          {t('privacy.updated')} {policy.updatedAt}
        </Text>
        <Text style={styles.body}>{policy.intro}</Text>
        {policy.sections.map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text style={styles.heading}>{section.heading}</Text>
            {section.paragraphs.map((paragraph) => (
              <Text key={paragraph.slice(0, 48)} style={styles.body}>
                {paragraph}
              </Text>
            ))}
          </View>
        ))}

        {session ? (
          <View style={styles.deleteBox}>
            <Text style={styles.heading}>{t('privacy.deleteTitle')}</Text>
            <Text style={styles.body}>
              {deletesOrganization ? t('privacy.deleteOrgWarning') : t('privacy.deleteAccountWarning')}
            </Text>
            {error ? <HelperText type="error">{error}</HelperText> : null}
            {!confirming ? (
              <Button mode="outlined" textColor={colors.red} onPress={() => setConfirming(true)} style={styles.deleteButton}>
                {t('privacy.deleteStart')}
              </Button>
            ) : (
              <Button
                mode="contained"
                buttonColor={colors.red}
                onPress={() => void handleDelete()}
                loading={busy}
                style={styles.deleteButton}
              >
                {t('privacy.deleteConfirm')}
              </Button>
            )}
          </View>
        ) : null}
      </ScrollView>
      {!session ? <LanguageBar /> : null}
    </View>
  );
}
