import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { toast } from "sonner";

// Variable pour suivre l'état de la permission (synchronisé)
let permissionStatus: 'granted' | 'denied' | 'prompt' = 'prompt';

// 1. Demande de permission (Compatible Web & Mobile)
export const requestNotificationPermission = async (): Promise<boolean> => {
  if (Capacitor.isNativePlatform()) {
    // --- LOGIQUE MOBILE (Android/iOS) ---
    try {
      let permStatus = await PushNotifications.checkPermissions();

      if (permStatus.receive === 'prompt') {
        permStatus = await PushNotifications.requestPermissions();
      }

      if (permStatus.receive === 'granted') {
        permissionStatus = 'granted';
        await PushNotifications.register();
        addListeners(); // Active les écouteurs
        return true;
      }
    } catch (e) {
      console.error("Erreur Push Capacitor:", e);
    }
    permissionStatus = 'denied';
    return false;

  } else {
    // --- LOGIQUE WEB (Navigateur) ---
    if (!('Notification' in window)) return false;
    
    if (Notification.permission === 'granted') {
      permissionStatus = 'granted';
      return true;
    }

    const permission = await Notification.requestPermission();
    permissionStatus = permission === 'granted' ? 'granted' : 'denied';
    return permissionStatus === 'granted';
  }
};

// 2. Vérification de l'état (Fonction qui manquait et causait l'erreur)
export const isNotificationEnabled = (): boolean => {
  if (Capacitor.isNativePlatform()) {
    return permissionStatus === 'granted';
  }
  return 'Notification' in window && Notification.permission === 'granted';
};

// 3. Écouteurs d'événements (Pour recevoir les notifs Firebase sur mobile)
const addListeners = async () => {
  await PushNotifications.removeAllListeners();

  PushNotifications.addListener('registration', token => {
    console.info('TOKEN FCM:', token.value);
    // C'est ici que vous pourriez envoyer le token à Supabase plus tard
  });

  PushNotifications.addListener('registrationError', err => {
    console.error('Erreur inscription FCM:', err.error);
  });

  PushNotifications.addListener('pushNotificationReceived', notification => {
    console.log('Notification reçue:', notification);
    // Affiche un Toast quand l'app est ouverte
    toast.message(notification.title || "Notification", {
      description: notification.body
    });
  });

  PushNotifications.addListener('pushNotificationActionPerformed', notification => {
    console.log('Notification cliquée:', notification);
    // Redirection possible ici
    window.location.href = '/driver'; 
  });
};

// 4. Fonction générique d'envoi (Fallback sur Toast pour l'interface locale)
export const sendNotification = (title: string, options?: any): void => {
  // Sur mobile, on ne génère pas de "Notification()" locale ici car on utilise les Toasts UI
  // pour éviter les doublons avec les vrais Pushs système.
  toast.message(title, {
    description: options?.body,
  });
  
  // Si on est sur Web, on peut tenter une notif native si permis
  if (!Capacitor.isNativePlatform() && isNotificationEnabled()) {
    try {
      new Notification(title, options);
    } catch (e) {
      console.error(e);
    }
  }
};

// 5. Fonctions spécifiques (Réintégrées pour éviter les erreurs d'import)

export const notifyNewDelivery = (customerName: string, address: string): void => {
  sendNotification('Nouvelle livraison assignée', {
    body: `${customerName} - ${address}`,
    tag: 'new-delivery',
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