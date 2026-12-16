import axios, {
  type AxiosAdapter,
  type AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * 用自定义 adapter 替代 XHR/HTTP 适配器：拦截器链（CSRF 注入、Loading 计数、
 * Problem Details → ApiError）全部真实执行，只有网络这一段被替换，不引入额外 mock 库。
 */
interface Plan {
  status?: number;
  data?: unknown;
  /** 模拟服务端在响应里 Set-Cookie（CSRF 预取靠它写 XSRF-TOKEN）。 */
  setCookie?: string;
  networkError?: Error;
}

const plans: Plan[] = [];
const seen: InternalAxiosRequestConfig[] = [];

const adapter: AxiosAdapter = async (config) => {
  seen.push(config);
  const plan = plans.shift() ?? {};
  if (plan.setCookie) document.cookie = plan.setCookie;
  if (plan.networkError) throw plan.networkError;

  const status = plan.status ?? 200;
  const response: AxiosResponse = {
    data: plan.data ?? {},
    status,
    statusText: String(status),
    headers: {},
    config,
    request: {},
  };
  if (status >= 200 && status < 300) return response;

  throw Object.assign(new Error(`Request failed with status code ${status}`), {
    isAxiosError: true,
    response,
    config,
  });
};

// 必须在导入 http 之前设置：http 与内部 raw 实例在模块初始化时从 axios.defaults 继承 adapter。
axios.defaults.adapter = adapter;

const { http, request, ApiError, onLoadingChange } = await import('./http');

const respond = (...next: Plan[]): void => {
  plans.push(...next);
};

const headerOf = (index: number, name: string): unknown =>
  (seen[index]?.headers as AxiosHeaders | undefined)?.get(name);

describe('http 拦截器（RFC 9457 → ApiError）', () => {
  beforeEach(() => {
    plans.length = 0;
    seen.length = 0;
    http.defaults.adapter = adapter;
  });

  afterEach(() => {
    http.defaults.adapter = adapter;
  });

  it('FE-11 业务错误码取自 body.code，文案取自 body.detail', async () => {
    respond({
      status: 401,
      data: {
        type: 'about:blank',
        title: 'Unauthorized',
        status: 401,
        code: 'AUTH-403-CSRF',
        detail: 'CSRF token 缺失或已过期',
      },
    });

    let caught: unknown;
    try {
      await http.get('/v1/questions');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const error = caught as InstanceType<typeof ApiError>;
    expect(error.name).toBe('ApiError');
    expect(error.status).toBe(401);
    expect(error.code).toBe('AUTH-403-CSRF');
    expect(error.message).toBe('CSRF token 缺失或已过期');
  });

  it('FE-12 无 response（断网/超时）时兜底为 status 0、code SYS-000', async () => {
    respond({ networkError: new Error('Network Error') });

    let caught: unknown;
    try {
      await http.get('/v1/questions');
    } catch (error) {
      caught = error;
    }

    const error = caught as InstanceType<typeof ApiError>;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.code).toBe('SYS-000');
    expect(error.message).toBe('Network Error');
  });

  it('FE-13 写请求带上已存在 Cookie 里的 XSRF-TOKEN，并做 URL 解码', async () => {
    document.cookie = 'XSRF-TOKEN=abc%2Bdef; path=/';
    respond({ data: { id: 1 } });

    await request({ method: 'POST', url: '/v1/questions', data: { title: 'x' } });

    expect(seen).toHaveLength(1);
    expect(headerOf(0, 'X-XSRF-TOKEN')).toBe('abc+def');
  });

  it('FE-13b 读请求不注入 CSRF 头，也不触发预取', async () => {
    document.cookie = 'XSRF-TOKEN=keep; path=/';
    respond({ data: { items: [] } });

    await http.get('/v1/questions');

    expect(seen).toHaveLength(1);
    expect(headerOf(0, 'X-XSRF-TOKEN')).toBeUndefined();
  });

  it('FE-14b CSRF 预取走 /api 前缀（与业务实例同源），否则生产 nginx 会回落到 SPA 首页', async () => {
    // 场景：退出登录后 Cookie 被清空，再次登录需要经拦截器预取 CSRF
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    respond(
      { data: { token: 'ignored' }, setCookie: 'XSRF-TOKEN=fresh; path=/' },
      { data: { id: 1 } },
    );

    await request({
      method: 'POST',
      url: '/v1/auth/login',
      data: { username: 'a', password: 'b' },
    });

    expect(seen[0]?.url).toBe('/v1/auth/csrf');
    expect(seen[0]?.baseURL).toBe('/api');
    expect(headerOf(1, 'X-XSRF-TOKEN')).toBe('fresh');
  });

  it('FE-14 缺少 Cookie 时先 GET /v1/auth/csrf 预取，再带新 token 重放业务请求', async () => {
    respond(
      { data: { token: 'ignored' }, setCookie: 'XSRF-TOKEN=zzz; path=/' },
      { data: { id: 9 } },
    );

    await request({ method: 'POST', url: '/v1/questions', data: { title: 'x' } });

    expect(seen.map((config) => config.url)).toEqual(['/v1/auth/csrf', '/v1/questions']);
    expect(headerOf(0, 'X-XSRF-TOKEN')).toBeUndefined();
    expect(headerOf(1, 'X-XSRF-TOKEN')).toBe('zzz');
  });

  it('FE-20 并发请求共用一个 Loading 计数，最后一个结束才收起', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const gated: AxiosAdapter = async (config) => {
      seen.push(config);
      await gate;
      return { data: {}, status: 200, statusText: '200', headers: {}, config, request: {} };
    };
    http.defaults.adapter = gated;

    const events: boolean[] = [];
    const unsubscribe = onLoadingChange((loading) => events.push(loading));

    const first = request({ method: 'GET', url: '/v1/a' });
    const second = request({ method: 'GET', url: '/v1/b' });

    await new Promise((resolve) => setTimeout(resolve, 0));
    // 每开始一个请求都会通知一次（订阅方 setState(true) 幂等），此处只锁语义：
    // 只要还有请求在飞，对外状态就必须是 true，绝不能提前变 false。
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((loading) => loading === true)).toBe(true);

    release();
    await Promise.all([first, second]);
    expect(events.at(-1)).toBe(false);

    unsubscribe();
    expect(events.at(-1)).toBe(false);
  });

  it('FE-20b 业务请求失败时 Loading 计数同样回落（try/finally 覆盖所有出口）', async () => {
    const events: boolean[] = [];
    const unsubscribe = onLoadingChange((loading) => events.push(loading));
    http.defaults.adapter = async () => {
      throw new Error('network down');
    };

    await expect(request({ method: 'GET', url: '/v1/a' })).rejects.toBeInstanceOf(ApiError);
    expect(events.at(-1)).toBe(false);

    unsubscribe();
  });

  it('FE-20c 写请求预取 CSRF 失败时不会泄漏 Loading 计数', async () => {
    const events: boolean[] = [];
    const unsubscribe = onLoadingChange((loading) => events.push(loading));
    // 请求拦截器里 raw.get('/v1/auth/csrf') 走同一个自定义 adapter，消耗这条失败计划
    respond({ networkError: new Error('csrf fetch failed') });

    await expect(
      request({ method: 'POST', url: '/v1/questions', data: { title: 'x' } }),
    ).rejects.toBeTruthy();
    expect(seen.map((config) => config.url)).toEqual(['/v1/auth/csrf']);
    expect(events.at(-1)).toBe(false);

    unsubscribe();
  });
});
