package com.plug.shared.storage;

import com.plug.shared.error.ApiException;
import com.plug.shared.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Issues signed upload URLs after checking file type and size. Files go straight from the device to storage. */
@RestController
@Tag(name = "Uploads")
public class UploadController {
    public enum Purpose { avatar, business_photo, site_photo, service_photo, product_photo, review_photo, message_attachment, id_document, selfie, licence, food_registration }

    private static final Set<String> IMAGES = Set.of("image/jpeg", "image/png", "image/webp", "image/heic");
    private static final Set<String> DOCUMENTS = Set.of("image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf");
    private static final Map<String, String> EXT = Map.of("image/jpeg", "jpg", "image/png", "png", "image/webp", "webp",
        "image/heic", "heic", "application/pdf", "pdf");
    static final long MAX_IMAGE = 10L * 1024 * 1024;
    static final long MAX_DOCUMENT = 15L * 1024 * 1024;

    private final StorageService storage;

    public UploadController(StorageService storage) { this.storage = storage; }

    public record UploadRequest(@NotNull Purpose purpose, @NotBlank String contentType, @Positive long size) {}

    @PostMapping("/v1/uploads")
    @Operation(summary = "Get a signed URL to upload a photo or document")
    public StorageService.SignedUpload create(@Valid @RequestBody UploadRequest req) {
        boolean privateDoc = switch (req.purpose()) {
            case id_document, selfie, licence, food_registration -> true;
            default -> false;
        };
        Set<String> allowed = privateDoc ? DOCUMENTS : IMAGES;
        if (!allowed.contains(req.contentType())) {
            throw ApiException.badRequest("unsupported-file-type", "Use " + String.join(", ", allowed));
        }
        long max = privateDoc ? MAX_DOCUMENT : MAX_IMAGE;
        if (req.size() > max) throw ApiException.badRequest("file-too-large", "Files must be under " + max / (1024 * 1024) + " MB");
        String path = req.purpose() + "/" + CurrentUser.id() + "/" + UUID.randomUUID() + "." + EXT.get(req.contentType());
        return storage.signedUpload(privateDoc ? StorageService.Bucket.PRIVATE : StorageService.Bucket.PUBLIC, path, req.contentType());
    }
}
