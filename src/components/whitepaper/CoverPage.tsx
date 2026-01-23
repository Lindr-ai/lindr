import { Page, View, Text } from "@react-pdf/renderer";
import { styles, colors, spacing, fonts, dimensionData } from "./styles";
import {
  Wordmark,
  GradientLine,
  QuoteBlock,
  DimensionPill,
  Footer,
} from "./components";
import { StyleSheet } from "@react-pdf/renderer";

const pageStyles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xl,
  },
  heroSection: {
    marginTop: spacing.xxl,
    marginBottom: spacing.xl,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: fonts.body,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    letterSpacing: 0.5,
  },
  problemSection: {
    marginTop: spacing.lg,
  },
  paragraph: {
    fontSize: 11,
    fontFamily: fonts.body,
    color: colors.textSecondary,
    lineHeight: 1.7,
    marginBottom: spacing.md,
  },
  highlight: {
    color: colors.accentSilver,
    fontFamily: fonts.heading,
  },
  dimensionsSection: {
    marginTop: spacing.xl,
  },
  dimensionsLabel: {
    fontSize: 10,
    fontFamily: fonts.heading,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 2,
    marginBottom: spacing.md,
  },
  dimensionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});

export function CoverPage() {
  return (
    <Page size="A4" style={styles.page}>
      {/* Header */}
      <View style={pageStyles.header}>
        <Wordmark size={18} />
        <Text
          style={{
            fontSize: 9,
            fontFamily: fonts.mono,
            color: colors.textMuted,
          }}
        >
          Technical Whitepaper
        </Text>
      </View>

      <GradientLine />

      {/* Hero Title */}
      <View style={pageStyles.heroSection}>
        <Text style={[styles.h1, { fontSize: 42, lineHeight: 1.1 }]}>
          QUANTIFYING
        </Text>
        <Text
          style={[
            styles.h1,
            { fontSize: 42, lineHeight: 1.1, color: colors.accentSilver },
          ]}
        >
          LLM PERSONALITY
        </Text>
        <Text style={pageStyles.subtitle}>
          A Technical Framework for Behavioral Consistency
        </Text>
      </View>

      {/* Pull Quote */}
      <QuoteBlock text="Your model is accurate. But does it sound right?" />

      {/* Problem Statement */}
      <View style={pageStyles.problemSection}>
        <Text style={pageStyles.paragraph}>
          When fine-tuning or deploying large language models, teams face a
          critical blind spot:{" "}
          <Text style={pageStyles.highlight}>
            how do you measure if a model maintains the intended personality?
          </Text>{" "}
          Traditional evaluation metrics focus on accuracy, coherence, and
          safety—but overlook the behavioral characteristics that define brand
          voice and user experience.
        </Text>
        <Text style={pageStyles.paragraph}>
          A model can score perfectly on benchmarks while sounding robotic,
          overly formal, or inconsistent with your product's personality. Worse,
          personality can drift silently in production as models are updated,
          prompts change, or traffic patterns shift.
        </Text>
        <Text style={pageStyles.paragraph}>
          <Text style={pageStyles.highlight}>Lindr</Text> solves this by
          providing quantifiable personality metrics across 10 behavioral
          dimensions, enabling teams to validate consistency during development
          and monitor drift in production.
        </Text>
      </View>

      <GradientLine />

      {/* Dimensions Preview */}
      <View style={pageStyles.dimensionsSection}>
        <Text style={pageStyles.dimensionsLabel}>
          The 10 Personality Dimensions
        </Text>
        <View style={pageStyles.dimensionsGrid}>
          {dimensionData.map((dim) => (
            <DimensionPill key={dim.key} dimension={dim} />
          ))}
        </View>
      </View>

      <Footer />
    </Page>
  );
}
