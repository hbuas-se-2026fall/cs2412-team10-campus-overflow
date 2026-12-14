import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorBoundary } from './ErrorBoundary';

/** 无条件抛错的子组件，用于验证兜底界面。 */
function Bomb(): never {
  throw new Error('组件内部炸了');
}

/**
 * 「先坏后好」取决于外部开关，而不是渲染次数：
 * React 18 在捕获到抛错后会把子树再渲染一遍（开发态的错误恢复尝试），
 * 用计数器写「只在第一次抛」会在第二次渲染时悄悄变绿，断言的就不是重试了。
 */
let broken = true;
function Flaky() {
  if (broken) throw new Error('首次渲染失败');
  return <p>恢复正常</p>;
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    broken = true;
    // React 会把捕获到的异常再向 console.error 输出一遍，测试中静音即可；
    // 边界自身的上报走 componentDidCatch，用 spy 断言。
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('FE-20 子组件渲染抛错时显示兜底界面，不当掉整页', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('heading', { name: '页面出了点问题' })).toBeInTheDocument();
    expect(screen.getByText('组件内部炸了')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重试' })).toBeInTheDocument();
    // 异常已上报到控制台，后续接监控时无需改动边界实现
    expect(console.error).toHaveBeenCalled();
  });

  it('FE-21 点「重试」后重新渲染子树，恢复后正常显示内容', async () => {
    const user = userEvent.setup();
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    );

    expect(screen.getByText('首次渲染失败')).toBeInTheDocument();

    broken = false; // 模拟故障已排除
    await user.click(screen.getByRole('button', { name: '重试' }));

    expect(screen.getByText('恢复正常')).toBeInTheDocument();
    expect(screen.queryByText('页面出了点问题')).not.toBeInTheDocument();
  });
});
