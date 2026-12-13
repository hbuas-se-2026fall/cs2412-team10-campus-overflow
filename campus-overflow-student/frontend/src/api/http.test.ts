import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiError, http, onLoadingChange, request } from './http';

/**
 * 这两个适配器替代真实网络：用例只验证拦截器行为，不打后端、不依赖端口。
 * 用 adapter 而不是 vi.mock('axios')，是因为 http.ts 在模块加载时就建好了实例，
 * 整包 mock 会连 AxiosError / AxiosHeaders 一起替掉，断言反而失真。
 */
function failWith(status: number, data: unknown): AxiosAdapter {
  return async (config) => {
    const response = {
      data,
      status,
      statusText: 'Error',
      headers: new AxiosHeaders(),
      config,
    };
    throw new AxiosError(
      `Request failed with status code ${status}`,
      'ERR_BAD_REQUEST',
      config,
      undefined,
      response,
    );
  };
}

function okWith(data: unknown, delayMs = 0): AxiosAdapter {
  return async (config) => {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return {
      data,
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    };
  };
}

afterEach(() => {
  // http 是模块级单例，用例之间必须把 adapter 还回去，否则互相污染。
  http.defaults.adapter = undefined;
});

describe('http 响应拦截：RFC 9457 Problem Details → ApiError', () => {
  it('401 带业务码时，status / code / message 三项完整透出', async () => {
    http.defaults.adapter = failWith(401, {
      code: 'AUTH-401',
      detail: '未登录或会话已过期',
    });

    // 断言的是 ApiError 的具体形状：调用方（如 useQuery 的 onError）靠 code 分流，
    // 只断言「抛错了」等于没测。
    await expect(request({ url: '/v1/auth/me' })).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'AUTH-401',
      message: '未登录或会话已过期',
    });
    await expect(request({ url: '/v1/auth/me' })).rejects.toBeInstanceOf(ApiError);
  });

  it('后端只给 HTML/空体时，code 兜底 SYS-000 且保留 axios 的错误文本', async () => {
    http.defaults.adapter = failWith(500, undefined);

    await expect(request({ url: '/v1/questions' })).rejects.toMatchObject({
      status: 500,
      code: 'SYS-000',
      message: 'Request failed with status code 500',
    });
  });
});

describe('http 请求拦截：并发请求共用一个 Loading 计数器', () => {
  it('两个并发请求只在全部结束后收起一次', async () => {
    http.defaults.adapter = okWith({ ok: true }, 10);

    const seen: boolean[] = [];
    const off = onLoadingChange((loading) => seen.push(loading));
    try {
      await Promise.all([request({ url: '/v1/questions' }), request({ url: '/v1/courses' })]);
    } finally {
      off();
    }

    // 关键语义：先 true 后 false，且整段只收起一次 ——
    // 若实现改成「每个请求各自 emit」，这里会数出两个 false，页面就会闪白。
    expect(seen[0]).toBe(true);
    expect(seen[seen.length - 1]).toBe(false);
    expect(seen.filter((v) => v === false)).toHaveLength(1);
  });
});
