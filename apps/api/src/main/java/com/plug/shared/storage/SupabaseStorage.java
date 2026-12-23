package com.plug.shared.storage;

import java.time.Duration;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
@Profile("!fake-storage")
class SupabaseStorage implements StorageService {
    private final String baseUrl;
    private final boolean imageTransforms;
    private final RestClient http;

    SupabaseStorage(@Value("${plug.supabase.url}") String baseUrl, @Value("${plug.supabase.service-role-key}") String key,
                    @Value("${plug.supabase.image-transforms:false}") boolean imageTransforms) {
        this.baseUrl = baseUrl.replaceAll("/$", "");
        this.imageTransforms = imageTransforms;
        this.http = RestClient.builder()
            .baseUrl(this.baseUrl + "/storage/v1")
            .defaultHeader("Authorization", "Bearer " + key)
            .defaultHeader("apikey", key)
            .build();
    }

    @Override
    @SuppressWarnings("unchecked")
    public SignedUpload signedUpload(Bucket bucket, String path, String contentType) {
        Map<String, Object> res = http.post().uri("/object/upload/sign/{bucket}/{path}", bucket.id, path)
            .contentType(MediaType.APPLICATION_JSON).body(Map.of()).retrieve().body(Map.class);
        String url = baseUrl + "/storage/v1" + res.get("url");
        String objectPath = bucket.id + "/" + path;
        return new SignedUpload(url, objectPath, bucket == Bucket.PUBLIC ? publicUrl(objectPath, null) : null, "PUT");
    }

    @Override
    public String publicUrl(String path, Integer width) {
        if (path == null) return null;
        if (path.startsWith("http")) return path;
        // Resizing needs Supabase image transformations (Pro plan); without them the original is served.
        if (width == null || !imageTransforms) return baseUrl + "/storage/v1/object/public/" + path;
        return baseUrl + "/storage/v1/render/image/public/" + path + "?width=" + width + "&quality=80&resize=cover";
    }

    @Override
    @SuppressWarnings("unchecked")
    public String signedDownload(String path, Duration ttl) {
        String[] parts = path.split("/", 2);
        Map<String, Object> res = http.post().uri("/object/sign/{bucket}/{path}", parts[0], parts[1])
            .contentType(MediaType.APPLICATION_JSON).body(Map.of("expiresIn", ttl.toSeconds()))
            .retrieve().body(Map.class);
        return baseUrl + "/storage/v1" + res.get("signedURL");
    }
}
