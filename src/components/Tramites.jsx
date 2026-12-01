import { useRecordExport } from '../utils/useRecordExport';
import RecordExportTools, { RecordPageCheckbox, RecordRowCheckbox } from './RecordExportTools';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import TableRowActions from './TableRowActions';
import {
  FiSearch,
  FiPlus,
  FiAlertCircle,
  FiCalendar,
  FiClock,
  FiCheckCircle,
  FiXCircle,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiUser,
  FiFileText,
  FiX,
} from 'react-icons/fi';
import { motion, AnimatePresence } from 'framer-motion';
import './css/Tramites.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api';

function authHeaders() {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function mapTramiteFromApi(row) {
  const sem = (row.semaforo || 'verde').toLowerCase();
  const status = ['verde', 'amarillo', 'rojo'].includes(sem) ? sem : 'verde';
  return {
    id: row.id,
    raw: row,
    folio: row.folio || row.id,
    etapa: row.etapa || '—',
    agente: row.nombre_agente || '—',
    ramo: row.ramo || '—',
    poliza: row.poliza_referencia || '—',
    fecha: row.fecha_alta?.slice?.(0, 10) || '',
    ultimaModificacion: row.fecha_ultima_modificacion?.slice?.(0, 10) || row.updated_at?.slice?.(0, 10) || '',
    status,
    estado: row.estado ?? '',
  };
}

const Tramites = () => {
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  useEffect(() => {
    if (location.state?.dashboardCreate) {
      const remainingState = { ...location.state };
      delete remainingState.dashboardCreate;
      navigate(location.pathname + location.search + location.hash, { replace: true, state: remainingState });
    }
  }, [location, navigate]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(() => Boolean(location.state?.dashboardCreate && can('tramites.manage') && can('tramites.view')));
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('todos');
  const [filterRamo, setFilterRamo] = useState('todos');
  const [filterEtapa, setFilterEtapa] = useState('todos');
  const [itemsPerPage, setItemsPerPage] = useState(5);

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [estadoDisponible, setEstadoDisponible] = useState(false);
  const [soloEnAtencion, setSoloEnAtencion] = useState(false);
  const loadAttempt = useRef(0);

  useEffect(() => {
    if (location.state?.alertFilter !== 'atencion') return;
    setSoloEnAtencion(true);
    navigate(location.pathname + location.search + location.hash, {
      replace: true,
      state: null,
    });
  }, [location, navigate]);

  const loadTramites = useCallback(async () => {
    const attempt = ++loadAttempt.current;
    setLoading(true);
    setListError('');
    try {
      const res = await fetch(`${API_URL}/tramites?per_page=200${soloEnAtencion ? '&estado=en_atencion' : ''}`, { headers: authHeaders() });
      const json = await res.json();
      if (attempt !== loadAttempt.current) return;
      if (!res.ok) throw new Error(json.message || 'Error al cargar trámites');
      const rows = json.data || [];
      setData(rows.map(mapTramiteFromApi));
      setEstadoDisponible(json.estado_disponible === true);
    } catch (e) {
      if (attempt !== loadAttempt.current) return;
      setListError(e.message || 'Error de red');
      setData([]);
    } finally {
      if (attempt === loadAttempt.current) setLoading(false);
    }
  }, [soloEnAtencion]);

  useEffect(() => {
    loadTramites();
    return () => { loadAttempt.current += 1; };
  }, [loadTramites]);

  const [newTramite, setNewTramite] = useState({
    folio: '',
    etapa: 'Cotización',
    agente: '',
    ramo: '',
    poliza: '',
    fecha: '',
    status: 'verde',
    estado: 'en_atencion',
  });

  const [editTramite, setEditTramite] = useState({
    id: null,
    folio: '',
    etapa: '',
    agente: '',
    ramo: '',
    poliza: '',
    fecha: '',
    status: '',
    estado: '',
  });

  const getStatusConfig = (status) => {
    switch (status) {
      case 'verde':
        return {
          color: 'tramites-bg-green-500',
          text: '¡Excelente! Estás a tiempo con este trámite.',
          bg: 'tramites-bg-green-50',
          border: 'tramites-border-green-200',
          icon: <FiCheckCircle className="tramites-text-green-500" />,
        };
      case 'amarillo':
        return {
          color: 'tramites-bg-yellow-400',
          text: 'Atención: El trámite está por vencer, revisa los detalles.',
          bg: 'tramites-bg-yellow-50',
          border: 'tramites-border-yellow-200',
          icon: <FiClock className="tramites-text-yellow-500" />,
        };
      case 'rojo':
        return {
          color: 'tramites-bg-red-500',
          text: 'Urgente: El trámite ya pasó su tiempo de atención, requiere prioridad inmediata.',
          bg: 'tramites-bg-red-50',
          border: 'tramites-border-red-200',
          icon: <FiXCircle className="tramites-text-red-500" />,
        };
      default:
        return {
          color: 'tramites-bg-gray-300',
          text: '',
          bg: 'tramites-bg-gray-50',
          border: 'tramites-border-gray-200',
          icon: null,
        };
    }
  };

  const handleAddTramite = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/tramites`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          folio: newTramite.folio || null,
          etapa: newTramite.etapa,
          nombre_agente: newTramite.agente,
          ramo: newTramite.ramo,
          poliza_referencia: newTramite.poliza || null,
          fecha_alta: newTramite.fecha || null,
          semaforo: newTramite.status,
          ...(estadoDisponible ? { estado: newTramite.estado } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || JSON.stringify(json.errors || {}));
      setIsAddModalOpen(false);
      setNewTramite({
        folio: '',
        etapa: 'Cotización',
        agente: '',
        ramo: '',
        poliza: '',
        fecha: '',
        status: 'verde',
        estado: 'en_atencion',
      });
      loadTramites();
    } catch (err) {
      alert(err.message || 'No se pudo guardar');
    }
  };

  const handleEditClick = (item) => {
    setSelectedItem(item);
    setEditTramite({
      id: item.id,
      folio: String(item.folio ?? ''),
      etapa: item.etapa,
      agente: item.agente,
      ramo: item.ramo,
      poliza: item.poliza === '—' ? '' : item.poliza,
      fecha: item.fecha,
      status: item.status,
      estado: item.estado,
    });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_URL}/tramites/${editTramite.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          folio: editTramite.folio || null,
          etapa: editTramite.etapa,
          nombre_agente: editTramite.agente,
          ramo: editTramite.ramo,
          poliza_referencia: editTramite.poliza || null,
          fecha_alta: editTramite.fecha || null,
          semaforo: editTramite.status,
          ...(estadoDisponible && editTramite.estado ? { estado: editTramite.estado } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Error al actualizar');
      setIsEditModalOpen(false);
      setSelectedItem(null);
      loadTramites();
    } catch (err) {
      alert(err.message || 'No se pudo actualizar');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!selectedItem?.id) return;
    try {
      const res = await fetch(`${API_URL}/tramites/${selectedItem.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.message || `Error ${res.status}`);
      }
      setIsDeleteModalOpen(false);
      setSelectedItem(null);
      loadTramites();
    } catch (err) {
      alert(err.message || 'No se pudo eliminar');
    }
  };

  const { tramitesKpis, ramoOptions, etapaOptions } = useMemo(() => {
    const ramoSet = new Set();
    const etapaSet = new Set();
    let verde = 0;
    let amarillo = 0;
    let rojo = 0;

    for (const item of data) {
      if (item.ramo && item.ramo !== '—') ramoSet.add(item.ramo);
      if (item.etapa && item.etapa !== '—') etapaSet.add(item.etapa);
      if (item.status === 'verde') verde += 1;
      else if (item.status === 'amarillo') amarillo += 1;
      else if (item.status === 'rojo') rojo += 1;
    }

    return {
      ramoOptions: Array.from(ramoSet).sort((a, b) => a.localeCompare(b)),
      etapaOptions: Array.from(etapaSet).sort((a, b) => a.localeCompare(b)),
      tramitesKpis: {
        total: data.length,
        verde,
        amarillo,
        rojo,
      },
    };
  }, [data]);

  const filteredData = useMemo(() => {
    let filtered = data.filter((item) => {
      const matchesSearch =
        searchTerm === '' ||
        String(item.folio).toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.agente.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.ramo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.etapa.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'todos' || item.status === filterStatus;
      const matchesRamo = filterRamo === 'todos' || item.ramo === filterRamo;
      const matchesEtapa = filterEtapa === 'todos' || item.etapa === filterEtapa;
      return matchesSearch && matchesStatus && matchesRamo && matchesEtapa;
    });
    return filtered.sort((a, b) => new Date(b.ultimaModificacion || 0) - new Date(a.ultimaModificacion || 0));
  }, [searchTerm, data, filterStatus, filterRamo, filterEtapa]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() ||
      filterStatus !== 'todos' ||
      filterRamo !== 'todos' ||
      filterEtapa !== 'todos' ||
      soloEnAtencion
  );

  const handleClearFilters = () => {
    setSearchTerm('');
    setFilterStatus('todos');
    setFilterRamo('todos');
    setFilterEtapa('todos');
    setSoloEnAtencion(false);
    setCurrentPage(1);
  };

  const handleKpiSelect = (status) => {
    if (status === 'todos') {
      handleClearFilters();
      return;
    }
    setFilterStatus((prev) => (prev === status ? 'todos' : status));
    setCurrentPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const paginatedData = filteredData.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage((p) => Math.min(p, totalPages));
  }, [totalPages]);

  useEffect(() => {
    setCurrentPage(1);
  }, [itemsPerPage, searchTerm, filterStatus, filterRamo, filterEtapa]);

  const exportController = useRecordExport('tramites', { q: searchTerm, semaforo: filterStatus, ...(soloEnAtencion ? { estado: 'en_atencion' } : {}) }, paginatedData.map(item => item.id), loading);

  return (
    <div className="tramites-container">
      <Sidebar onExpand={setIsSidebarExpanded} />

      <div
        className={`tramites-main-content ${
          isSidebarExpanded ? 'tramites-sidebar-expanded' : 'tramites-sidebar-collapsed'
        }`}
      >
        <Navbar />

        <main className="tramites-main">
          <div className="crm-mod-header">
            <div className="crm-mod-header-left">
              <h1 className="crm-mod-title">Gestión de Trámites</h1>
              <p className="crm-mod-subtitle">
                Monitorea el avance, etapa operativa y semáforo de atención de cada trámite.
              </p>
            </div>

            <div className="crm-mod-actions">
              <RecordExportTools controller={exportController} buttonClass="tramites-btn-export" />
              <button type="button" className="tramites-btn-add" onClick={() => setIsAddModalOpen(true)}>
                <FiPlus />
                <span>Nuevo Trámite</span>
              </button>
            </div>
          </div>

          {listError && <p className="gsea-auth-error" style={{ margin: '0 0 1rem' }}>{listError}</p>}
          {loading && <p style={{ margin: '0 0 1rem' }}>Cargando…</p>}

          <section className="crm-kpi-grid crm-kpi-grid--4" aria-label="Indicadores de trámites">
            <button
              type="button"
              className={`crm-kpi-card ${!hasActiveFilters ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('todos')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Total de trámites</span>
                <span className="crm-kpi-value">{tramitesKpis.total.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">Solicitudes registradas</span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--blue">
                <FiFileText size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${filterStatus === 'verde' ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('verde')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Normal (Verde)</span>
                <span className="crm-kpi-value">{tramitesKpis.verde.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">
                  {tramitesKpis.total ? `${Math.round((tramitesKpis.verde / tramitesKpis.total) * 100)}% del total` : 'Sin registros'}
                </span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--green">
                <FiCheckCircle size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${filterStatus === 'amarillo' ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('amarillo')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Precaución (Amarillo)</span>
                <span className="crm-kpi-value">{tramitesKpis.amarillo.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">
                  {tramitesKpis.total ? `${Math.round((tramitesKpis.amarillo / tramitesKpis.total) * 100)}% del total` : 'Sin registros'}
                </span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--amber">
                <FiClock size={20} />
              </span>
            </button>

            <button
              type="button"
              className={`crm-kpi-card ${filterStatus === 'rojo' ? 'is-active' : ''}`}
              onClick={() => handleKpiSelect('rojo')}
            >
              <div className="crm-kpi-body">
                <span className="crm-kpi-label">Urgente (Rojo)</span>
                <span className="crm-kpi-value">{tramitesKpis.rojo.toLocaleString('es-MX')}</span>
                <span className="crm-kpi-hint">
                  {tramitesKpis.total ? `${Math.round((tramitesKpis.rojo / tramitesKpis.total) * 100)}% del total` : 'Sin registros'}
                </span>
              </div>
              <span className="crm-kpi-icon crm-kpi-icon--red">
                <FiXCircle size={20} />
              </span>
            </button>
          </section>

          <section className="crm-filters-card" aria-label="Buscador y filtros de trámites">
            <div className="crm-filters-top">
              <div className="crm-search-wrapper">
                <FiSearch className="crm-search-icon" size={18} />
                <input
                  type="text"
                  placeholder="Buscar por folio, agente, ramo o etapa..."
                  className="crm-search-input"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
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

            <div className="crm-filters-grid crm-filters-grid--cols-3">
              <div className="crm-filter-field">
                <label htmlFor="tramites-filter-semaforo">Semáforo</label>
                <select
                  id="tramites-filter-semaforo"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="crm-filter-control"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="verde">Verde</option>
                  <option value="amarillo">Amarillo</option>
                  <option value="rojo">Rojo</option>
                </select>
              </div>

              <div className="crm-filter-field">
                <label htmlFor="tramites-filter-ramo">Ramo</label>
                <select
                  id="tramites-filter-ramo"
                  value={filterRamo}
                  onChange={(e) => setFilterRamo(e.target.value)}
                  className="crm-filter-control"
                >
                  <option value="todos">Todos los ramos</option>
                  {ramoOptions.map((ramo) => (
                    <option key={ramo} value={ramo}>
                      {ramo}
                    </option>
                  ))}
                </select>
              </div>

              <div className="crm-filter-field">
                <label htmlFor="tramites-filter-etapa">Etapa</label>
                <select
                  id="tramites-filter-etapa"
                  value={filterEtapa}
                  onChange={(e) => setFilterEtapa(e.target.value)}
                  className="crm-filter-control"
                >
                  <option value="todos">Todas las etapas</option>
                  {etapaOptions.map((etapa) => (
                    <option key={etapa} value={etapa}>
                      {etapa}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="crm-filters-meta">
              <span>
                Mostrando <strong>{filteredData.length.toLocaleString('es-MX')}</strong> de{' '}
                <strong>{data.length.toLocaleString('es-MX')}</strong> trámites
              </span>
              {soloEnAtencion && (
                <div className="crm-quick-pills">
                  <span className="crm-quick-pill">
                    En atención · Ver todos
                    <button
                      type="button"
                      aria-label="Quitar filtro en atención"
                      onClick={() => setSoloEnAtencion(false)}
                    >
                      <FiX size={13} />
                    </button>
                  </span>
                </div>
              )}
            </div>
          </section>

          <div className="tramites-table-container">
            <div className="tramites-table-responsive">
              <table className="tramites-table">
                <thead>
                  <tr>

                    <th style={{ position: 'relative' }}><RecordPageCheckbox controller={exportController} />Folio</th>
                    <th>Etapa</th>
                    <th>Agente</th>
                    <th>Ramo</th>
                    <th>Póliza</th>
                    <th>Estado</th>
                    <th>Última Modificación</th>
                    <th className="crm-actions-header">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.map((item) => {
                    const statusConfig = getStatusConfig(item.status);
                    return (
                      <motion.tr
                        key={item.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="tramites-table-row"
                      >
                        <td style={{ position: "relative" }} className="tramites-folio-cell">
                        <RecordRowCheckbox controller={exportController} id={item.id} />
                          <span className="tramites-folio-badge">{item.folio}</span>
                        </td>
                        <td>
                          <span className="tramites-etapa-badge">{item.etapa}</span>
                        </td>
                        <td className="tramites-agent-cell">
                          <div className="tramites-agent-info">
                            <FiUser className="tramites-agent-icon" />
                            <span>{item.agente}</span>
                          </div>
                        </td>
                        <td>{item.ramo}</td>
                        <td>
                          <span className="tramites-poliza-text">{item.poliza}</span>
                        </td>
                        <td>
                          <div className="tramites-status-container">
                            <div className={`tramites-status-dot ${statusConfig.color}`} />
                            <span className={`tramites-status-text tramites-${item.status}`}>{item.status}</span>
                          </div>
                        </td>
                        <td>
                          <div className="tramites-date-cell">
                            <FiCalendar className="tramites-date-icon" />
                            <span>
                              {item.ultimaModificacion
                                ? new Date(item.ultimaModificacion).toLocaleDateString('es-MX')
                                : '—'}
                            </span>
                          </div>
                        </td>
                        <td className="crm-actions-cell">
                          <TableRowActions
                            onEdit={() => handleEditClick(item)}
                            onDelete={() => {
                              setSelectedItem(item);
                              setIsDeleteModalOpen(true);
                            }}
                          />
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="tramites-pagination">
              <div className="tramites-pagination-info">
                Mostrando {paginatedData.length} de {filteredData.length} registros
              </div>

              <div className="tramites-pagination-right">
                <label className="tramites-page-size">
                  <span>Registros por página</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => setItemsPerPage(Number(e.target.value))}
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </label>

                <div className="tramites-pagination-controls">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    className="tramites-pagination-btn"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                  >
                    <FiChevronLeft />
                  </motion.button>

                  <label className="tramites-page-picker">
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
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    className="tramites-pagination-btn"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                  >
                    <FiChevronRight />
                  </motion.button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      <AnimatePresence>
        {isAddModalOpen && (
          <div className="tramites-modal-overlay tramites-drawer-overlay">
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="tramites-modal-panel tramites-modal-add tramites-drawer-panel"
            >
              <div className="tramites-modal-header">
                <h2 className="tramites-modal-title">Nuevo Trámite</h2>
                <button type="button" className="tramites-modal-close" onClick={() => setIsAddModalOpen(false)} aria-label="Cerrar">
                  <FiX size={18} />
                </button>
              </div>
              <form onSubmit={handleAddTramite}>
                <div className="tramites-modal-form crm-modal-scroll">
                  <div className="tramites-form-grid">
                    <div className="tramites-form-group">
                      <label>Folio</label>
                      <input
                        type="text"
                        placeholder="Ej: 1091754"
                        value={newTramite.folio}
                        onChange={(e) => setNewTramite({ ...newTramite, folio: e.target.value })}
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Estado de atención</label>
                      <select value={newTramite.estado} disabled={!estadoDisponible} onChange={e => setNewTramite({ ...newTramite, estado: e.target.value })}>
                        <option value="en_atencion">En atención</option>
                        <option value="finalizado">Finalizado</option>
                        <option value="cancelado">Cancelado</option>
                      </select>
                      {!estadoDisponible && <small>Disponible al aplicar la migración de estados.</small>}
                    </div>
                    <div className="tramites-form-group">
                      <label>Etapa *</label>
                      <select
                        value={newTramite.etapa}
                        onChange={(e) => setNewTramite({ ...newTramite, etapa: e.target.value })}
                        required
                      >
                        <option>Cotización</option>
                        <option>Emisión</option>
                        <option>Cobranza</option>
                        <option>Revisión</option>
                        <option>Aprobación</option>
                      </select>
                    </div>
                    <div className="tramites-form-group">
                      <label>Agente *</label>
                      <input
                        type="text"
                        placeholder="Nombre del agente"
                        value={newTramite.agente}
                        onChange={(e) => setNewTramite({ ...newTramite, agente: e.target.value })}
                        required
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Ramo *</label>
                      <input
                        type="text"
                        placeholder="Ej: Autos, Vida, Salud"
                        value={newTramite.ramo}
                        onChange={(e) => setNewTramite({ ...newTramite, ramo: e.target.value })}
                        required
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Póliza (ref.)</label>
                      <input
                        type="text"
                        placeholder="Número de póliza"
                        value={newTramite.poliza}
                        onChange={(e) => setNewTramite({ ...newTramite, poliza: e.target.value })}
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Fecha alta *</label>
                      <input
                        type="date"
                        value={newTramite.fecha}
                        onChange={(e) => setNewTramite({ ...newTramite, fecha: e.target.value })}
                        required
                      />
                    </div>
                    <div className="tramites-form-group tramites-full-width">
                      <label>Semáforo *</label>
                      <select
                        value={newTramite.status}
                        onChange={(e) => setNewTramite({ ...newTramite, status: e.target.value })}
                        required
                      >
                        <option value="verde">Verde - Normal</option>
                        <option value="amarillo">Amarillo - Por vencer</option>
                        <option value="rojo">Rojo - Urgente</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="tramites-modal-footer">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    className="tramites-btn-cancel"
                    onClick={() => setIsAddModalOpen(false)}
                  >
                    Cancelar
                  </motion.button>
                  <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit" className="tramites-btn-save">
                    Guardar Trámite
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isEditModalOpen && (
          <div className="tramites-modal-overlay tramites-drawer-overlay">
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="tramites-modal-panel tramites-modal-add tramites-drawer-panel"
            >
              <div className="tramites-modal-header">
                <h2 className="tramites-modal-title">Editar Trámite</h2>
                <button
                  type="button"
                  className="tramites-modal-close"
                  aria-label="Cerrar"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setSelectedItem(null);
                  }}
                >
                  <FiX size={18} />
                </button>
              </div>
              <form onSubmit={handleSaveEdit}>
                <div className="tramites-modal-form crm-modal-scroll">
                  <div className="tramites-form-grid">
                    <div className="tramites-form-group">
                      <label>Folio</label>
                      <input
                        type="text"
                        value={editTramite.folio}
                        onChange={(e) => setEditTramite({ ...editTramite, folio: e.target.value })}
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Estado de atención</label>
                      <select value={editTramite.estado} disabled={!estadoDisponible} onChange={e => setEditTramite({ ...editTramite, estado: e.target.value })}>
                        {!editTramite.estado && <option value="">Sin clasificar (histórico)</option>}
                        <option value="en_atencion">En atención</option>
                        <option value="finalizado">Finalizado</option>
                        <option value="cancelado">Cancelado</option>
                      </select>
                      {!estadoDisponible && <small>Disponible al aplicar la migración de estados.</small>}
                    </div>
                    <div className="tramites-form-group">
                      <label>Etapa *</label>
                      <select
                        value={editTramite.etapa}
                        onChange={(e) => setEditTramite({ ...editTramite, etapa: e.target.value })}
                        required
                      >
                        <option>Cotización</option>
                        <option>Emisión</option>
                        <option>Cobranza</option>
                        <option>Revisión</option>
                        <option>Aprobación</option>
                      </select>
                    </div>
                    <div className="tramites-form-group">
                      <label>Agente *</label>
                      <input
                        type="text"
                        value={editTramite.agente}
                        onChange={(e) => setEditTramite({ ...editTramite, agente: e.target.value })}
                        required
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Ramo *</label>
                      <input
                        type="text"
                        value={editTramite.ramo}
                        onChange={(e) => setEditTramite({ ...editTramite, ramo: e.target.value })}
                        required
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Póliza (ref.)</label>
                      <input
                        type="text"
                        value={editTramite.poliza}
                        onChange={(e) => setEditTramite({ ...editTramite, poliza: e.target.value })}
                      />
                    </div>
                    <div className="tramites-form-group">
                      <label>Fecha alta *</label>
                      <input
                        type="date"
                        value={editTramite.fecha}
                        onChange={(e) => setEditTramite({ ...editTramite, fecha: e.target.value })}
                        required
                      />
                    </div>
                    <div className="tramites-form-group tramites-full-width">
                      <label>Semáforo *</label>
                      <select
                        value={editTramite.status}
                        onChange={(e) => setEditTramite({ ...editTramite, status: e.target.value })}
                        required
                      >
                        <option value="verde">Verde - Normal</option>
                        <option value="amarillo">Amarillo - Por vencer</option>
                        <option value="rojo">Rojo - Urgente</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="tramites-modal-footer">
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    className="tramites-btn-cancel"
                    onClick={() => {
                      setIsEditModalOpen(false);
                      setSelectedItem(null);
                    }}
                  >
                    Cancelar
                  </motion.button>
                  <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit" className="tramites-btn-save">
                    Guardar Cambios
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isDeleteModalOpen && (
          <div className="tramites-modal-overlay tramites-modal-overlay-delete">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="tramites-modal-panel tramites-modal-delete"
            >
              <div className="tramites-delete-icon-container">
                <FiAlertCircle className="tramites-delete-icon" />
              </div>
              <h3 className="tramites-delete-title">¿Eliminar Trámite?</h3>
              <p className="tramites-delete-text">
                Vas a eliminar el folio <strong>#{selectedItem?.folio}</strong> de <strong>{selectedItem?.agente}</strong>. Esta acción no se puede deshacer.
              </p>
              <div className="tramites-delete-actions">
                <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="button" onClick={handleDeleteConfirm} className="tramites-delete-confirm">
                  Eliminar Ahora
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => {
                    setIsDeleteModalOpen(false);
                    setSelectedItem(null);
                  }}
                  className="tramites-delete-cancel"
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

export default Tramites;
