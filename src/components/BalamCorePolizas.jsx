import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  FileText,
  FilterX,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import { useAuth } from '../context/AuthContext';
import { apiFetch, ApiError } from '../utils/apiClient';
import './css/BalamCorePolizas.css';

const BALAMCORE_PERMISSION = 'balamcore.view';
const BALAMCORE_WORKSPACE_ID = Number(import.meta.env.VITE_BALAMCORE_WORKSPACE_ID ?? 1);

const ESTATUS_LABELS = {
  activa: 'Activa',
  vencida: 'Vencida',
  cancelada: 'Cancelada',
  suspendida: 'Suspendida',
};

const TIPO_LABELS = {
  vida: 'Vida',
  autos: 'Autos',
  hogar: 'Hogar',
  gastos_medicos: 'Gastos médicos',
  empresarial: 'Empresarial',
  otro: 'Otro',
};

const FORMA_PAGO_LABELS = {
  contado: 'Contado',
  mensual: 'Mensual',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

function canAccessBalamCore(session) {
  if (!session?.current_workspace) return false;
  const workspaceId = Number(session.current_workspace.id);
  if (!BALAMCORE_WORKSPACE_ID || workspaceId !== BALAMCORE_WORKSPACE_ID) {
    return false;
  }
  const perms = session.current_workspace?.membership?.permissions;
  return Array.isArray(perms) && perms.includes(BALAMCORE_PERMISSION);
}

function normalizeText(value) {
  if (value == null) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseLocalDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

function formatDate(dateStr) {
  const parsed = parseLocalDate(dateStr);
  if (!parsed) return '—';
  return parsed.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

function formatDateTime(value) {
  if (!value) return '—';
  const normalized =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value)
      ? value.replace(' ', 'T')
      : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return formatDate(value);
  }
  return parsed.toLocaleString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCurrency(value) {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatCatalogLabel(value, dictionary) {
  if (!value) return '—';
  const key = String(value).trim().toLowerCase();
  if (dictionary[key]) return dictionary[key];
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getEstatusClass(estatus) {
  const key = String(estatus || '').trim().toLowerCase();
  if (key === 'activa') return 'balamcore-status--activa';
  if (key === 'vencida') return 'balamcore-status--vencida';
  if (key === 'cancelada') return 'balamcore-status--cancelada';
  if (key === 'suspendida') return 'balamcore-status--suspendida';
  return 'balamcore-status--otro';
}

function isWithinNextDays(dateStr, days, referenceToday) {
  const date = parseLocalDate(dateStr);
  if (!date) return false;
  const limit = new Date(referenceToday);
  limit.setDate(limit.getDate() + days);
  return date >= referenceToday && date <= limit;
}

export default function BalamCorePolizas() {
  const { session, currentWorkspace, user } = useAuth();
  const isAuthorized = canAccessBalamCore(session);
  const activeWorkspaceId = currentWorkspace?.id ?? null;
  const activeUserId = user?.id ?? null;

  const [polizas, setPolizas] = useState([]);
  const [totalServer, setTotalServer] = useState(0);
  const [consultadoAt, setConsultadoAt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [selectedPoliza, setSelectedPoliza] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterEstatus, setFilterEstatus] = useState('todos');
  const [filterTipo, setFilterTipo] = useState('todos');
  const [filterFormaPago, setFilterFormaPago] = useState('todos');
  const [filterProximosPagos, setFilterProximosPagos] = useState('todos');
  const [filterFechaFinDesde, setFilterFechaFinDesde] = useState('');
  const [filterFechaFinHasta, setFilterFechaFinHasta] = useState('');
  const [onlyProximasVencer, setOnlyProximasVencer] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  const abortControllerRef = useRef(null);
  const inFlightRef = useRef(false);
  const requestSeqRef = useRef(0);
  const polizasCountRef = useRef(0);

  useEffect(() => {
    polizasCountRef.current = polizas.length;
  }, [polizas.length]);

  const clearInMemoryData = useCallback(() => {
    setPolizas([]);
    setTotalServer(0);
    setConsultadoAt(null);
    setSelectedPoliza(null);
    setErrorState(null);
  }, []);

  const fetchPolizas = useCallback(
    async ({ manual = false } = {}) => {
      if (!isAuthorized) {
        clearInMemoryData();
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (manual && inFlightRef.current) {
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const seq = ++requestSeqRef.current;
      inFlightRef.current = true;

      const hasExistingData = polizasCountRef.current > 0;
      if (!hasExistingData) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setErrorState(null);

      try {
        const res = await apiFetch('/balamcore/polizas', {
          method: 'GET',
          signal: controller.signal,
        });

        if (seq !== requestSeqRef.current) return;

        const rows = Array.isArray(res?.data) ? res.data : [];
        setPolizas(rows);
        setTotalServer(typeof res?.total === 'number' ? res.total : rows.length);
        setConsultadoAt(res?.consultado_at || new Date().toISOString());
        setErrorState(null);
      } catch (err) {
        if (err?.name === 'AbortError' || seq !== requestSeqRef.current) {
          return;
        }

        if (err instanceof ApiError) {
          if (err.status === 401) {
            clearInMemoryData();
            setErrorState({
              type: 'unauthorized',
              title: 'Sesión no autorizada',
              message:
                err.message ||
                'Tu sesión expiró o no es válida. Inicia sesión nuevamente para continuar.',
            });
          } else if (err.status === 402) {
            clearInMemoryData();
            setErrorState({
              type: 'locked',
              title: 'Workspace bloqueado',
              message:
                err.message ||
                'El workspace actual está bloqueado por facturación o suscripción.',
            });
          } else if (err.status === 403) {
            clearInMemoryData();
            setErrorState({
              type: 'forbidden',
              title: 'Acceso denegado',
              message:
                err.message ||
                'No cuentas con el permiso balamcore.view o este workspace no está autorizado.',
            });
          } else if (err.status >= 500) {
            setErrorState({
              type: 'provider',
              title: 'Error del proveedor BalamCore',
              message:
                err.message ||
                'No fue posible consultar las pólizas de BalamCore en este momento.',
            });
          } else {
            setErrorState({
              type: 'api',
              title: 'No se pudo completar la consulta',
              message: err.message || 'Ocurrió un error al consultar BalamCore.',
            });
          }
        } else {
          setErrorState({
            type: 'network',
            title: 'Error de conexión',
            message:
              'No fue posible conectarse con el servidor de GSEA. Verifica tu conexión e intenta nuevamente.',
          });
        }
      } finally {
        if (seq === requestSeqRef.current) {
          inFlightRef.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [clearInMemoryData, isAuthorized]
  );

  useEffect(() => {
    clearInMemoryData();
    setCurrentPage(1);

    if (isAuthorized) {
      fetchPolizas({ manual: false });
    } else {
      setLoading(false);
      setRefreshing(false);
    }

    return () => {
      requestSeqRef.current += 1;
      inFlightRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setPolizas([]);
      setTotalServer(0);
      setConsultadoAt(null);
      setSelectedPoliza(null);
    };
  }, [activeUserId, activeWorkspaceId, clearInMemoryData, fetchPolizas, isAuthorized]);

  useEffect(() => {
    if (!selectedPoliza) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSelectedPoliza(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPoliza]);

  const { estatusOptions, tipoOptions, formaPagoOptions, kpis } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const estatusSet = new Set();
    const tipoSet = new Set();
    const formaPagoSet = new Set();

    let vigentes = 0;
    let vencidas = 0;
    let proximasVencer = 0;
    let proximosPagos = 0;

    for (const item of polizas) {
      const est = String(item?.estatus || '').trim().toLowerCase();
      if (est) estatusSet.add(est);

      const tipo = String(item?.tipo || '').trim().toLowerCase();
      if (tipo) tipoSet.add(tipo);

      const fp = String(item?.forma_pago || '').trim().toLowerCase();
      if (fp) formaPagoSet.add(fp);

      if (est === 'activa') {
        vigentes += 1;
        if (isWithinNextDays(item?.fecha_fin, 30, today)) {
          proximasVencer += 1;
        }
        if (isWithinNextDays(item?.siguiente_pago, 30, today)) {
          proximosPagos += 1;
        }
      } else if (est === 'vencida') {
        vencidas += 1;
      }
    }

    return {
      estatusOptions: Array.from(estatusSet).sort(),
      tipoOptions: Array.from(tipoSet).sort(),
      formaPagoOptions: Array.from(formaPagoSet).sort(),
      kpis: {
        total: polizas.length,
        vigentes,
        vencidas,
        proximasVencer,
        proximosPagos,
      },
    };
  }, [polizas]);

  const filteredPolizas = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const q = normalizeText(searchTerm);
    const desde = parseLocalDate(filterFechaFinDesde);
    const hasta = parseLocalDate(filterFechaFinHasta);

    return polizas.filter((item) => {
      const est = String(item?.estatus || '').trim().toLowerCase();
      const tipo = String(item?.tipo || '').trim().toLowerCase();
      const fp = String(item?.forma_pago || '').trim().toLowerCase();

      if (q) {
        const matchesNumero = normalizeText(item?.numero_poliza).includes(q);
        const matchesCliente = normalizeText(item?.cliente_nombre).includes(q);
        if (!matchesNumero && !matchesCliente) return false;
      }

      if (filterEstatus !== 'todos' && est !== filterEstatus) {
        return false;
      }

      if (filterTipo !== 'todos' && tipo !== filterTipo) {
        return false;
      }

      if (filterFormaPago !== 'todos' && fp !== filterFormaPago) {
        return false;
      }

      if (onlyProximasVencer) {
        if (est !== 'activa' || !isWithinNextDays(item?.fecha_fin, 30, today)) {
          return false;
        }
      }

      if (desde || hasta) {
        const fechaFin = parseLocalDate(item?.fecha_fin);
        if (!fechaFin) return false;
        if (desde && fechaFin < desde) return false;
        if (hasta && fechaFin > hasta) return false;
      }

      if (filterProximosPagos !== 'todos') {
        const sigPago = parseLocalDate(item?.siguiente_pago);
        if (filterProximosPagos === 'sin_pago') {
          if (sigPago) return false;
        } else if (filterProximosPagos === 'futuro') {
          if (!sigPago || sigPago < today) return false;
        } else {
          const daysMap = { '7d': 7, '15d': 15, '30d': 30 };
          const days = daysMap[filterProximosPagos];
          if (days && (est !== 'activa' || !isWithinNextDays(item?.siguiente_pago, days, today))) {
            return false;
          }
        }
      }

      return true;
    });
  }, [
    filterEstatus,
    filterFechaFinDesde,
    filterFechaFinHasta,
    filterFormaPago,
    filterProximosPagos,
    filterTipo,
    onlyProximasVencer,
    polizas,
    searchTerm,
  ]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      filterEstatus !== 'todos' ||
      filterTipo !== 'todos' ||
      filterFormaPago !== 'todos' ||
      filterProximosPagos !== 'todos' ||
      filterFechaFinDesde ||
      filterFechaFinHasta ||
      onlyProximasVencer
  );

  const handleClearFilters = () => {
    setSearchTerm('');
    setFilterEstatus('todos');
    setFilterTipo('todos');
    setFilterFormaPago('todos');
    setFilterProximosPagos('todos');
    setFilterFechaFinDesde('');
    setFilterFechaFinHasta('');
    setOnlyProximasVencer(false);
    setCurrentPage(1);
  };

  const handleKpiSelect = (mode) => {
    if (mode === 'total') {
      handleClearFilters();
      return;
    }

    setFilterFechaFinDesde('');
    setFilterFechaFinHasta('');

    if (mode === 'activa') {
      const next = filterEstatus === 'activa' && !onlyProximasVencer && filterProximosPagos === 'todos'
        ? 'todos'
        : 'activa';
      setFilterEstatus(next);
      setOnlyProximasVencer(false);
      setFilterProximosPagos('todos');
    } else if (mode === 'vencida') {
      const next = filterEstatus === 'vencida' ? 'todos' : 'vencida';
      setFilterEstatus(next);
      setOnlyProximasVencer(false);
      setFilterProximosPagos('todos');
    } else if (mode === 'por_vencer') {
      const next = !onlyProximasVencer;
      setOnlyProximasVencer(next);
      setFilterEstatus(next ? 'activa' : 'todos');
      setFilterProximosPagos('todos');
    } else if (mode === 'proximos_pagos') {
      const next = filterProximosPagos === '30d' ? 'todos' : '30d';
      setFilterProximosPagos(next);
      setFilterEstatus(next === '30d' ? 'activa' : 'todos');
      setOnlyProximasVencer(false);
    }
    setCurrentPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filteredPolizas.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedPolizas = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage;
    return filteredPolizas.slice(start, start + itemsPerPage);
  }, [filteredPolizas, itemsPerPage, safePage]);

  const showInitialLoading = loading && polizas.length === 0;
  const rangeStart = filteredPolizas.length === 0 ? 0 : (safePage - 1) * itemsPerPage + 1;
  const rangeEnd = Math.min(safePage * itemsPerPage, filteredPolizas.length);

  if (!isAuthorized) {
    const workspaceMismatch = Number(currentWorkspace?.id) !== BALAMCORE_WORKSPACE_ID;

    return (
      <div className="balamcore-container">
        <Sidebar />
        <div className="balamcore-main-content">
          <Navbar />
          <main className="balamcore-main">
            <div className="balamcore-state-card" role="alert">
              <div className="balamcore-state-icon balamcore-state-icon--danger">
                <Lock size={26} />
              </div>
              <h2>Módulo restringido</h2>
              <p>
                {workspaceMismatch
                  ? 'El módulo Pólizas BalamCore está habilitado exclusivamente para el workspace autorizado (Promotoría Montejo).'
                  : 'Tu rol actual no cuenta con el permiso requerido (balamcore.view) para consultar Pólizas BalamCore.'}
              </p>
              <Link to="/dashboard" className="balamcore-state-btn">
                Volver al Dashboard
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="balamcore-container">
      <Sidebar />

      <div className="balamcore-main-content">
        <Navbar />

        <main className="balamcore-main">
          <header className="balamcore-header">
            <div className="balamcore-header-left">
              <div className="balamcore-title-row">
                <h1 className="balamcore-title">Pólizas BalamCore</h1>
                <span className="balamcore-readonly-badge">
                  <ShieldCheck size={13} />
                  Solo consulta
                </span>
              </div>
              <div className="balamcore-subtitle-row">
                <p className="balamcore-subtitle">
                  Cartera externa sincronizada vía GSEA para {currentWorkspace?.nombre || 'Promotoría Montejo'}.
                </p>
                <span className="balamcore-last-sync" title="Fecha y hora de la última consulta exitosa">
                  <Clock size={13} />
                  Última consulta: {consultadoAt ? formatDateTime(consultadoAt) : 'Pendiente'}
                </span>
              </div>
            </div>

            <div className="balamcore-header-actions">
              <button
                type="button"
                className="balamcore-btn-refresh"
                onClick={() => fetchPolizas({ manual: true })}
                disabled={loading || refreshing}
              >
                <RefreshCw size={16} className={loading || refreshing ? 'balamcore-spin' : ''} />
                <span>{loading || refreshing ? 'Actualizando…' : 'Actualizar'}</span>
              </button>
            </div>
          </header>

          {errorState && (
            <div className="balamcore-alert-error" role="alert">
              <div className="balamcore-alert-error__content">
                <AlertCircle size={20} className="balamcore-alert-error__icon" />
                <div>
                  <p className="balamcore-alert-error__title">{errorState.title}</p>
                  <p className="balamcore-alert-error__msg">{errorState.message}</p>
                </div>
              </div>
              {errorState.type === 'unauthorized' ? (
                <Link to="/login" className="balamcore-alert-error__btn">
                  Iniciar sesión
                </Link>
              ) : (
                <button
                  type="button"
                  className="balamcore-alert-error__btn"
                  onClick={() => fetchPolizas({ manual: true })}
                  disabled={loading || refreshing}
                >
                  <RefreshCw size={14} />
                  Reintentar
                </button>
              )}
            </div>
          )}

          {/* Indicadores superiores */}
          <section className="balamcore-kpi-grid" aria-label="Indicadores de pólizas BalamCore">
            <button
              type="button"
              className={`balamcore-kpi-card balamcore-kpi-card--total ${!hasActiveFilters ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('total')}
            >
              <div className="balamcore-kpi-body">
                <span className="balamcore-kpi-label">Total de pólizas</span>
                <span className="balamcore-kpi-value">{kpis.total.toLocaleString('es-MX')}</span>
                <span className="balamcore-kpi-hint">
                  {totalServer > 0 ? `${totalServer.toLocaleString('es-MX')} reportadas por BalamCore` : 'Cartera completa'}
                </span>
              </div>
              <span className="balamcore-kpi-icon">
                <Shield size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`balamcore-kpi-card balamcore-kpi-card--vigente ${
                filterEstatus === 'activa' && !onlyProximasVencer && filterProximosPagos === 'todos' ? 'is-active' : ''
              }`}
              onClick={() => handleKpiSelect('activa')}
            >
              <div className="balamcore-kpi-body">
                <span className="balamcore-kpi-label">Pólizas vigentes</span>
                <span className="balamcore-kpi-value">{kpis.vigentes.toLocaleString('es-MX')}</span>
                <span className="balamcore-kpi-hint">Estatus activa</span>
              </div>
              <span className="balamcore-kpi-icon">
                <ShieldCheck size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`balamcore-kpi-card balamcore-kpi-card--vencida ${
                filterEstatus === 'vencida' ? 'is-active' : ''
              }`}
              onClick={() => handleKpiSelect('vencida')}
            >
              <div className="balamcore-kpi-body">
                <span className="balamcore-kpi-label">Pólizas vencidas</span>
                <span className="balamcore-kpi-value">{kpis.vencidas.toLocaleString('es-MX')}</span>
                <span className="balamcore-kpi-hint">Estatus vencida</span>
              </div>
              <span className="balamcore-kpi-icon">
                <AlertCircle size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`balamcore-kpi-card balamcore-kpi-card--por-vencer ${onlyProximasVencer ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('por_vencer')}
            >
              <div className="balamcore-kpi-body">
                <span className="balamcore-kpi-label">Próximas a vencer</span>
                <span className="balamcore-kpi-value">{kpis.proximasVencer.toLocaleString('es-MX')}</span>
                <span className="balamcore-kpi-hint">Activas con fin en ≤ 30 días</span>
              </div>
              <span className="balamcore-kpi-icon">
                <Calendar size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`balamcore-kpi-card balamcore-kpi-card--pagos ${
                filterProximosPagos === '30d' ? 'is-active' : ''
              }`}
              onClick={() => handleKpiSelect('proximos_pagos')}
            >
              <div className="balamcore-kpi-body">
                <span className="balamcore-kpi-label">Con próximos pagos</span>
                <span className="balamcore-kpi-value">{kpis.proximosPagos.toLocaleString('es-MX')}</span>
                <span className="balamcore-kpi-hint">Activas con cobro en ≤ 30 días</span>
              </div>
              <span className="balamcore-kpi-icon">
                <CreditCard size={20} />
              </span>
            </button>
          </section>

          {/* Buscador y filtros */}
          <section className="balamcore-filters-card" aria-label="Buscador y filtros">
            <div className="balamcore-filters-top">
              <div className="balamcore-search-wrapper">
                <Search size={18} className="balamcore-search-icon" />
                <input
                  type="text"
                  className="balamcore-search-input"
                  placeholder="Buscar por número de póliza o nombre de cliente..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <button
                type="button"
                className="balamcore-btn-clear"
                onClick={handleClearFilters}
                disabled={!hasActiveFilters}
              >
                <FilterX size={16} />
                Limpiar filtros
              </button>
            </div>

            <div className="balamcore-filters-grid">
              <div className="balamcore-filter-field">
                <label htmlFor="bc-filter-estatus">Estatus</label>
                <select
                  id="bc-filter-estatus"
                  className="balamcore-filter-control"
                  value={filterEstatus}
                  onChange={(e) => {
                    setFilterEstatus(e.target.value);
                    if (e.target.value !== 'activa') {
                      setOnlyProximasVencer(false);
                    }
                    setCurrentPage(1);
                  }}
                >
                  <option value="todos">Todos los estatus</option>
                  {estatusOptions.map((est) => (
                    <option key={est} value={est}>
                      {formatCatalogLabel(est, ESTATUS_LABELS)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="balamcore-filter-field">
                <label htmlFor="bc-filter-tipo">Tipo de póliza</label>
                <select
                  id="bc-filter-tipo"
                  className="balamcore-filter-control"
                  value={filterTipo}
                  onChange={(e) => {
                    setFilterTipo(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="todos">Todos los tipos</option>
                  {tipoOptions.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {formatCatalogLabel(tipo, TIPO_LABELS)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="balamcore-filter-field">
                <label htmlFor="bc-filter-forma-pago">Forma de pago</label>
                <select
                  id="bc-filter-forma-pago"
                  className="balamcore-filter-control"
                  value={filterFormaPago}
                  onChange={(e) => {
                    setFilterFormaPago(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="todos">Todas las formas</option>
                  {formaPagoOptions.map((fp) => (
                    <option key={fp} value={fp}>
                      {formatCatalogLabel(fp, FORMA_PAGO_LABELS)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="balamcore-filter-field">
                <label htmlFor="bc-filter-proximos-pagos">Próximos pagos</label>
                <select
                  id="bc-filter-proximos-pagos"
                  className="balamcore-filter-control"
                  value={filterProximosPagos}
                  onChange={(e) => {
                    setFilterProximosPagos(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="todos">Todos</option>
                  <option value="7d">Activas · Próximos 7 días</option>
                  <option value="15d">Activas · Próximos 15 días</option>
                  <option value="30d">Activas · Próximos 30 días</option>
                  <option value="futuro">Cualquier fecha futura</option>
                  <option value="sin_pago">Sin siguiente pago</option>
                </select>
              </div>

              <div className="balamcore-filter-field">
                <label htmlFor="bc-filter-fin-desde">Vencimiento desde</label>
                <input
                  id="bc-filter-fin-desde"
                  type="date"
                  className="balamcore-filter-control"
                  value={filterFechaFinDesde}
                  onChange={(e) => {
                    setFilterFechaFinDesde(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <div className="balamcore-filter-field">
                <label htmlFor="bc-filter-fin-hasta">Vencimiento hasta</label>
                <input
                  id="bc-filter-fin-hasta"
                  type="date"
                  className="balamcore-filter-control"
                  value={filterFechaFinHasta}
                  onChange={(e) => {
                    setFilterFechaFinHasta(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>

            <div className="balamcore-filters-meta">
              <span>
                Mostrando <strong>{filteredPolizas.length.toLocaleString('es-MX')}</strong> de{' '}
                <strong>{polizas.length.toLocaleString('es-MX')}</strong> pólizas recuperadas
              </span>
              {onlyProximasVencer && (
                <span className="balamcore-quick-pill">
                  Filtro activo: Activas próximas a vencer (≤ 30 días)
                  <button
                    type="button"
                    aria-label="Quitar filtro próximas a vencer"
                    onClick={() => {
                      setOnlyProximasVencer(false);
                      setFilterEstatus('todos');
                      setCurrentPage(1);
                    }}
                  >
                    <X size={13} />
                  </button>
                </span>
              )}
            </div>
          </section>

          {/* Contenido principal */}
          {showInitialLoading ? (
            <div className="balamcore-state-card" role="status">
              <div className="balamcore-state-icon">
                <RefreshCw size={24} className="balamcore-spin" />
              </div>
              <h2>Consultando pólizas en BalamCore…</h2>
              <p>Estamos obteniendo el listado más reciente desde el servidor de GSEA.</p>
            </div>
          ) : polizas.length === 0 ? (
            <div className="balamcore-state-card">
              <div className="balamcore-state-icon">
                <FileText size={24} />
              </div>
              <h2>{errorState ? 'Sin datos disponibles' : 'No se encontraron pólizas'}</h2>
              <p>
                {errorState
                  ? 'No se pudieron recuperar pólizas de BalamCore en esta consulta.'
                  : 'BalamCore devolvió un listado vacío para este workspace.'}
              </p>
              <button
                type="button"
                className="balamcore-state-btn"
                onClick={() => fetchPolizas({ manual: true })}
                disabled={loading || refreshing}
              >
                <RefreshCw size={16} />
                Consultar nuevamente
              </button>
            </div>
          ) : filteredPolizas.length === 0 ? (
            <div className="balamcore-state-card">
              <div className="balamcore-state-icon">
                <Search size={24} />
              </div>
              <h2>Sin coincidencias para los filtros actuales</h2>
              <p>Ajusta los criterios de búsqueda o limpia los filtros para ver todas las pólizas.</p>
              <button type="button" className="balamcore-state-btn" onClick={handleClearFilters}>
                <FilterX size={16} />
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="balamcore-table-container">
              <div className="balamcore-table-wrapper">
                <table className="balamcore-table">
                  <thead>
                    <tr>
                      <th>Número de póliza</th>
                      <th>Cliente</th>
                      <th>Tipo</th>
                      <th>Estatus</th>
                      <th>Inicio</th>
                      <th>Vencimiento</th>
                      <th>Prima total</th>
                      <th>Forma de pago</th>
                      <th>Siguiente pago</th>
                      <th className="crm-actions-header">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedPolizas.map((poliza, idx) => (
                      <tr
                        key={`${poliza.numero_poliza || 'poliza'}-${(safePage - 1) * itemsPerPage + idx}`}
                        className="balamcore-row"
                      >
                        <td>
                          <span className="balamcore-poliza-badge">
                            {poliza.numero_poliza || '—'}
                          </span>
                        </td>
                        <td>
                          <span className="balamcore-client-name" title={poliza.cliente_nombre || ''}>
                            {poliza.cliente_nombre || '—'}
                          </span>
                        </td>
                        <td className="balamcore-muted-cell">
                          {formatCatalogLabel(poliza.tipo, TIPO_LABELS)}
                        </td>
                        <td>
                          <span className={`balamcore-status ${getEstatusClass(poliza.estatus)}`}>
                            <span className="balamcore-status-dot" />
                            <span>{formatCatalogLabel(poliza.estatus, ESTATUS_LABELS)}</span>
                          </span>
                        </td>
                        <td className="balamcore-muted-cell">{formatDate(poliza.fecha_inicio)}</td>
                        <td className="balamcore-muted-cell">{formatDate(poliza.fecha_fin)}</td>
                        <td className="balamcore-amount-cell">{formatCurrency(poliza.prima_total)}</td>
                        <td className="balamcore-muted-cell">
                          {formatCatalogLabel(poliza.forma_pago, FORMA_PAGO_LABELS)}
                        </td>
                        <td className="balamcore-muted-cell">{formatDate(poliza.siguiente_pago)}</td>
                        <td className="crm-actions-cell">
                          <button
                            type="button"
                            className="balamcore-view-btn"
                            onClick={() => setSelectedPoliza(poliza)}
                            title="Ver detalle de póliza"
                            aria-label={`Ver detalle de póliza ${poliza.numero_poliza || ''}`}
                          >
                            <Eye aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="balamcore-pagination">
                <div className="balamcore-pagination-info">
                  Mostrando <strong>{rangeStart}</strong>–<strong>{rangeEnd}</strong> de{' '}
                  <strong>{filteredPolizas.length.toLocaleString('es-MX')}</strong> registros
                </div>

                <div className="balamcore-pagination-options">
                  <label className="balamcore-page-size">
                    <span>Por página</span>
                    <select
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                    >
                      {[10, 25, 50, 100].map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="balamcore-pagination-controls">
                    <button
                      type="button"
                      className="balamcore-pagination-arrow"
                      onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                      disabled={safePage === 1}
                      aria-label="Página anterior"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <span className="balamcore-pagination-page">
                      Página <strong>{safePage}</strong> de <strong>{totalPages}</strong>
                    </span>
                    <button
                      type="button"
                      className="balamcore-pagination-arrow"
                      onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                      disabled={safePage === totalPages}
                      aria-label="Página siguiente"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {selectedPoliza && (
        <BalamCoreDetailModal
          poliza={selectedPoliza}
          onClose={() => setSelectedPoliza(null)}
        />
      )}
    </div>
  );
}

function BalamCoreDetailModal({ poliza, onClose }) {
  return (
    <div
      className="balamcore-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="balamcore-detail-title"
      onClick={onClose}
    >
      <div className="balamcore-modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="balamcore-modal-header">
          <div className="balamcore-modal-header__left">
            <span className="balamcore-modal-header__icon">
              <FileText size={20} />
            </span>
            <div className="balamcore-modal-header__title-wrap">
              <div className="balamcore-modal-header__title-line">
                <h2 id="balamcore-detail-title">
                  Póliza {poliza.numero_poliza || 'Sin número'}
                </h2>
                <span className={`balamcore-status ${getEstatusClass(poliza.estatus)}`}>
                  <span className="balamcore-status-dot" />
                  <span>{formatCatalogLabel(poliza.estatus, ESTATUS_LABELS)}</span>
                </span>
              </div>
              <p>{poliza.cliente_nombre || 'Cliente no especificado'}</p>
            </div>
          </div>

          <button
            type="button"
            className="balamcore-modal-close"
            onClick={onClose}
            aria-label="Cerrar detalle"
          >
            <X size={18} />
          </button>
        </div>

        <div className="balamcore-modal-body crm-modal-scroll">
          <div className="crm-modal-section">
            <div className="crm-modal-section-head">
              <FileText size={16} />
              <span>Información general y vigencia</span>
            </div>
            <div className="balamcore-detail-grid">
              <DetailItem label="Número de póliza" value={poliza.numero_poliza || '—'} strong />
              <DetailItem label="Tipo de póliza" value={formatCatalogLabel(poliza.tipo, TIPO_LABELS)} />
              <DetailItem label="Estatus" value={formatCatalogLabel(poliza.estatus, ESTATUS_LABELS)} />
              <DetailItem label="Fecha de emisión" value={formatDateTime(poliza.fecha_emision)} />
              <DetailItem label="Inicio de vigencia" value={formatDate(poliza.fecha_inicio)} />
              <DetailItem label="Fin de vigencia" value={formatDate(poliza.fecha_fin)} />
            </div>
          </div>

          <div className="crm-modal-section">
            <div className="crm-modal-section-head">
              <User size={16} />
              <span>Cliente y agente / empleado</span>
            </div>
            <div className="balamcore-detail-grid">
              <DetailItem label="Cliente" value={poliza.cliente_nombre || '—'} />
              <DetailItem label="Empleado / responsable" value={poliza.empleado_nombre || '—'} />
              <DetailItem label="Aviso enviado" value={formatDateTime(poliza.aviso_enviado_at)} />
            </div>
          </div>

          <div className="crm-modal-section">
            <div className="crm-modal-section-head">
              <CreditCard size={16} />
              <span>Montos y desglose financiero</span>
            </div>
            <div className="balamcore-detail-grid">
              <DetailItem label="Suma asegurada" value={formatCurrency(poliza.suma_asegurada)} />
              <DetailItem label="Prima neta" value={formatCurrency(poliza.prima_neta)} />
              <DetailItem label="Derecho de póliza" value={formatCurrency(poliza.derecho_poliza)} />
              <DetailItem label="IVA" value={formatCurrency(poliza.iva)} />
              <DetailItem label="Prima total" value={formatCurrency(poliza.prima_total)} strong />
            </div>
          </div>

          <div className="crm-modal-section">
            <div className="crm-modal-section-head">
              <Calendar size={16} />
              <span>Calendario de pagos</span>
            </div>
            <div className="balamcore-detail-grid">
              <DetailItem
                label="Forma de pago"
                value={formatCatalogLabel(poliza.forma_pago, FORMA_PAGO_LABELS)}
              />
              <DetailItem
                label="Día de pago"
                value={poliza.dia_pago != null && poliza.dia_pago !== '' ? `Día ${poliza.dia_pago}` : '—'}
              />
              <DetailItem label="Primer pago" value={formatDate(poliza.fecha_primer_pago)} />
              <DetailItem label="Siguiente pago" value={formatDate(poliza.siguiente_pago)} strong />
            </div>
          </div>
        </div>

        <div className="balamcore-modal-footer">
          <span className="balamcore-modal-footer__note">
            Registro externo de solo consulta (BalamCore).
          </span>
          <button type="button" className="balamcore-modal-btn-close" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

function DetailItem({ label, value, strong = false }) {
  return (
    <div className="balamcore-detail-item">
      <span className="balamcore-detail-item__label">{label}</span>
      <span
        className={`balamcore-detail-item__value ${
          strong ? 'balamcore-detail-item__value--strong' : ''
        }`}
      >
        {value}
      </span>
    </div>
  );
}

