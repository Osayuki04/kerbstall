package com.plug.business.app;

import com.plug.shared.error.ApiException;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** What a business can list itself under (B02, B03) and what customers browse (C07, C08, C09). */
public final class Categories {
    private Categories() {}

    /** kind: service, food or products. label: shown on chips. tagline: the short line under a business name. */
    public record Category(String key, String label, String kind, String tagline) {}

    public static final List<Category> ALL = List.of(
        new Category("braids", "Braids", "service", "Braids & natural hair"),
        new Category("locs", "Locs", "service", "Locs & twists"),
        new Category("hair", "Hair", "service", "Hair"),
        new Category("barber", "Barber", "service", "Barber"),
        new Category("nails", "Nails", "service", "Nails"),
        new Category("lashes", "Lashes", "service", "Lashes"),
        new Category("brows", "Brows", "service", "Brows"),
        new Category("makeup", "Makeup", "service", "Makeup"),
        new Category("skincare", "Skincare", "service", "Skincare & facials"),
        new Category("aesthetics", "Aesthetics", "service", "Aesthetics"),
        new Category("massage", "Massage", "service", "Massage"),
        new Category("fitness", "Fitness", "service", "Personal training"),
        new Category("photography", "Photography", "service", "Photography"),
        new Category("tattoo", "Tattoo", "service", "Tattoo"),
        new Category("piercing", "Piercing", "service", "Piercing"),
        new Category("tutoring", "Tutoring", "service", "Tutoring"),
        new Category("tech", "Tech repair", "service", "Phone & laptop repair"),
        new Category("home_cooking", "Home cooking", "food", "Home cooking"),
        new Category("cakes", "Cakes", "food", "Cakes & bakes"),
        new Category("baking", "Baking", "food", "Bread & bakes"),
        new Category("meal_prep", "Meal prep", "food", "Meal prep"),
        new Category("catering", "Catering", "food", "Catering"),
        new Category("crafts", "Crafts", "products", "Handmade"),
        new Category("beauty_products", "Beauty products", "products", "Beauty products"),
        new Category("clothing", "Clothing", "products", "Clothing"),
        new Category("jewellery", "Jewellery", "products", "Jewellery"));

    public static final Map<String, Category> BY_KEY = ALL.stream().collect(Collectors.toMap(Category::key, Function.identity()));

    public static List<String> validate(List<String> keys) {
        if (keys == null) return null;
        if (keys.size() > 5) throw ApiException.badRequest("too-many-categories", "Choose up to 5 categories");
        for (String k : keys) {
            if (!BY_KEY.containsKey(k)) throw ApiException.badRequest("bad-category", "Unknown category " + k);
        }
        return keys.stream().distinct().toList();
    }

    /** "Braids & natural hair" for the first category, as on search cards. */
    public static String tagline(List<String> keys) {
        return keys == null || keys.isEmpty() ? null : keys.stream().map(BY_KEY::get).filter(java.util.Objects::nonNull)
            .map(Category::tagline).findFirst().orElse(null);
    }
}
