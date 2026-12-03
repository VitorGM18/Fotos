import React from 'react';
import { Dimensions, Image, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { MobileMediaAsset } from '../types/media';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.28;

interface SwipeCardProps {
  asset: MobileMediaAsset;
  isTop: boolean;
  onSwipeComplete: (direction: 'left' | 'right') => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return 'Tamanho indisponível';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function SwipeCard({ asset, isTop, onSwipeComplete }: SwipeCardProps) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  const pan = Gesture.Pan()
    .enabled(isTop)
    .onUpdate((event) => {
      translateX.value = event.translationX;
      translateY.value = event.translationY * 0.25;
    })
    .onEnd((event) => {
      if (event.translationX <= -SWIPE_THRESHOLD) {
        translateX.value = withTiming(-SCREEN_WIDTH * 1.4, { duration: 220 }, () => {
          runOnJS(onSwipeComplete)('left');
        });
      } else if (event.translationX >= SWIPE_THRESHOLD) {
        translateX.value = withTiming(SCREEN_WIDTH * 1.4, { duration: 220 }, () => {
          runOnJS(onSwipeComplete)('right');
        });
      } else {
        translateX.value = withSpring(0, { damping: 16, stiffness: 180 });
        translateY.value = withSpring(0, { damping: 16, stiffness: 180 });
      }
    });

  const cardStyle = useAnimatedStyle(() => {
    const rotate = interpolate(
      translateX.value,
      [-SCREEN_WIDTH / 2, 0, SCREEN_WIDTH / 2],
      [-14, 0, 14]
    );
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { rotate: `${rotate}deg` },
        { scale: isTop ? 1 : 0.95 },
      ],
    };
  });

  const keepOverlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [20, SWIPE_THRESHOLD], [0, 1], 'clamp'),
  }));

  const deleteOverlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-SWIPE_THRESHOLD, -20], [1, 0], 'clamp'),
  }));

  const dateText = new Date(asset.creationTime).toLocaleDateString('pt-BR');

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, cardStyle]}>
        <Image source={{ uri: asset.uri }} style={styles.image} resizeMode="contain" />

        <Animated.View style={[styles.badgeLeft, keepOverlayStyle]}>
          <Text style={[styles.badgeText, { color: '#22C55E' }]}>MANTER</Text>
        </Animated.View>

        <Animated.View style={[styles.badgeRight, deleteOverlayStyle]}>
          <Text style={[styles.badgeText, { color: '#EF4444' }]}>EXCLUIR</Text>
        </Animated.View>

        <View style={styles.metaBar}>
          <Text style={styles.filename} numberOfLines={1}>
            {asset.filename}
          </Text>
          <Text style={styles.metaSub}>
            {formatBytes(asset.sizeBytes)} • {dateText}
          </Text>
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderRadius: 28,
    backgroundColor: '#171A24',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  image: {
    width: '100%',
    height: '100%',
    backgroundColor: '#06070B',
  },
  badgeLeft: {
    position: 'absolute',
    top: 28,
    left: 22,
    borderWidth: 3,
    borderColor: '#22C55E',
    backgroundColor: 'rgba(34,197,94,0.18)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
    transform: [{ rotate: '-12deg' }],
  },
  badgeRight: {
    position: 'absolute',
    top: 28,
    right: 22,
    borderWidth: 3,
    borderColor: '#EF4444',
    backgroundColor: 'rgba(239,68,68,0.18)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
    transform: [{ rotate: '12deg' }],
  },
  badgeText: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
  metaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    backgroundColor: 'rgba(11,13,20,0.82)',
  },
  filename: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  metaSub: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    marginTop: 4,
  },
});
