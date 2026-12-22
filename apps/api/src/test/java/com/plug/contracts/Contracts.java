package com.plug.contracts;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

/** Reads a recorded provider response from src/test/resources/contracts. */
public final class Contracts {
    private Contracts() {}

    public static String fixture(String path) {
        try (InputStream in = Contracts.class.getResourceAsStream("/contracts/" + path)) {
            if (in == null) throw new IllegalArgumentException("missing fixture " + path);
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
