import React from "react";
import { Image } from "expo-image";

/** Official KWABO circular logo. `size` = diameter in px. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Image
      source={require("../../assets/brand/logo_256.png")}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      contentFit="contain"
      accessibilityLabel="KWABO"
      testID="app-logo"
    />
  );
}
