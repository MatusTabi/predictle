'use client';

import {
    createContext,
    useCallback,
    useContext,
    useRef,
    useState,
} from 'react';
import type { PropsWithChildren } from 'react';
import { Toast } from 'radix-ui';
import { CheckCircle2, CircleAlert, TriangleAlert, X } from 'lucide-react';
import { cn } from './utils';
import type { Notify, ToastNotification } from './toast.types';

const ToastContext = createContext<Notify | null>(null);

export const ToastProvider = ({ children }: PropsWithChildren) => {
    const [notifications, setNotifications] = useState<ToastNotification[]>([]);

    const sequence = useRef(0);

    const notify = useCallback<Notify>((message) => {
        const notification = { ...message, id: String(++sequence.current) };

        setNotifications((current) => [...current, notification].slice(-3));
    }, []);

    return (
        <ToastContext.Provider value={notify}>
            <Toast.Provider swipeDirection="right">
                {children}
                {notifications.map(
                    ({ id, title, description, variant = 'success' }) => {
                        const Icon =
                            variant === 'success'
                                ? CheckCircle2
                                : variant === 'error'
                                  ? CircleAlert
                                  : TriangleAlert;

                        return (
                            <Toast.Root
                                key={id}
                                open
                                type="foreground"
                                duration={variant === 'success' ? 5000 : 8000}
                                onOpenChange={(open) => {
                                    if (!open) {
                                        setNotifications((current) =>
                                            current.filter(
                                                (item) => item.id !== id,
                                            ),
                                        );
                                    }
                                }}
                                className="flex w-full items-start gap-3 rounded-xl border border-inverse-on-surface bg-surface p-4 text-on-surface shadow-xl motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:slide-in-from-right-4 motion-safe:data-[state=open]:fade-in-0"
                            >
                                <Icon
                                    aria-hidden="true"
                                    className={cn('mt-1 size-5 shrink-0', {
                                        'text-emerald-700 dark:text-emerald-300':
                                            variant === 'success',
                                        'text-red-700 dark:text-red-300':
                                            variant === 'error',
                                        'text-amber-800 dark:text-amber-300':
                                            variant === 'warning',
                                    })}
                                />
                                <div className="min-w-0 flex-1 py-1">
                                    <Toast.Title className="break-words text-sm font-semibold">
                                        {title}
                                    </Toast.Title>
                                    {description && (
                                        <Toast.Description className="mt-1 break-words text-sm text-on-surface/75">
                                            {description}
                                        </Toast.Description>
                                    )}
                                </div>
                                <Toast.Close asChild>
                                    <button
                                        type="button"
                                        aria-label="Dismiss notification"
                                        className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                    >
                                        <X
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    </button>
                                </Toast.Close>
                            </Toast.Root>
                        );
                    },
                )}
                <Toast.Viewport
                    label="Notifications ({hotkey})"
                    className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-[max(1rem,env(safe-area-inset-right))] z-[100] flex max-h-screen list-none flex-col gap-3 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:left-auto sm:w-96 sm:max-w-[calc(100vw-2rem)]"
                />
            </Toast.Provider>
        </ToastContext.Provider>
    );
};

export const useToast = (): Notify => {
    const notify = useContext(ToastContext);

    if (!notify) {
        throw new Error('useToast must be used within ToastProvider.');
    }

    return notify;
};
