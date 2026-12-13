import { GAME } from '@/constants/game-theme';
import { daysBetween } from '@/engine';
import { parseLocalDate } from '@/lib/plan-builder';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

type Props = {
  startKg: number;
  targetKg: number;
  startDate: string;
  endDate: string;
  weighIns: { date: string; kg: number }[];
  /** Weight as shown to the user, e.g. "78.5 kg" or "173 lb". */
  formatWeight: (kg: number) => string;
};

const WIDTH = 350;
const HEIGHT = 210;
const LEFT = 52;
const RIGHT = 336;
const TOP = 16;
const BOTTOM = 176;

function shortDate(date: string) {
  return parseLocalDate(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** The planned straight line from start to goal, with the real weigh-ins drawn over it. */
export function WeightChart({ startKg, targetKg, startDate, endDate, weighIns, formatWeight }: Props) {
  const lastDate = weighIns.length ? weighIns[weighIns.length - 1]!.date : startDate;
  const totalDays = Math.max(daysBetween(startDate, endDate), daysBetween(startDate, lastDate), 1);

  const kgs = [startKg, targetKg, ...weighIns.map((w) => w.kg)];
  const maxKg = Math.max(...kgs) + 0.5;
  const minKg = Math.min(...kgs) - 0.5;

  const x = (date: string) => LEFT + ((RIGHT - LEFT) * Math.max(daysBetween(startDate, date), 0)) / totalDays;
  const y = (kg: number) => TOP + ((BOTTOM - TOP) * (maxKg - kg)) / (maxKg - minKg);

  const real = weighIns.map((w) => ({ x: x(w.date), y: y(w.kg) }));

  return (
    <View style={styles.panel}>
      <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        {/* Weight labels on the left */}
        {[maxKg - 0.5, targetKg].map((kg) => (
          <SvgText
            key={kg}
            x={LEFT - 8}
            y={y(kg) + 4}
            fontSize={10}
            fill={GAME.colors.textMuted}
            textAnchor="end">
            {formatWeight(kg)}
          </SvgText>
        ))}
        <Line x1={LEFT} y1={y(targetKg)} x2={RIGHT} y2={y(targetKg)} stroke={GAME.colors.border} strokeWidth={1} />

        {/* The plan */}
        <Line
          x1={x(startDate)}
          y1={y(startKg)}
          x2={x(endDate)}
          y2={y(targetKg)}
          stroke={GAME.colors.textMuted}
          strokeWidth={2}
          strokeDasharray="6 5"
        />
        <Circle cx={x(endDate)} cy={y(targetKg)} r={6} fill={GAME.colors.reward} />

        {/* Real weigh-ins */}
        {real.length > 1 && (
          <Polyline
            points={real.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={GAME.colors.primary}
            strokeWidth={3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
        {real.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={i === real.length - 1 ? 6 : 4} fill={GAME.colors.primary} />
        ))}

        {/* Dates along the bottom */}
        <SvgText x={LEFT} y={BOTTOM + 22} fontSize={10} fill={GAME.colors.textMuted} textAnchor="start">
          {shortDate(startDate)}
        </SvgText>
        <SvgText x={RIGHT} y={BOTTOM + 22} fontSize={10} fill={GAME.colors.textMuted} textAnchor="end">
          {shortDate(endDate)}
        </SvgText>
      </Svg>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, styles.swatchPlan]} />
          <Text style={styles.legendText}>Plan</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, styles.swatchReal]} />
          <Text style={styles.legendText}>Your weigh-ins</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, styles.dotGoal]} />
          <Text style={styles.legendText}>Goal</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: GAME.colors.surface,
    borderWidth: 1,
    borderColor: GAME.colors.border,
    borderRadius: GAME.radius.cardLarge,
    padding: 12,
    gap: 6,
  },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { color: GAME.colors.textMuted, fontSize: 12 },
  swatch: { width: 16, height: 3, borderRadius: 2 },
  swatchPlan: { backgroundColor: GAME.colors.textMuted },
  swatchReal: { backgroundColor: GAME.colors.primary },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dotGoal: { backgroundColor: GAME.colors.reward },
});
