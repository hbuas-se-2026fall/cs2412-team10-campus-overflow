package com.campusoverflow.discovery.domain.notification;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 解析评论中的 @昵称（昵称不含空格与 @，长度 2–20）。每条评论最多提醒 5 人，防止滥用。 */
public final class MentionParser {

    // 修改1：增加负向后行断言 (?<!\w)，确保 @ 前面不能是字母或数字，防止匹配邮箱
    private static final Pattern MENTION = Pattern.compile("(?<!\\w)@([^\\s@，。,.!?！？:：;；、]{2,20})");
    public static final int MAX_MENTIONS = 5;

    private MentionParser() {
    }

    /** 按出现顺序返回去重后的昵称，超过上限的部分直接丢弃。 */
    public static Set<String> extract(String text) {
        Set<String> names = new LinkedHashSet<>();
        if (text == null || text.isBlank()) {
            return names;
        }

        // 修改2：先把 Markdown 代码块（被 ``` 包裹的内容）从文本中剔除
        // (?s) 表示开启 DOTALL 模式，允许 . 匹配换行符，这样多行代码块也能被整体替换掉
        String textWithoutCodeBlocks = text.replaceAll("(?s)```.*?```", "");

        Matcher matcher = MENTION.matcher(textWithoutCodeBlocks);
        while (names.size() < MAX_MENTIONS && matcher.find()) {
            names.add(matcher.group(1));
        }
        return names;
    }
}