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
  BellOff,
  CalendarDays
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
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[32px] z-50 flex flex-col max-h-[92vh] shadow-2xl border-t border-border"
          >
            {/* Handle Bar */}
            <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mt-3 mb-2 shrink-0" />

            {/* Header */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-border shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-warning/10 rounded-full flex items-center justify-center">
                  <CalendarDays className="text-warning w-5 h-5" />
                </div>
                <h2 className="text-xl font-bold">Mon Planning</h2>
              </div>
              <button onClick={onClose} className="p-2 bg-muted rounded-full hover:bg-muted/80 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8 pb-12">
              
              {/* Notification Status */}
              <div className={`flex items-center justify-between p-5 rounded-2xl border transition-colors ${notificationsEnabled ? 'bg-success/5 border-success/20' : 'bg-muted/50 border-border'}`}>
                <div className="flex items-center gap-4">
                  {notificationsEnabled ? <Bell className="w-6 h-6 text-success" /> : <BellOff className="w-6 h-6 text-muted-foreground" />}
                  <div>
                    <p className="font-bold text-sm">Alertes intelligentes</p>
                    <p className="text-xs text-muted-foreground italic">Me prévenir en cas de retard prévu</p>
                  </div>
                </div>
                {!notificationsEnabled && (
                  <button onClick={handleEnableNotifications} className="text-sm text-primary font-black uppercase tracking-wider">Activer</button>
                )}
              </div>

              {/* Time Selection Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-muted/30 rounded-2xl border border-border">
                  <p className="text-[10px] font-black uppercase text-muted-foreground mb-2 tracking-widest">Début Service</p>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="bg-transparent font-bold text-xl w-full outline-none focus:text-primary transition-colors"
                  />
                </div>
                <div className="p-4 bg-muted/30 rounded-2xl border border-border">
                  <p className="text-[10px] font-black uppercase text-muted-foreground mb-2 tracking-widest">Fin Service</p>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="bg-transparent font-bold text-xl w-full outline-none focus:text-primary transition-colors"
                  />
                </div>
              </div>

              {/* Duration Info */}
              <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground px-2">
                <Clock className="w-4 h-4" />
                <span>Durée prévue : <b className="text-foreground">{calculateWorkDuration()}</b></span>
              </div>

              {/* Home Address Section */}
              <div className="space-y-3">
                <label className="text-sm font-bold flex items-center gap-2">
                  <Home className="w-4 h-4 text-primary" /> Adresse de retour
                </label>
                <PlacesAutocomplete
                  value={returnAddress}
                  onChange={setReturnAddress}
                  onSelect={handlePlaceSelect}
                  placeholder="Où retournez-vous le soir ?"
                />
              </div>

              <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl text-[11px] leading-relaxed text-muted-foreground italic">
                Ces informations permettent d'optimiser votre trajet de fin de journée et de calculer votre charge de travail réelle.
              </div>

              {/* Action Button */}
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="w-full h-16 bg-primary text-primary-foreground rounded-2xl font-black text-lg shadow-xl shadow-primary/20 active:scale-[0.98] transition-all flex items-center justify-center gap-3"
              >
                {isSaving ? <Loader2 className="w-6 h-6 animate-spin" /> : <><Save className="w-6 h-6" /> ENREGISTRER</>}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

export default DriverScheduleModal;