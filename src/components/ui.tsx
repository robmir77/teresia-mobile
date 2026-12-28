import React, { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';

type ActionButtonProps = {
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary';
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function ActionButton({ label, onPress, disabled = false, loading = false, variant = 'primary', style, accessibilityLabel }: ActionButtonProps) {
  const secondary = variant === 'secondary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [styles.actionButton, secondary ? styles.secondaryButton : styles.primaryButton, (disabled || loading) && styles.disabled, pressed && !disabled && !loading && styles.pressed, style]}
    >
      {loading ? <ActivityIndicator color={secondary ? colors.greenDark : colors.white} /> : <Text style={secondary ? styles.secondaryLabel : styles.primaryLabel}>{label}</Text>}
    </Pressable>
  );
}

export function BrandMark({ size = 42 }: { size?: number }) {
  return (
    <View accessibilityRole="image" accessibilityLabel="Teresia" style={[styles.brandMark, { width: size, height: size, borderRadius: size * 0.32 }]}>
      <View style={[styles.brandPin, { width: size * 0.53, height: size * 0.53, borderRadius: size * 0.27 }]}>
        <View style={[styles.brandPinCore, { width: size * 0.19, height: size * 0.19, borderRadius: size * 0.1 }]} />
      </View>
      <View style={[styles.brandCart, { width: size * 0.44 }]} />
      <View style={[styles.brandWheel, styles.brandWheelLeft]} />
      <View style={[styles.brandWheel, styles.brandWheelRight]} />
    </View>
  );
}

export function ChoiceChip({ label, active = false, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={({ pressed }) => [styles.choiceChip, active && styles.choiceChipActive, pressed && styles.pressed]}>
      <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function InlineStatus({ message, tone = 'info', busy = false }: { message: string; tone?: 'info' | 'warning' | 'error'; busy?: boolean }) {
  const toneStyle = tone === 'error' ? styles.inlineError : tone === 'warning' ? styles.inlineWarning : styles.inlineInfo;
  return (
    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={[styles.inlineStatus, toneStyle]}>
      {busy && <ActivityIndicator size="small" color={colors.greenDark} />}
      <Text style={styles.inlineStatusText}>{message}</Text>
    </View>
  );
}

export function StoreResultCard({ leading, title, subtitle, meta, price, selected = false, onPress }: { leading: ReactNode; title: string; subtitle: string; meta: string; price?: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[title, subtitle, meta, price].filter(Boolean).join(". ")} accessibilityHint="Mostra il punto vendita sulla mappa" accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [styles.storeResultCard, selected && styles.storeResultSelected, pressed && styles.pressed]}>
      {leading}
      <View style={styles.storeResultCopy}>
        <Text style={styles.storeResultTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.storeResultSubtitle} numberOfLines={2}>{subtitle}</Text>
        <Text style={styles.storeResultMeta}>{meta}</Text>
      </View>
      {price ? <Text style={styles.storeResultPrice}>{price}</Text> : null}
    </Pressable>
  );
}

export function StatusTag({ label, tone = 'green' }: { label: string; tone?: 'green' | 'orange' | 'navy' }) {
  return (
    <View style={[styles.statusTag, tone === 'orange' ? styles.orangeTag : tone === 'navy' ? styles.navyTag : styles.greenTag]}>
      <Text style={[styles.statusTagText, tone === 'orange' ? styles.orangeTagText : tone === 'navy' ? styles.navyTagText : styles.greenTagText]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  actionButton: { minHeight: 48, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  primaryButton: { backgroundColor: colors.green },
  secondaryButton: { backgroundColor: colors.greenSoft },
  primaryLabel: { color: colors.white, fontWeight: '800', fontSize: 12 },
  secondaryLabel: { color: colors.greenDark, fontWeight: '800', fontSize: 12 },
  disabled: { opacity: 0.62 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
  brandMark: { backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brandPin: { backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }], marginTop: -4 },
  brandPinCore: { backgroundColor: colors.white },
  brandCart: { height: 3, backgroundColor: colors.orange, borderRadius: 2, position: 'absolute', bottom: 10, left: '28%' },
  brandWheel: { position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: colors.orange, bottom: 6 },
  brandWheelLeft: { left: '32%' },
  brandWheelRight: { right: '32%' },
  choiceChip: { minHeight: 36, justifyContent: 'center', borderRadius: radii.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surfaceSoft },
  choiceChipActive: { backgroundColor: colors.green },
  choiceChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  choiceChipTextActive: { color: colors.white },
  inlineStatus: { minHeight: 44, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inlineInfo: { backgroundColor: colors.surfaceSoft },
  inlineWarning: { backgroundColor: colors.orangeSoft },
  inlineError: { backgroundColor: '#FDECEC' },
  inlineStatusText: { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  storeResultCard: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radii.sm },
  storeResultSelected: { backgroundColor: colors.greenSoft },
  storeResultCopy: { flex: 1, paddingRight: spacing.xs },
  storeResultTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  storeResultSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 },
  storeResultMeta: { color: colors.greenDark, fontSize: 10, fontWeight: '800', marginTop: 3 },
  storeResultPrice: { color: colors.greenDark, fontWeight: '900', fontSize: 16 },
  statusTag: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: radii.sm, alignSelf: 'flex-start' },
  greenTag: { backgroundColor: colors.greenSoft },
  orangeTag: { backgroundColor: colors.orangeSoft },
  navyTag: { backgroundColor: '#EAF0F7' },
  statusTagText: { fontSize: 10, fontWeight: '900' },
  greenTagText: { color: colors.greenDark },
  orangeTagText: { color: '#A85A00' },
  navyTagText: { color: colors.navy },
});
