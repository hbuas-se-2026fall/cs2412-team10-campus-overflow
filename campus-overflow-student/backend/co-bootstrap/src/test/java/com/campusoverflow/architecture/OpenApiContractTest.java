package com.campusoverflow.architecture;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.InputStream;
import java.lang.annotation.Annotation;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.yaml.snakeyaml.Yaml;

/**
 * 契约测试（Lab 7 · P1-1）：把 {@code frontend/openapi.yaml} 与真实控制器做双向比对。
 *
 * <p>做法：扫描 {@code com.campusoverflow} 下所有 {@code @RestController}，反射读出类级
 * {@code @RequestMapping} 与方法级 {@code @GetMapping/@PostMapping/@PutMapping/@DeleteMapping/@PatchMapping}，
 * 拼成 {@code METHOD /path} 形式的实际路由集合；再解析契约文件的 {@code paths}，
 * 断言两个方向都没有差集。</p>
 *
 * <p>范围说明：只比对「方法 + 路径」，不比对请求体与响应体的 schema；后者由前端
 * {@code pnpm gen:api} 的类型生成在编译期兜底。{@code /v1/auth/logout} 由 Spring Security
 * 过滤链处理（见 ADR-003），没有控制器方法，故走白名单。</p>
 *
 * <p>把任意一条 path 从契约里删掉，本测试立即变红，因此可直接作为 CI 门禁。</p>
 */
class OpenApiContractTest {

    /** 契约文件的 {@code servers} 是 {@code /api}，控制器里的路径自带该前缀，比对前统一剥掉。 */
    private static final String API_PREFIX = "/api";

    /** 过滤链实现的端点，没有 @RestController 方法可反射。 */
    private static final Set<String> WHITELIST = Set.of("POST /v1/auth/logout");

    @Test
    @DisplayName("契约与实现一致：实现里的每个端点都在 openapi.yaml 中，契约里也没有多余路径")
    void contractMatchesImplementation() {
        Set<String> implemented = implementedRoutes();
        Set<String> documented = documentedRoutes();

        Set<String> missingInContract = new TreeSet<>(implemented);
        missingInContract.removeAll(documented);

        Set<String> missingInCode = new TreeSet<>(documented);
        missingInCode.removeAll(implemented);
        missingInCode.removeAll(WHITELIST);

        assertThat(implemented).as("控制器里应当能扫描到端点").isNotEmpty();
        assertThat(documented).as("openapi.yaml 应当声明端点").isNotEmpty();

        assertThat(missingInContract)
                .as("以下端点已实现但未写入 openapi.yaml（补契约，或确认是否应当下线）")
                .isEmpty();
        assertThat(missingInCode)
                .as("openapi.yaml 里声明了但没有对应控制器（删契约，或加白名单并写明原因）")
                .isEmpty();
    }

    @Test
    @DisplayName("契约文件可被解析：paths 至少 20 条，且每条都带至少一个 HTTP 方法")
    void contractFileIsWellFormed() throws Exception {
        Map<String, Object> root = loadContract();
        Map<String, Object> paths = asMap(root.get("paths"));

        assertThat(paths).as("paths 节点").isNotNull().hasSizeGreaterThanOrEqualTo(20);
        paths.forEach((path, operations) ->
                assertThat(asMap(operations).keySet())
                        .as("路径 %s 的操作", path)
                        .anyMatch(OpenApiContractTest::isHttpMethod));
    }

    // ---- 实现侧 ----

    private static Set<String> implementedRoutes() {
        ClassPathScanningCandidateComponentProvider scanner =
                new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(RestController.class));

        Set<String> routes = new LinkedHashSet<>();
        for (BeanDefinition definition : scanner.findCandidateComponents("com.campusoverflow")) {
            Class<?> controller = load(definition.getBeanClassName());
            String[] prefixes = pathValues(controller.getAnnotation(RequestMapping.class));
            if (prefixes.length == 0) {
                prefixes = new String[] {""};
            }
            for (Method method : controller.getDeclaredMethods()) {
                for (Annotation annotation : method.getAnnotations()) {
                    String httpMethod = httpMethodOf(annotation);
                    if (httpMethod == null) {
                        continue;
                    }
                    for (String prefix : prefixes) {
                        for (String suffix : pathValues(annotation)) {
                            routes.add(httpMethod + " " + normalize(prefix + suffix));
                        }
                    }
                }
            }
        }
        return routes;
    }

    private static Class<?> load(String className) {
        try {
            return Class.forName(className, false, OpenApiContractTest.class.getClassLoader());
        } catch (ClassNotFoundException e) {
            throw new IllegalStateException("加载控制器失败: " + className, e);
        }
    }

    private static String httpMethodOf(Annotation annotation) {
        if (annotation instanceof GetMapping) {
            return "GET";
        }
        if (annotation instanceof PostMapping) {
            return "POST";
        }
        if (annotation instanceof PutMapping) {
            return "PUT";
        }
        if (annotation instanceof DeleteMapping) {
            return "DELETE";
        }
        if (annotation instanceof PatchMapping) {
            return "PATCH";
        }
        return null;
    }

    /** 同时兼容 {@code value} 与 {@code path} 两种写法；都没写时返回空串（表示映射到类级路径）。 */
    private static String[] pathValues(Annotation annotation) {
        if (annotation == null) {
            return new String[0];
        }
        try {
            String[] value = (String[]) annotation.annotationType().getMethod("value").invoke(annotation);
            if (value.length > 0) {
                return value;
            }
            String[] path = (String[]) annotation.annotationType().getMethod("path").invoke(annotation);
            return path.length > 0 ? path : new String[] {""};
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("读取映射路径失败: " + annotation, e);
        }
    }

    private static String normalize(String raw) {
        String path = raw.replaceAll("/{2,}", "/");
        if (!path.startsWith("/")) {
            path = "/" + path;
        }
        if (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return path.startsWith(API_PREFIX) ? path.substring(API_PREFIX.length()) : path;
    }

    // ---- 契约侧 ----

    private static Set<String> documentedRoutes() {
        Map<String, Object> paths = asMap(loadContract().get("paths"));
        Set<String> routes = new LinkedHashSet<>();
        paths.forEach((path, operations) -> asMap(operations).forEach((method, ignored) -> {
            if (isHttpMethod(method)) {
                routes.add(method.toUpperCase() + " " + path);
            }
        }));
        return routes;
    }

    private static boolean isHttpMethod(String name) {
        return switch (name.toLowerCase()) {
            case "get", "post", "put", "delete", "patch", "head", "options" -> true;
            default -> false;
        };
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return value instanceof Map ? (Map<String, Object>) value : Map.of();
    }

    private static Map<String, Object> loadContract() {
        Path contract = locateContract();
        try (InputStream in = Files.newInputStream(contract)) {
            Object loaded = new Yaml().load(in);
            if (!(loaded instanceof Map)) {
                throw new IllegalStateException("契约文件根节点不是映射: " + contract);
            }
            @SuppressWarnings("unchecked")
            Map<String, Object> root = (Map<String, Object>) loaded;
            return root;
        } catch (java.io.IOException e) {
            throw new IllegalStateException("读取契约文件失败: " + contract, e);
        }
    }

    /** 从当前工作目录逐级向上找 {@code campus-overflow-student/frontend/openapi.yaml}，避免写死绝对路径。 */
    private static Path locateContract() {
        Path current = Paths.get(System.getProperty("user.dir")).toAbsolutePath();
        while (current != null) {
            Path candidate = current.resolve("campus-overflow-student/frontend/openapi.yaml");
            if (Files.isRegularFile(candidate)) {
                return candidate;
            }
            candidate = current.resolve("frontend/openapi.yaml");
            if (Files.isRegularFile(candidate)) {
                return candidate;
            }
            current = current.getParent();
        }
        throw new IllegalStateException("找不到 openapi.yaml，起始目录: " + System.getProperty("user.dir"));
    }
}
