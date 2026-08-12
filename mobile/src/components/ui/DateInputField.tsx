import React, { useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Button, Modal, Portal, TextInput } from 'react-native-paper';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { colors } from '@/config/theme';
import { DATE_PLACEHOLDER, formatDate, parseDate } from '@/domain/date-format';

const webHiddenInputStyle: React.CSSProperties = {
  position: 'absolute',
  opacity: 0,
  width: 1,
  height: 1,
  pointerEvents: 'none',
};

const webDateInputStyle: React.CSSProperties = {
  width: '100%',
  padding: 12,
  fontSize: 16,
  borderRadius: 8,
  border: `1px solid ${colors.midGray}`,
  fontFamily: 'inherit',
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
            contentContainerStyle={styles.nativePickerModal}
          >
            <DateTimePicker
              value={selectedDate}
              mode="date"
              display="inline"
              onChange={handleNativeChange}
              style={styles.iosPicker}
            />
            <Button mode="contained" onPress={() => setShowNativePicker(false)}>
              Confirmar
            </Button>
          </Modal>
        </Portal>
      )}

      {Platform.OS === 'web' && (
        <Portal>
          <Modal
            visible={showWebPicker}
            onDismiss={() => setShowWebPicker(false)}
            contentContainerStyle={styles.webPickerModal}
          >
            <input
              type="date"
              value={webDateValue}
              onChange={(event) => onChange(fromBrowserDateValue(event.target.value))}
              style={webDateInputStyle}
            />
            <Button mode="contained" onPress={() => setShowWebPicker(false)} style={styles.webClose}>
              Confirmar
            </Button>
          </Modal>
        </Portal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  nativePickerModal: {
    margin: 24,
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 16,
    gap: 8,
    alignSelf: 'center',
    width: '92%',
    maxWidth: 360,
  },
  iosPicker: { alignSelf: 'center' },
  webPickerModal: {
    margin: 24,
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 20,
    gap: 12,
    alignSelf: 'center',
    width: '90%',
    maxWidth: 320,
  },
  webClose: { marginTop: 4 },
});
