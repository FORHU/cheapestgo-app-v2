'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { Input, type InputProps } from '@/shared/components/ui/input';

type PasswordInputProps = Pick<InputProps, 'value' | 'onChange' | 'error' | 'disabled' | 'placeholder'> & {
    id: string;
    field: 'password' | 'newPassword' | 'confirmPassword';
};

export function PasswordInput({ id, field, ...props }: PasswordInputProps) {
    const t = useTranslations('auth');
    const [visible, setVisible] = useState(false);
    const Icon = visible ? EyeOff : Eye;
    const toggleLabel = field === 'confirmPassword'
        ? (visible ? t('hideConfirmation') : t('showConfirmation'))
        : (visible ? t('hidePassword') : t('showPassword'));

    return (
        <Input
            {...props}
            id={id}
            label={t(field)}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            icon={Lock}
            aria-invalid={Boolean(props.error)}
            className="pr-12"
            trailing={
                <button
                    type="button"
                    aria-label={toggleLabel}
                    aria-controls={id}
                    disabled={props.disabled}
                    onClick={() => setVisible((shown) => !shown)}
                    className="flex size-9 items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-400 dark:hover:text-slate-200"
                >
                    <Icon size={16} aria-hidden="true" />
                </button>
            }
        />
    );
}
