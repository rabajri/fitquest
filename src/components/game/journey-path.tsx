import { GAME } from '@/constants/game-theme';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline, Text as SvgText } from 'react-native-svg';

type Props = {
  /** Body weight at the start, then at the end of each marker (the last one is the goal). */
  weightsKg: number[];
  weeks: number | null;
  /** Latest weigh-in, drawn as "you are here" on the path. */
  currentKg?: number | null;
  /** Monthly Trials finished: those stops are filled in. */
  stopsDone?: number;
};

const WIDTH = 350;
const HEIGHT = 170;
const LEFT = 25;
const RIGHT = 325;
const BOTTOM_Y = 130;
const TOP_Y = 46;
/** Beyond this many points, only every second weight is drawn so they don't collide. */
const MAX_LABELLED_POINTS = 12;

function formatKg(kg: number) {
  return Number(kg.toFixed(1)).toString();
}

/** Where a weight falls on the path: between the two stops around it. */
function positionFor(kg: number, weightsKg: number[], points: { x: number; y: number }[]) {
  const last = weightsKg.length - 1;
  if (kg >= weightsKg[0]!) return points[0]!;
  if (kg <= weightsKg[last]!) return points[last]!;
  for (let i = 0; i < last; i++) {
    const high = weightsKg[i]!;
    const low = weightsKg[i + 1]!;
    if (kg <= high && kg >= low) {
      const t = high === low ? 0 : (high - kg) / (high - low);
      return {
        x: points[i]!.x + (points[i + 1]!.x - points[i]!.x) * t,
        y: points[i]!.y + (points[i + 1]!.y - points[i]!.y) * t,
      };
    }
  }
  return points[0]!;
}

export function JourneyPath({ weightsKg, weeks, currentKg, stopsDone = 0 }: Props) {
  const count = weightsKg.length;
  if (count < 2) return null;

  const points = weightsKg.map((_, i) => ({
    x: LEFT + ((RIGHT - LEFT) * i) / (count - 1),
    y: BOTTOM_Y - ((BOTTOM_Y - TOP_Y) * i) / (count - 1),
  }));

  const showLabel = (i: number) =>
    count <= MAX_LABELLED_POINTS || i === 0 || i === count - 1 || i % 2 === 0;

  const startKg = weightsKg[0]!;
  const you = currentKg != null ? positionFor(currentKg, weightsKg, points) : null;
  const goalKg = weightsKg[count - 1]!;

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {formatKg(startKg)} kg → {formatKg(goalKg)} kg
        </Text>
        {currentKg != null && <Text style={styles.now}>Now {formatKg(currentKg)} kg</Text>}
        {weeks !== null && <Text style={styles.muted}>{weeks} weeks</Text>}
      </View>

      <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
        <Polyline
          points={points.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke={GAME.colors.border}
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p, i) => {
          const isStart = i === 0;
          const isGoal = i === count - 1 && i > stopsDone;
          const isDone = i > 0 && i <= stopsDone;
          return (
            <Circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={isStart || i === count - 1 ? 8 : 6}
              fill={isStart || isDone ? GAME.colors.primary : isGoal ? GAME.colors.reward : GAME.colors.surface}
              stroke={isStart || isGoal || isDone ? undefined : GAME.colors.textMuted}
              strokeWidth={isStart || isGoal || isDone ? 0 : 2}
            />
          );
        })}
        {points.map((p, i) =>
          showLabel(i) ? (
            <SvgText
              key={`kg-${i}`}
              x={i === count - 1 ? p.x - 3 : p.x}
              y={p.y - 17}
              fontSize={11}
              fontWeight="700"
              fill={GAME.colors.text}
              textAnchor="middle"
            >
              {formatKg(weightsKg[i]!)}
            </SvgText>
          ) : null,
        )}
        {you && (
          <>
            <Circle cx={you.x} cy={you.y} r={12} fill={GAME.colors.primary} opacity={0.25} />
            <Circle cx={you.x} cy={you.y} r={7} fill={GAME.colors.primary} stroke={GAME.colors.text} strokeWidth={2} />
          </>
        )}
        <SvgText x={points[0]!.x} y={158} fontSize={11} fill={GAME.colors.textMuted} textAnchor="middle">
          Start
        </SvgText>
        <SvgText
          x={points[count - 1]!.x - 3}
          y={158}
          fontSize={11}
          fill={GAME.colors.textMuted}
          textAnchor="middle"
        >
          Goal
        </SvgText>
      </Svg>

      <Text style={styles.caption}>
        Each stop on the path is a check-in. Hit enough of that stop's target and you rank up. Miss it and you keep your rank.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: GAME.colors.surface,
    borderWidth: 1,
    borderColor: GAME.colors.border,
    borderRadius: GAME.radius.cardLarge,
    padding: 16,
    gap: 10,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  title: { color: GAME.colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: GAME.colors.textMuted, fontSize: 13 },
  now: { color: GAME.colors.primary, fontSize: 13, fontWeight: '700' },
  caption: { color: GAME.colors.textMuted, fontSize: 13, lineHeight: 19 },
});