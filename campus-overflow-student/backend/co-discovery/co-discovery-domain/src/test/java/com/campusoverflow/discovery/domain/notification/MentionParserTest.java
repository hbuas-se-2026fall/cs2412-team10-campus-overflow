package com.campusoverflow.discovery.domain.notification;

import org.junit.jupiter.api.Test;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.*;

class MentionParserTest {

    @Test
    void shouldExtractSingleAndMultipleMentions() {
        Set<String> result = MentionParser.extract("你好 @张三，这个问题可以请 @admin_1 看一下吗？");
        assertEquals(2, result.size());
        assertTrue(result.contains("张三"));
        assertTrue(result.contains("admin_1"));
    }

    @Test
    void shouldIgnoreEmailAddress() {
        // 邮箱里的 @ 不应该被识别成提及用户
        Set<String> result = MentionParser.extract("请联系邮箱 support@campusoverflow.com 获取帮助");
        assertTrue(result.isEmpty(), "邮箱地址不应被解析为提及");
    }

    @Test
    void shouldIgnoreMentionsInsideCodeBlocks() {
        String text = "看这段代码：\n```java\n@Autowired\nprivate UserService userService;\n```\n再 @张三 试一下";
        Set<String> result = MentionParser.extract(text);
        assertEquals(1, result.size());
        assertTrue(result.contains("张三"));
        assertFalse(result.contains("Autowired"), "代码块内的 @ 不应被解析");
    }

    @Test
    void shouldHandleNullAndBlank() {
        assertTrue(MentionParser.extract(null).isEmpty());
        assertTrue(MentionParser.extract("   ").isEmpty());
    }

    @Test
    void shouldLimitToMaxFiveMentions() {
        Set<String> result = MentionParser.extract("@用户1 @用户2 @用户3 @用户4 @用户5 @用户6 @用户7");
        assertEquals(MentionParser.MAX_MENTIONS, result.size());
    }
}