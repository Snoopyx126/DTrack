import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Truck, ArrowRight, MapPin, Clock, Route, Shield } from 'lucide-react';

const Index: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  React.useEffect(() => {
    if (isAuthenticated && user) {
      navigate(user.role === 'driver' ? '/driver' : '/dashboard');
    }
  }, [isAuthenticated, user, navigate]);

  const features = [
    {
      icon: MapPin,
      title: 'Suivi en temps réel',
      description: 'Localisez vos livreurs et suivez chaque livraison en direct'
    },
    {
      icon: Route,
      title: 'Optimisation des trajets',
      description: 'Calcul automatique du meilleur itinéraire avec Google Maps'
    },
    {
      icon: Clock,
      title: 'Gestion des horaires',
      description: 'Planifiez les livraisons selon les disponibilités'
    },
    {
      icon: Shield,
      title: 'Sécurisé',
      description: 'Données protégées et communications chiffrées'
    },
  ];

  return (
    <div className="min-h-screen bg-background mobile-safe-area">
      {/* Hero Section */}
      <div className="relative overflow-hidden">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-primary/10" />
        
        {/* Decorative elements */}
        <div className="absolute top-20 right-10 w-64 h-64 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute bottom-20 left-10 w-48 h-48 bg-primary/5 rounded-full blur-2xl" />

        <div className="relative max-w-6xl mx-auto px-6 py-16 lg:py-24">
          <div className="text-center">
            {/* Logo */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5 }}
              className="inline-flex items-center justify-center w-20 h-20 bg-primary rounded-3xl mb-8 shadow-lg"
            >
              <Truck className="w-10 h-10 text-primary-foreground" />
            </motion.div>

            {/* Title */}
            <motion.h1
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.1 }}
              className="text-4xl lg:text-5xl font-bold text-foreground mb-4"
            >
              DeliveryTracker
            </motion.h1>

            <motion.p
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="text-xl text-muted-foreground max-w-2xl mx-auto mb-10"
            >
              Gérez vos livraisons en temps réel. Optimisez vos trajets. 
              Simplifiez votre logistique.
            </motion.p>

            {/* CTA Buttons */}
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="flex flex-col sm:flex-row items-center justify-center gap-4"
            >
              <button
                onClick={() => navigate('/auth')}
                className="btn-primary flex items-center gap-2 text-lg px-8 py-4"
              >
                Commencer
                <ArrowRight className="w-5 h-5" />
              </button>
              <button
                onClick={() => navigate('/auth')}
                className="btn-secondary flex items-center gap-2 text-lg px-8 py-4"
              >
                Se connecter
              </button>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <section className="py-16 lg:py-24 bg-card border-t border-border">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-foreground mb-4">
              Tout ce dont vous avez besoin
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Une solution complète pour gérer vos livraisons de A à Z
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.1 * index }}
                className="bg-background border border-border rounded-2xl p-6 hover:shadow-lg transition-all hover:-translate-y-1"
              >
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mb-4">
                  <feature.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-semibold text-foreground mb-2">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-16 lg:py-24">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-foreground mb-4">
              Comment ça marche?
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { step: '1', title: 'Créez un compte', description: 'Inscrivez-vous en tant que livreur ou entreprise' },
              { step: '2', title: 'Ajoutez vos livraisons', description: 'Entrez les adresses et l\'itinéraire est calculé automatiquement' },
              { step: '3', title: 'Suivez en temps réel', description: 'Visualisez l\'avancement de chaque livraison' },
            ].map((item, index) => (
              <motion.div
                key={item.step}
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.1 * index }}
                className="text-center"
              >
                <div className="w-16 h-16 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                  {item.step}
                </div>
                <h3 className="font-semibold text-foreground mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <section className="py-16 bg-primary">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h2 className="text-3xl font-bold text-primary-foreground mb-4">
            Prêt à optimiser vos livraisons?
          </h2>
          <p className="text-primary-foreground/80 mb-8">
            Rejoignez des centaines d'entreprises qui font confiance à DeliveryTracker
          </p>
          <button
            onClick={() => navigate('/auth')}
            className="bg-card text-foreground px-8 py-4 rounded-xl font-semibold hover:bg-card/90 transition-all shadow-lg"
          >
            Créer un compte gratuit
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 border-t border-border">
        <div className="max-w-6xl mx-auto px-6 text-center text-sm text-muted-foreground">
          <p>© 2024 DeliveryTracker. Tous droits réservés.</p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
