package com.plug.seed;

import static org.assertj.core.api.Assertions.assertThat;

import com.plug.IntegrationTest;
import com.plug.marketplace.app.SearchService;
import com.plug.ordering.app.DropService;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;

@ActiveProfiles({"test", "seed"})
class DemoSeedTest extends IntegrationTest {
    @Autowired DemoSeed seed;
    @Autowired JdbcClient jdbc;
    @Autowired SearchService search;
    @Autowired DropService drops;

    @Test
    void seedsFourLiveBusinessesWithALiveDropAndIsSafeToRunAgain() throws Exception {
        seed.run(null); // second run (the first ran at start-up)
        var slugs = jdbc.sql("SELECT slug FROM business WHERE slug IN ('ivyhair','sharplines','mamats','crumbandco') AND status = 'live'")
            .query(String.class).list();
        assertThat(slugs).containsExactlyInAnyOrder("ivyhair", "sharplines", "mamats", "crumbandco");

        UUID mama = jdbc.sql("SELECT id FROM business WHERE slug = 'mamats'").query(UUID.class).single();
        var live = drops.live(mama);
        assertThat(live).hasSize(1);
        assertThat(live.getFirst().takingOrders()).isTrue();
        assertThat(live.getFirst().slots()).hasSize(4);

        // Every demo account can sign in, owners included, even when the businesses were already there.
        assertThat(jdbc.sql("SELECT count(*) FROM app_user WHERE username IN ('amara','leon','titi','sade','maya','plugadmin') AND password_hash IS NOT NULL")
            .query(Integer.class).single()).isEqualTo(6);
        jdbc.sql("UPDATE app_user SET password_hash = NULL, username = NULL WHERE username = 'leon'").update();
        seed.run(null);
        assertThat(jdbc.sql("SELECT count(*) FROM app_user WHERE username = 'leon' AND password_hash IS NOT NULL").query(Integer.class).single()).isEqualTo(1);

        assertThat(jdbc.sql("SELECT rating_count FROM business WHERE slug = 'ivyhair'").query(Integer.class).single()).isEqualTo(3);
        var found = search.search(new SearchService.Query("braids", 52.4797, -1.8980, 8.0, "GB", null, null, false, null, null, false,
            "recommended", null, 20), null);
        assertThat(found.results()).extracting(SearchService.Card::slug).contains("ivyhair");
    }
}
