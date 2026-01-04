import React, { useState } from 'react';
import { Menu, X } from "lucide-react"; // Icônes
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useNavigate } from "react-router-dom"; // Ou votre méthode de navigation habituelle

// Remplacez par le chemin réel de votre logo ou une URL
const LOGO_URL = "@public/logog.png"; 

interface NavbarProps {
  // Vous pouvez passer des props si besoin, comme l'utilisateur connecté
}

const Navbar = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);

  // Liste de vos liens de navigation
  const menuItems = [
    { label: "Tableau de bord", path: "/dashboard" },
    { label: "Historique", path: "/history" },
    { label: "Mon Compte", path: "/account" },
    { label: "Paramètres", path: "/settings" },
    { label: "Déconnexion", path: "/auth", action: () => console.log("Déconnexion...") },
  ];

  const handleNavigation = (path: string, action?: () => void) => {
    if (action) action();
    navigate(path);
    setIsOpen(false); // Ferme le menu après le clic sur mobile
  };

  return (
    <nav className="border-b bg-background p-4 flex items-center justify-between sticky top-0 z-50 shadow-sm">
      
      {/* --- PARTIE GAUCHE : LOGO --- */}
      <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate('/')}>
        {/* Remplacez src par votre fichier logo */}
        <img src={LOGO_URL} alt="Logo" className="h-10 w-auto object-contain" />
        <span className="font-bold text-xl hidden md:block">NomDeLapp</span>
      </div>

      {/* --- PARTIE DROITE (PC) : Menu classique --- */}
      <div className="hidden md:flex items-center gap-6">
        {menuItems.map((item) => (
          <button
            key={item.label}
            onClick={() => handleNavigation(item.path, item.action)}
            className="text-sm font-medium hover:text-primary transition-colors"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* --- PARTIE DROITE (MOBILE) : Menu Hamburger --- */}
      <div className="md:hidden">
        <Sheet open={isOpen} onOpenChange={setIsOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon">
              <Menu className="h-6 w-6" />
            </Button>
          </SheetTrigger>
          
          <SheetContent side="left" className="w-[300px] sm:w-[400px]">
            <div className="flex flex-col gap-6 mt-10">
              {/* Logo dans le menu mobile aussi */}
              <div className="flex justify-center mb-6">
                 <img src={LOGO_URL} alt="Logo" className="h-16 w-auto" />
              </div>

              {/* Liens du menu mobile */}
              <nav className="flex flex-col gap-4">
                {menuItems.map((item) => (
                  <Button
                    key={item.label}
                    variant="ghost"
                    className="justify-start text-lg"
                    onClick={() => handleNavigation(item.path, item.action)}
                  >
                    {item.label}
                  </Button>
                ))}
              </nav>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
};

export default Navbar;