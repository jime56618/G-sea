import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { API_URL, TOKEN_KEY } from '../utils/constants';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import TrialBanner from './TrialBanner';
import { 
  Bell, Settings, X, Bug, UserPlus, 
  Moon, Languages, Smartphone, ChevronRight,
  CreditCard, Box, Camera, ShieldCheck, Plug
} from 'lucide-react';

// --- SUB-COMPONENTES AUXILIARES ---

function NotificationItem({ icon, title, time }) {
  return (
    <div className="flex items-start gap-3 p-1">
      <div className="mt-0.5 w-7 h-7 flex items-center justify-center bg-slate-50 rounded-lg border border-slate-100 shadow-sm text-slate-500">
        {icon}
      </div>
      <div>
        <p className="text-sm text-slate-700 font-medium leading-tight">{title}</p>
        <p className="text-[11px] text-slate-400 mt-0.5">{time}</p>
      </div>
    </div>
  );
}

function ActivityItem({ img, title, time }) {
  return (
    <div className="flex items-start gap-3 pb-6 relative">
      <div className="z-10 -ml-[13px] w-6 h-6 rounded-full border-2 border-white overflow-hidden shadow-sm bg-white">
        <img src={img} className="w-full h-full object-cover" alt="activity" />
      </div>
      <div className="flex flex-col">
        <p className="text-sm text-slate-700 font-medium leading-tight">{title}</p>
        <p className="text-[11px] text-slate-400 mt-0.5">{time}</p>
      </div>
    </div>
  );
}

function SettingRow({ icon, title, subtitle, action }) {
  return (
    <div className="flex justify-between items-center p-4 hover:bg-slate-50 rounded-2xl transition-all border border-transparent hover:border-slate-100">
      <div className="flex items-center gap-3">
        <div className="text-slate-400">{icon}</div>
        <div>
          <p className="text-sm font-bold text-slate-700 leading-tight">{title}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function ModuleRow({ icon, title, subtitle, badge, color }) {
  return (
    <div className="flex justify-between items-center p-3 hover:bg-slate-50 rounded-xl transition-all cursor-pointer group">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-white rounded-lg shadow-sm text-slate-400 group-hover:text-[#1E488F] transition-colors">{icon}</div>
        <div>
          <p className="text-sm font-bold text-slate-700 leading-tight">{title}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>
      </div>
      <span className={`text-[9px] font-black px-2 py-0.5 rounded-md uppercase tracking-tighter ${color}`}>{badge}</span>
    </div>
  );
}

// --- COMPONENTE PRINCIPAL ---
export default function UserNavbar() {
  const { user, role, subscription, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [activePanel, setActivePanel] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [userData, setUserData] = useState(() => ({
    name: user?.name || '',
    avatar: user?.avatar || '',
    avatarFile: null
  }));

  useEffect(() => {
    if (user) {
      setUserData((prev) => ({
        ...prev,
        ...user,
        name: user.name || prev.name,
        avatar: user.avatar || prev.avatar,
        avatarFile: null,
      }));
    }
  }, [user]);

  const togglePanel = (panel) => {
    setActivePanel(activePanel === panel ? null : panel);
  };

  // 🔥 IMAGE CHANGE
  const handleImageChange = (e) => {
    const file = e.target.files[0];

    if (file) {
      setUserData({
        ...userData,
        avatarFile: file
      });
    }
  };

  // 🔥 SAVE PROFILE
  const handleSave = async () => {
    try {
      const token = localStorage.getItem(TOKEN_KEY);

      const formData = new FormData();
      formData.append('name', userData.name);

      if (userData.avatarFile) {
        formData.append('avatar', userData.avatarFile);
      }

      const res = await fetch(`${API_URL}/user`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        body: formData
      });

      const data = await res.json();

      setUserData({
        ...data,
        avatarFile: null
      });

      setIsEditModalOpen(false);

    } catch (err) {
      console.error(err);
    }
  };

  if (authLoading && !user) {
    return <p className="px-8 text-slate-400 text-sm">Cargando…</p>;
  }

  // 🔥 AVATAR DINÁMICO
  const avatarSrc = userData.avatarFile
    ? URL.createObjectURL(userData.avatarFile)
    : userData.avatar || (userData.name ? `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.name)}` : '');

  const roleLabel = role?.name || role?.slug || '';
  const trialHint =
    subscription?.status === 'trialing'
      ? ` · Trial ${subscription.days_left}d`
      : '';

  return (
    <>
    <TrialBanner />
    <div className="flex justify-end items-center gap-3 pt-8 px-8 mb-10 relative flex-wrap">
      <WorkspaceSwitcher />

      {/* SETTINGS */}
      <button onClick={() => togglePanel('settings')}
        className={`p-2.5 rounded-full ${activePanel === 'settings' ? 'bg-blue-600 text-white' : 'bg-white'}`}>
        <Settings size={20} />
      </button>

      {/* NOTIFICATIONS */}
      <button onClick={() => togglePanel('notifications')}
        className={`p-2.5 rounded-full ${activePanel === 'notifications' ? 'bg-blue-600 text-white' : 'bg-white'}`}>
        <Bell size={20} />
      </button>

      {/* PROFILE */}
      <div onClick={() => togglePanel('profile')}
        className="flex items-center gap-3 cursor-pointer">

        <img src={avatarSrc} className="w-10 h-10 rounded-full object-cover" />

        <div>
          <p className="font-bold">{userData.name}</p>
          {(roleLabel || trialHint) && (
            <p className="text-xs text-slate-500">
              {roleLabel}
              {trialHint}
            </p>
          )}
        </div>
      </div>

      {/* MODAL EDIT */}
      <AnimatePresence>
        {isEditModalOpen && (
          <div className="fixed inset-0 flex items-center justify-center p-5 z-[10000]">

            <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[3px]"
              onClick={() => setIsEditModalOpen(false)} />

            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative bg-white rounded-2xl border border-[#e5eaf1] w-full max-w-md z-50 overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-[#e8edf4]">
                <h2 className="text-lg font-extrabold text-[#0b1b3d]">Editar perfil</h2>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-[#0b1b3d] transition"
                  aria-label="Cerrar"
                >
                  <X size={18} />
                </button>
              </div>

              {/* AVATAR */}
              <div className="flex flex-col items-center gap-4 px-6 py-5 bg-[#fafbfd]">

                <div className="relative">
                  <img src={avatarSrc}
                    className="w-24 h-24 rounded-full object-cover border border-slate-200" />

                  <label className="absolute bottom-0 right-0 bg-[#1e488f] p-2 rounded-full cursor-pointer shadow">
                    <Camera size={14} color="white" />
                    <input type="file" className="hidden"
                      onChange={handleImageChange} />
                  </label>
                </div>

                {/* NAME */}
                <div className="w-full flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-slate-700">Nombre</label>
                  <input
                    value={userData.name}
                    onChange={(e) => setUserData({ ...userData, name: e.target.value })}
                    className="w-full h-[42px] border border-[#d5dde8] bg-white px-3.5 rounded-lg text-sm text-[#0b1b3d] focus:outline-none focus:border-[#1e488f]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 px-6 py-3.5 border-t border-[#e8edf4] bg-white">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 h-[42px] rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-5 h-[42px] rounded-lg text-sm font-bold bg-[#00e676] hover:bg-[#00d16a] text-[#0b1b3d] transition"
                >
                  Guardar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* PANEL */}
      <AnimatePresence>
        {activePanel && (
          <>
            <div className="fixed inset-0 bg-black/10"
              onClick={() => setActivePanel(null)} />

            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              className="fixed right-0 top-0 w-80 h-full bg-white shadow p-6 z-50"
            >

              <div className="flex justify-between mb-6">
                <h2 className="font-bold">
                  {activePanel === 'profile' ? 'Perfil' :
                   activePanel === 'notifications' ? 'Notificaciones' :
                   'Configuración'}
                </h2>
                <button onClick={() => setActivePanel(null)}><X /></button>
              </div>

              {/* PROFILE PANEL */}
              {activePanel === 'profile' && (
                <button onClick={() => setIsEditModalOpen(true)}>
                  Editar perfil
                </button>
              )}

              {/* NOTIFICATIONS */}
              {activePanel === 'notifications' && (
                <p>Sin notificaciones</p>
              )}

              {/* SETTINGS */}
              {activePanel === 'settings' && (
                <div className="space-y-4">

                  <div className="flex justify-between">
                    <span>Modo oscuro</span>
                    <button onClick={() => setDarkMode(!darkMode)}>
                      {darkMode ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="flex justify-between">
                    <span>Idioma</span>
                    <span>ES</span>
                  </div>

                  <div className="flex justify-between">
                    <span>Seguridad</span>
                    <ShieldCheck size={16} />
                  </div>

                  <button
                   onClick={() => navigate('/integraciones')}
                   className="flex justify-between items-center w-full"
                 >
                   <span>Integraciones</span>
                   <Plug size={16} />
                 </button>

                </div>
              )}

            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
    </>
  );
}