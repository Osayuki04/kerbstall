package com.plug.shared.security;

/** Prints a new private signing key for AUTH_SIGNING_KEY: ./gradlew authKey. Keep it secret; store it in Secrets Manager. */
public final class NewSigningKey {
    private NewSigningKey() {}

    public static void main(String[] args) throws Exception {
        System.out.println(TokenKeys.generate().toJSONString());
    }
}
