package com.plug.shared.storage;

import java.time.Duration;

/** Supabase Storage in production; local disk in the "fake-storage" profile. */
public interface StorageService {
    /** A URL the client PUTs the file to directly. */
    SignedUpload signedUpload(Bucket bucket, String path, String contentType);

    /** Public URL for photos, resized by Supabase image transforms when width is given. */
    String publicUrl(String path, Integer width);

    /** Short-lived URL for private documents (ID checks, licences) shown to admins. */
    String signedDownload(String path, Duration ttl);

    enum Bucket {
        PUBLIC("public"), PRIVATE("private");
        public final String id;
        Bucket(String id) { this.id = id; }
    }

    record SignedUpload(String uploadUrl, String path, String publicUrl, String method) {}
}
