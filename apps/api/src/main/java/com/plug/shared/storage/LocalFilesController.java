package com.plug.shared.storage;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import jakarta.servlet.http.HttpServletRequest;

@RestController
@Profile("fake-storage")
class LocalFilesController {
    private static final Path ROOT = Path.of("build", "local-storage");
    private static final Map<String, String> TOKENS = new ConcurrentHashMap<>();

    static void allow(String path, String token) { TOKENS.put(path, token); }

    private static String objectPath(HttpServletRequest req) {
        return req.getRequestURI().substring("/v1/dev/files/".length());
    }

    @PutMapping("/v1/dev/files/**")
    ResponseEntity<Void> put(HttpServletRequest req, @RequestParam String token, @RequestBody byte[] body) throws IOException {
        String path = objectPath(req);
        if (path.contains("..") || !token.equals(TOKENS.remove(path))) return ResponseEntity.status(403).build();
        Path target = ROOT.resolve(path).normalize();
        Files.createDirectories(target.getParent());
        Files.write(target, body);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/v1/dev/files/**")
    ResponseEntity<FileSystemResource> get(HttpServletRequest req) {
        String path = objectPath(req);
        Path target = ROOT.resolve(path).normalize();
        if (path.contains("..") || !Files.exists(target)) return ResponseEntity.notFound().build();
        return ResponseEntity.ok()
            .contentType(MediaTypeFactory.getMediaType(target.getFileName().toString()).orElse(org.springframework.http.MediaType.APPLICATION_OCTET_STREAM))
            .body(new FileSystemResource(target));
    }
}
