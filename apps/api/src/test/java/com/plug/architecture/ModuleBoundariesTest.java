package com.plug.architecture;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchCondition;
import com.tngtech.archunit.lang.ConditionEvents;
import com.tngtech.archunit.lang.SimpleConditionEvent;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * Modules talk to each other only through another module's app services or through shared events. No module may
 * reach into another's domain (entities, repositories), infra or api packages.
 */
class ModuleBoundariesTest {
    static final List<String> MODULES = List.of("identity", "business", "catalog", "booking", "ordering", "inventory", "payments",
        "promotions", "messaging", "marketplace", "site", "assistant", "admin");

    static JavaClasses classes;

    @BeforeAll
    static void load() {
        classes = new ClassFileImporter().withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS).importPackages("com.plug");
    }

    static String moduleOf(String pkg) {
        String[] p = pkg.split("\\.");
        return p.length > 2 && MODULES.contains(p[2]) ? p[2] : null;
    }

    static String layerOf(String pkg) {
        String[] p = pkg.split("\\.");
        return p.length > 3 ? p[3] : "";
    }

    @Test
    void modulesOnlyUseEachOthersAppLayer() {
        ArchCondition<JavaClass> condition = new ArchCondition<>("only use other modules' app packages") {
            @Override
            public void check(JavaClass c, ConditionEvents events) {
                String own = moduleOf(c.getPackageName());
                c.getDirectDependenciesFromSelf().forEach(d -> {
                    String target = d.getTargetClass().getPackageName();
                    String other = moduleOf(target);
                    if (other == null || other.equals(own)) return;
                    if (!"app".equals(layerOf(target))) {
                        events.add(SimpleConditionEvent.violated(d, d.getDescription()));
                    }
                });
            }
        };
        com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes().that().resideInAPackage("com.plug..")
            .should(condition).allowEmptyShould(true).check(classes);
    }

    @Test
    void sharedDependsOnNoModule() {
        noClasses().that().resideInAPackage("com.plug.shared..")
            .should().dependOnClassesThat().resideInAnyPackage(MODULES.stream().map(m -> "com.plug." + m + "..").toArray(String[]::new))
            .check(classes);
    }

    @Test
    void domainDoesNotDependOnWebOrInfra() {
        noClasses().that().resideInAPackage("com.plug.*.domain..")
            .should().dependOnClassesThat().resideInAnyPackage("com.plug.*.api..", "com.plug.*.infra..", "org.springframework.web..")
            .check(classes);
    }
}
