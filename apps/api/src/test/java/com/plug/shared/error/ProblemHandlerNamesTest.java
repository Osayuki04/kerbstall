package com.plug.shared.error;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ProblemHandlerNamesTest {
    @Test
    void keepsTheNamesAndDropsTheValues() {
        String pg = "ERROR: duplicate key value violates unique constraint \"app_user_email_key\"\n"
            + "  Detail: Key (email)=(someone@example.com) already exists.";
        assertThat(ProblemHandler.namesIn(pg)).isEqualTo("constraint=app_user_email_key");

        String fk = "ERROR: insert or update on table \"stock_level\" violates foreign key constraint \"stock_level_product_id_fkey\"\n"
            + "  Detail: Key (product_id)=(51225b98) is not present in table \"product\".";
        assertThat(ProblemHandler.namesIn(fk)).isEqualTo("table=stock_level constraint=stock_level_product_id_fkey table=product");
        assertThat(ProblemHandler.namesIn(fk)).doesNotContain("51225b98");
    }
}
