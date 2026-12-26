'use client';

import Link from 'next/link';
import { DropdownMenu } from 'radix-ui';
import { Pencil, Settings } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import type { TournamentMenuProps } from './tournament-ui.types';

const itemClassName =
    'flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none data-[highlighted]:bg-primary-container data-[highlighted]:text-on-primary-container';

export const TournamentMenu = ({ tournamentSlug }: TournamentMenuProps) => (
    <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
            <Button
                type="button"
                aria-label="Tournament settings"
                title="Settings"
                size="icon"
                className="size-12 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-on-surface focus-visible:ring-0"
            >
                <Settings aria-hidden="true" className="size-5" />
            </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
            <DropdownMenu.Content
                align="end"
                sideOffset={8}
                collisionPadding={16}
                className="z-50 min-w-52 max-w-[calc(100vw-2rem)] rounded-xl border border-inverse-on-surface bg-surface p-1.5 text-on-surface shadow-xl motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-95"
            >
                <DropdownMenu.Item asChild>
                    <Link
                        href={`/tournament/${tournamentSlug}/matches/edit`}
                        className={itemClassName}
                    >
                        <Pencil aria-hidden="true" className="size-4" />
                        Edit matches
                    </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild>
                    <Link
                        href={`/tournament/${tournamentSlug}/settings`}
                        className={itemClassName}
                    >
                        <Settings aria-hidden="true" className="size-4" />
                        Settings
                    </Link>
                </DropdownMenu.Item>
            </DropdownMenu.Content>
        </DropdownMenu.Portal>
    </DropdownMenu.Root>
);
