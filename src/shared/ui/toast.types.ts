type ToastMessage = {
    title: string;
    description?: string;
    variant?: 'success' | 'error' | 'warning';
};

export type ToastNotification = ToastMessage & { id: string };

export type Notify = (message: ToastMessage) => void;
