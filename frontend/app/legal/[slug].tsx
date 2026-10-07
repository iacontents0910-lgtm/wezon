import React from "react";
import { View, ActivityIndicator } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { LegalDocument } from "@/src/components/LegalDocument";
import { api } from "@/src/api";
import { useTheme } from "@/src/theme";

export default function LegalPage() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ["legal", slug], queryFn: () => api.get(`/legal/${slug}`) });
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Informations légales" back />
      {q.data ? <LegalDocument doc={q.data} /> : <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} />}
    </View>
  );
}
