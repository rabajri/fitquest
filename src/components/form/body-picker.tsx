import { BODY_AREAS, BODY_IMAGE_SIZE, type BodyView, polygonPoints, polygonsPath } from '@/components/form/body-shapes';
import { Option, OptionRow } from '@/components/form/form-ui';
import { WELCOME } from '@/constants/welcome-theme';
import { BODY_ZONES } from '@/engine';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, Path, Polygon } from 'react-native-svg';

const PICTURES: Record<BodyView, number> = {
  front: require('../../../assets/images/body-front.png'),
  back: require('../../../assets/images/body-back.png'),
};

/** How big the figure is on screen. The tap areas scale with it. */
const FIGURE_WIDTH = 270;
const FIGURE_HEIGHT = Math.round((FIGURE_WIDTH * BODY_IMAGE_SIZE.height) / BODY_IMAGE_SIZE.width);

/** The spotlight look. When something is picked, the rest of the body dims and the picked muscles glow. */
const LIT = {
  /** How bright the rest of the body is while something is picked (1 = normal). */
  dimmedOpacity: 0.3,
  glowColor: WELCOME.accent,
  glowWidth: 12,
  glowOpacity: 0.28,
  rimWidth: 3,
} as const;

type Props = {
  /** Ids of the picked zones. Empty means "full body, no focus". */
  selected: string[];
  onToggle: (zoneId: string) => void;
  onClear: () => void;
};

/** A muscle chart: tap a muscle to light it up. Front/back flip shows the other muscles. */
export function BodyPicker({ selected, onToggle, onClear }: Props) {
  const [view, setView] = useState<BodyView>('front');
  const areas = BODY_AREAS[view];
  const pickedPolygons = Object.entries(areas).flatMap(([zoneId, polygons]) =>
    selected.includes(zoneId) ? polygons : []
  );
  const anyPicked = pickedPolygons.length > 0;

  return (
    <View style={styles.wrap}>
      <OptionRow>
        <Option label="Front" grow selected={view === 'front'} onPress={() => setView('front')} />
        <Option label="Back" grow selected={view === 'back'} onPress={() => setView('back')} />
      </OptionRow>

      <View style={styles.stage}>
        <View style={{ width: FIGURE_WIDTH, height: FIGURE_HEIGHT }}>
          <Image
            source={PICTURES[view]}
            style={[StyleSheet.absoluteFill, { opacity: anyPicked ? LIT.dimmedOpacity : 1 }]}
            contentFit="contain"
          />
          <Svg
            style={StyleSheet.absoluteFill}
            width={FIGURE_WIDTH}
            height={FIGURE_HEIGHT}
            viewBox={`0 0 ${BODY_IMAGE_SIZE.width} ${BODY_IMAGE_SIZE.height}`}>
            <Defs>
              <ClipPath id="picked">
                {/* Always present (an empty shape when nothing is picked): adding and removing it crashed Android */}
                <Path d={anyPicked ? polygonsPath(pickedPolygons) : 'M0 0 Z'} />
              </ClipPath>
            </Defs>
            {/* The picked muscles, shown again at full brightness on top of the dimmed body */}
            <G clipPath="url(#picked)" opacity={anyPicked ? 1 : 0}>
              <SvgImage
                href={PICTURES[view]}
                width={BODY_IMAGE_SIZE.width}
                height={BODY_IMAGE_SIZE.height}
                preserveAspectRatio="xMidYMid meet"
              />
            </G>
            {pickedPolygons.map((poly, i) => (
              <G key={`${view}-${i}`}>
                <Polygon
                  points={polygonPoints(poly)}
                  fill="none"
                  stroke={LIT.glowColor}
                  strokeWidth={LIT.glowWidth}
                  strokeOpacity={LIT.glowOpacity}
                  strokeLinejoin="round"
                />
                <Polygon
                  points={polygonPoints(poly)}
                  fill="none"
                  stroke={LIT.glowColor}
                  strokeWidth={LIT.rimWidth}
                  strokeLinejoin="round"
                />
              </G>
            ))}
            {/* Nearly invisible shapes that catch the taps */}
            {Object.entries(areas).flatMap(([zoneId, polygons]) =>
              polygons.map((poly, i) => (
                <Polygon
                  key={`tap-${zoneId}-${i}`}
                  points={polygonPoints(poly)}
                  fill="#000000"
                  fillOpacity={0.001}
                  onPress={() => onToggle(zoneId)}
                />
              ))
            )}
          </Svg>
        </View>
      </View>

      <Text style={styles.hint}>
        {selected.length === 0 ? 'Tap the muscles you want to focus on' : `${selected.length} chosen`}
      </Text>

      <OptionRow>
        <Option label="Full body (no focus)" grow selected={selected.length === 0} onPress={onClear} />
      </OptionRow>
      {selected.length > 0 && (
        <OptionRow>
          {BODY_ZONES.filter((zone) => selected.includes(zone.id)).map((zone) => (
            <Option key={zone.id} label={`${zone.label}  ✕`} selected onPress={() => onToggle(zone.id)} />
          ))}
        </OptionRow>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  stage: {
    alignItems: 'center',
    backgroundColor: WELCOME.background,
    borderColor: WELCOME.cardBorder,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 12,
  },
  hint: { color: WELCOME.textMuted, fontSize: 13, textAlign: 'center' },
});
