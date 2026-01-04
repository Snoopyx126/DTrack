import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useGoogleMaps } from '@/contexts/GoogleMapsContext';
import { Key, Save, Loader2, ExternalLink, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

const ApiKeySetup: React.FC = () => {
  const { apiKey, setApiKey } = useGoogleMaps();
  const [inputKey, setInputKey] = useState(apiKey);
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!inputKey.trim()) {
      toast.error('Veuillez entrer une clé API');
      return;
    }

    setIsSaving(true);
    
    try {
      await new Promise(resolve => setTimeout(resolve, 500));
      setApiKey(inputKey.trim());
      toast.success('Clé API enregistrée!');
    } catch (error) {
      toast.error('Erreur lors de la sauvegarde');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="bg-card border border-border rounded-2xl p-6 shadow-lg">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
              <Key className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-foreground">Configuration Google Maps</h1>
              <p className="text-sm text-muted-foreground">Ajoutez votre clé API</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">
                Clé API Google Maps
              </label>
              <input
                type="text"
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="AIza..."
                className="input-field"
              />
            </div>

            {apiKey && (
              <div className="flex items-center gap-2 text-sm text-success">
                <CheckCircle2 className="w-4 h-4" />
                <span>Clé API configurée</span>
              </div>
            )}

            <div className="bg-muted/50 rounded-xl p-4">
              <p className="text-sm text-muted-foreground mb-2">
                Pour obtenir une clé API Google Maps:
              </p>
              <ol className="text-sm text-muted-foreground space-y-1 list-decimal list-inside">
                <li>Allez sur la Console Google Cloud</li>
                <li>Créez un projet ou sélectionnez-en un</li>
                <li>Activez l'API Maps JavaScript</li>
                <li>Créez une clé API</li>
              </ol>
              <a
                href="https://console.cloud.google.com/google/maps-apis/overview"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline mt-3"
              >
                Console Google Cloud
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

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
        </div>
      </motion.div>
    </div>
  );
};

export default ApiKeySetup;
