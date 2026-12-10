# =============================================================================
# CampusOverflow 后端镜像（T-093 层缓存 + T-094 jlink 自定义 JRE）
#
# 三阶段：
#   1. build  —— Maven 编译打包；先拷全部 pom 解析依赖（依赖层可缓存），再拷源码
#   2. jre    —— jdeps 分析 fat jar 得出 JDK 模块集，jlink 裁剪出最小运行时
#   3. runtime—— alpine 基础 + 裁剪后的 JRE + fat jar，非 root 运行
#
# 路线决策（ADR / 方案 D12）：jlink + alpine，不使用 distroless——distroless 无
# shell，与 compose 的 wget healthcheck 冲突。wget 在运行阶段显式保留。
# =============================================================================

# ---------- 阶段 1：编译打包 ----------
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src

# 1) 先拷贝全部 Maven 描述符（保持目录结构），解析并缓存依赖。
#    此后仅修改 Java 源码不会使本层及依赖下载层失效，构建日志中依赖层命中 CACHED。
COPY backend/co-bootstrap/pom.xml ./co-bootstrap/pom.xml
COPY backend/co-discovery/co-discovery-api/pom.xml ./co-discovery/co-discovery-api/pom.xml
COPY backend/co-discovery/co-discovery-application/pom.xml ./co-discovery/co-discovery-application/pom.xml
COPY backend/co-discovery/co-discovery-domain/pom.xml ./co-discovery/co-discovery-domain/pom.xml
COPY backend/co-discovery/co-discovery-infrastructure/pom.xml ./co-discovery/co-discovery-infrastructure/pom.xml
COPY backend/co-discovery/co-discovery-interfaces/pom.xml ./co-discovery/co-discovery-interfaces/pom.xml
COPY backend/co-discovery/pom.xml ./co-discovery/pom.xml
COPY backend/co-identity/co-identity-api/pom.xml ./co-identity/co-identity-api/pom.xml
COPY backend/co-identity/co-identity-application/pom.xml ./co-identity/co-identity-application/pom.xml
COPY backend/co-identity/co-identity-domain/pom.xml ./co-identity/co-identity-domain/pom.xml
COPY backend/co-identity/co-identity-infrastructure/pom.xml ./co-identity/co-identity-infrastructure/pom.xml
COPY backend/co-identity/co-identity-interfaces/pom.xml ./co-identity/co-identity-interfaces/pom.xml
COPY backend/co-identity/pom.xml ./co-identity/pom.xml
COPY backend/co-qa/co-qa-api/pom.xml ./co-qa/co-qa-api/pom.xml
COPY backend/co-qa/co-qa-application/pom.xml ./co-qa/co-qa-application/pom.xml
COPY backend/co-qa/co-qa-domain/pom.xml ./co-qa/co-qa-domain/pom.xml
COPY backend/co-qa/co-qa-infrastructure/pom.xml ./co-qa/co-qa-infrastructure/pom.xml
COPY backend/co-qa/co-qa-interfaces/pom.xml ./co-qa/co-qa-interfaces/pom.xml
COPY backend/co-qa/pom.xml ./co-qa/pom.xml
COPY backend/co-reputation/co-reputation-api/pom.xml ./co-reputation/co-reputation-api/pom.xml
COPY backend/co-reputation/co-reputation-application/pom.xml ./co-reputation/co-reputation-application/pom.xml
COPY backend/co-reputation/co-reputation-domain/pom.xml ./co-reputation/co-reputation-domain/pom.xml
COPY backend/co-reputation/co-reputation-infrastructure/pom.xml ./co-reputation/co-reputation-infrastructure/pom.xml
COPY backend/co-reputation/co-reputation-interfaces/pom.xml ./co-reputation/co-reputation-interfaces/pom.xml
COPY backend/co-reputation/pom.xml ./co-reputation/pom.xml
COPY backend/co-shared-kernel/pom.xml ./co-shared-kernel/pom.xml
COPY backend/co-coverage/pom.xml ./co-coverage/pom.xml
COPY backend/pom.xml ./pom.xml

# 预下载全部依赖到本地仓库（依赖缓存层）
RUN mvn -B -q -DskipTests dependency:go-offline

# 2) 再拷贝源码并打包（产物：co-bootstrap/target/campus-overflow.jar）
COPY backend/ ./
RUN mvn -B -DskipTests clean package

# ---------- 阶段 2：jdeps + jlink 裁剪自定义 JRE ----------
FROM eclipse-temurin:21-jdk-alpine AS jre
WORKDIR /app
COPY --from=build /src/co-bootstrap/target/campus-overflow.jar app.jar

# jdeps 递归分析 fat jar 引用的 JDK 模块；第三方类缺失忽略（--ignore-missing-deps）。
RUN jdeps --ignore-missing-deps --recursive --multi-release 21 \
        --print-module-deps --module-path "$JAVA_HOME/jmods" \
        app.jar > /modules.jdeps || true

# 兜底模块：反射 / 加密 / 事务 / HTTP / 压缩等在 fat jar 第三方库中常见，
# jdeps 对嵌套 jar 解析不全，显式补齐避免运行时 ClassNotFound。
# java.desktop 是硬依赖例外项：java.beans.PropertyEditorSupport 属于该模块，被
# Spring Boot 的 BindConverter 静态引用，但 jdeps --ignore-missing-deps 无法从
# 嵌套 jar 中推出。缺失时容器启动即抛 NoClassDefFoundError: java/beans/PropertyEditorSupport
# 并退出，属于「镜像可构建但永远起不来」——仅 build 的 CI 不会暴露，必须实跑验证。
RUN printf '%s' \
        'java.management,java.sql,java.naming,java.transaction.xa,' \
        'java.net.http,java.xml.crypto,java.rmi,java.scripting,' \
        'java.desktop,java.instrument,java.security.jgss,java.security.sasl,' \
        'java.sql.rowset,java.xml,jdk.management,' \
        'jdk.crypto.ec,jdk.unsupported,jdk.zipfs' > /modules.extra

# 合并 jdeps 结果与兜底模块，去重后交给 jlink；裁剪调试信息、头文件与手册。
RUN modules="$(tr ',' '\n' < /modules.jdeps | grep -v '^$'; tr ',' '\n' < /modules.extra | grep -v '^$')" \
    && modules="$(printf '%s\n' "$modules" | sort -u | paste -sd, -)" \
    && jlink --strip-debug --no-header-files --no-man-pages --compress=2 \
        --add-modules "$modules" --output /jre

# ---------- 阶段 3：最小运行时 ----------
FROM alpine:3.20 AS runtime
RUN addgroup -S app && adduser -S app -G app \
    && apk add --no-cache wget

WORKDIR /app
COPY --from=jre /jre /opt/jre
COPY --from=build /src/co-bootstrap/target/campus-overflow.jar app.jar

# logback 的 JSON_FILE appender 挂在 <root> 上且无条件生效，日志落到
# ${LOG_DIR:-logs}/campus-overflow.json，即 WORKDIR /app 下。而 /app 由 root 创建、
# 运行阶段随即切换为非 root 用户 app，app 无权限在 /app 内建目录，日志初始化失败会让
# 容器启动即退出。故在 USER 之前建好 logs 并把 /app 属主一并移交。
RUN mkdir -p /app/logs && chown app:app /app/logs

USER app
ENV JAVA_HOME=/opt/jre \
    PATH=/opt/jre/bin:$PATH \
    JAVA_OPTS="-XX:MaxRAMPercentage=70 -Duser.timezone=UTC"
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
