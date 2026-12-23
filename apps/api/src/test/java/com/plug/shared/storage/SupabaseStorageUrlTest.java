package com.plug.shared.storage;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SupabaseStorageUrlTest {
    @Test
    void servesTheOriginalWhenImageTransformsAreOff() {
        var storage = new SupabaseStorage("https://abc.supabase.co/", "key", false);
        assertThat(storage.publicUrl("public/b/1.jpg", 800)).isEqualTo("https://abc.supabase.co/storage/v1/object/public/public/b/1.jpg");
    }

    @Test
    void resizesWhenImageTransformsAreOn() {
        var storage = new SupabaseStorage("https://abc.supabase.co", "key", true);
        assertThat(storage.publicUrl("public/b/1.jpg", 800))
            .isEqualTo("https://abc.supabase.co/storage/v1/render/image/public/public/b/1.jpg?width=800&quality=80&resize=cover");
        assertThat(storage.publicUrl("public/b/1.jpg", null)).isEqualTo("https://abc.supabase.co/storage/v1/object/public/public/b/1.jpg");
        assertThat(storage.publicUrl("https://cdn.example/x.jpg", 800)).isEqualTo("https://cdn.example/x.jpg");
    }
}
