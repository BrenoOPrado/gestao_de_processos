import { Platform, type KeyboardAvoidingViewProps } from 'react-native';

/** Telas cheias: o Android já redimensiona a Activity (`softwareKeyboardLayoutMode`). */
export const screenKeyboardBehavior: KeyboardAvoidingViewProps['behavior'] =
  Platform.OS === 'ios' ? 'padding' : undefined;

/** Modais/portais não recebem o resize da Activity — padding nos dois sistemas. */
export const modalKeyboardBehavior: KeyboardAvoidingViewProps['behavior'] = 'padding';
