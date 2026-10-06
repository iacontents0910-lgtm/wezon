import React from "react";
import { View } from "react-native";
import { Text } from "@/src/components/ui";
import { useTheme, fonts } from "@/src/theme";

export function Logo({ size = 26, color }: { size?: number; color?: string }) {
  const { colors } = useTheme();
  const c = color || colors.brand;
  const ring = size * 0.72;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Text style={{ fontFamily: fonts.displayBold, fontSize: size, color: c, letterSpacing: -1 }}>KWAB</Text>
      <View
        style={{
          width: ring,
          height: ring,
          borderRadius: ring / 2,
          borderWidth: size * 0.16,
          borderColor: c,
          alignItems: "center",
          justifyContent: "center",
          marginLeft: 1,
        }}
      >
        <View style={{ width: ring * 0.3, height: ring * 0.3, borderRadius: 2, backgroundColor: colors.accentPrimary }} />
      </View>
    </View>
  );
}
