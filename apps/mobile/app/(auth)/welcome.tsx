import { router } from "expo-router";
import { useRef, useState } from "react";
import { Dimensions, FlatList, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { Button, T, colors } from "@/components/ui";

/** C01 Welcome and C02 carousel: three short reasons over photos (Unsplash, bundled so they show offline), then get started or log in. */
const SLIDES = [
  { image: require("../../assets/onboarding/book.jpg"), title: "Book trusted local pros in a few taps.", body: "Hair, nails, barbers, trainers and more. See real work, real prices and real availability." },
  { image: require("../../assets/onboarding/food.jpg"), title: "Order from home cooks near you.", body: "Weekly menus from people in your area. Pay ahead, collect when it is ready." },
  { image: require("../../assets/onboarding/business.jpg"), title: "Run your own business on Kerbstall.", body: "Bookings, orders, deposits and reminders in one place. Free to start." },
];

export default function Welcome() {
  const width = Dimensions.get("window").width;
  const [page, setPage] = useState(0);
  const list = useRef<FlatList>(null);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1, backgroundColor: colors.inverse, overflow: "hidden" }}>
        <Image source={SLIDES[page]!.image} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={300} accessibilityIgnoresInvertColors />
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 140, backgroundColor: "rgba(0,0,0,0.28)" }} />
        <SafeAreaView edges={["top"]} style={{ paddingHorizontal: 24, paddingTop: 12 }}>
          <T v="title" tone="white" style={{ fontFamily: "Geist_700Bold", letterSpacing: -0.6 }}>plug</T>
        </SafeAreaView>
      </View>
      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flexGrow: 0 }}
        renderItem={({ item }) => (
          <View style={{ width, paddingHorizontal: 24, paddingTop: 28, gap: 10 }}>
            <T v="title" style={{ fontSize: 26, lineHeight: 32, fontFamily: "Geist_700Bold", letterSpacing: -0.6 }}>{item.title}</T>
            <T tone="ink2">{item.body}</T>
          </View>
        )}
      />
      <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 24, paddingVertical: 16 }} accessibilityLabel={`Page ${page + 1} of ${SLIDES.length}`}>
        {SLIDES.map((s, i) => <View key={s.title} style={{ width: i === page ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: i === page ? colors.accent : colors.line }} />)}
      </View>
      <SafeAreaView edges={["bottom"]} style={{ paddingHorizontal: 24, paddingBottom: 12, gap: 10 }}>
        <Button testID="get-started" title="Get started" onPress={() => router.push("/(auth)/create-account")} />
        <Button title="I already have an account" kind="secondary" onPress={() => router.push("/(auth)/log-in")} />
      </SafeAreaView>
    </View>
  );
}
