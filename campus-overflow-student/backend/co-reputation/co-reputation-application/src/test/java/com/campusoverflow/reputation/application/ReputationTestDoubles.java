package com.campusoverflow.reputation.application;

import com.campusoverflow.identity.api.CourseSummary;
import com.campusoverflow.identity.api.IdentityApi;
import com.campusoverflow.identity.api.UserSummary;
import com.campusoverflow.qa.api.QaQueryApi;
import com.campusoverflow.qa.api.QuestionRef;
import com.campusoverflow.reputation.domain.Bounty;
import com.campusoverflow.reputation.domain.BountyRepository;
import com.campusoverflow.reputation.domain.BountyStatus;
import com.campusoverflow.shared.audit.AuditTrail;
import com.campusoverflow.shared.event.ProcessedEventStore;
import com.campusoverflow.shared.security.Role;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/** 应用层测试共用的轻量替身，只实现被测代码真正调用到的行为。 */
final class ReputationTestDoubles {

    private ReputationTestDoubles() {
    }

    /** 悬赏仓储替身：内存保存，并按问题号 / 到期时间检索。 */
    static final class FakeBounties implements BountyRepository {

        final List<Bounty> store = new ArrayList<>();
        private long nextId = 1;
        int saveCount;
        /** 置为 true 时到期查询不做状态过滤，用于验证应用层自身的 OPEN 校验。 */
        boolean ignoreStatusInDue;

        void insert(Bounty bounty) {
            store.add(bounty);
        }

        Bounty only() {
            return store.get(0);
        }

        @Override
        public Optional<Bounty> findOpenByQuestion(long questionId) {
            return store.stream()
                    .filter(b -> b.questionId() == questionId && b.status() == BountyStatus.OPEN)
                    .findFirst();
        }

        @Override
        public Optional<Bounty> findLatestByQuestion(long questionId) {
            return store.stream().filter(b -> b.questionId() == questionId).reduce((first, second) -> second);
        }

        @Override
        public List<Bounty> findDue(Instant now, int limit) {
            return store.stream()
                    .filter(b -> ignoreStatusInDue || b.isDue(now))
                    .limit(limit)
                    .toList();
        }

        @Override
        public Bounty save(Bounty bounty) {
            saveCount++;
            if (bounty.id() == null) {
                bounty.assignId(nextId++);
                store.add(bounty);
            }
            return bounty;
        }
    }

    /** 问答上下文只读查询替身。 */
    static final class FakeQa implements QaQueryApi {

        private final Map<Long, QuestionRef> questions = new HashMap<>();

        FakeQa withQuestion(long questionId, long authorId, Long courseId, Long acceptedAnswerId, boolean deleted) {
            questions.put(questionId,
                    new QuestionRef(questionId, authorId, courseId, "问题 " + questionId, acceptedAnswerId, deleted));
            return this;
        }

        @Override
        public Optional<QuestionRef> findQuestion(long questionId) {
            return Optional.ofNullable(questions.get(questionId));
        }
    }

    /** 身份上下文替身：可配置用户资料与课程管理权限。 */
    static final class ManageableIdentity implements IdentityApi {

        private final Map<Long, UserSummary> users = new HashMap<>();
        private final Map<Long, Set<Long>> managedCourses = new HashMap<>();

        ManageableIdentity withUser(long userId, String displayName, Role role) {
            users.put(userId, new UserSummary(userId, displayName, role, true, "计算机工程学院"));
            return this;
        }

        ManageableIdentity manage(long userId, long courseId) {
            managedCourses.computeIfAbsent(userId, key -> new HashSet<>()).add(courseId);
            return this;
        }

        @Override
        public Optional<UserSummary> findUser(long userId) {
            return Optional.ofNullable(users.get(userId));
        }

        @Override
        public Map<Long, UserSummary> findUsers(Collection<Long> userIds) {
            Map<Long, UserSummary> result = new LinkedHashMap<>();
            userIds.stream().filter(Objects::nonNull).forEach(id -> findUser(id).ifPresent(u -> result.put(id, u)));
            return result;
        }

        @Override
        public Optional<UserSummary> findByDisplayName(String displayName) {
            return users.values().stream().filter(u -> u.displayName().equals(displayName)).findFirst();
        }

        @Override
        public Optional<CourseSummary> findCourse(long courseId) {
            return Optional.empty();
        }

        @Override
        public boolean canManageCourse(long userId, Long courseId) {
            return courseId != null && managedCourses.getOrDefault(userId, Set.of()).contains(courseId);
        }
    }

    /** 审计替身：把写入内容留在内存里供断言。 */
    static final class RecordingAudit implements AuditTrail {

        final List<String> records = new ArrayList<>();

        @Override
        public void record(String action, Long actorId, String targetType, String targetId, String detail) {
            records.add(action + "|" + actorId + "|" + targetType + "|" + targetId + "|" + detail);
        }

        long countOf(String action) {
            return records.stream().filter(r -> r.startsWith(action + "|")).count();
        }
    }

    /** 排行榜存储替身：按用户累加分数。 */
    static final class FakeLeaderboardStore implements LeaderboardStore {

        final List<Increment> increments = new ArrayList<>();
        private final Map<Long, Long> scores = new LinkedHashMap<>();

        record Increment(long userId, int delta, Instant at) {
        }

        @Override
        public void increment(long userId, int delta, Instant at) {
            increments.add(new Increment(userId, delta, at));
            scores.merge(userId, (long) delta, Long::sum);
        }

        @Override
        public List<Entry> top(LeaderboardPeriod period, Instant at, int limit) {
            return scores.entrySet().stream()
                    .sorted(Map.Entry.<Long, Long>comparingByValue().reversed())
                    .limit(limit)
                    .map(e -> new Entry(e.getKey(), e.getValue()))
                    .toList();
        }
    }

    /** 消费端幂等守卫替身：同一事件第二次标记返回 false。 */
    static final class FakeProcessedStore implements ProcessedEventStore {

        private final Set<String> keys = new HashSet<>();

        @Override
        public boolean markProcessed(String eventId, String consumer) {
            return keys.add(consumer + ":" + eventId);
        }
    }
}
