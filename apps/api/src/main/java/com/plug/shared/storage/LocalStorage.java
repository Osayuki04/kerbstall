package com.plug.shared.storage;

import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Fake storage: files are PUT to the API itself and kept under build/local-storage. */
@Component
@Profile("fake-storage")
public class LocalStorage implements StorageService {
    private final String publicBase;

    public LocalStorage(@Value("${plug.public-api-url}") String publicBase) { this.publicBase = publicBase.replaceAll("/$", ""); }

    @Override
    public SignedUpload signedUpload(Bucket bucket, String path, String contentType) {
        String objectPath = bucket.id + "/" + path;
        String token = UUID.randomUUID().toString();
        LocalFilesController.allow(objectPath, token);
        return new SignedUpload(publicBase + "/v1/dev/files/" + objectPath + "?token=" + token, objectPath,
            bucket == Bucket.PUBLIC ? publicUrl(objectPath, null) : null, "PUT");
    }

    @Override
    public String publicUrl(String path, Integer width) {
        if (path == null) return null;
        if (path.startsWith("http")) return path;
        return publicBase + "/v1/dev/files/" + path;
    }

    @Override
    public String signedDownload(String path, Duration ttl) { return publicUrl(path, null); }
}
