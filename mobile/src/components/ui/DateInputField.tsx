import React, { useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { DATE_PLACEHOLDER, formatDate, parseDate } from '@/domain/date-format';
import { useAppTheme } from '@/theme';
import { useI18n } from '@/i18n';

const webHiddenInputStyle: React.CSSProperties = {
  position: 'absolute',
  opacity: 0,
  width: 1,
  height: 1,
  pointerEvents: 'none',
};

/** Apenas para o input type="date" do navegador (exige AAAA-MM-DD). */
function toBrowserDateValue(value: string): string {
  const date = parseDate(value);
  if (!date) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function fromBrowserDateValue(browserValue: string): string {
  const [year, month, day] = browserValue.split('-');
  if (!year || !month || !day) return '';
  return `${day}-${month}-${year}`;
}

interface DateInputFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function DateInputField({
  label,
  value,
  onChange,
  placeholder = DATE_PLACEHOLDER,
}: DateInputFieldProps) {
  const { colors, styles, fontScale } = useAppTheme();
  const { t } = useI18n();
  const [showNativePicker, setShowNativePicker] = useState(false);
  const [showWebPicker, setShowWebPicker] = useState(false);
  const webInputRef = useRef<HTMLInputElement | null>(null);

  const selectedDate = useMemo(() => parseDate(value) ?? new Date(), [value]);
  const webDateValue = toBrowserDateValue(value);

  const openCalendar = () => {
    if (Platform.OS === 'web') {
      if (typeof webInputRef.current?.showPicker === 'function') {
        webInputRef.current.showPicker();
        return;
      }
      setShowWebPicker(true);
      return;
    }
    setShowNativePicker(true);
  };

  const handleNativeChange = (event: DateTimePickerEvent, date?: Date) => {
    if (Platform.OS === 'android') {
      setShowNativePicker(false);
    }
    if (event.type === 'dismissed') {
      setShowNativePicker(false);
      return;
    }
    if (date) {
      onChange(formatDate(date));
      if (Platform.OS === 'ios') {
        setShowNativePicker(false);
      }
    }
  };

  return (
    <View>
      <TextInput
        label={label}
        value={value}
        onChangeText={onChange}
        mode="outlined"
        dense
        placeholder={placeholder}
        keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
        right={<TextInput.Icon icon="calendar" onPress={openCalendar} />}
      />

      {Platform.OS === 'web' && (
        <input
          ref={webInputRef}
          type="date"
          value={webDateValue}
          onChange={(event) => onChange(fromBrowserDateValue(event.target.value))}
          style={webHiddenInputStyle}
          tabIndex={-1}
          aria-hidden
        />
      )}

      {showNativePicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display="default"
          onChange={handleNativeChange}
        />
      )}

      {showNativePicker && Platform.OS === 'ios' && (
        <Portal>
          <Modal
            visible
            onDismiss={() => setShowNativePicker(false)}
            contentContainerStyle={styles.dateInputFieldStyles.nativePickerModal}
          >
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display="inline"
              onChange={handleNativeChange}
              style={styles.dateInputFieldStyles.iosPicker}
            />
            <Button mode="contained" onPress={() => setShowNativePicker(false)}>
              {t('common.confirm')}
            </Button>
          </Modal>
        </Portal>
      )}

      {Platform.OS === 'web' && (
        <Portal>
          <Modal
            visible={showWebPicker}
            onDismiss={() => setShowWebPicker(false)}
            contentContainerStyle={styles.dateInputFieldStyles.webPickerModal}
          >
            <input
              type="date"
              value={webDateValue}
              onChange={(event) => onChange(fromBrowserDateValue(event.target.value))}
              style={{
                width: '100%',
                padding: 12,
                fontSize: Math.round(16 * fontScale),
                borderRadius: 8,
                border: `1px solid ${colors.border}`,
                backgroundColor: colors.surfaceInput,
                color: colors.nearBlack,
                fontFamily: 'inherit',
              }}
            />
            <Button mode="contained" onPress={() => setShowWebPicker(false)} style={styles.dateInputFieldStyles.webClose}>
              {t('common.confirm')}
            </Button>
          </Modal>
        </Portal>
      )}
    </View>
  );
}