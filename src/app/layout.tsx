import type { Metadata } from 'next';
import { Sora, Geist } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/navbar/navbar';
import { cn } from '@/lib/utils';
import Providers from '@/components/providers';
import Sidebar from '@/components/sidebar/sidebar';
import { auth } from '@/auth/auth';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

const sora = Sora({
    variable: '--font-sora',
    subsets: ['latin'],
});

export const metadata: Metadata = {
    title: 'Predictle',
    description: 'Predict the results',
};

export default async function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const session = await auth();

    return (
        <html
            lang="en"
            className={cn(
                'h-full',
                'antialiased',
                sora.variable,
                'font-sans',
                geist.variable,
            )}
            suppressHydrationWarning
        >
            <body className="relative min-h-screen flex flex-col">
                <Providers session={session}>
                    <Navbar />
                    <main className="z-10 flex h-full w-full flex-1 min-h-0 bg-[linear-gradient(to_right,#73737320_1px,transparent_1px),linear-gradient(to_bottom,#73737320_1px,transparent_1px)] bg-size-[20px_20px]">
                        <Sidebar />
                        <div className="flex min-w-0 flex-1 flex-col">
                            {children}
                        </div>
                    </main>
                </Providers>
            </body>
        </html>
    );
}
