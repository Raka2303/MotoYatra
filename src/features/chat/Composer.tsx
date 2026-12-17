import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Icon } from '@/components/Icon';
import { colors, radius, spacing, typography } from '@/theme';

export const MAX_MESSAGE = 2000;

/** Message box with a send button, pinned under a chat. */
export function Composer({
  value,
  onChange,
  onSend,
  sending,
  placeholder,
  sendLabel = 'Send',
  error,
  children,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  sending: boolean;
  placeholder: string;
  sendLabel?: string;
  error?: string | null;
  /** Shown above the input, e.g. the announcement switch. */
  children?: React.ReactNode;
}) {
  const disabled = !value.trim() || sending;
  return (
    <View style={styles.composer}>
      {children}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.textFaint}
          multiline
          maxLength={MAX_MESSAGE}
          accessibilityLabel="Message"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sendLabel}
          onPress={onSend}
          disabled={disabled}
          style={[styles.send, disabled && styles.sendDisabled]}
        >
          {sending ? (
            <ActivityIndicator color={colors.onDark} size="small" />
          ) : (
            <Icon name="send" size={20} color={colors.onDark} />
          )}
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>Couldn't send: {error}</Text> : null}
    </View>
  );
}

/** Grey bar shown instead of the composer when you can't post. */
export function ComposerNote({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.note}>
      <Text style={typography.caption}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  composer: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: {
    ...typography.body,
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  error: { ...typography.caption, color: colors.danger },
  note: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSoft,
    padding: spacing.md,
  },
});
