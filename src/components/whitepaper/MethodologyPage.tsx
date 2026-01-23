import { Page, View, Text } from "@react-pdf/renderer";
import { styles, colors, spacing, fonts } from "./styles";
import {
  PageNumber,
  SectionHeader,
  Card,
  CardSmall,
  BarChart,
  Footer,
} from "./components";
import { StyleSheet } from "@react-pdf/renderer";

const pageStyles = StyleSheet.create({
  twoColumn: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.md,
  },
  column: {
    flex: 1,
  },
  signalDescription: {
    fontSize: 9,
    fontFamily: fonts.body,
    color: colors.textMuted,
    lineHeight: 1.4,
    marginTop: spacing.xs,
  },
  cardTitle: {
    fontSize: 10,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  confidenceSection: {
    marginTop: spacing.lg,
  },
  confidenceText: {
    fontSize: 10,
    fontFamily: fonts.body,
    color: colors.textSecondary,
    lineHeight: 1.5,
  },
  highlight: {
    color: colors.accentSilver,
    fontFamily: fonts.heading,
  },
  howItWorksSection: {
    marginTop: spacing.lg,
  },
  stepRow: {
    flexDirection: "row",
    marginBottom: spacing.md,
  },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.cardBgLight,
    borderWidth: 1,
    borderColor: colors.accentSilver,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.sm,
  },
  stepNumberText: {
    fontSize: 10,
    fontFamily: fonts.heading,
    color: colors.accentSilver,
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 10,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  stepDesc: {
    fontSize: 9,
    fontFamily: fonts.body,
    color: colors.textMuted,
    lineHeight: 1.4,
  },
});

const signalData = [
  { label: "Embedding", value: 35, color: colors.dimensions.integrity },
  { label: "Lexical", value: 30, color: colors.dimensions.openness },
  { label: "Classifier", value: 20, color: colors.dimensions.ambition },
  { label: "Syntactic", value: 15, color: colors.dimensions.resilience },
];

const pipelineSteps = [
  {
    title: "Instrument",
    desc: "Route LLM requests through the Lindr Gateway or SDK",
  },
  {
    title: "Extract",
    desc: "Parse lexical, syntactic, semantic, and embedding signals",
  },
  {
    title: "Analyze",
    desc: "Calculate personality dimension scores using ensemble signals",
  },
  {
    title: "Score & Alert",
    desc: "Compare against baseline, trigger webhooks on drift detection",
  },
];

export function MethodologyPage() {
  return (
    <Page size="A4" style={styles.page}>
      <PageNumber number={2} />

      <SectionHeader title="Methodology" subtitle="Ensemble Signal Analysis" />

      {/* Two column layout */}
      <View style={pageStyles.twoColumn}>
        {/* Left: Signal weights */}
        <View style={pageStyles.column}>
          <Card>
            <Text style={pageStyles.cardTitle}>Signal Weighting</Text>
            <BarChart data={signalData} />
            <Text style={pageStyles.signalDescription}>
              Four independent signals analyze each response, with weights
              calibrated for reliability.
            </Text>
          </Card>
        </View>

        {/* Right: Signal descriptions */}
        <View style={pageStyles.column}>
          <CardSmall style={{ marginBottom: spacing.xs }}>
            <Text style={pageStyles.cardTitle}>Embedding Similarity</Text>
            <Text style={pageStyles.signalDescription}>
              Compares response embeddings against personality-anchored
              reference vectors in high-dimensional space.
            </Text>
          </CardSmall>
          <CardSmall style={{ marginBottom: spacing.xs }}>
            <Text style={pageStyles.cardTitle}>Lexical Analysis</Text>
            <Text style={pageStyles.signalDescription}>
              Extracts vocabulary patterns and sentiment markers correlated
              with personality traits.
            </Text>
          </CardSmall>
          <CardSmall style={{ marginBottom: spacing.xs }}>
            <Text style={pageStyles.cardTitle}>Classifier Ensemble</Text>
            <Text style={pageStyles.signalDescription}>
              Lightweight neural classifiers trained on labeled personality
              datasets.
            </Text>
          </CardSmall>
          <CardSmall>
            <Text style={pageStyles.cardTitle}>Syntactic Patterns</Text>
            <Text style={pageStyles.signalDescription}>
              Analyzes sentence structure and rhetorical patterns associated
              with behavioral traits.
            </Text>
          </CardSmall>
        </View>
      </View>

      {/* Confidence Scoring */}
      <View style={pageStyles.confidenceSection}>
        <Card>
          <Text style={pageStyles.cardTitle}>Confidence Scoring</Text>
          <Text style={pageStyles.confidenceText}>
            Each dimension score includes a{" "}
            <Text style={pageStyles.highlight}>confidence metric</Text> based on
            signal agreement. When all four signals converge on similar scores,
            confidence is high. Divergent signals indicate uncertainty—useful
            for identifying edge cases that may require human review.
          </Text>
        </Card>
      </View>

      {/* How It Works - Pipeline */}
      <View style={pageStyles.howItWorksSection}>
        <Text style={styles.label}>Processing Pipeline</Text>
        <View style={{ marginTop: spacing.md }}>
          {pipelineSteps.map((step, i) => (
            <View key={i} style={pageStyles.stepRow}>
              <View style={pageStyles.stepNumber}>
                <Text style={pageStyles.stepNumberText}>{i + 1}</Text>
              </View>
              <View style={pageStyles.stepContent}>
                <Text style={pageStyles.stepTitle}>{step.title}</Text>
                <Text style={pageStyles.stepDesc}>{step.desc}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <Footer />
    </Page>
  );
}
