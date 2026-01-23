import { View, Text, Svg, Path, Circle, Rect, G, Image, StyleSheet } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";
import { colors, styles, spacing, fonts, dimensionData } from "./styles";

// Lindr aperture logo as SVG paths (recreated from the actual logo)
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {/* Aperture blades forming an eye shape */}
      <G fill={colors.accentSilver}>
        {/* Top blade */}
        <Path d="M50 5 L75 25 L50 35 L25 25 Z" />
        {/* Top right blade */}
        <Path d="M80 20 L95 50 L75 55 L65 30 Z" />
        {/* Bottom right blade */}
        <Path d="M95 55 L75 85 L55 70 L75 50 Z" />
        {/* Bottom blade */}
        <Path d="M70 85 L50 95 L30 85 L50 65 Z" />
        {/* Bottom left blade */}
        <Path d="M25 80 L5 55 L30 50 L40 70 Z" />
        {/* Top left blade */}
        <Path d="M5 45 L25 15 L45 35 L25 50 Z" />
        {/* Center circle (eye) */}
        <Circle cx="50" cy="50" r="12" />
      </G>
    </Svg>
  );
}

// Wordmark
export function Wordmark({ size = 20 }: { size?: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Logo size={size} />
      <Text
        style={{
          fontSize: size * 0.9,
          fontFamily: fonts.heading,
          color: colors.textPrimary,
          letterSpacing: 2,
        }}
      >
        LINDR
      </Text>
    </View>
  );
}

// Gradient accent line
export function GradientLine({ width = "100%" }: { width?: string | number }) {
  return (
    <View
      style={{
        width,
        height: 3,
        backgroundColor: colors.accentSilver,
        opacity: 0.4,
        marginVertical: spacing.lg,
        borderRadius: 2,
      }}
    />
  );
}

// Card component
export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: Style;
}) {
  return <View style={style ? [styles.card, style] : styles.card}>{children}</View>;
}

// Small card
export function CardSmall({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: Style;
}) {
  return <View style={style ? [styles.cardSmall, style] : styles.cardSmall}>{children}</View>;
}

// Dimension pill
const pillStyles = StyleSheet.create({
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: {
    fontSize: 7,
    fontFamily: fonts.heading,
    color: colors.background,
    letterSpacing: 0.5,
  },
});

export function DimensionPill({
  dimension,
}: {
  dimension: (typeof dimensionData)[number];
}) {
  return (
    <View style={[pillStyles.pill, { backgroundColor: dimension.color }]}>
      <Text style={pillStyles.pillText}>{dimension.abbrev}</Text>
    </View>
  );
}

// Horizontal bar chart
const barStyles = StyleSheet.create({
  barContainer: {
    marginBottom: 8,
  },
  barRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  barLabel: {
    width: 70,
    fontSize: 9,
    fontFamily: fonts.body,
    color: colors.textSecondary,
  },
  barTrack: {
    flex: 1,
    height: 12,
    backgroundColor: colors.cardBgLight,
    borderRadius: 3,
    overflow: "hidden",
    marginRight: 8,
  },
  barFill: {
    height: "100%",
    borderRadius: 3,
  },
  barValue: {
    width: 32,
    fontSize: 9,
    fontFamily: fonts.mono,
    color: colors.textPrimary,
    textAlign: "right",
  },
});

export function BarChart({
  data,
}: {
  data: { label: string; value: number; color: string }[];
}) {
  return (
    <View>
      {data.map((item, i) => (
        <View key={i} style={barStyles.barRow}>
          <Text style={barStyles.barLabel}>{item.label}</Text>
          <View style={barStyles.barTrack}>
            <View
              style={[
                barStyles.barFill,
                {
                  width: `${item.value}%`,
                  backgroundColor: item.color,
                },
              ]}
            />
          </View>
          <Text style={barStyles.barValue}>{item.value}%</Text>
        </View>
      ))}
    </View>
  );
}

// Comparison chart (before/after dots)
const comparisonStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    paddingVertical: 4,
  },
  label: {
    width: 90,
    fontSize: 9,
    fontFamily: fonts.body,
    color: colors.textSecondary,
  },
  track: {
    flex: 1,
    height: 2,
    backgroundColor: colors.border,
    position: "relative",
    marginHorizontal: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    position: "absolute",
    top: -4,
  },
  values: {
    width: 60,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  value: {
    fontSize: 8,
    fontFamily: fonts.mono,
  },
});

export function ComparisonChart({
  data,
}: {
  data: {
    label: string;
    baseline: number;
    candidate: number;
    color: string;
  }[];
}) {
  return (
    <View>
      {data.map((item, i) => {
        const drift = Math.abs(item.candidate - item.baseline);
        const status =
          drift <= 5
            ? colors.healthy
            : drift <= 10
              ? colors.warning
              : colors.critical;

        return (
          <View key={i} style={comparisonStyles.row}>
            <Text style={comparisonStyles.label}>{item.label}</Text>
            <View style={comparisonStyles.track}>
              {/* Baseline dot (hollow) */}
              <View
                style={[
                  comparisonStyles.dot,
                  {
                    left: `${item.baseline}%`,
                    backgroundColor: "transparent",
                    borderWidth: 2,
                    borderColor: colors.textMuted,
                  },
                ]}
              />
              {/* Candidate dot (filled) */}
              <View
                style={[
                  comparisonStyles.dot,
                  {
                    left: `${item.candidate}%`,
                    backgroundColor: status,
                  },
                ]}
              />
            </View>
            <View style={comparisonStyles.values}>
              <Text
                style={[comparisonStyles.value, { color: colors.textMuted }]}
              >
                {item.baseline}
              </Text>
              <Text style={[comparisonStyles.value, { color: status }]}>
                {item.candidate}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// Status badge
const badgeStyles = StyleSheet.create({
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  badgeText: {
    fontSize: 9,
    fontFamily: fonts.heading,
  },
});

export function StatusBadge({
  status,
  label,
}: {
  status: "healthy" | "warning" | "critical";
  label: string;
}) {
  const statusColors = {
    healthy: colors.healthy,
    warning: colors.warning,
    critical: colors.critical,
  };

  const bgOpacity = {
    healthy: "rgba(16, 185, 129, 0.15)",
    warning: "rgba(245, 158, 11, 0.15)",
    critical: "rgba(239, 68, 68, 0.15)",
  };

  return (
    <View style={[badgeStyles.badge, { backgroundColor: bgOpacity[status] }]}>
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: statusColors[status],
        }}
      />
      <Text style={[badgeStyles.badgeText, { color: statusColors[status] }]}>
        {label}
      </Text>
    </View>
  );
}

// Integration icon box
const iconBoxStyles = StyleSheet.create({
  box: {
    width: 70,
    height: 60,
    backgroundColor: colors.cardBg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  iconLabel: {
    fontSize: 8,
    fontFamily: fonts.heading,
    color: colors.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});

export function IntegrationIcon({
  label,
  icon,
}: {
  label: string;
  icon: "cli" | "sdk" | "cicd" | "gateway";
}) {
  const icons = {
    cli: (
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path
          d="M4 17l6-5-6-5M12 19h8"
          stroke={colors.accentSilver}
          strokeWidth="2"
          fill="none"
        />
      </Svg>
    ),
    sdk: (
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path
          d="M16 18l6-6-6-6M8 6l-6 6 6 6"
          stroke={colors.accentSilver}
          strokeWidth="2"
          fill="none"
        />
      </Svg>
    ),
    cicd: (
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Circle
          cx="12"
          cy="12"
          r="8"
          stroke={colors.accentSilver}
          strokeWidth="2"
          fill="none"
        />
        <Path
          d="M12 8v8M8 12h8"
          stroke={colors.accentSilver}
          strokeWidth="2"
        />
      </Svg>
    ),
    gateway: (
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Rect
          x="3"
          y="3"
          width="18"
          height="18"
          rx="2"
          stroke={colors.accentSilver}
          strokeWidth="2"
          fill="none"
        />
        <Path
          d="M9 12h6M12 9v6"
          stroke={colors.accentSilver}
          strokeWidth="2"
        />
      </Svg>
    ),
  };

  return (
    <View style={iconBoxStyles.box}>
      {icons[icon]}
      <Text style={iconBoxStyles.iconLabel}>{label}</Text>
    </View>
  );
}

// Section header
export function SectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text style={styles.label}>{title}</Text>
      {subtitle && (
        <Text style={[styles.h2, { marginTop: 4, marginBottom: 0 }]}>
          {subtitle}
        </Text>
      )}
      <View style={styles.gradientLineShort} />
    </View>
  );
}

// Quote block
const quoteStyles = StyleSheet.create({
  container: {
    backgroundColor: colors.cardBg,
    borderRadius: 8,
    padding: spacing.lg,
    borderLeftWidth: 3,
    borderLeftColor: colors.accentSilver,
  },
  text: {
    fontSize: 14,
    fontFamily: fonts.body,
    color: colors.textPrimary,
    fontStyle: "italic",
    lineHeight: 1.5,
  },
});

export function QuoteBlock({ text }: { text: string }) {
  return (
    <View style={quoteStyles.container}>
      <Text style={quoteStyles.text}>"{text}"</Text>
    </View>
  );
}

// Footer
export function Footer({ showLogo = true }: { showLogo?: boolean }) {
  return (
    <View style={styles.footer}>
      {showLogo ? (
        <Wordmark size={12} />
      ) : (
        <Text style={styles.footerText}>lindr.dev</Text>
      )}
      <Text style={styles.footerText}>© 2025 Lindr</Text>
    </View>
  );
}

// Page number
export function PageNumber({ number }: { number: number }) {
  return (
    <Text style={styles.pageNumber}>
      {String(number).padStart(2, "0")}
    </Text>
  );
}

// Flow diagram component
const flowStyles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.md,
  },
  step: {
    alignItems: "center",
    width: 80,
  },
  stepCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.cardBgLight,
    borderWidth: 2,
    borderColor: colors.accentSilver,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  stepNumber: {
    fontSize: 14,
    fontFamily: fonts.heading,
    color: colors.accentSilver,
  },
  stepLabel: {
    fontSize: 8,
    fontFamily: fonts.heading,
    color: colors.textSecondary,
    textAlign: "center",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  arrow: {
    flex: 1,
    height: 2,
    backgroundColor: colors.border,
    marginHorizontal: -10,
    marginTop: -20,
  },
});

export function FlowDiagram({
  steps,
}: {
  steps: { number: number; label: string }[];
}) {
  return (
    <View style={flowStyles.container}>
      {steps.map((step, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", flex: 1 }}>
          <View style={flowStyles.step}>
            <View style={flowStyles.stepCircle}>
              <Text style={flowStyles.stepNumber}>{step.number}</Text>
            </View>
            <Text style={flowStyles.stepLabel}>{step.label}</Text>
          </View>
          {i < steps.length - 1 && <View style={flowStyles.arrow} />}
        </View>
      ))}
    </View>
  );
}
