import { StyleSheet } from "@react-pdf/renderer";

// Brand Colors
export const colors = {
  // Backgrounds
  background: "#0A0A0C",
  cardBg: "#18181B",
  cardBgLight: "#1F1F23",

  // Text
  textPrimary: "#F4F4F5",
  textSecondary: "#A1A1AA",
  textMuted: "#71717A",

  // Accents
  accentSilver: "#D4D4D8",
  accentSilverDim: "#A1A1AA",
  border: "#27272A",
  borderLight: "#3F3F46",

  // Status
  healthy: "#10B981",
  warning: "#F59E0B",
  critical: "#EF4444",

  // Persona Dimension Colors
  dimensions: {
    openness: "#38BDF8",
    conscientiousness: "#A1A1AA",
    extraversion: "#D4D4D8",
    agreeableness: "#34D399",
    neuroticism: "#F87171",
    assertiveness: "#FB923C",
    ambition: "#A78BFA",
    resilience: "#2DD4BF",
    integrity: "#60A5FA",
    curiosity: "#E879F9",
  },
} as const;

// Typography
export const fonts = {
  heading: "Helvetica-Bold",
  body: "Helvetica",
  mono: "Courier",
} as const;

// Spacing scale
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

// Base styles
export const styles = StyleSheet.create({
  // Page layouts
  page: {
    backgroundColor: colors.background,
    padding: 40,
    fontFamily: fonts.body,
    color: colors.textPrimary,
    position: "relative",
  },

  // Typography
  h1: {
    fontSize: 36,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    letterSpacing: 1,
  },
  h2: {
    fontSize: 24,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
    marginBottom: spacing.md,
    letterSpacing: 0.5,
  },
  h3: {
    fontSize: 16,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  body: {
    fontSize: 11,
    fontFamily: fonts.body,
    color: colors.textSecondary,
    lineHeight: 1.6,
  },
  bodySmall: {
    fontSize: 9,
    fontFamily: fonts.body,
    color: colors.textMuted,
    lineHeight: 1.5,
  },
  mono: {
    fontSize: 10,
    fontFamily: fonts.mono,
    color: colors.accentSilver,
  },
  label: {
    fontSize: 8,
    fontFamily: fonts.heading,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1.5,
  },

  // Layout components
  card: {
    backgroundColor: colors.cardBg,
    borderRadius: 8,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardSmall: {
    backgroundColor: colors.cardBg,
    borderRadius: 6,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  spaceBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  column: {
    flexDirection: "column",
  },
  flex1: {
    flex: 1,
  },

  // Decorative elements
  gradientLine: {
    height: 2,
    backgroundColor: colors.accentSilver,
    marginVertical: spacing.lg,
    opacity: 0.6,
  },
  gradientLineShort: {
    height: 2,
    width: 60,
    backgroundColor: colors.accentSilver,
    marginVertical: spacing.md,
    opacity: 0.6,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },

  // Page number
  pageNumber: {
    position: "absolute",
    top: 40,
    right: 40,
    fontSize: 10,
    fontFamily: fonts.mono,
    color: colors.textMuted,
  },

  // Footer
  footer: {
    position: "absolute",
    bottom: 30,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 8,
    color: colors.textMuted,
  },
});

// Dimension data with colors
export const dimensionData = [
  { key: "openness", label: "Openness", abbrev: "OP", color: colors.dimensions.openness },
  { key: "conscientiousness", label: "Conscientiousness", abbrev: "CO", color: colors.dimensions.conscientiousness },
  { key: "extraversion", label: "Extraversion", abbrev: "EX", color: colors.dimensions.extraversion },
  { key: "agreeableness", label: "Agreeableness", abbrev: "AG", color: colors.dimensions.agreeableness },
  { key: "neuroticism", label: "Neuroticism", abbrev: "NE", color: colors.dimensions.neuroticism },
  { key: "assertiveness", label: "Assertiveness", abbrev: "AS", color: colors.dimensions.assertiveness },
  { key: "ambition", label: "Ambition", abbrev: "AM", color: colors.dimensions.ambition },
  { key: "resilience", label: "Resilience", abbrev: "RE", color: colors.dimensions.resilience },
  { key: "integrity", label: "Integrity", abbrev: "IN", color: colors.dimensions.integrity },
  { key: "curiosity", label: "Curiosity", abbrev: "CU", color: colors.dimensions.curiosity },
] as const;
