# Lab 7 代码规范门禁基线（T-069）

> 责任：SM 左焱之（Flagg32）｜产出日期：2026-11-30
> 原则：**存量违规登记为基线只拦新增，新文件、新违规永不抑制。**

## 1. 规则与绑定

| 项 | 内容 |
| --- | --- |
| 规则文件 | `config/checkstyle/checkstyle.xml`（UTF-8 无 BOM，纯 ASCII 注释，避免平台转码解析失败） |
| 抑制文件 | `config/checkstyle/suppressions.xml`（仅登记上线前存量行宽超标，13 条） |
| 插件 | `maven-checkstyle-plugin 3.6.0`，绑定 `verify` 阶段，`failOnViolation=${checkstyle.failOnViolation}`（默认 `true`） |
| 路径注入 | 父 pom 用 `propertyExpansion` 传 `checkstyle.config.location` / `checkstyle.suppressions.location`；**不要用 `suppressionsLocation`**，Maven 会复制并转码该文件导致 XML 解析失败 |
| 复算命令 | `mvn -B -ntp -f backend/pom.xml checkstyle:check` |

规则集：`LineLength(max=120)`、`AvoidStarImport`、`RedundantImport`、`UnusedImports`（含 Javadoc）、
`PackageName` / `TypeName` / `MemberName` / `MethodName` / `ParameterName` / `LocalVariableName` / `ConstantName(applyToPrivate=false)`、
`JavadocType(scope=public)`、`NeedBraces`、`OneStatementPerLine`、`MultipleVariableDeclarations`、
`StringLiteralEquality`、`EqualsHashCode`、`EmptyBlock`。

`ConstantName` 取 `applyToPrivate=false`：本仓库既有 6 处 `private static final Logger log` 全小写命名，
属团队既定风格，公开常量仍强制 `UPPER_SNAKE_CASE`。

## 2. 存量扫描结果（27 个模块全量）

| 规则 | 初扫条数 | 处 置 | 处置后 |
| --- | --- | --- | --- |
| `LineLength`（>120 字符） | 14 | 13 条登记 `suppressions.xml`（13 个文件，其中 `OutboxRelay.java` 占 2 条） | 已抑制 |
| `UnusedImports` | 2 | 直接修复：`BountyService.java` 删 `ConflictException`、`ReputationQueryService.java` 删 `NotFoundException` | 已消除 |
| `ConstantName` | 6 | 规则改 `applyToPrivate=false` 后不再适用于私有 `log` 字段 | 已不适用 |
| **合计** | **22** | — | **门禁实跑 0 违规** |

被抑制的 13 个文件：`OutboxRelay`、`RelatedQuestionPolicy`、`AbstractJdbcSearchAdapter`、`JdbcSearchIndex`、
`Course`、`User`、`FieldEncryptor`、`CourseRepositoryAdapter`、`RedisLoginThrottle`、`QuestionCommandService`、
`RedisViewCounter`、`JdbcQaReadModel`、`Bounty`。
抑制条目按**文件名精确匹配 + 仅 `LineLengthCheck`**，不存在整包或整模块抑制。

## 3. 门禁验证

**正向（存量代码）**：`mvn -B -ntp -f backend/pom.xml checkstyle:check` → `You have 0 Checkstyle violations` + `BUILD SUCCESS`
（日志：`logs/checkstyle-gate.log`）

**负向（新增违规必被拦）**：临时新建 `co-shared-kernel/.../Lab7StyleProbe.java`，内容仅含 `import java.util.*;`：

```text
[WARNING] Lab7StyleProbe.java:3:17: 不应使用 '.*' 形式的导入 - java.util.* 。 [AvoidStarImport]
[INFO] BUILD FAILURE
```

验证完成后已删除探针文件（日志：`logs/checkstyle-negative.log`）。

## 4. 复算命令

```powershell
# 全量规范检查（默认违规即失败）
mvn -B -ntp -f backend/pom.xml checkstyle:check

# 仅采集基线、不阻断构建（规则调整时用，必须说明用途）
mvn -B -ntp -f backend/pom.xml checkstyle:check -Dcheckstyle.failOnViolation=false
```

## 5. 规则调整说明（评审时需要的话术）

- 行宽 120：与 `.editorconfig`、前端 Prettier `printWidth` 对齐，全仓库一个数字。
- 抑制只给"上线前的既有行宽超标"，任何新增文件、任何其它规则一律不抑制。
- 抑制清单变更须 PO 复核并双方同意；本条是当前唯一一次基线登记（2026-11-30）。
- 日志中的中文提示为 Maven 控制台按 GBK 输出所致，`[LineLength]` / `[AvoidStarImport]` 等规则标识与 `BUILD SUCCESS/FAILURE` 结论不受影响；如需无乱码日志，在 `-Dfile.encoding=UTF-8` 下重跑即可。
