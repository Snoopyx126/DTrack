import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth, DriverSchedule } from '@/contexts/AuthContext';
import PlacesAutocomplete from '@/components/PlacesAutocomplete';
import { 
  X, 
  Clock, 
  Save,
  Loader2,
  Home,
  Bell,
  BellOff
} from 'lucide-react';
import { toast } from 'sonner';
import { requestNotificationPermission, isNotificationEnabled } from '@/utils/notifications';

interface DriverScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DriverScheduleModal: React.FC<DriverScheduleModalProps> = ({ isOpen, onClose }) => {
  const { driverSchedule, updateDriverSchedule } = useAuth();

  const [startTime, setStartTime] = useState(driverSchedule?.startTime || '08:00');
  const [endTime, setEndTime] = useState(driverSchedule?.endTime || '18:00');
  const [returnAddress, setReturnAddress] = useState(driverSchedule?.returnAddress || '');
  const [returnLat, setReturnLat] = useState<number | undefined>(driverSchedule?.returnLat);
  const [returnLng, setReturnLng] = useState<number | undefined>(driverSchedule?.returnLng);
  const [isSaving, setIsSaving] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(isNotificationEnabled());

  useEffect(() => {
    if (driverSchedule) {
      setStartTime(driverSchedule.startTime);
      setEndTime(driverSchedule.endTime);
      setReturnAddress(driverSchedule.returnAddress);
      setReturnLat(driverSchedule.returnLat);
      setReturnLng(driverSchedule.returnLng);
    }
  }, [driverSchedule]);

  const handlePlaceSelect = (place: { address: string; lat: number; lng: number }) => {
    setReturnAddress(place.address);
    setReturnLat(place.lat);
    setReturnLng(place.lng);
  };

  const handleEnableNotifications = async () => {
    const granted = await requestNotificationPermission();
    setNotificationsEnabled(granted);
    if (granted) {
      toast.success('Notifications activées!');
    } else {
      toast.error('Permission refusée');
    }
  };

  const handleSave = async () => {
    if (!startTime || !endTime || !returnAddress) {
      toast.error('Veuillez remplir tous les champs');
      return;
    }

    setIsSaving(true);

    try {
      await new Promise(resolve => setTimeout(resolve, 500));

      updateDriverSchedule({
        startTime,
        endTime,
        returnAddress,
        returnLat,
        returnLng,
      });

      toast.success('Horaires mis à jour!');
      onClose();
    } catch (error) {
      toast.error('Erreur lors de la sauvegarde');
    } finally {
      setIsSaving(false);
    }
  };

  const calculateWorkDuration = () => {
    const start = startTime.split(':').map(Number);
    const end = endTime.split(':').map(Number);
    const startMins = start[0] * 60 + start[1];
    const endMins = end[0] * 60 + end[1];
    const diff = endMins - startMins;
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    return `${hours}h${mins > 0 ? ` ${mins}min` : ''}`;
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-foreground/20 backdrop-blur-sm z-50"
          />

          {/* Modal - Structure corrigée pour mobile */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed left-4 right-4 top-1/2 -translate-y-1/2 bg-card rounded-2xl shadow-xl z-50 max-w-md mx-auto flex flex-col max-h-[85dvh] border border-border"
          >
            {/* Header Fixe (shrink-0) */}
            <div className="flex items-center justify-between p-6 border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                  <Clock className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Mes horaires</h2>
                  <p className="text-sm text-muted-foreground">Configurez vos heures de travail</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-muted rounded-xl transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            {/* Content Scrollable (flex-1 overflow-y-auto) */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Notifications */}
              <div className="flex items-center justify-between p-4 bg-muted/50 rounded-xl">
                <div className="flex items-center gap-3">
                  {notificationsEnabled ? (
                    <Bell className="w-5 h-5 text-success" />
                  ) : (
                    <BellOff className="w-5 h-5 text-muted-foreground" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-foreground">Notifications</p>
                    <p className="text-xs text-muted-foreground">
                      {notificationsEnabled ? 'Activées' : 'Désactivées'}
                    </p>
                  </div>
                </div>
                {!notificationsEnabled && (
                  <button
                    onClick={handleEnableNotifications}
                    className="text-sm text-primary font-medium hover:underline"
                  >
                    Activer
                  </button>
                )}
              </div>

              {/* Time Range */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    Heure de début
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    Heure de fin
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              {/* Working Hours Display */}
              <div className="bg-muted/50 rounded-xl p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock className="w-4 h-4" />
                  <span>Durée de travail: {calculateWorkDuration()}</span>
                </div>
              </div>

              {/* Return Address with Google Places */}
              <div>
                <label className="block text-sm font-medium text-foreground mb-1.5">
                  Adresse de retour
                </label>
                <PlacesAutocomplete
                  value={returnAddress}
                  onChange={setReturnAddress}
                  onSelect={handlePlaceSelect}
                  placeholder="Où devez-vous retourner après les livraisons?"
                />
              </div>

              {/* Info */}
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                <p className="text-sm text-muted-foreground">
                  Ces informations sont utilisées pour calculer si toutes les livraisons peuvent être effectuées avant la fin de votre service, et pour vous envoyer des alertes.
                </p>
              </div>

              {/* Save Button */}
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                {isSaving ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Save className="w-5 h-5" />
                    Enregistrer
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default DriverScheduleModal;