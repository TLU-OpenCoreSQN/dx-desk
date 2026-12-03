// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'success' | 'danger' | 'dangerOutline' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  icon?: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const variantStyles: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'border border-primary bg-primary hover:bg-primary-hover active:bg-primary-active text-white focus-visible:ring-primary',
  secondary:
    'border border-edge-strong bg-surface text-content hover:bg-surface-muted focus-visible:ring-primary',
  success:
    'border border-status-success bg-status-success text-on-status hover:bg-status-success-solid focus-visible:ring-status-success',
  danger:
    'border border-status-danger bg-status-danger text-on-status hover:bg-status-danger-solid focus-visible:ring-status-danger',
  dangerOutline:
    'border border-status-danger-border bg-surface text-status-danger hover:bg-status-danger-bg focus-visible:ring-status-danger',
  ghost:
    'border border-transparent bg-transparent text-content-muted hover:bg-surface-muted hover:text-content focus-visible:ring-primary',
  outline:
    'border border-edge bg-transparent text-content hover:bg-surface-muted hover:border-edge-strong focus-visible:ring-primary',
};

const sizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
  // Chỉ dùng min-h: giữ vùng chạm 44px tới breakpoint lg và cho nhãn dài xuống dòng không bị cắt.
  // Desktop: sm 32px, md 40px, lg 48px.
  sm: 'min-h-[44px] px-3 py-1.5 text-[0.8125rem] gap-1.5 lg:min-h-8',
  md: 'min-h-[44px] px-3.5 py-2 text-sm font-semibold gap-2 lg:min-h-10',
  lg: 'min-h-12 px-5 py-2.5 text-sm gap-2.5',
};

const spinnerSizeStyles: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-4.5 w-4.5',
};

const BASE =
  'inline-flex items-center justify-center font-semibold rounded-md transition-colors duration-150 motion-reduce:transition-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Lớp của nút, dùng cho <Link> hiển thị như nút: điều hướng phải là liên kết thật (mở tab mới,
 * sao chép địa chỉ), không phải <button onClick={navigate}>.
 */
export function buttonClass(
  variant: NonNullable<ButtonProps['variant']> = 'primary',
  size: NonNullable<ButtonProps['size']> = 'md',
): string {
  return `${BASE} ${variantStyles[variant]} ${sizeStyles[size]}`;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    isLoading = false,
    disabled = false,
    icon,
    leftIcon,
    rightIcon,
    children,
    className = '',
    type = 'button',
    ...props
  },
  ref
) {
  const isDisabled = disabled || isLoading;
  const leadIcon = leftIcon ?? icon;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading ? true : undefined}
      className={`${buttonClass(variant, size)} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2
          aria-hidden="true"
          className={`animate-spin shrink-0 ${spinnerSizeStyles[size]}`}
          data-testid="button-spinner"
        />
      ) : leadIcon ? (
        <span className="shrink-0 flex items-center" aria-hidden="true">
          {leadIcon}
        </span>
      ) : null}

      {children ? <span>{children}</span> : null}

      {!isLoading && rightIcon ? (
        <span className="shrink-0 flex items-center" aria-hidden="true">
          {rightIcon}
        </span>
      ) : null}
    </button>
  );
});

export default Button;
