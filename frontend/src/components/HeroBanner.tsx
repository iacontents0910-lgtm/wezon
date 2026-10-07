import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withSequence, withTiming, withDelay, Easing } from "react-native-reanimated";
import { radius } from "@/src/theme";

const IMG_RATIO = 797 / 750; // hero_top.jpg height / width
const SHOWN_RATIO = 640 / 750; // visible part (top-aligned crop)
// phone position in the hero image (fractions of width / image height)
const PHONE = { left: 0.403, top: 0.101, width: 0.187, height: 0.288 };
const ORANGE = "#F27A1A"; // brand orange, identical in light & dark themes

/** Login/register hero: the phone between the two people "rings" like an alarm every 3 seconds. */
export function HeroBanner() {
  const [w, setW] = useState(0);
  const shake = useSharedValue(0);
  const glow = useSharedValue(0);

  useEffect(() => {
    const t = { duration: 70, easing: Easing.linear };
    shake.value = withRepeat(withSequence(
      withTiming(1, t), withTiming(-1, t), withTiming(1, t), withTiming(-1, t), withTiming(1, t), withTiming(-1, t),
      withTiming(0, t), withDelay(2510, withTiming(0, { duration: 0 }))), -1);
    glow.value = withRepeat(withSequence(
      withTiming(1, { duration: 250 }), withTiming(0.2, { duration: 250 }), withTiming(1, { duration: 250 }),
      withTiming(0, { duration: 450 }), withDelay(1800, withTiming(0, { duration: 0 }))), -1);
  }, [shake, glow]);

  const phoneStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${shake.value * 5}deg` }, { scale: 1 + Math.abs(shake.value) * 0.04 }] }));
  const haloStyle = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 1 + glow.value * 0.12 }] }));

  const imgH = w * IMG_RATIO;
  const box = { left: PHONE.left * w, top: PHONE.top * imgH, width: PHONE.width * w, height: PHONE.height * imgH };
  return (
    <View testID="hero-banner" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: "100%", aspectRatio: 1 / SHOWN_RATIO, borderRadius: radius.lg, overflow: "hidden" }}>
      <Image source={require("../../assets/brand/hero_top.jpg")} style={{ position: "absolute", top: 0, left: 0, width: w, height: imgH }} contentFit="cover" />
      {w > 0 ? (
        <>
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: box.left - 8, top: box.top - 8, width: box.width + 16, height: box.height + 16,
            borderRadius: 22, borderWidth: 3, borderColor: ORANGE, backgroundColor: "rgba(242,122,26,0.18)",
            shadowColor: ORANGE, shadowOpacity: 0.9, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } }, haloStyle]} />
          <Animated.View pointerEvents="none" style={[{ position: "absolute", ...box }, phoneStyle]} testID="hero-phone">
            <Image source={require("../../assets/brand/phone.png")} style={{ width: "100%", height: "100%" }} contentFit="fill" />
          </Animated.View>
        </>
      ) : null}
    </View>
  );
}
