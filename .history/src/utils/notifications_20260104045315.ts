import { PushNotifications } from '@capacitor/push-notifications';
import { Capacitor } from '@capacitor/core';
import { toast } from "sonner"; // Ou votre système de toast préféré

export const requestNotificationPermission = async () => {
  if (!Capacitor.isNativePlatform()) {
    // Fallback pour le Web (si testé sur navigateur)
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    return;
  }

  // 1. Vérifier les permissions
  let permStatus = await PushNotifications.checkPermissions();

  if (permStatus.receive === 'prompt') {
    permStatus = await PushNotifications.requestPermissions();
  }

  if (permStatus.receive !== 'granted') {
    console.error("Permission de notification refusée !");
    return;
  }

  // 2. Enregistrer l'appareil auprès de FCM (Firebase)
  await PushNotifications.register();

  // 3. Écouter les événements (Token, Erreur, Réception)
  addListeners();
};

const addListeners = async () => {
  // Récupération du token (utile pour envoyer une notif à CE téléphone précis plus tard)
  PushNotifications.addListener('registration', token => {
    console.info('Mon Token FCM :', token.value);
    // TODO: Envoyer ce token à votre base de données Supabase (table 'drivers')
    // pour savoir à qui envoyer la notif.
  });

  PushNotifications.addListener('registrationError', err => {
    console.error('Erreur inscription FCM: ', err.error);
  });

  // Notification reçue pendant que l'appli est OUVERTE
  PushNotifications.addListener('pushNotificationReceived', notification => {
    console.log('Notification reçue:', notification);
    toast.message(notification.title || "Nouvelle course !", {
        description: notification.body
    });
  });

  // L'utilisateur a cliqué sur la notification
  PushNotifications.addListener('pushNotificationActionPerformed', notification => {
    console.log('Action notification:', notification);
    // Rediriger vers la page des courses
    window.location.href = '/driver'; 
  });
};

// Fonction locale simple (gardée pour compatibilité Web si besoin)
export const notifyNewDelivery = (customerName: string, address: string) => {
   // Sur mobile, c'est le serveur qui enverra le push, cette fonction sert juste de feedback visuel
   toast.message("Nouvelle course disponible !", {
     description: `${customerName} - ${address}`,
   });
};