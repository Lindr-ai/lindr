import { Page, View, Text, Link } from "@react-pdf/renderer";
import { styles, colors, spacing, fonts } from "./styles";
import {
  PageNumber,
  SectionHeader,
  Card,
  ComparisonChart,
  StatusBadge,
  IntegrationIcon,
  Footer,
  Wordmark,
} from "./components";
import { StyleSheet } from "@react-pdf/renderer";

const pageStyles = StyleSheet.create({
  scenarioBox: {
    backgroundColor: colors.cardBgLight,
    borderRadius: 6,
    padding: spacing.sm,
    marginBottom: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.accentSilver,
  },
  scenarioLabel: {
    fontSize: 7,
    fontFamily: fonts.heading,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 2,
  },
  scenarioText: {
    fontSize: 9,
    fontFamily: fonts.body,
    color: colors.textSecondary,
    lineHeight: 1.4,
  },
  resultTitle: {
    fontSize: 10,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  legend: {
    flexDirection: "row",
    gap: spacing.sm,
    marginBottom: spacing.sm,
    flexWrap: "wrap",
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  legendDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 7,
    fontFamily: fonts.body,
    color: colors.textMuted,
  },
  statusRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
    justifyContent: "center",
  },
  summaryText: {
    fontSize: 9,
    fontFamily: fonts.body,
    color: colors.textSecondary,
    lineHeight: 1.4,
    marginTop: spacing.sm,
  },
  bottomSection: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  integrationsBox: {
    flex: 1,
  },
  integrationsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.sm,
  },
  ctaBox: {
    flex: 1,
  },
  ctaCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 6,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.accentSilver,
    alignItems: "center",
    height: "100%",
  },
  ctaTitle: {
    fontSize: 12,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    textAlign: "center",
  },
  ctaSubtitle: {
    fontSize: 8,
    fontFamily: fonts.body,
    color: colors.textSecondary,
    textAlign: "center",
    marginBottom: spacing.sm,
  },
  ctaLink: {
    fontSize: 11,
    fontFamily: fonts.mono,
    color: colors.accentSilver,
    textDecoration: "none",
  },
  ctaFeatures: {
    flexDirection: "row",
    gap: spacing.lg,
    marginTop: spacing.md,
  },
  ctaFeature: {
    alignItems: "center",
  },
  ctaFeatureValue: {
    fontSize: 14,
    fontFamily: fonts.heading,
    color: colors.textPrimary,
  },
  ctaFeatureLabel: {
    fontSize: 6,
    fontFamily: fonts.body,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});

const comparisonData = [
  { label: "Openness", baseline: 72, candidate: 68, color: colors.dimensions.openness },
  { label: "Conscientiousness", baseline: 85, candidate: 82, color: colors.dimensions.conscientiousness },
  { label: "Extraversion", baseline: 45, candidate: 52, color: colors.dimensions.extraversion },
  { label: "Agreeableness", baseline: 78, candidate: 75, color: colors.dimensions.agreeableness },
  { label: "Assertiveness", baseline: 60, candidate: 71, color: colors.dimensions.assertiveness },
  { label: "Resilience", baseline: 70, candidate: 68, color: colors.dimensions.resilience },
];

export function CaseStudyPage() {
  return (
    <Page size="A4" style={styles.page}>
      <PageNumber number={3} />

      <SectionHeader
        title="Case Study"
        subtitle="Fine-Tuning Validation"
      />

      {/* Scenario */}
      <View style={pageStyles.scenarioBox}>
        <Text style={pageStyles.scenarioLabel}>Scenario</Text>
        <Text style={pageStyles.scenarioText}>
          A customer support team fine-tunes their LLM to be more helpful and
          empathetic. They use Lindr to validate that the fine-tuned model
          maintains the intended personality profile before deploying to production.
        </Text>
      </View>

      {/* Comparison Results */}
      <Card style={{ padding: spacing.md }}>
        <Text style={pageStyles.resultTitle}>
          Baseline vs. Fine-Tuned Model
        </Text>

        {/* Legend */}
        <View style={pageStyles.legend}>
          <View style={pageStyles.legendItem}>
            <View
              style={[
                pageStyles.legendDot,
                {
                  backgroundColor: "transparent",
                  borderWidth: 1,
                  borderColor: colors.textMuted,
                },
              ]}
            />
            <Text style={pageStyles.legendText}>Baseline</Text>
          </View>
          <View style={pageStyles.legendItem}>
            <View
              style={[pageStyles.legendDot, { backgroundColor: colors.healthy }]}
            />
            <Text style={pageStyles.legendText}>Within tolerance</Text>
          </View>
          <View style={pageStyles.legendItem}>
            <View
              style={[pageStyles.legendDot, { backgroundColor: colors.warning }]}
            />
            <Text style={pageStyles.legendText}>Review</Text>
          </View>
          <View style={pageStyles.legendItem}>
            <View
              style={[pageStyles.legendDot, { backgroundColor: colors.critical }]}
            />
            <Text style={pageStyles.legendText}>Reject</Text>
          </View>
        </View>

        <ComparisonChart data={comparisonData} />

        {/* Status badges */}
        <View style={pageStyles.statusRow}>
          <StatusBadge status="healthy" label="SHIP" />
          <StatusBadge status="warning" label="REVIEW" />
          <StatusBadge status="critical" label="REJECT" />
        </View>
      </Card>

      {/* Result summary */}
      <Text style={pageStyles.summaryText}>
        The fine-tuned model shows a notable increase in{" "}
        <Text style={{ color: colors.warning }}>Assertiveness (+11)</Text>,
        which warrants review. All other dimensions remain within the ±10
        tolerance threshold, indicating the model retained its core personality.
      </Text>

      {/* Bottom section: Integrations + CTA side by side */}
      <View style={pageStyles.bottomSection}>
        {/* Integrations */}
        <View style={pageStyles.integrationsBox}>
          <Text style={styles.label}>Integration Options</Text>
          <View style={pageStyles.integrationsGrid}>
            <IntegrationIcon icon="cli" label="CLI" />
            <IntegrationIcon icon="sdk" label="SDK" />
            <IntegrationIcon icon="cicd" label="CI/CD" />
            <IntegrationIcon icon="gateway" label="Gateway" />
          </View>
        </View>

        {/* CTA */}
        <View style={pageStyles.ctaBox}>
          <View style={pageStyles.ctaCard}>
            <Wordmark size={18} />
            <Text style={pageStyles.ctaTitle}>
              Start Measuring
            </Text>
            <Text style={pageStyles.ctaSubtitle}>
              Free tier: 5 personas, 100 evals/month
            </Text>
            <Link src="https://lindr.io" style={pageStyles.ctaLink}>
              lindr.io
            </Link>
            <View style={pageStyles.ctaFeatures}>
              <View style={pageStyles.ctaFeature}>
                <Text style={pageStyles.ctaFeatureValue}>10</Text>
                <Text style={pageStyles.ctaFeatureLabel}>Dimensions</Text>
              </View>
              <View style={pageStyles.ctaFeature}>
                <Text style={pageStyles.ctaFeatureValue}>4</Text>
                <Text style={pageStyles.ctaFeatureLabel}>Signals</Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      <Footer />
    </Page>
  );
}
