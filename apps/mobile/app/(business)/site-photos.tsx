import { Alert, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { ImagePlus, X } from "lucide-react-native";
import { errorText } from "@/components/biz";
import { choosePhotoSource, useSaveDraft, useSite, useUploadSitePhoto, type SiteDoc } from "@/components/SiteDesign";
import { Async, Button, Header, Screen, Section, T, colors } from "@/components/ui";
import { useBiz } from "@/lib/biz";

/** The site's photo library: add photos from the phone, remove ones no longer wanted. Sections choose from these. */
export default function SitePhotos() {
  const site = useSite();
  const save = useSaveDraft();
  const upload = useUploadSitePhoto();
  const { business } = useBiz();
  const own = [business?.coverUrl, ...(business?.photos ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  const add = () => choosePhotoSource((camera) => upload.mutate({ camera }, { onError: (e) => Alert.alert("Photo did not upload", errorText(e)) }));
  return (
    <Screen bottom={<Button title="Add a photo" icon={ImagePlus} loading={upload.isPending} onPress={add} testID="add-photo" />}>
      <Header title="Photos" />
      <Async q={site}>
        {(s) => {
          const doc = (s.draft ?? {}) as SiteDoc;
          const media = doc.media ?? [];
          return (
            <>
              <Section title="On your site">
                {media.length ? (
                  <Grid photos={media} onRemove={(url) => Alert.alert("Remove this photo?", "Sections using it will choose another.", [
                    { text: "Keep", style: "cancel" },
                    { text: "Remove", style: "destructive", onPress: () => save.mutate({ ...doc, media: media.filter((m) => m !== url) }) },
                  ])} />
                ) : (
                  <T v="small" tone="ink2">Photos you add here can go in any section: headers, galleries, before and after.</T>
                )}
              </Section>
              {own.length > 0 && (
                <Section title="From your business">
                  <T v="small" tone="ink2">Your cover and profile photos. Change them under Details.</T>
                  <Grid photos={own} />
                </Section>
              )}
              {save.isError && <T v="small" tone="danger" accessibilityRole="alert">{errorText(save.error)}</T>}
            </>
          );
        }}
      </Async>
    </Screen>
  );
}

function Grid({ photos, onRemove }: { photos: string[]; onRemove?: (url: string) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {photos.map((src) => (
        <View key={src} style={{ width: "31.5%", aspectRatio: 1, borderRadius: 10, overflow: "hidden", backgroundColor: colors.surface }}>
          <Image source={{ uri: src }} style={{ width: "100%", height: "100%" }} contentFit="cover" accessibilityIgnoresInvertColors />
          {onRemove && (
            <Pressable accessibilityRole="button" accessibilityLabel="Remove this photo" onPress={() => onRemove(src)} hitSlop={6}
              style={{ position: "absolute", top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" }}>
              <X size={16} color={colors.white} strokeWidth={2} />
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}
