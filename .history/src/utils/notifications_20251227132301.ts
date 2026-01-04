import { toast } from 'sonner';

// Notification permission state
let notificationPermission: NotificationPermission = 'default';

// Request notification permission
export const requestNotificationPermission = async (): Promise<boolean> => {
  if (!('Notification' in window)) {
    console.log('This browser does not support notifications');
    return false;
  }

  if (Notification.permission === 'granted') {
    notificationPermission = 'granted';
    return true;
  }

  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    notificationPermission = permission;
    return permission === 'granted';
  }

  return false;
};

// Check if notifications are enabled
export const isNotificationEnabled = (): boolean => {
  return 'Notification' in window && Notification.permission === 'granted';
};

// Send a push notification
export const sendNotification = (title: string, options?: NotificationOptions): void => {
  if (!isNotificationEnabled()) {
    // Fallback to toast notification
    toast(title, {
      description: options?.body,
    });
    return;
  }

  try {
    const notification = new Notification(title, {
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      ...options,
    });

    notification.onclick = () => {
      window.focus();
      notification.close();
    };

    // Auto close after 5 seconds
    setTimeout(() => {
      notification.close();
    }, 5000);
  } catch (error) {
    console.error('Error sending notification:', error);
    // Fallback to toast
    toast(title, {
      description: options?.body,
    });
  }
};

// Notification types for the delivery app
export const notifyNewDelivery = (customerName: string, address: string): void => {
  sendNotification('Nouvelle livraison assignée', {
    body: `${customerName} - ${address}`,
    tag: 'new-delivery',
    requireInteraction: true,
  });
};

export const notifyDeliveryCompleted = (customerName: string): void => {
  sendNotification('Livraison terminée', {
    body: `Livraison pour ${customerName} complétée avec succès`,
    tag: 'delivery-completed',
  });
};

export const notifyScheduleWarning = (timeRemaining: string): void => {
  sendNotification('Attention: Horaire dépassé', {
    body: `Le temps estimé dépasse votre horaire de fin de ${timeRemaining}`,
    tag: 'schedule-warning',
    requireInteraction: true,
  });
};

export const notifyDriverOnline = (driverName: string): void => {
  sendNotification('Livreur en ligne', {
    body: `${driverName} est maintenant disponible`,
    tag: 'driver-online',
  });
};

export const notifyRouteOptimized = (savedTime: string): void => {
  sendNotification('Itinéraire optimisé', {
    body: `Nouveau trajet calculé. Temps économisé: ${savedTime}`,
    tag: 'route-optimized',
  });
};
