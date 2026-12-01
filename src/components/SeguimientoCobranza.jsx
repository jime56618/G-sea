import { useRecordExport } from '../utils/useRecordExport';
import RecordExportTools, { RecordPageCheckbox, RecordRowCheckbox } from './RecordExportTools';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import TableRowActions from './TableRowActions';
import {
  FiSearch, FiPlus, FiCheckCircle, FiClock, FiAlertCircle,
  FiDownload, FiChevronLeft, FiChevronRight, FiX,
  FiAlertTriangle, FiFileText, FiUser, FiDollarSign, FiCalendar
} from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';
import './css/SeguimientoCobranza.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

function authHeaders() {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { ...authHeaders(), ...options.headers } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data.message ||
      (data.errors && Object.values(data.errors).flat().join(' ')) ||
      `Error HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

function nombreAgenteDesdePoliza(poliza) {
  const ag = poliza?.agente_workspace?.agente || poliza?.agenteWorkspace?.agente;
  if (!ag) return '—';
  return [ag.nombre, ag.apellido].filter(Boolean).join(' ').trim() || '—';
}

function mapCuotaToRegistro(c) {
  return {
    id: c.id,
    cuota_id: c.id,
    poliza_id: c.poliza_id,
    poliza: c.poliza?.numero_poliza || '—',
    cliente: c.poliza?.contratante?.nombre || '—',
    agente: nombreAgenteDesdePoliza(c.poliza),
    monto: Number(c.monto),
    fecha_prog: (c.fecha_programada || '').toString().slice(0, 10),
    estatus: c.estatus || 'pendiente',
    _fromApi: true,
  };
}

const SeguimientoCobranza = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const dashboardSelection = location.state?.dashboardCreate ? location.state : null;
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [hoverStatus, setHoverStatus] = useState(null);
  const [registros, setRegistros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchTerm, setSearchTerm] = useState(() => dashboardSelection?.cliente || '');
  const [statusFilter, setStatusFilter] = useState(() => location.state?.alertFilter === 'vencida' ? 'vencido' : 'todos');
  const [filterAgente, setFilterAgente] = useState('todos');
  const [filterFechaDesde, setFilterFechaDesde] = useState('');
  const [filterFechaHasta, setFilterFechaHasta] = useState('');
  const [focusedCuotaId, setFocusedCuotaId] = useState(() => dashboardSelection?.cuotaId ?? null);
  const [focusedPolizaId, setFocusedPolizaId] = useState(() => dashboardSelection?.polizaId ?? null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDeleteOpen, setModalDeleteOpen] = useState(false);
  const [currentRegistro, setCurrentRegistro] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  const loadRegistros = useCallback(async () => {
    setLoadError('');
    setLoading(true);
    try {
      const json = await fetchJson(`${API_URL}/cobranza_cuotas?per_page=500`);
      const rows = (json.data || []).map(mapCuotaToRegistro);
      setRegistros(rows);
      if (dashboardSelection) {
        setSearchTerm(dashboardSelection.cliente || '');
        setFocusedCuotaId(dashboardSelection.cuotaId ?? null);
        setFocusedPolizaId(dashboardSelection.polizaId ?? null);
      }
      setCurrentPage(1);
    } catch (e) {
      setLoadError(e.message || 'No se pudieron cargar las cuotas');
      setRegistros([]);
    } finally {
      setLoading(false);
    }
  }, [dashboardSelection]);

  useEffect(() => {
    loadRegistros();
  }, [loadRegistros]);

  const { cobranzaKpis, agenteOptions } = useMemo(() => {
    const agentesSet = new Set();
    let totalMonto = 0;
    let pagadas = 0;
    let pagadasMonto = 0;
    let pendientes = 0;
    let pendientesMonto = 0;
    let vencidas = 0;
    let vencidasMonto = 0;

    for (const reg of registros) {
      if (reg.agente && reg.agente !== '—') agentesSet.add(reg.agente);
      const monto = Number.isFinite(reg.monto) ? reg.monto : 0;
      totalMonto += monto;
      const est = String(reg.estatus || '').toLowerCase();
      if (est === 'pagado') {
        pagadas += 1;
        pagadasMonto += monto;
      } else if (est === 'pendiente') {
        pendientes += 1;
        pendientesMonto += monto;
      } else if (est === 'vencido' || est === 'vencida') {
        vencidas += 1;
        vencidasMonto += monto;
      }
    }

    return {
      agenteOptions: Array.from(agentesSet).sort((a, b) => a.localeCompare(b)),
      cobranzaKpis: {
        total: registros.length,
        totalMonto,
        pagadas,
        pagadasMonto,
        pendientes,
        pendientesMonto,
        vencidas,
        vencidasMonto,
      },
    };
  }, [registros]);

  const formatMoney = (value) =>
    new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN',
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);

  const filteredRegistros = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return registros.filter((reg) => {
      const est = String(reg.estatus || '').toLowerCase();
      const matchesStatus =
        statusFilter === 'todos' ||
        (statusFilter === 'vencido' || statusFilter === 'vencida'
          ? est === 'vencido' || est === 'vencida'
          : est === statusFilter);
      if (!matchesStatus) return false;
      if (filterAgente !== 'todos' && reg.agente !== filterAgente) return false;
      if (filterFechaDesde && (!reg.fecha_prog || reg.fecha_prog < filterFechaDesde)) return false;
      if (filterFechaHasta && (!reg.fecha_prog || reg.fecha_prog > filterFechaHasta)) return false;
      return (
        !q ||
        (reg.cliente || '').toLowerCase().includes(q) ||
        (reg.poliza || '').toLowerCase().includes(q) ||
        (reg.agente || '').toLowerCase().includes(q)
      );
    });
  }, [registros, searchTerm, statusFilter, filterAgente, filterFechaDesde, filterFechaHasta]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      statusFilter !== 'todos' ||
      filterAgente !== 'todos' ||
      filterFechaDesde ||
      filterFechaHasta
  );

  const handleClearFilters = () => {
    setSearchTerm('');
    setStatusFilter('todos');
    setFilterAgente('todos');
    setFilterFechaDesde('');
    setFilterFechaHasta('');
    setCurrentPage(1);
  };

  const handleKpiSelect = (nextStatus) => {
    if (nextStatus === 'todos') {
      handleClearFilters();
      return;
    }
    setStatusFilter((prev) => (prev === nextStatus ? 'todos' : nextStatus));
    setCurrentPage(1);
  };

  useEffect(() => {
    if (location.state?.alertFilter !== 'vencida') return;
    navigate(location.pathname + location.search + location.hash, {
      replace: true,
      state: null,
    });
  }, [location, navigate]);

  const totalPages = Math.max(1, Math.ceil(filteredRegistros.length / itemsPerPage));
  const paginatedRegistros = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredRegistros.slice(start, start + itemsPerPage);
  }, [filteredRegistros, currentPage, itemsPerPage]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage]);

  useEffect(() => {
    if (!focusedCuotaId || loading) return;
    const row = document.querySelector(
      focusedCuotaId
        ? `[data-cuota-id="${focusedCuotaId}"]`
        : `[data-poliza-id="${focusedPolizaId}"]`
    );
    row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focusedCuotaId, loading, filteredRegistros.length]);


  const handleOpenAdd = () => {
    window.alert(
      'Las cuotas se generan al crear o editar una póliza en Seguimiento de Pólizas, con prima total o monto por cuota y frecuencia de cobro.'
    );
  };

  const handleOpenEdit = (e, registro) => {
    e.stopPropagation();
    setCurrentRegistro({ ...registro });
    setModalOpen(true);
  };

  const handleOpenDelete = (e, registro) => {
    e.stopPropagation();
    setCurrentRegistro(registro);
    setModalDeleteOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!currentRegistro?._fromApi) return;
    try {
      await fetchJson(`${API_URL}/cobranza_cuotas/${currentRegistro.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          fecha_programada: currentRegistro.fecha_prog,
          monto: Number(currentRegistro.monto),
          estatus: currentRegistro.estatus,
        }),
      });
      await loadRegistros();
      setModalOpen(false);
      setCurrentRegistro(null);
    } catch (err) {
      window.alert(err.message || 'Error al guardar');
    }
  };

  const handleDelete = async () => {
    if (!currentRegistro?._fromApi) return;
    try {
      await fetchJson(`${API_URL}/cobranza_cuotas/${currentRegistro.id}`, { method: 'DELETE' });
      await loadRegistros();
      setModalDeleteOpen(false);
      setCurrentRegistro(null);
    } catch (err) {
      window.alert(err.message || 'Error al eliminar');
    }
  };

  const getStatusColor = (estatus) => {
    switch (estatus) {
      case 'pagado':
      case 'Verde':
        return 'cobranza-status-verde';
      case 'pendiente':
      case 'Amarillo':
        return 'cobranza-status-amarillo';
      case 'vencido':
      case 'cancelado':
      case 'Rojo':
        return 'cobranza-status-rojo';
      default:
        return 'cobranza-status-amarillo';
    }
  };

  const estatusLabel = (estatus) => {
    const map = {
      pagado: 'Pagado',
      pendiente: 'Pendiente',
      vencido: 'Vencido',
      cancelado: 'Cancelado',
    };
    return map[estatus] || estatus || '—';
  };

  const exportController = useRecordExport('cobranza', { q: searchTerm, estatus: statusFilter }, paginatedRegistros.map(item => item.id), loading);

  return (
    <div className="cobranza-container">
      <Sidebar onExpand={setIsSidebarExpanded} />
      
      <div className={`cobranza-main-content ${isSidebarExpanded ? 'cobranza-sidebar-expanded' : 'cobranza-sidebar-collapsed'}`}>
        <Navbar />

        <main className="cobranza-main">
          <div className="crm-mod-header">
            <div className="crm-mod-header-left">
              <h1 className="crm-mod-title">Seguimiento de Cobranza</h1>
              <p className="crm-mod-subtitle">
                Controla cuotas programadas, pagos recibidos y saldos pendientes o vencidos.
              </p>
              {loadError && (
                <p style={{ color: '#b91c1c', marginTop: 4 }}>{loadError}</p>
              )}
            </div>
            <div className="crm-mod-actions">
              <RecordExportTools controller={exportController} buttonClass="cobranza-btn-export" />
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleOpenAdd}
                className="cobranza-btn-add"
              >
                <FiPlus size={18} /> Nuevo Registro
              </motion.button>
            </div>
          </div>

          <section className="crm-kpi-grid crm-kpi-grid--4" aria-label="Indicadores de cobranza">
            <button
              type="button"
              className={`crm-kpi-card ${!hasActiveFilters ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('todos')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Total de cuotas</span>
                <span className="crm-kpi-value">{cobranzaKpis.total.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">{formatMoney(cobranzaKpis.totalMonto)}</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--blue">
                <FiDollarSign size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${statusFilter === 'pagado' ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('pagado')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Pagadas</span>
                <span className="crm-kpi-value">{cobranzaKpis.pagadas.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">{formatMoney(cobranzaKpis.pagadasMonto)}</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--green">
                <FiCheckCircle size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${statusFilter === 'pendiente' ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('pendiente')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Pendientes</span>
                <span className="crm-kpi-value">{cobranzaKpis.pendientes.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">{formatMoney(cobranzaKpis.pendientesMonto)}</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--amber">
                <FiClock size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${statusFilter === 'vencido' || statusFilter === 'vencida' ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('vencido')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Vencidas</span>
                <span className="crm-kpi-value">{cobranzaKpis.vencidas.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">{formatMoney(cobranzaKpis.vencidasMonto)}</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--red">
                <FiAlertCircle size={20} />
              </span>
            </button>
          </section>

          <section className="crm-filters-card" aria-label="Buscador y filtros de cobranza">
            <div className="crm-filters-top">
              <div className="crm-search-wrapper">
                <FiSearch className="crm-search-icon" size={18} />
                <input
                  type="text"
                  placeholder="Buscar por póliza, cliente o agente..."
                  className="crm-search-input"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
              <button
                type="button"
                className="crm-btn-clear"
                onClick={handleClearFilters}
                disabled={!hasActiveFilters}
              >
                <FiX size={16} />
                Limpiar filtros
              </button>
            </div>

            <div className="crm-filters-grid crm-filters-grid--cols-4">
              <div className="crm-filter-field">
                <label htmlFor="cobranza-filter-estatus">Estatus</label>
                <select
                  id="cobranza-filter-estatus"
                  className="crm-filter-control"
                  value={statusFilter === 'vencida' ? 'vencido' : statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="todos">Todos los estatus</option>
                  <option value="pendiente">Pendiente</option>
                  <option value="pagado">Pagado</option>
                  <option value="vencido">Vencido</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </div>

              <div className="crm-filter-field">
                <label htmlFor="cobranza-filter-agente">Agente</label>
                <select
                  id="cobranza-filter-agente"
                  className="crm-filter-control"
                  value={filterAgente}
                  onChange={(e) => {
                    setFilterAgente(e.target.value);
                    setCurrentPage(1);
                  }}
                >
                  <option value="todos">Todos los agentes</option>
                  {agenteOptions.map((agente) => (
                    <option key={agente} value={agente}>
                      {agente}
                    </option>
                  ))}
                </select>
              </div>

              <div className="crm-filter-field">
                <label htmlFor="cobranza-filter-desde">Fecha prog. desde</label>
                <input
                  id="cobranza-filter-desde"
                  type="date"
                  className="crm-filter-control"
                  value={filterFechaDesde}
                  onChange={(e) => {
                    setFilterFechaDesde(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <div className="crm-filter-field">
                <label htmlFor="cobranza-filter-hasta">Fecha prog. hasta</label>
                <input
                  id="cobranza-filter-hasta"
                  type="date"
                  className="crm-filter-control"
                  value={filterFechaHasta}
                  onChange={(e) => {
                    setFilterFechaHasta(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>

            <div className="crm-filters-meta">
              <span>
                Mostrando <strong>{filteredRegistros.length.toLocaleString('es-MX')}</strong> de{' '}
                <strong>{registros.length.toLocaleString('es-MX')}</strong> cuotas
              </span>
            </div>
          </section>

          {/* Tabla */}
          <div className="cobranza-table-container">
            <div className="cobranza-table-responsive">
              <table className="cobranza-table">
                <thead>
                  <tr>

                    <th style={{ position: 'relative' }}><RecordPageCheckbox controller={exportController} />Póliza</th>
                    <th>Cliente</th>
                    <th>Agente</th>
                    <th>Fecha Prog.</th>
                    <th>Monto</th>
                    <th>Estatus</th>
                    <th className="crm-actions-header">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={7} style={{ padding: '2rem', textAlign: 'center' }}>
                        Cargando cuotas…
                      </td>
                    </tr>
                  )}
                  {!loading && filteredRegistros.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ padding: '2rem', textAlign: 'center' }}>
                        No hay cuotas. Genera cuotas al crear una póliza con prima total o monto por cuota.
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    paginatedRegistros.map((reg, index) => (
                    <motion.tr 
                      key={reg.id}
                      data-cuota-id={reg.cuota_id}
                      data-poliza-id={reg.poliza_id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="cobranza-table-row"
                      style={reg.cuota_id === focusedCuotaId || (!focusedCuotaId && reg.poliza_id === focusedPolizaId) ? { backgroundColor: '#eff6ff', boxShadow: 'inset 3px 0 0 #2563eb' } : undefined}
                    >
                      <td style={{ position: "relative" }} className="cobranza-cell-poliza">
                        <RecordRowCheckbox controller={exportController} id={reg.id} />
                        <span className="cobranza-badge-poliza">{reg.poliza}</span>
                      </td>
                      <td className="cobranza-cell-cliente">
                        <span className="cobranza-cliente-nombre">{reg.cliente}</span>
                      </td>
                      <td className="cobranza-cell-agente">{reg.agente}</td>
                      <td className="cobranza-cell-fecha">
                        <div className="cobranza-fecha-wrapper">
                          <FiCalendar className="cobranza-fecha-icon" />
                          <span>{reg.fecha_prog}</span>
                        </div>
                      </td>
                      <td className="cobranza-cell-monto">
                        <span className="cobranza-monto">
                          ${Number(reg.monto).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="cobranza-cell-status">
                        <div 
                          className="cobranza-status-wrapper"
                          onMouseEnter={() => setHoverStatus(reg.id)}
                          onMouseLeave={() => setHoverStatus(null)}
                        >
                          <div className={`cobranza-status-dot ${getStatusColor(reg.estatus)}`} />
                          <span className={`cobranza-status-text ${getStatusColor(reg.estatus)}`}>
                            {estatusLabel(reg.estatus)}
                          </span>
                          
                          <AnimatePresence>
                            {hoverStatus === reg.id && (
                              <motion.div 
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0 }}
                                className="cobranza-tooltip"
                              >
                                <div className="cobranza-tooltip-arrow" />
                                <p className="cobranza-tooltip-title">Guía de Seguimiento</p>
                                <div className="cobranza-tooltip-content">
                                  <p><span className="cobranza-tooltip-dot cobranza-dot-verde" /> Verde: Cobro exitoso</p>
                                  <p><span className="cobranza-tooltip-dot cobranza-dot-amarillo" /> Amarillo: En proceso / Promesa</p>
                                  <p><span className="cobranza-tooltip-dot cobranza-dot-rojo" /> Rojo: Urgente / Vencido</p>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </td>
                      <td className="cobranza-cell-actions crm-actions-cell">
                        <TableRowActions
                          onEdit={(e) => handleOpenEdit(e, reg)}
                          onDelete={(e) => handleOpenDelete(e, reg)}
                        />
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Paginación */}
            <div className="cobranza-pagination">
              <div className="cobranza-pagination-info">
                Total: <span className="cobranza-pagination-highlight">{filteredRegistros.length}</span> cuotas
              </div>

              <div className="cobranza-pagination-options">
                <label className="cobranza-page-size">
                  <span>Registros por página</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => setItemsPerPage(Number(e.target.value))}
                  >
                    {[5, 10, 20, 50].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="cobranza-pagination-controls">
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className="cobranza-pagination-btn cobranza-pagination-prev"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    aria-label="Página anterior"
                  >
                    <FiChevronLeft />
                  </motion.button>

                  <label className="cobranza-page-picker">
                    <span>Página</span>
                    <select
                      value={currentPage}
                      onChange={(e) => setCurrentPage(Number(e.target.value))}
                    >
                      {Array.from({ length: totalPages }, (_, index) => (
                        <option key={index + 1} value={index + 1}>
                          {index + 1}
                        </option>
                      ))}
                    </select>
                    <span>de {totalPages}</span>
                  </label>

                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className="cobranza-pagination-btn cobranza-pagination-next"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    aria-label="Página siguiente"
                  >
                    <FiChevronRight />
                  </motion.button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Modal de Agregar/Editar */}
      {createPortal(
        <AnimatePresence>
          {modalOpen && currentRegistro && (
            <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="cobranza-modal-overlay cobranza-drawer-overlay"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="cobranza-modal-panel cobranza-modal-form cobranza-drawer-panel"
            >
              <div className="cobranza-modal-header">
                <h2 className="cobranza-modal-title">Editar cuota</h2>
                <button type="button" onClick={() => setModalOpen(false)} className="cobranza-modal-close" aria-label="Cerrar">
                  <FiX size={18} />
                </button>
              </div>

              <form onSubmit={handleSave} className="cobranza-modal-form">
                <div className="cobranza-form-grid crm-modal-scroll">
                  <div className="cobranza-form-group cobranza-full-width">
                    <label>Cliente *</label>
                    <div className="cobranza-input-wrapper">
                      <FiUser className="cobranza-input-icon" />
                      <input
                        type="text"
                        value={currentRegistro.cliente || ''}
                        onChange={(e) =>
                          setCurrentRegistro({ ...currentRegistro, cliente: e.target.value })
                        }
                        placeholder="Nombre completo"
                        readOnly={!!currentRegistro._fromApi}
                        required
                      />
                    </div>
                  </div>

                  <div className="cobranza-form-group">
                    <label>Póliza *</label>
                    <div className="cobranza-input-wrapper">
                      <FiFileText className="cobranza-input-icon" />
                      <input
                        type="text"
                        value={currentRegistro.poliza || ''}
                        onChange={(e) =>
                          setCurrentRegistro({ ...currentRegistro, poliza: e.target.value })
                        }
                        placeholder="Número de póliza"
                        readOnly={!!currentRegistro._fromApi}
                        required
                      />
                    </div>
                  </div>

                  <div className="cobranza-form-group">
                    <label>Agente *</label>
                    <div className="cobranza-input-wrapper">
                      <FiUser className="cobranza-input-icon" />
                      <input
                        type="text"
                        value={currentRegistro.agente || ''}
                        onChange={(e) =>
                          setCurrentRegistro({ ...currentRegistro, agente: e.target.value })
                        }
                        placeholder="Nombre del agente"
                        readOnly={!!currentRegistro._fromApi}
                        required
                      />
                    </div>
                  </div>

                  <div className="cobranza-form-group">
                    <label>Monto *</label>
                    <div className="cobranza-input-wrapper">
                      <FiDollarSign className="cobranza-input-icon" />
                      <input 
                        type="number" 
                        step="0.01"
                        value={currentRegistro.monto || ''} 
                        onChange={(e) =>
                          setCurrentRegistro({
                            ...currentRegistro,
                            monto: e.target.value === '' ? '' : parseFloat(e.target.value),
                          })
                        }
                        placeholder="0.00"
                        required
                      />
                    </div>
                  </div>

                  <div className="cobranza-form-group">
                    <label>Fecha Programada *</label>
                    <div className="cobranza-input-wrapper">
                      <FiCalendar className="cobranza-input-icon" />
                      <input 
                        type="date" 
                        value={currentRegistro.fecha_prog || ''} 
                        onChange={e => setCurrentRegistro({...currentRegistro, fecha_prog: e.target.value})}
                        required
                      />
                    </div>
                  </div>

                  <div className="cobranza-form-group cobranza-full-width">
                    <label>Estatus *</label>
                    <select
                      value={currentRegistro.estatus || 'pendiente'}
                      onChange={(e) =>
                        setCurrentRegistro({ ...currentRegistro, estatus: e.target.value })
                      }
                      className="cobranza-select"
                    >
                      <option value="pendiente">Pendiente</option>
                      <option value="pagado">Pagado</option>
                      <option value="vencido">Vencido</option>
                      <option value="cancelado">Cancelado</option>
                    </select>
                  </div>
                </div>

                <div className="cobranza-modal-actions">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="cobranza-btn-cancel"
                  >
                    Cancelar
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="submit"
                    className="cobranza-btn-save"
                  >
                    Guardar Cambios
                  </motion.button>
                </div>
              </form>
            </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Modal de Eliminar */}
      <AnimatePresence>
        {modalDeleteOpen && currentRegistro && (
          <div className="cobranza-modal-overlay cobranza-modal-overlay-delete">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="cobranza-modal-panel cobranza-modal-delete"
            >
              <div className="cobranza-delete-icon">
                <FiAlertTriangle />
              </div>
              <h3 className="cobranza-delete-title">¿Eliminar registro?</h3>
              <p className="cobranza-delete-text">
                Vas a eliminar el seguimiento de la póliza <strong>{currentRegistro.poliza}</strong> de <strong>{currentRegistro.cliente}</strong>. Esta acción no se puede deshacer.
              </p>
              <div className="cobranza-delete-actions">
                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleDelete}
                  className="cobranza-delete-confirm"
                >
                  Eliminar Ahora
                </motion.button>
                <motion.button 
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setModalDeleteOpen(false)}
                  className="cobranza-delete-cancel"
                >
                  Cancelar
                </motion.button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SeguimientoCobranza;